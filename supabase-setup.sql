-- ============================================================
-- True Docs Pro — Supabase setup
-- Run this once in your Supabase project's SQL editor:
-- Dashboard → SQL Editor → New query → paste all of this → Run
-- ============================================================

-- 1. Orders table (one row per submitted document)
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service text not null check (service in ('notary', 'apostille', 'embassy')),
  document_name text not null,
  notes text,
  file_path text not null,
  status text not null default 'received' check (status in ('received', 'in_process', 'ready', 'shipped')),
  ready_at timestamptz,
  amount_cents integer not null default 0,
  is_expedited boolean not null default false,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'refunded')),
  stripe_checkout_session_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add any columns that were introduced after the table was first created.
-- (CREATE TABLE IF NOT EXISTS above only fires the very first time this
-- script runs — these ALTER statements are what actually apply new
-- columns to an orders table that already existed.)
alter table orders add column if not exists amount_cents integer not null default 0;
alter table orders add column if not exists is_expedited boolean not null default false;
alter table orders add column if not exists payment_status text not null default 'unpaid';
alter table orders add column if not exists stripe_checkout_session_id text;
alter table orders add column if not exists requested_documents text;
alter table orders add column if not exists request_status text not null default 'none';
alter table orders add column if not exists contact_name text;
alter table orders add column if not exists company_name text;
alter table orders add column if not exists contact_phone text;
alter table orders add column if not exists destination_country text;
alter table orders add column if not exists needed_by_date date;

-- Internal processing pipeline (staff-only, not shown to clients).
-- A document is only ever actively "in" one stage at a time (current_stage,
-- 1-4), but staff can pre-fill dates/selections for stages it hasn't
-- reached yet.
alter table orders add column if not exists current_stage integer not null default 1;
alter table orders add column if not exists notary_start_date date;
alter table orders add column if not exists notary_complete_date date;
alter table orders add column if not exists sos_stage_state text;
alter table orders add column if not exists sos_start_date date;
alter table orders add column if not exists sos_complete_date date;
alter table orders add column if not exists state_dept_start_date date;
alter table orders add column if not exists state_dept_complete_date date;
alter table orders add column if not exists embassy_stage_country text;
alter table orders add column if not exists embassy_start_date date;
alter table orders add column if not exists embassy_complete_date date;
alter table orders add column if not exists mail_in boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_current_stage_check') then
    alter table orders add constraint orders_current_stage_check
      check (current_stage between 1 and 4);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_request_status_check'
  ) then
    alter table orders add constraint orders_request_status_check
      check (request_status in ('none', 'requested', 'fulfilled'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_payment_status_check'
  ) then
    alter table orders add constraint orders_payment_status_check
      check (payment_status in ('unpaid', 'paid', 'refunded'));
  end if;
end $$;

-- Automatically stamp ready_at the first time a document reaches "ready"
-- (this is what starts the 30-day access countdown)
create or replace function set_ready_at()
returns trigger as $$
begin
  if new.status in ('ready', 'shipped') and old.ready_at is null then
    new.ready_at = now();
  end if;
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_set_ready_at on orders;
create trigger trg_set_ready_at
  before update on orders
  for each row execute function set_ready_at();

-- 2. Contact messages table (from the public contact form)
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- 2b. Profiles table — one row per user, tracks who is staff
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  is_staff boolean not null default false,
  created_at timestamptz not null default now()
);

alter table profiles add column if not exists full_name text;
alter table profiles add column if not exists title text;
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists stripe_customer_id text;
alter table profiles add column if not exists card_brand text;
alter table profiles add column if not exists card_last4 text;
alter table profiles add column if not exists card_exp_month integer;
alter table profiles add column if not exists card_exp_year integer;
alter table profiles add column if not exists is_admin boolean not null default false;

-- Now that profiles exists, add the order assignment column (references it)
alter table orders add column if not exists assigned_to uuid references profiles(id) on delete set null;
alter table orders add column if not exists document_type text not null default 'personal';
alter table orders add column if not exists embassy_fee_cents integer not null default 0;
alter table orders add column if not exists origin_state text;
alter table orders add column if not exists sos_fee_cents integer not null default 0;
alter table orders add column if not exists state_dept_fee_cents integer not null default 0;
alter table orders add column if not exists arrived_notarized boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_document_type_check') then
    alter table orders add constraint orders_document_type_check
      check (document_type in ('personal', 'business'));
  end if;
end $$;

-- Secretary of State fee schedule — one fee per state, staff-maintained.
create table if not exists sos_fees (
  state text primary key,
  fee_cents integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Embassy fee schedule — staff-maintained, since these vary by country,
-- by personal vs. business document, and change over time. Clients see
-- and get charged whatever staff has entered here. (RLS policies for
-- this are set further below, once the is_staff() helper exists.)
create table if not exists embassy_fees (
  country text not null,
  document_type text not null check (document_type in ('personal', 'business')),
  fee_cents integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (country, document_type)
);

-- 2c. Blog posts
create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  excerpt text,
  content text not null,
  author text not null default 'True Docs Pro Team',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2d. Newsletter subscribers (for the free blog subscription / lead capture)
create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  created_at timestamptz not null default now()
);

-- 2e. Extra supporting documents — used when staff requests something
-- additional from a client, and the client uploads it in response.
create table if not exists order_attachments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  file_path text not null,
  file_name text,
  uploaded_by text not null check (uploaded_by in ('client', 'staff')),
  created_at timestamptz not null default now()
);

-- 2f-c. Per-order messages — lets a client ask a question tied to a
-- specific order, and staff reply, right there on that order.
create table if not exists order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  sender text not null check (sender in ('client', 'staff')),
  sender_name text,
  message text not null,
  created_at timestamptz not null default now()
);

-- 2f-b. Default shipping fee amounts — admin-set defaults for the three
-- shipping legs staff commonly need to bill: to/from Secretary of State,
-- to/from U.S. State Department, to/from embassy or consulate, and
-- mailing the completed document home.
-- Staff use these as one-click starting points when adding a fee to an
-- order; they aren't charged automatically.
create table if not exists shipping_fees (
  key text primary key check (key in ('sos', 'state_dept', 'embassy', 'mail_home')),
  label text not null,
  fee_cents integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into shipping_fees (key, label, fee_cents) values
  ('sos', 'Shipping to/from Secretary of State', 0),
  ('state_dept', 'Shipping to/from U.S. State Department', 0),
  ('embassy', 'Shipping to/from embassy or consulate', 0),
  ('mail_home', 'Mailing completed document home', 0)
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'shipping_fees_key_check') then
    alter table shipping_fees drop constraint shipping_fees_key_check;
  end if;
  alter table shipping_fees add constraint shipping_fees_key_check
    check (key in ('sos', 'state_dept', 'embassy', 'mail_home'));
end $$;

-- 2f. Additional pass-through fees (Secretary of State, embassy, etc.)
-- added by staff after the order is submitted, since these vary and
-- aren't known at checkout time. Billed to the client separately.
create table if not exists order_fees (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  description text not null,
  amount_cents integer not null,
  paid boolean not null default false,
  stripe_checkout_session_id text,
  created_at timestamptz not null default now()
);

alter table order_attachments add column if not exists category text not null default 'supporting';

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'order_attachments_category_check') then
    alter table order_attachments drop constraint order_attachments_category_check;
  end if;
  alter table order_attachments add constraint order_attachments_category_check
    check (category in ('supporting', 'return_label', 'completed_document'));
end $$;

-- Automatically create a profile row whenever someone signs up
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Backfill profiles for anyone who signed up before this script existed
insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- Link orders to profiles explicitly so the staff dashboard can pull in
-- each order's client email in a single query.
alter table orders drop constraint if exists orders_user_id_profiles_fkey;
alter table orders add constraint orders_user_id_profiles_fkey
  foreign key (user_id) references profiles(id) on delete cascade;

-- Helper function: checks if the currently logged-in user is staff.
-- security definer so it can read profiles even though profiles has RLS.
create or replace function is_staff()
returns boolean as $$
  select coalesce(
    (select p.is_staff from public.profiles p where p.id = auth.uid()),
    false
  );
$$ language sql security definer stable;

-- Admins see and manage everything staff-wide. Regular staff only see
-- and act on orders specifically assigned to them.
create or replace function is_admin()
returns boolean as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$ language sql security definer stable;

alter table profiles enable row level security;

drop policy if exists "Users can view their own profile" on profiles;
create policy "Users can view their own profile"
  on profiles for select
  using (
    auth.uid() = id
    or is_admin()
    or (is_staff() and is_staff = true)
    or exists (select 1 from orders o where o.user_id = profiles.id and o.assigned_to = auth.uid())
  );

drop policy if exists "Staff can update any profile" on profiles;
drop policy if exists "Admins can update any profile" on profiles;
create policy "Admins can update any profile"
  on profiles for update
  using (is_admin());

-- Any signed-in user can update their OWN name and phone — deliberately
-- NOT done via a broad RLS update policy, since that would let someone
-- edit any column on their own row, including is_staff/is_admin. This
-- function only ever touches full_name and phone.
create or replace function update_own_contact_info(new_full_name text, new_phone text)
returns void as $$
begin
  update public.profiles
  set full_name = new_full_name, phone = new_phone
  where id = auth.uid();
end;
$$ language plpgsql security definer;

grant execute on function update_own_contact_info(text, text) to authenticated;

-- 3. Row Level Security — clients can only ever see their own orders,
-- staff (you) can see and update every order.
alter table orders enable row level security;

drop policy if exists "Users can view their own orders" on orders;
create policy "Users can view their own orders"
  on orders for select
  using (
    auth.uid() = user_id
    or is_admin()
    or (is_staff() and assigned_to = auth.uid())
  );

drop policy if exists "Users can insert their own orders" on orders;
create policy "Users can insert their own orders"
  on orders for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own orders" on orders;
create policy "Users can delete their own orders"
  on orders for delete
  using (auth.uid() = user_id and status = 'received');

drop policy if exists "Staff can update any order" on orders;
drop policy if exists "Staff can update assigned orders" on orders;
create policy "Staff can update assigned orders"
  on orders for update
  using (is_admin() or (is_staff() and assigned_to = auth.uid()));

drop policy if exists "Staff can delete any order" on orders;
drop policy if exists "Admins can delete any order" on orders;
create policy "Admins can delete any order"
  on orders for delete
  using (is_admin());

-- 3b. Blog posts — anyone can read published posts, only staff can write
alter table posts enable row level security;

drop policy if exists "Anyone can view published posts" on posts;
create policy "Anyone can view published posts"
  on posts for select
  using (published = true or is_staff());

drop policy if exists "Staff can insert posts" on posts;
drop policy if exists "Admins can insert posts" on posts;
create policy "Admins can insert posts"
  on posts for insert
  with check (is_admin());

drop policy if exists "Staff can update posts" on posts;
drop policy if exists "Admins can update posts" on posts;
create policy "Admins can update posts"
  on posts for update
  using (is_admin());

drop policy if exists "Staff can delete posts" on posts;
drop policy if exists "Admins can delete posts" on posts;
create policy "Admins can delete posts"
  on posts for delete
  using (is_admin());

-- 3c. Newsletter subscribers — anyone can subscribe, only admins can view the list
alter table subscribers enable row level security;

-- Subscribing now goes through the subscribe-newsletter function (with bot
-- protection), so the browser no longer needs direct insert access.
drop policy if exists "Anyone can subscribe" on subscribers;
alter table subscribers add column if not exists welcome_sent_at timestamptz;
alter table subscribers add column if not exists thanks_sent_at timestamptz;
update subscribers set welcome_sent_at = created_at
  where welcome_sent_at is null and created_at < now() - interval '1 hour';

drop policy if exists "Staff can view subscribers" on subscribers;
drop policy if exists "Admins can view subscribers" on subscribers;
create policy "Admins can view subscribers"
  on subscribers for select
  using (is_admin());

drop policy if exists "Admins can delete subscribers" on subscribers;
create policy "Admins can delete subscribers"
  on subscribers for delete
  using (is_admin());

-- 3c-b. Embassy fee schedule — anyone can read it (needed at checkout
-- time before an order even exists), only admins can edit it.
alter table embassy_fees enable row level security;

drop policy if exists "Anyone can view embassy fees" on embassy_fees;
create policy "Anyone can view embassy fees"
  on embassy_fees for select
  using (true);

drop policy if exists "Staff can manage embassy fees" on embassy_fees;
drop policy if exists "Admins can manage embassy fees" on embassy_fees;
create policy "Admins can manage embassy fees"
  on embassy_fees for all
  using (is_admin())
  with check (is_admin());

-- 3c-b-2. Order messages — clients see/send only on their own orders;
-- staff see/send only on orders assigned to them, admins on any.
alter table order_messages enable row level security;

drop policy if exists "Clients can view messages on their own orders" on order_messages;
create policy "Clients can view messages on their own orders"
  on order_messages for select
  using (
    exists (select 1 from orders o where o.id = order_messages.order_id and o.user_id = auth.uid())
    or is_admin()
    or exists (select 1 from orders o where o.id = order_messages.order_id and o.assigned_to = auth.uid())
  );

drop policy if exists "Clients can send messages on their own orders" on order_messages;
create policy "Clients can send messages on their own orders"
  on order_messages for insert
  with check (
    sender = 'client'
    and exists (select 1 from orders o where o.id = order_messages.order_id and o.user_id = auth.uid())
  );

drop policy if exists "Staff can send messages on assigned orders" on order_messages;
create policy "Staff can send messages on assigned orders"
  on order_messages for insert
  with check (
    sender = 'staff'
    and (
      is_admin()
      or exists (select 1 from orders o where o.id = order_messages.order_id and o.assigned_to = auth.uid())
    )
  );

-- 3c-c. Secretary of State fee schedule — same pattern as embassy fees.
alter table sos_fees enable row level security;

drop policy if exists "Anyone can view sos fees" on sos_fees;
create policy "Anyone can view sos fees"
  on sos_fees for select
  using (true);

drop policy if exists "Staff can manage sos fees" on sos_fees;
drop policy if exists "Admins can manage sos fees" on sos_fees;
create policy "Admins can manage sos fees"
  on sos_fees for all
  using (is_admin())
  with check (is_admin());

-- 3c-d. Shipping fee defaults — anyone can read (staff need the current
-- default when adding a fee), only admins can edit.
alter table shipping_fees enable row level security;

drop policy if exists "Anyone can view shipping fees" on shipping_fees;
create policy "Anyone can view shipping fees"
  on shipping_fees for select
  using (true);

drop policy if exists "Admins can manage shipping fees" on shipping_fees;
create policy "Admins can manage shipping fees"
  on shipping_fees for update
  using (is_admin())
  with check (is_admin());

-- 3d. Order attachments — client sees/uploads only for their own orders,
-- admins see/upload for every order, staff only for orders assigned to them.
alter table order_attachments enable row level security;

drop policy if exists "Users can view attachments on their own orders" on order_attachments;
create policy "Users can view attachments on their own orders"
  on order_attachments for select
  using (
    is_admin()
    or exists (
      select 1 from orders o where o.id = order_attachments.order_id and o.user_id = auth.uid()
    )
    or exists (
      select 1 from orders o where o.id = order_attachments.order_id and o.assigned_to = auth.uid()
    )
  );

drop policy if exists "Users can upload attachments to their own orders" on order_attachments;
create policy "Users can upload attachments to their own orders"
  on order_attachments for insert
  with check (
    uploaded_by = 'client'
    and exists (
      select 1 from orders o where o.id = order_attachments.order_id and o.user_id = auth.uid()
    )
  );

drop policy if exists "Staff can upload attachments to any order" on order_attachments;
drop policy if exists "Staff can upload attachments to assigned orders" on order_attachments;
create policy "Staff can upload attachments to assigned orders"
  on order_attachments for insert
  with check (
    is_admin()
    or exists (
      select 1 from orders o where o.id = order_attachments.order_id and o.assigned_to = auth.uid()
    )
  );

drop policy if exists "Staff can delete attachments" on order_attachments;
drop policy if exists "Staff can delete attachments on assigned orders" on order_attachments;
create policy "Staff can delete attachments on assigned orders"
  on order_attachments for delete
  using (
    is_admin()
    or exists (
      select 1 from orders o where o.id = order_attachments.order_id and o.assigned_to = auth.uid()
    )
  );

-- 3e. Additional fees — admins manage fees on any order, staff only on
-- orders assigned to them. Clients can view (and later pay) fees on
-- their own orders only.
alter table order_fees enable row level security;

drop policy if exists "Staff can manage fees" on order_fees;
drop policy if exists "Staff can manage fees on assigned orders" on order_fees;
create policy "Staff can manage fees on assigned orders"
  on order_fees for all
  using (
    is_admin()
    or exists (select 1 from orders o where o.id = order_fees.order_id and o.assigned_to = auth.uid())
  )
  with check (
    is_admin()
    or exists (select 1 from orders o where o.id = order_fees.order_id and o.assigned_to = auth.uid())
  );

drop policy if exists "Users can view fees on their own orders" on order_fees;
create policy "Users can view fees on their own orders"
  on order_fees for select
  using (
    exists (select 1 from orders o where o.id = order_fees.order_id and o.user_id = auth.uid())
  );

-- Note: clients cannot update status or payment fields themselves —
-- only staff (is_staff = true) can, via the /staff dashboard in the app.

-- 4. Contact messages — anyone can submit, nobody can read from the client
alter table contact_messages enable row level security;

drop policy if exists "Anyone can submit a contact message" on contact_messages;
create policy "Anyone can submit a contact message"
  on contact_messages for insert
  with check (true);

-- ============================================================
-- 5. Storage bucket for uploaded documents
-- Go to Storage in the sidebar and create a bucket named:
--   client-documents
-- Set it to PRIVATE (do not make it public).
-- Then run the policies below.
-- ============================================================

insert into storage.buckets (id, name, public)
values ('client-documents', 'client-documents', false)
on conflict (id) do nothing;

-- Clients can upload only into a folder named after their own user id
drop policy if exists "Users can upload their own documents" on storage.objects;
create policy "Users can upload their own documents"
  on storage.objects for insert
  with check (
    bucket_id = 'client-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Clients can only read files inside their own folder
drop policy if exists "Users can read their own documents" on storage.objects;
create policy "Users can read their own documents"
  on storage.objects for select
  using (
    bucket_id = 'client-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Clients can delete files inside their own folder (used when deleting
-- their own order/document from the portal)
drop policy if exists "Users can delete their own documents" on storage.objects;
create policy "Users can delete their own documents"
  on storage.objects for delete
  using (
    bucket_id = 'client-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Admins can read every client's documents
drop policy if exists "Staff can read all documents" on storage.objects;
drop policy if exists "Admins can read all documents" on storage.objects;
create policy "Admins can read all documents"
  on storage.objects for select
  using (
    bucket_id = 'client-documents'
    and is_admin()
  );

-- Staff can read documents only for orders assigned to them (matches
-- either the main uploaded file or a supporting-document attachment)
drop policy if exists "Staff can read assigned order documents" on storage.objects;
create policy "Staff can read assigned order documents"
  on storage.objects for select
  using (
    bucket_id = 'client-documents'
    and is_staff()
    and (
      exists (select 1 from orders o where o.file_path = storage.objects.name and o.assigned_to = auth.uid())
      or exists (
        select 1 from order_attachments a
        join orders o on o.id = a.order_id
        where a.file_path = storage.objects.name and o.assigned_to = auth.uid()
      )
    )
  );

-- Admins can delete any document (used when deleting an order)
drop policy if exists "Staff can delete documents" on storage.objects;
drop policy if exists "Admins can delete documents" on storage.objects;
drop policy if exists "Staff can delete documents for assigned orders" on storage.objects;
create policy "Staff can delete documents for assigned orders"
  on storage.objects for delete
  using (
    bucket_id = 'client-documents'
    and is_staff()
    and (
      is_admin()
      or exists (
        select 1 from orders o
        where o.file_path = storage.objects.name and o.assigned_to = auth.uid()
      )
      or exists (
        select 1 from order_attachments a
        join orders o on o.id = a.order_id
        where a.file_path = storage.objects.name and o.assigned_to = auth.uid()
      )
    )
  );

-- Staff can upload documents only into a folder belonging to a client
-- whose order is assigned to them
drop policy if exists "Staff can upload documents" on storage.objects;
drop policy if exists "Staff can upload documents for assigned orders" on storage.objects;
create policy "Staff can upload documents for assigned orders"
  on storage.objects for insert
  with check (
    bucket_id = 'client-documents'
    and is_staff()
    and (
      is_admin()
      or exists (
        select 1 from orders o
        where o.user_id::text = (storage.foldername(name))[1]
          and o.assigned_to = auth.uid()
      )
    )
  );

-- ============================================================
-- Enable live updates: when staff changes an order, clients
-- viewing that order see it update instantly without refreshing.
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table orders;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'order_fees'
  ) then
    alter publication supabase_realtime add table order_fees;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'order_messages'
  ) then
    alter publication supabase_realtime add table order_messages;
  end if;
end $$;

-- ============================================================
-- Seed a few starter blog posts so the blog isn't empty on launch.
-- Safe to re-run — skips any slug that already exists.
-- ============================================================

insert into posts (slug, title, excerpt, content, author, published) values
(
  'apostille-convention-2026-new-members',
  'Algeria and Vietnam Just Joined the Apostille Convention — Here''s What Changes',
  'Two more countries have signed on to the Hague Apostille Convention this year, which means faster, cheaper document authentication for anyone sending paperwork to Algeria or Vietnam.',
  'The Hague Apostille Convention keeps growing, and two of the newest members affect a lot of families and businesses directly.

Algeria formally joined the Convention, with the change taking effect July 9, 2026. Before this, anyone sending a U.S. document to Algeria — a birth certificate, a power of attorney, a business record — needed full embassy legalization: a multi-step chain running through the state government, the U.S. Department of State, and finally the Algerian embassy. Now, a single apostille certificate does the job.

Vietnam is next. The country deposited its accession paperwork at the end of 2025, and the Convention officially takes effect there on September 11, 2026. Once that date passes, documents headed to Vietnam switch from embassy legalization to the much simpler apostille process too.

As of mid-2026, the Apostille Convention now covers 129 to 130 member countries (sources differ slightly depending on when they were last updated), including most of Europe, Canada, China, Japan, South Korea, and a growing list of countries across Africa and the Middle East.

**Why this matters if you have documents pending:** if your destination country recently joined, you may now qualify for the faster, cheaper apostille route instead of full embassy legalization — worth double-checking before you submit anything. If you''re not sure which category your destination country falls into, that''s exactly what we sort out for you when you submit a document with us.

*Sources: Envoy Global, Mayo Law, Erickson Immigration Group, ApostilleHub.help*',
  'True Docs Pro Team',
  true
),
(
  'uscis-evidence-standards-2026',
  'USCIS Can Now Deny Applications Without a Warning First — What That Means for You',
  'A policy change in August 2026 lets USCIS officers deny incomplete applications outright, instead of first giving applicants a chance to fix missing paperwork. Here''s why getting documents right the first time matters more than ever.',
  'On August 5, 2026, USCIS issued new guidance that changes something a lot of applicants have relied on for years.

Previously, if an application was missing required evidence, an officer would typically issue a Request for Evidence (RFE) or a Notice of Intent to Deny (NOID) — essentially a heads-up giving the applicant a chance to submit what was missing before a final decision. Under the new guidance, officers now have the discretion to deny an application outright if it''s missing required initial evidence, with no RFE or NOID first.

This follows a broader pattern of policy changes through 2026. In May, USCIS clarified that adjustment of status (the process of getting a green card from inside the U.S.) is treated as a discretionary, case-by-case decision rather than a routine formality, with consular processing abroad positioned as the more standard path for many applicants.

**What this means practically:** there''s much less room for error than there used to be. A missing notarization, an apostille that wasn''t obtained correctly, or a document authentication step done out of order can now result in an outright denial rather than a second chance to fix it.

If you''re preparing documents for any immigration filing, it''s worth having your notarizations, apostilles, or embassy legalizations double-checked before submission rather than after a denial.

*Sources: USCIS Policy Manual, Office of Visa and Immigration Services (Dartmouth), Klasko Immigration Law Partners*',
  'True Docs Pro Team',
  true
),
(
  'apostille-vs-embassy-legalization',
  'Apostille or Embassy Legalization? How to Tell Which One You Actually Need',
  'The two most common questions we get: what''s the difference, and which one does my document need? Here''s the short answer.',
  'This is the single most common question clients ask us, so here''s the plain version.

**The one question that decides everything:** is your destination country a member of the Hague Apostille Convention?

**If yes** — as of 2026, that''s roughly 129–130 countries, including most of Europe, Canada, Japan, South Korea, Australia, and recent additions like Algeria and (starting September 2026) Vietnam — you only need an **apostille**. It''s a single certificate issued by the relevant state authority, and every other member country accepts it without any further steps.

**If no** — countries like Canada (a common misconception — Canada is not actually a Hague member for this purpose in the same way some assume), the UAE, and several others — your document needs **full embassy legalization**. That''s a multi-step chain: notarization, then county or state-level authentication, then U.S. Department of State authentication, and finally, legalization by the destination country''s embassy or consulate.

**A quick way to think about it:**
- Apostille = one stamp, one step, done.
- Embassy legalization = several stamps, several stops, several weeks.

If you''re not sure which category your destination country falls into, that''s exactly the kind of thing we check for you the moment you submit a document — no guesswork required on your end.',
  'True Docs Pro Team',
  true
)
on conflict (slug) do nothing;

insert into posts (slug, title, excerpt, content, author, published) values
(
  'electronic-apostilles-2026',
  'The State Department Now Issues Electronic Apostilles — Here''s What That Means',
  'As of mid-2026, U.S. federal apostilles can be issued digitally, with a verifiable electronic seal. It runs alongside the paper process, not instead of it — here''s when each one applies.',
  'A quietly significant change landed this year: as of mid-2026, the U.S. Department of State began issuing **electronic apostilles (e-Apostilles)** — a digital version of the traditional paper certificate, carrying a secure digital signature and an electronic seal that the receiving country can verify online.

**What hasn''t changed:** this runs alongside the existing paper apostille process, not in place of it. Most state-level apostilles (the ones issued by a Secretary of State''s office for documents like birth certificates or diplomas) are still paper-only for now — e-Apostilles apply specifically to federal-level documents processed through the State Department.

**What to check before relying on one:** not every destination country or receiving authority accepts the electronic version yet. If you''re submitting a document for a visa application, a university, or a government office abroad, it''s worth confirming with them directly whether they''ll accept an e-Apostille before treating it as a substitute for the paper original.

**Why this matters for planning:** the U.S. Department of State''s Office of Authentications has historically had faster turnaround for straightforward cases once a document is correctly prepared. As e-Apostilles roll out more broadly, that speed advantage may extend further — but only for the federal documents this currently covers.

If you''re not sure whether your document qualifies for the electronic process or needs the traditional paper apostille, that''s exactly the kind of thing we sort out when you submit it with us.

*Source: VisaMet, 2026 Apostille & Document Legalization Guide*',
  'True Docs Pro Team',
  true
),
(
  'remote-online-notarization-2026',
  'Remote Online Notarization Is Now Legal Almost Everywhere — Is It Right for Your Document?',
  'Nearly every state now permits notarizing a document over video call instead of in person. Convenient, but not universally accepted — here''s what to know before you rely on it.',
  'Remote online notarization (RON) — getting a document notarized over a live video call instead of in person — has gone from a pandemic-era workaround to standard practice almost everywhere.

**Where things stand in 2026:** depending on the source, somewhere between 47 and 49 states plus Washington, D.C. now permit some form of RON, with California phasing in its own program through 2030 as the last major holdout. In practice, that means the overwhelming majority of the country now allows it in at least some circumstances.

**How it actually works:** you appear before a commissioned online notary via real-time audio-video, verify your identity (often through knowledge-based questions, ID document analysis, or biometric verification), and the notary completes the notarization digitally — with the entire session recorded and retained as required by law.

**The catch:** "legal in your state" doesn''t automatically mean "accepted for your specific document or by the receiving party." Real estate closings, certain court filings, and documents headed to a receiving party unfamiliar with RON can still run into friction — some banks, courts, or foreign authorities simply aren''t set up to accept it yet, regardless of what your state allows.

**Worth watching:** a federal bill, the SECURE Notarization Act, is currently working its way through Congress. If passed, it would set national minimum standards and require every state to recognize RON notarizations performed anywhere else — effectively closing the remaining gaps in one move.

**Our take:** RON is genuinely convenient for straightforward documents, but if yours is headed to an embassy, a foreign government office, or anywhere with strict authentication chains, an in-person notarization is still the safer starting point. If you''re not sure which applies to you, ask us before you book anything.

*Sources: NotaryLive, Finest Closing Services*',
  'True Docs Pro Team',
  true
)
on conflict (slug) do nothing;

insert into posts (slug, title, excerpt, content, author, published) values
(
  'uscis-fee-increases-2026',
  'USCIS Fees Went Up Again in 2026 — Here''s What Changed',
  'Between inflation adjustments, a new mandatory asylum fee, and premium processing hikes, 2026 has brought the most immigration fee changes in years. Here''s a plain-English summary.',
  'If you''ve filed anything with USCIS recently, you''ve probably noticed the fees keep moving. 2026 has been an unusually active year for immigration costs, driven by a few separate changes stacking on top of each other.

**Inflation adjustments, effective January 1, 2026.** Following the "One Big Beautiful Bill" (H.R. 1) signed in mid-2025, USCIS now adjusts certain fees for inflation every fiscal year. Based on the roughly 2.7% inflation increase between July 2024 and July 2025, a number of fees went up by $5 to $20 starting this January.

**A new mandatory Annual Asylum Fee, enforced starting May 29, 2026.** This one carries real consequences: the $100 fee cannot be waived, and if it goes unpaid within 30 days of notice, USCIS can begin removal proceedings for anyone without another lawful status, or deny or revoke work authorization.

**Premium processing fees rose again on March 1, 2026.** Employer-sponsored petitions like H-1B, L-1, and O-1 (Form I-129) now cost $2,965 for premium processing, matching the new rate for I-140 immigrant petitions.

**A proposed end to N-400 fee waivers.** As of this writing, DHS has proposed eliminating the reduced-fee option and fee waivers entirely for naturalization (Form N-400) and certificate of citizenship (Form N-336) applications. Public comments were open through late August 2026 — worth watching if this affects your filing plans.

**Why this matters for document legalization specifically:** if you''re assembling a filing that includes notarized or apostilled documents, a fee miscalculation anywhere in the packet can delay or reject the whole thing. Always confirm current USCIS fees directly on uscis.gov before submitting, separate from what we charge for authentication services.

*Sources: USCIS.gov, Federal Register, Tahirih Justice Center, Ogletree Deakins*',
  'True Docs Pro Team',
  true
),
(
  'notary-law-changes-2026',
  'Several States Overhauled Their Notary Laws in 2026 — Does Yours Affect You?',
  'Texas now requires notary education and testing. Pennsylvania raised bond requirements. A handful of other states changed journal and remote notarization rules. Here''s a quick roundup.',
  'Notary law is usually quiet, state-by-state, slow-moving territory — but 2026 brought a real wave of updates worth knowing about, especially if you''re a notary yourself or relying on one regularly.

**Texas (Senate Bill 693):** Starting with applications submitted on or after January 1, 2026, new and renewing Texas notaries must complete a Secretary of State-run education course (capped at two hours) and pass a test with at least 70% correct. Notaries commissioned before September 1, 2025 are exempt from the retroactive requirement. The bill also tightened in-person signing requirements and increased penalties for improper notarizations.

**Pennsylvania:** Comprehensive new regulations took effect March 28, 2026, implementing the Revised Uniform Law on Notarial Acts (RULONA). The headline change: the required notary bond jumped from $10,000 to $25,000 for anyone newly appointed or reappointed after that date. Notaries with a commission already in force can keep their current bond and seal until it expires.

**A broader pattern across other states:** Utah added a mandatory notary journal requirement (SB 139). South Dakota eliminated its bond requirement and removed fee caps (HB 1133, HB 1192). Tennessee introduced a new online notary course and exam requirement. Virginia''s HB 163/SB 316 took effect July 1, 2026 with its own set of changes.

**What this means practically:** if you''re a commissioned notary, or considering becoming one, check your state''s Secretary of State site for anything enacted in the 2025–2026 legislative cycle — the rules you learned when you first got commissioned may no longer be current. If you''re a client, this mostly stays invisible to you; we track these changes so you don''t have to.

*Sources: Pennsylvania Department of State, Texas Legislature (SB 693), American Society of Notaries, NotaryAct*',
  'True Docs Pro Team',
  true
),
(
  'passport-processing-times-2026',
  'Passport Wait Times in 2026: What''s Actually Realistic Right Now',
  'Routine passport processing is running 4–6 weeks, expedited 2–3 weeks — and that''s before mailing time. Here''s how to plan around it, especially if your document also needs an apostille or embassy legalization.',
  'If your document legalization plans depend on having a current passport, timing matters more than people expect.

**Current published targets, as of mid-2026:** the State Department lists routine passport processing at 4 to 6 weeks and expedited at 2 to 3 weeks. But that clock only starts once your application physically arrives — mailing typically adds 1 to 2 weeks each way, meaning routine applications realistically take 8 to 10 weeks door to door, and even expedited ones can stretch to 6 to 7 weeks once you include shipping.

**2025 set a record.** The U.S. issued 27.3 million passports last year, and demand hasn''t slowed down — spring and summer remain the highest-volume months, with processing consistently running toward the longer end of the published range during that window.

**One genuine improvement:** online passport renewal, through opr.travel.state.gov, expanded to more eligible adults nationwide in 2026 after years of limited testing. If you qualify, it can meaningfully cut the process down — worth checking before assuming you need to mail anything in.

**The most common self-inflicted delay:** a photo that doesn''t meet requirements, an expired supporting document, or a fee paid incorrectly. Any of these can send your entire application back to the start, adding weeks you didn''t plan for.

**Why this matters here specifically:** if your document needs both a new passport *and* an apostille or embassy legalization — say, for an adoption, a visa, or an overseas property purchase — plan the passport step first and build in the full realistic timeline, not just the "processing time" headline number. We''re happy to help you sequence the steps so nothing sits waiting on something else.

*Sources: U.S. Department of State (travel.state.gov), RushMyPassport, eGovRush*',
  'True Docs Pro Team',
  true
),
(
  'international-adoption-2026-changes',
  'International Adoption in 2026: South Korea Joins the Hague Convention, Haiti Pauses Visas',
  'Two significant changes this year for anyone pursuing an international adoption — one expands protections, the other freezes a pathway entirely.',
  'International adoption has seen more policy movement in the past year than in most of the last decade. Two changes stand out for anyone currently in process or considering it.

**South Korea joined the Hague Adoption Convention on October 1, 2025.** This means intercountry adoptions from South Korea now follow the same internationally recognized safeguards — standardized consent procedures, accreditation requirements, and oversight — as the more than 100 other Hague Adoption Convention countries. In a related but separate move, South Korea also announced in December 2025 that it intends to phase out foreign adoptions entirely over the next several years, aiming for zero by 2029. For families with cases already underway, the near-term process gets more standardized even as the long-term pathway narrows.

**Haiti''s adoption visas stopped being issued on January 1, 2026.** A presidential proclamation halted issuance of the IR-3, IR-4, IH-3, and IH-4 visa categories used for Haitian adoptions, despite more than 50 adoptions having been completed there in fiscal year 2024. If you have a Haiti case in progress, this is worth discussing directly with your adoption attorney or agency, since the guidance here can shift.

**The bigger picture:** total U.S. intercountry adoptions have fallen from roughly 23,000 in 2004 to just 1,172 in fiscal year 2024 — a structural decline driven by tightening international standards and country-by-country policy shifts, not by reduced need. Countries that are Hague Convention members generally offer more predictable timelines and documentation requirements than non-Hague countries, though even Hague cases can run well over a thousand days depending on the country.

**What this means for your paperwork:** adoption cases typically require a stack of notarized and apostilled or embassy-legalized documents — home studies, background checks, financial records — and the exact requirements depend heavily on whether the origin country is a Hague member. If you''re early in an international adoption, confirming your destination country''s current Hague status is one of the first things worth checking, since it changes which documents need what kind of authentication.

*Sources: IMUNA/UNICEF 2026 Update Brief, Marble Law, U.S. Department of State (travel.state.gov)*',
  'True Docs Pro Team',
  true
)
on conflict (slug) do nothing;

-- ============================================================
-- COURIER PORTAL
-- Couriers are people (your own staff or contractors) who carry
-- documents between clients, SOS offices, embassies, and back.
-- They are NOT staff: they never touch the orders table directly.
-- All courier access goes through the narrow functions below, which
-- expose only what a courier needs (no payment info, no uploaded files).
-- ============================================================
alter table profiles add column if not exists is_courier boolean not null default false;

create or replace function is_courier()
returns boolean as $$
  select coalesce(
    (select p.is_courier from public.profiles p where p.id = auth.uid()),
    false
  );
$$ language sql security definer stable;

-- Stand-alone courier requests (from the public Courier page)
create table if not exists courier_requests (
  id uuid primary key default gen_random_uuid(),
  tracking_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  contact_name text not null,
  contact_email text not null,
  contact_phone text,
  item_description text not null,
  pickup_address text not null,
  pickup_lat double precision,
  pickup_lng double precision,
  dropoff_address text not null,
  dropoff_lat double precision,
  dropoff_lng double precision,
  dropoff_contact_name text,
  dropoff_contact_phone text,
  notes text,
  rush boolean not null default false,
  distance_miles numeric not null default 0,
  quote_cents integer not null default 0,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'assigned', 'en_route', 'picked_up', 'completed', 'cancelled')),
  stripe_checkout_session_id text,
  paid_at timestamptz,
  confirmation_sent boolean not null default false,
  notify_email boolean not null default true,
  notify_sms boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Scheduling, payment reference and cancellation/refund tracking
alter table courier_requests add column if not exists pickup_date date;
alter table courier_requests add column if not exists pickup_window text;
alter table courier_requests add column if not exists stripe_payment_intent_id text;
alter table courier_requests add column if not exists cancelled_at timestamptz;
alter table courier_requests add column if not exists cancel_reason text;
alter table courier_requests add column if not exists refunded_at timestamptz;
create index if not exists courier_requests_pickup_date_idx on courier_requests (pickup_date);

alter table courier_requests enable row level security;

-- Only admins read/manage requests directly. Customers use their private
-- tracking link, which goes through the courier-track function.
drop policy if exists "Admins can view courier requests" on courier_requests;
create policy "Admins can view courier requests"
  on courier_requests for select
  using (is_admin());

drop policy if exists "Admins can update courier requests" on courier_requests;
create policy "Admins can update courier requests"
  on courier_requests for update
  using (is_admin());

-- Shared rate card (one row). Couriers and admins edit it through the
-- functions below; the quote function reads it with the service role.
create table if not exists courier_rates (
  id integer primary key default 1 check (id = 1),
  base_fee_cents integer not null default 1200,
  per_mile_cents integer not null default 175,
  rush_fee_cents integer not null default 1500,
  min_fee_cents integer not null default 3000,
  max_miles numeric not null default 40,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into courier_rates (id) values (1) on conflict (id) do nothing;
alter table courier_rates enable row level security;

create or replace function courier_get_rates()
returns table (base_fee_cents integer, per_mile_cents integer, rush_fee_cents integer, min_fee_cents integer, max_miles numeric) as $$
begin
  if not (is_courier() or is_admin()) then
    raise exception 'Not allowed';
  end if;
  return query
    select r.base_fee_cents, r.per_mile_cents, r.rush_fee_cents, r.min_fee_cents, r.max_miles
    from public.courier_rates r where r.id = 1;
end;
$$ language plpgsql security definer;

grant execute on function courier_get_rates() to authenticated;

create or replace function courier_update_rates(
  p_base integer, p_per_mile integer, p_rush integer, p_min integer, p_max_miles numeric
) returns void as $$
begin
  if not (is_courier() or is_admin()) then
    raise exception 'Not allowed';
  end if;
  if p_base < 0 or p_base > 100000 or p_per_mile < 0 or p_per_mile > 10000
     or p_rush < 0 or p_rush > 100000 or p_min < 0 or p_min > 100000
     or p_max_miles < 1 or p_max_miles > 200 then
    raise exception 'Rates out of range';
  end if;
  update public.courier_rates
  set base_fee_cents = p_base, per_mile_cents = p_per_mile, rush_fee_cents = p_rush,
      min_fee_cents = p_min, max_miles = p_max_miles, updated_by = auth.uid(), updated_at = now()
  where id = 1;
end;
$$ language plpgsql security definer;

grant execute on function courier_update_rates(integer, integer, integer, integer, numeric) to authenticated;

create table if not exists courier_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  courier_id uuid not null references profiles(id) on delete restrict,
  job_type text not null check (job_type in ('pickup', 'dropoff_sos', 'dropoff_state_dept', 'dropoff_embassy', 'delivery', 'return')),
  location_name text,
  address text,
  contact_name text,
  contact_phone text,
  instructions text,
  scheduled_for timestamptz,
  status text not null default 'assigned' check (status in ('assigned', 'en_route', 'picked_up', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists courier_jobs_courier_idx on courier_jobs (courier_id, status);
create index if not exists courier_jobs_order_idx on courier_jobs (order_id);

-- Chain-of-custody log: append-only. Nobody can edit or delete entries.
create table if not exists custody_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references courier_jobs(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  event text not null,
  note text,
  recipient_name text,
  photo_path text,
  signature_path text,
  created_at timestamptz not null default now()
);

create index if not exists custody_events_order_idx on custody_events (order_id, created_at);

-- Courier jobs can belong to a courier REQUEST instead of a document order
alter table courier_jobs alter column order_id drop not null;
alter table courier_jobs add column if not exists request_id uuid references courier_requests(id) on delete cascade;
alter table courier_jobs add column if not exists dropoff_address text;
alter table courier_jobs add column if not exists dropoff_contact_name text;
alter table courier_jobs add column if not exists dropoff_contact_phone text;
alter table courier_jobs drop constraint if exists courier_jobs_job_type_check;
alter table courier_jobs add constraint courier_jobs_job_type_check
  check (job_type in ('pickup', 'dropoff_sos', 'dropoff_state_dept', 'dropoff_embassy', 'delivery', 'return', 'courier_run'));
alter table courier_jobs drop constraint if exists courier_jobs_target_check;
alter table courier_jobs add constraint courier_jobs_target_check
  check (order_id is not null or request_id is not null);
create index if not exists courier_jobs_request_idx on courier_jobs (request_id);

alter table custody_events alter column order_id drop not null;
alter table custody_events add column if not exists request_id uuid references courier_requests(id) on delete cascade;
create index if not exists custody_events_request_idx on custody_events (request_id, created_at);

alter table courier_jobs enable row level security;
alter table custody_events enable row level security;

-- Staff/admin manage jobs on orders they can manage. Couriers have no
-- direct table access (they use the functions below).
drop policy if exists "Staff can view courier jobs" on courier_jobs;
create policy "Staff can view courier jobs"
  on courier_jobs for select
  using (
    is_admin()
    or (is_staff() and exists (select 1 from orders o where o.id = courier_jobs.order_id and o.assigned_to = auth.uid()))
  );

drop policy if exists "Staff can create courier jobs" on courier_jobs;
create policy "Staff can create courier jobs"
  on courier_jobs for insert
  with check (
    is_admin()
    or (is_staff() and exists (select 1 from orders o where o.id = courier_jobs.order_id and o.assigned_to = auth.uid()))
  );

drop policy if exists "Staff can update courier jobs" on courier_jobs;
create policy "Staff can update courier jobs"
  on courier_jobs for update
  using (
    is_admin()
    or (is_staff() and exists (select 1 from orders o where o.id = courier_jobs.order_id and o.assigned_to = auth.uid()))
  );

drop policy if exists "Admins can delete courier jobs" on courier_jobs;
create policy "Admins can delete courier jobs"
  on courier_jobs for delete
  using (is_admin());

drop policy if exists "Staff can view custody events" on custody_events;
create policy "Staff can view custody events"
  on custody_events for select
  using (
    is_admin()
    or (is_staff() and exists (select 1 from orders o where o.id = custody_events.order_id and o.assigned_to = auth.uid()))
  );

-- Lets staff pick a courier when creating a job (staff can't otherwise
-- read non-staff profiles).
create or replace function list_couriers()
returns table (id uuid, email text, full_name text, phone text) as $$
begin
  if not (is_staff() or is_admin()) then
    raise exception 'Not allowed';
  end if;
  return query
    select p.id, p.email, p.full_name, p.phone
    from public.profiles p
    where p.is_courier = true
    order by p.full_name nulls last, p.email;
end;
$$ language plpgsql security definer;

grant execute on function list_couriers() to authenticated;

-- A courier's own jobs, with just the details they need. Works for both
-- document-order jobs and stand-alone courier requests.
drop function if exists courier_my_jobs();
create or replace function courier_my_jobs()
returns table (
  id uuid, order_id uuid, request_id uuid, job_type text, status text,
  location_name text, address text, contact_name text, contact_phone text,
  dropoff_address text, dropoff_contact_name text, dropoff_contact_phone text,
  instructions text, scheduled_for timestamptz, completed_at timestamptz, created_at timestamptz,
  document_name text, service text, destination_country text, order_notes text,
  client_name text, client_phone text, rush boolean,
  pickup_date date, pickup_window text
) as $$
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  return query
    select j.id, j.order_id, j.request_id, j.job_type, j.status,
           j.location_name, j.address, j.contact_name, j.contact_phone,
           j.dropoff_address, j.dropoff_contact_name, j.dropoff_contact_phone,
           j.instructions, j.scheduled_for, j.completed_at, j.created_at,
           coalesce(o.document_name, r.item_description),
           case when r.id is not null then 'courier' else o.service end,
           o.destination_country,
           coalesce(o.notes, r.notes),
           coalesce(o.contact_name, pr.full_name, r.contact_name),
           coalesce(o.contact_phone, pr.phone, r.contact_phone),
           coalesce(r.rush, false),
           r.pickup_date, r.pickup_window
    from public.courier_jobs j
    left join public.orders o on o.id = j.order_id
    left join public.profiles pr on pr.id = o.user_id
    left join public.courier_requests r on r.id = j.request_id
    where j.courier_id = auth.uid()
      and j.status <> 'cancelled'
    order by (j.status = 'completed'), r.pickup_date nulls last, j.scheduled_for nulls last, j.created_at desc;
end;
$$ language plpgsql security definer;

grant execute on function courier_my_jobs() to authenticated;

-- The custody history of one of the courier's own jobs.
create or replace function courier_job_events(p_job uuid)
returns table (id uuid, event text, note text, recipient_name text, photo_path text, signature_path text, created_at timestamptz) as $$
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  if not exists (select 1 from public.courier_jobs j where j.id = p_job and j.courier_id = auth.uid()) then
    raise exception 'Job not found';
  end if;
  return query
    select e.id, e.event, e.note, e.recipient_name, e.photo_path, e.signature_path, e.created_at
    from public.custody_events e
    where e.job_id = p_job
    order by e.created_at;
end;
$$ language plpgsql security definer;

grant execute on function courier_job_events(uuid) to authenticated;

-- One tap: advance a job (or just add a note), log it, and nudge the
-- client's order timeline. Completing a job requires proof.
create or replace function courier_update_job(
  p_job uuid,
  p_status text default null,
  p_note text default null,
  p_recipient text default null,
  p_photo_path text default null,
  p_signature_path text default null
) returns void as $$
declare
  j public.courier_jobs%rowtype;
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;

  select * into j from public.courier_jobs
  where id = p_job and courier_id = auth.uid()
  for update;

  if not found then
    raise exception 'Job not found';
  end if;
  if j.status in ('completed', 'cancelled') then
    raise exception 'This job is already closed';
  end if;

  -- Proof files must live in this courier's own folder
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid proof path';
  end if;
  if p_signature_path is not null and split_part(p_signature_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid proof path';
  end if;

  if p_status is null then
    if coalesce(trim(p_note), '') = '' and p_photo_path is null then
      raise exception 'Nothing to log';
    end if;
    insert into public.custody_events (job_id, order_id, request_id, actor_id, event, note, photo_path)
    values (j.id, j.order_id, j.request_id, auth.uid(), 'note', p_note, p_photo_path);
    return;
  end if;

  if not (
    (j.status = 'assigned' and p_status = 'en_route')
    or (j.status = 'en_route' and p_status = 'picked_up')
    or (j.status = 'picked_up' and p_status = 'completed')
  ) then
    raise exception 'That step is not available right now';
  end if;

  if p_status = 'completed' and p_photo_path is null and p_signature_path is null then
    raise exception 'A photo or signature is required to complete a job';
  end if;

  update public.courier_jobs
  set status = p_status,
      completed_at = case when p_status = 'completed' then now() else completed_at end,
      updated_at = now()
  where id = j.id;

  insert into public.custody_events (job_id, order_id, request_id, actor_id, event, note, recipient_name, photo_path, signature_path)
  values (j.id, j.order_id, j.request_id, auth.uid(), p_status, p_note, p_recipient, p_photo_path, p_signature_path);

  -- Stand-alone courier requests mirror the job status
  if j.request_id is not null then
    update public.courier_requests set status = p_status, updated_at = now() where id = j.request_id;
  end if;

  -- Keep the client's order timeline moving
  if j.job_type = 'pickup' and p_status = 'picked_up' then
    update public.orders set status = 'in_process' where id = j.order_id and status = 'received';
  elsif j.job_type in ('delivery', 'return') and p_status = 'completed' then
    update public.orders set status = 'shipped' where id = j.order_id and status <> 'shipped';
  end if;
end;
$$ language plpgsql security definer;

grant execute on function courier_update_job(uuid, text, text, text, text, text) to authenticated;

-- Proof photos and signatures
insert into storage.buckets (id, name, public)
values ('courier-proof', 'courier-proof', false)
on conflict (id) do nothing;

drop policy if exists "Couriers can upload proof" on storage.objects;
create policy "Couriers can upload proof"
  on storage.objects for insert
  with check (
    bucket_id = 'courier-proof'
    and is_courier()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Couriers can read own proof" on storage.objects;
create policy "Couriers can read own proof"
  on storage.objects for select
  using (
    bucket_id = 'courier-proof'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Staff can read proof for their orders" on storage.objects;
create policy "Staff can read proof for their orders"
  on storage.objects for select
  using (
    bucket_id = 'courier-proof'
    and (
      is_admin()
      or (
        is_staff()
        and exists (
          select 1 from custody_events e
          join orders o on o.id = e.order_id
          where (e.photo_path = storage.objects.name or e.signature_path = storage.objects.name)
            and o.assigned_to = auth.uid()
        )
      )
    )
  );

-- ============================================================
-- Upload hardening: size and type limits on private file buckets
update storage.buckets
set file_size_limit = 26214400,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
where id = 'client-documents';

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
where id = 'courier-proof';

-- ============================================================
-- Done. One more manual step: make yourself an ADMIN so you can
-- access the /staff dashboard with full visibility, and manage
-- other staff from /staff/team.
--
-- 1. Sign up for a normal account on the live website first
--    (if you haven't already), using the email you want to log
--    in with as admin.
-- 2. Then run this, replacing the email with yours:
--
--    update profiles set is_staff = true, is_admin = true
--    where email = 'you@truedocpros.com';
--
-- After that, log in on the website and visit /staff.
--
-- From then on, promote or demote other staff/admins from
-- /staff/team instead of running SQL manually — that page is
-- admin-only. Regular staff (is_staff = true, is_admin = false)
-- only ever see orders assigned to them; admins see everything.
-- ============================================================


-- =====================================================================
-- Online notary (RON): notary role, settings, availability, requests, payouts
-- Customers book and pay on the site; the notary then runs the session in
-- their own remote-notarization platform (e.g. Proof) via an EasyLink.
-- All public access goes through edge functions (service role); the
-- notary and admins use the RPCs/policies below.
-- =====================================================================
alter table profiles add column if not exists is_notary boolean not null default false;

create or replace function is_notary()
returns boolean as $$
  select coalesce(
    (select p.is_notary from public.profiles p where p.id = auth.uid()),
    false
  );
$$ language sql security definer stable;

create table if not exists ron_settings (
  id integer primary key default 1 check (id = 1),
  notary_fee_cents integer not null default 3000 check (notary_fee_cents >= 0),
  service_fee_cents integer not null default 0 check (service_fee_cents >= 0),
  max_notary_fee_cents integer not null default 3000,
  min_notice_minutes integer not null default 120 check (min_notice_minutes >= 0),
  max_days_ahead integer not null default 14 check (max_days_ahead between 1 and 60),
  slot_minutes integer not null default 30 check (slot_minutes in (15, 20, 30, 45, 60)),
  accepting_bookings boolean not null default false,
  easylink_href text not null default 'https://proof.com',
  easylink_api_key text,
  easylink_host text not null default 'proof.com',
  updated_at timestamptz not null default now()
);
insert into ron_settings (id) values (1) on conflict (id) do nothing;
alter table ron_settings enable row level security;
drop policy if exists "Admins manage RON settings" on ron_settings;
create policy "Admins manage RON settings" on ron_settings for all using (is_admin()) with check (is_admin());

create table if not exists ron_profile (
  id integer primary key default 1 check (id = 1),
  notary_user_id uuid references profiles(id) on delete set null,
  display_name text,
  bio text,
  commission_number text,
  commission_expires date,
  remote_registered boolean not null default false,
  platform text not null default 'Proof',
  updated_at timestamptz not null default now()
);
insert into ron_profile (id) values (1) on conflict (id) do nothing;
alter table ron_profile enable row level security;
drop policy if exists "Admins manage RON profile" on ron_profile;
create policy "Admins manage RON profile" on ron_profile for all using (is_admin()) with check (is_admin());

create table if not exists ron_availability (
  id uuid primary key default gen_random_uuid(),
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
alter table ron_availability enable row level security;
drop policy if exists "Notary manages availability" on ron_availability;
create policy "Notary manages availability" on ron_availability for all
  using (is_notary() or is_admin()) with check (is_notary() or is_admin());

create table if not exists ron_blackouts (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  note text,
  created_at timestamptz not null default now()
);
alter table ron_blackouts enable row level security;
drop policy if exists "Notary manages blackouts" on ron_blackouts;
create policy "Notary manages blackouts" on ron_blackouts for all
  using (is_notary() or is_admin()) with check (is_notary() or is_admin());

create table if not exists ron_requests (
  id uuid primary key default gen_random_uuid(),
  tracking_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  contact_name text not null,
  contact_email text not null,
  contact_phone text,
  document_description text not null,
  signer_count integer not null default 1 check (signer_count between 1 and 10),
  notes text,
  slot_start timestamptz not null,
  slot_minutes integer not null default 30,
  notary_fee_cents integer not null default 0,
  service_fee_cents integer not null default 0,
  amount_cents integer not null default 0,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'booked', 'completed', 'no_show', 'cancelled', 'expired')),
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  paid_at timestamptz,
  confirmation_sent boolean not null default false,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  refunded_at timestamptz,
  notary_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live booking per time slot (pending holds are released by the functions after 35 minutes)
create unique index if not exists ron_requests_slot_unique
  on ron_requests (slot_start) where status in ('pending_payment', 'booked');
create index if not exists ron_requests_slot_idx on ron_requests (slot_start);
alter table ron_requests enable row level security;
drop policy if exists "Notary and admins read RON requests" on ron_requests;
create policy "Notary and admins read RON requests" on ron_requests for select
  using (is_notary() or is_admin());

create table if not exists ron_payouts (
  id uuid primary key default gen_random_uuid(),
  amount_cents integer not null check (amount_cents > 0),
  paid_on date not null default current_date,
  note text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table ron_payouts enable row level security;
drop policy if exists "Notary and admins read payouts" on ron_payouts;
create policy "Notary and admins read payouts" on ron_payouts for select
  using (is_notary() or is_admin());
drop policy if exists "Admins record payouts" on ron_payouts;
create policy "Admins record payouts" on ron_payouts for insert with check (is_admin());
drop policy if exists "Admins delete payouts" on ron_payouts;
create policy "Admins delete payouts" on ron_payouts for delete using (is_admin());

-- Open booking slots (Eastern time). Called by the edge functions only.
create or replace function ron_open_slots()
returns table (slot_start timestamptz) as $$
declare
  s public.ron_settings%rowtype;
begin
  select * into s from public.ron_settings where id = 1;
  return query
    with days as (
      select d::date as day
      from generate_series(
        (now() at time zone 'America/New_York')::date,
        (now() at time zone 'America/New_York')::date + s.max_days_ahead,
        interval '1 day'
      ) d
    ),
    windows as (
      select days.day, a.start_time, a.end_time
      from days
      join public.ron_availability a on a.day_of_week = extract(dow from days.day)::int
      where not exists (select 1 from public.ron_blackouts b where b.day = days.day)
    ),
    slots as (
      select ((w.day + w.start_time) + (n * s.slot_minutes) * interval '1 minute') at time zone 'America/New_York' as st
      from windows w,
      lateral generate_series(
        0,
        greatest((extract(epoch from (w.end_time - w.start_time)) / 60)::int / s.slot_minutes - 1, -1)
      ) n
    )
    select slots.st
    from slots
    where slots.st >= now() + (s.min_notice_minutes * interval '1 minute')
      and not exists (
        select 1 from public.ron_requests r
        where r.slot_start = slots.st
          and (r.status = 'booked'
               or (r.status = 'pending_payment' and r.created_at > now() - interval '35 minutes'))
      )
    order by slots.st;
end;
$$ language plpgsql security definer;
revoke execute on function ron_open_slots() from public, anon, authenticated;
grant execute on function ron_open_slots() to service_role;

-- Settings: the notary/admin read everything (incl. the EasyLink key) and may edit
-- fees and the link; the fee cap itself can only be changed by an admin.
create or replace function ron_get_settings()
returns public.ron_settings as $$
declare s public.ron_settings%rowtype;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select * into s from public.ron_settings where id = 1;
  return s;
end;
$$ language plpgsql security definer;
grant execute on function ron_get_settings() to authenticated;

create or replace function ron_save_settings(
  p_notary_fee_cents integer, p_service_fee_cents integer, p_min_notice_minutes integer,
  p_max_days_ahead integer, p_slot_minutes integer, p_accepting boolean,
  p_href text, p_api_key text, p_host text
) returns void as $$
declare cap integer;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select max_notary_fee_cents into cap from public.ron_settings where id = 1;
  if p_notary_fee_cents > cap then
    raise exception 'The notary fee cannot exceed the cap of % cents. An admin can change the cap.', cap;
  end if;
  if p_accepting and (coalesce(trim(p_api_key), '') = '' or coalesce(trim(p_href), '') = '') then
    raise exception 'Add the EasyLink details before opening bookings.';
  end if;
  update public.ron_settings set
    notary_fee_cents = p_notary_fee_cents,
    service_fee_cents = p_service_fee_cents,
    min_notice_minutes = p_min_notice_minutes,
    max_days_ahead = p_max_days_ahead,
    slot_minutes = p_slot_minutes,
    accepting_bookings = p_accepting,
    easylink_href = coalesce(nullif(trim(p_href), ''), 'https://proof.com'),
    easylink_api_key = nullif(trim(p_api_key), ''),
    easylink_host = coalesce(nullif(trim(p_host), ''), 'proof.com'),
    updated_at = now()
  where id = 1;
end;
$$ language plpgsql security definer;
grant execute on function ron_save_settings(integer, integer, integer, integer, integer, boolean, text, text, text) to authenticated;

create or replace function ron_get_profile()
returns public.ron_profile as $$
declare p public.ron_profile%rowtype;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select * into p from public.ron_profile where id = 1;
  return p;
end;
$$ language plpgsql security definer;
grant execute on function ron_get_profile() to authenticated;

create or replace function ron_save_profile(
  p_display_name text, p_bio text, p_commission_number text,
  p_commission_expires date, p_remote_registered boolean, p_platform text
) returns void as $$
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  update public.ron_profile set
    notary_user_id = case when is_notary() then auth.uid() else notary_user_id end,
    display_name = nullif(trim(p_display_name), ''),
    bio = nullif(trim(p_bio), ''),
    commission_number = nullif(trim(p_commission_number), ''),
    commission_expires = p_commission_expires,
    remote_registered = coalesce(p_remote_registered, false),
    platform = coalesce(nullif(trim(p_platform), ''), 'Proof'),
    updated_at = now()
  where id = 1;
end;
$$ language plpgsql security definer;
grant execute on function ron_save_profile(text, text, text, date, boolean, text) to authenticated;

-- Notary/admin: mark a booked session completed or a no-show, and save notes.
create or replace function ron_update_request(p_id uuid, p_status text default null, p_notes text default null)
returns void as $$
declare r public.ron_requests%rowtype;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select * into r from public.ron_requests where id = p_id for update;
  if not found then raise exception 'Request not found'; end if;
  if p_status is not null then
    if p_status not in ('completed', 'no_show', 'booked') then raise exception 'Invalid status'; end if;
    if r.status not in ('booked', 'completed', 'no_show') then raise exception 'This request is not an active booking'; end if;
    update public.ron_requests set
      status = p_status,
      completed_at = case when p_status = 'completed' then now() else null end,
      updated_at = now()
    where id = p_id;
  end if;
  if p_notes is not null then
    update public.ron_requests set notary_notes = nullif(trim(p_notes), ''), updated_at = now() where id = p_id;
  end if;
end;
$$ language plpgsql security definer;
grant execute on function ron_update_request(uuid, text, text) to authenticated;

-- Earnings summary (what the notary has earned vs. what you have paid out)
create or replace function ron_earnings()
returns table (completed_count bigint, notary_fees_cents bigint, service_fees_cents bigint, paid_out_cents bigint, balance_cents bigint) as $$
declare nf bigint; sf bigint; cnt bigint; po bigint;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select count(*), coalesce(sum(notary_fee_cents), 0), coalesce(sum(service_fee_cents), 0)
    into cnt, nf, sf from public.ron_requests where status = 'completed';
  select coalesce(sum(amount_cents), 0) into po from public.ron_payouts;
  return query select cnt, nf, sf, po, nf - po;
end;
$$ language plpgsql security definer;
grant execute on function ron_earnings() to authenticated;

-- ---------------------------------------------------------------------------
-- Courier job OFFERS: dispatch offers a job; the courier accepts or declines.
-- ---------------------------------------------------------------------------
alter table courier_jobs drop constraint if exists courier_jobs_status_check;
alter table courier_jobs add constraint courier_jobs_status_check
  check (status in ('offered', 'declined', 'assigned', 'en_route', 'picked_up', 'completed', 'cancelled'));
alter table courier_jobs add column if not exists responded_at timestamptz;
alter table courier_jobs add column if not exists decline_reason text;

drop function if exists courier_my_jobs();
create or replace function courier_my_jobs()
returns table (
  id uuid, order_id uuid, request_id uuid, job_type text, status text,
  location_name text, address text, contact_name text, contact_phone text,
  dropoff_address text, dropoff_contact_name text, dropoff_contact_phone text,
  instructions text, scheduled_for timestamptz, completed_at timestamptz, created_at timestamptz,
  document_name text, service text, destination_country text, order_notes text,
  client_name text, client_phone text, rush boolean,
  pickup_date date, pickup_window text
) as $$
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  return query
    select j.id, j.order_id, j.request_id, j.job_type, j.status,
           j.location_name, j.address, j.contact_name, j.contact_phone,
           j.dropoff_address, j.dropoff_contact_name, j.dropoff_contact_phone,
           j.instructions, j.scheduled_for, j.completed_at, j.created_at,
           coalesce(o.document_name, r.item_description),
           case when r.id is not null then 'courier' else o.service end,
           o.destination_country,
           coalesce(o.notes, r.notes),
           coalesce(o.contact_name, pr.full_name, r.contact_name),
           coalesce(o.contact_phone, pr.phone, r.contact_phone),
           coalesce(r.rush, false),
           r.pickup_date, r.pickup_window
    from public.courier_jobs j
    left join public.orders o on o.id = j.order_id
    left join public.profiles pr on pr.id = o.user_id
    left join public.courier_requests r on r.id = j.request_id
    where j.courier_id = auth.uid()
      and j.status not in ('cancelled', 'declined')
    order by (j.status = 'completed'), (j.status <> 'offered'), r.pickup_date nulls last, j.scheduled_for nulls last, j.created_at desc;
end;
$$ language plpgsql security definer;

grant execute on function courier_my_jobs() to authenticated;

create or replace function courier_respond_job(p_job uuid, p_accept boolean, p_reason text default null)
returns void as $$
declare
  j public.courier_jobs;
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  select * into j from public.courier_jobs where id = p_job and courier_id = auth.uid() for update;
  if not found then
    raise exception 'Job not found';
  end if;
  if j.status <> 'offered' then
    raise exception 'This offer is no longer open';
  end if;
  if p_accept then
    update public.courier_jobs set status = 'assigned', responded_at = now(), updated_at = now() where id = p_job;
    if j.request_id is not null then
      update public.courier_requests set status = 'assigned' where id = j.request_id and status = 'paid';
    end if;
  else
    update public.courier_jobs
      set status = 'declined', responded_at = now(), updated_at = now(),
          decline_reason = nullif(left(trim(coalesce(p_reason, '')), 300), '')
      where id = p_job;
  end if;
end;
$$ language plpgsql security definer;

grant execute on function courier_respond_job(uuid, boolean, text) to authenticated;

-- All bookable slots with a flag for ones already taken (for the booking calendar).
create or replace function ron_slot_grid()
returns table (slot_start timestamptz, taken boolean) as $$
declare
  s public.ron_settings%rowtype;
begin
  select * into s from public.ron_settings where id = 1;
  return query
    with days as (
      select d::date as day
      from generate_series(
        (now() at time zone 'America/New_York')::date,
        (now() at time zone 'America/New_York')::date + s.max_days_ahead,
        interval '1 day'
      ) d
    ),
    windows as (
      select days.day, a.start_time, a.end_time
      from days
      join public.ron_availability a on a.day_of_week = extract(dow from days.day)::int
      where not exists (select 1 from public.ron_blackouts b where b.day = days.day)
    ),
    slots as (
      select ((w.day + w.start_time) + (n * s.slot_minutes) * interval '1 minute') at time zone 'America/New_York' as st
      from windows w,
      lateral generate_series(
        0,
        greatest((extract(epoch from (w.end_time - w.start_time)) / 60)::int / s.slot_minutes - 1, -1)
      ) n
    )
    select slots.st,
           exists (
             select 1 from public.ron_requests r
             where r.slot_start = slots.st
               and (r.status = 'booked'
                    or (r.status = 'pending_payment' and r.created_at > now() - interval '35 minutes'))
           )
    from slots
    where slots.st >= now() + (s.min_notice_minutes * interval '1 minute')
    order by slots.st;
end;
$$ language plpgsql security definer;
revoke execute on function ron_slot_grid() from public, anon, authenticated;
grant execute on function ron_slot_grid() to service_role;

-- ===== Courier multi-stop routes (up to 5 extra stops between pickup and drop-off) =====
alter table courier_requests add column if not exists stops jsonb not null default '[]'::jsonb;
alter table courier_requests add column if not exists route_minutes integer;
alter table courier_jobs add column if not exists stops jsonb not null default '[]'::jsonb;

drop function if exists courier_my_jobs();
create or replace function courier_my_jobs()
returns table (
  id uuid, order_id uuid, request_id uuid, job_type text, status text,
  location_name text, address text, contact_name text, contact_phone text,
  dropoff_address text, dropoff_contact_name text, dropoff_contact_phone text,
  instructions text, scheduled_for timestamptz, completed_at timestamptz, created_at timestamptz,
  document_name text, service text, destination_country text, order_notes text,
  client_name text, client_phone text, rush boolean,
  pickup_date date, pickup_window text, stops jsonb
) as $$
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  return query
    select j.id, j.order_id, j.request_id, j.job_type, j.status,
           j.location_name, j.address, j.contact_name, j.contact_phone,
           j.dropoff_address, j.dropoff_contact_name, j.dropoff_contact_phone,
           j.instructions, j.scheduled_for, j.completed_at, j.created_at,
           coalesce(o.document_name, r.item_description),
           case when r.id is not null then 'courier' else o.service end,
           o.destination_country,
           coalesce(o.notes, r.notes),
           coalesce(o.contact_name, pr.full_name, r.contact_name),
           coalesce(o.contact_phone, pr.phone, r.contact_phone),
           coalesce(r.rush, false),
           r.pickup_date, r.pickup_window,
           j.stops
    from public.courier_jobs j
    left join public.orders o on o.id = j.order_id
    left join public.profiles pr on pr.id = o.user_id
    left join public.courier_requests r on r.id = j.request_id
    where j.courier_id = auth.uid()
      and j.status not in ('cancelled', 'declined')
    order by (j.status = 'completed'), (j.status <> 'offered'), r.pickup_date nulls last, j.scheduled_for nulls last, j.created_at desc;
end;
$$ language plpgsql security definer;
grant execute on function courier_my_jobs() to authenticated;

-- ===== Stripe Connect payouts: providers get paid directly, minus a flat per-job portal fee =====
alter table profiles add column if not exists stripe_account_id text;
alter table profiles add column if not exists stripe_payouts_enabled boolean not null default false;
alter table profiles add column if not exists stripe_details_submitted boolean not null default false;

create table if not exists platform_settings (
  id integer primary key default 1 check (id = 1),
  job_fee_cents integer not null default 500 check (job_fee_cents >= 0)
);
insert into platform_settings (id) values (1) on conflict do nothing;
alter table platform_settings enable row level security;
drop policy if exists "Signed-in users read platform settings" on platform_settings;
create policy "Signed-in users read platform settings" on platform_settings for select using (auth.uid() is not null);
drop policy if exists "Admins update platform settings" on platform_settings;
create policy "Admins update platform settings" on platform_settings for update using (is_admin()) with check (is_admin());

alter table courier_requests
  add column if not exists payout_status text check (payout_status in ('legacy','processing','awaiting_account','paid','failed')),
  add column if not exists payout_cents integer,
  add column if not exists platform_fee_cents integer,
  add column if not exists payout_transfer_id text,
  add column if not exists payout_user_id uuid references profiles(id) on delete set null,
  add column if not exists paid_out_at timestamptz,
  add column if not exists payout_error text;
alter table ron_requests
  add column if not exists notary_user_id uuid references profiles(id) on delete set null,
  add column if not exists payout_status text check (payout_status in ('legacy','processing','awaiting_account','paid','failed')),
  add column if not exists payout_cents integer,
  add column if not exists platform_fee_cents integer,
  add column if not exists payout_transfer_id text,
  add column if not exists paid_out_at timestamptz,
  add column if not exists payout_error text;

-- Jobs finished before this went live were settled by hand: never pay them out again.
update courier_requests r set payout_status = 'legacy'
  where payout_status is null and exists (select 1 from courier_jobs j where j.request_id = r.id and j.status = 'completed');
update ron_requests set payout_status = 'legacy' where payout_status is null and status = 'completed';

-- RON: remember which notary completed the session
create or replace function ron_update_request(p_id uuid, p_status text default null, p_notes text default null)
returns void as $$
declare r public.ron_requests%rowtype;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select * into r from public.ron_requests where id = p_id for update;
  if not found then raise exception 'Request not found'; end if;
  if p_status is not null then
    if p_status not in ('completed', 'no_show', 'booked') then raise exception 'Invalid status'; end if;
    if r.status not in ('booked', 'completed', 'no_show') then raise exception 'This request is not an active booking'; end if;
    update public.ron_requests set
      status = p_status,
      completed_at = case when p_status = 'completed' then now() else null end,
      notary_user_id = case
        when p_status = 'completed' then coalesce(case when is_notary() then auth.uid() end, (select notary_user_id from public.ron_profile where id = 1))
        else notary_user_id end,
      updated_at = now()
    where id = p_id;
  end if;
  if p_notes is not null then
    update public.ron_requests set notary_notes = nullif(trim(p_notes), ''), updated_at = now() where id = p_id;
  end if;
end;
$$ language plpgsql security definer;
grant execute on function ron_update_request(uuid, text, text) to authenticated;

-- Earnings: jobs already paid out through Stripe are settled, so they leave the manual balance
drop function if exists ron_earnings();
create or replace function ron_earnings()
returns table (completed_count bigint, notary_fees_cents bigint, service_fees_cents bigint, paid_out_cents bigint, balance_cents bigint, stripe_paid_cents bigint, platform_fees_cents bigint) as $$
declare nf bigint; sf bigint; cnt bigint; po bigint; sp bigint; pf bigint; open_nf bigint;
begin
  if not (is_notary() or is_admin()) then raise exception 'Not allowed'; end if;
  select count(*), coalesce(sum(notary_fee_cents), 0), coalesce(sum(service_fee_cents), 0),
         coalesce(sum(notary_fee_cents) filter (where payout_status is distinct from 'paid'), 0),
         coalesce(sum(payout_cents) filter (where payout_status = 'paid'), 0),
         coalesce(sum(platform_fee_cents) filter (where payout_status = 'paid'), 0)
    into cnt, nf, sf, open_nf, sp, pf from public.ron_requests where status = 'completed';
  select coalesce(sum(amount_cents), 0) into po from public.ron_payouts;
  return query select cnt, nf, sf, po, open_nf - po, sp, pf;
end;
$$ language plpgsql security definer;
grant execute on function ron_earnings() to authenticated;

-- Courier jobs: also return what the courier will earn and the payout status
drop function if exists courier_my_jobs();
create or replace function courier_my_jobs()
returns table (
  id uuid, order_id uuid, request_id uuid, job_type text, status text,
  location_name text, address text, contact_name text, contact_phone text,
  dropoff_address text, dropoff_contact_name text, dropoff_contact_phone text,
  instructions text, scheduled_for timestamptz, completed_at timestamptz, created_at timestamptz,
  document_name text, service text, destination_country text, order_notes text,
  client_name text, client_phone text, rush boolean,
  pickup_date date, pickup_window text, stops jsonb,
  earn_cents integer, payout_status text
) as $$
declare fee integer;
begin
  if not is_courier() then
    raise exception 'Not a courier';
  end if;
  select job_fee_cents into fee from public.platform_settings where id = 1;
  return query
    select j.id, j.order_id, j.request_id, j.job_type, j.status,
           j.location_name, j.address, j.contact_name, j.contact_phone,
           j.dropoff_address, j.dropoff_contact_name, j.dropoff_contact_phone,
           j.instructions, j.scheduled_for, j.completed_at, j.created_at,
           coalesce(o.document_name, r.item_description),
           case when r.id is not null then 'courier' else o.service end,
           o.destination_country,
           coalesce(o.notes, r.notes),
           coalesce(o.contact_name, pr.full_name, r.contact_name),
           coalesce(o.contact_phone, pr.phone, r.contact_phone),
           coalesce(r.rush, false),
           r.pickup_date, r.pickup_window,
           j.stops,
           case when r.id is not null then greatest(r.quote_cents - coalesce(fee, 500), 0) end,
           r.payout_status
    from public.courier_jobs j
    left join public.orders o on o.id = j.order_id
    left join public.profiles pr on pr.id = o.user_id
    left join public.courier_requests r on r.id = j.request_id
    where j.courier_id = auth.uid()
      and j.status not in ('cancelled', 'declined')
    order by (j.status = 'completed'), (j.status <> 'offered'), r.pickup_date nulls last, j.scheduled_for nulls last, j.created_at desc;
end;
$$ language plpgsql security definer;
grant execute on function courier_my_jobs() to authenticated;

-- ===== Direct payments (Stripe Standard accounts + application fee) =====
alter table platform_settings
  add column if not exists courier_assignment text not null default 'auto' check (courier_assignment in ('auto','fixed')),
  add column if not exists fixed_courier_id uuid references profiles(id) on delete set null,
  add column if not exists auto_offer boolean not null default false;
alter table courier_requests
  add column if not exists courier_id uuid references profiles(id) on delete set null,
  add column if not exists stripe_account_id text,
  add column if not exists application_fee_cents integer;
alter table ron_requests
  add column if not exists stripe_account_id text,
  add column if not exists application_fee_cents integer;
-- ron_earnings() and courier_my_jobs() were redefined to count direct (stripe_account_id) payments as settled
-- and to show earn_cents = quote - application fee; see the deployed definitions.

-- ============================================================
-- Online notary -> apostille / legalization handoff
-- ============================================================
alter table ron_requests
  add column if not exists legalization_service text check (legalization_service in ('apostille','embassy')),
  add column if not exists legalization_country text,
  add column if not exists legalization_doc_path text,
  add column if not exists legalization_offered_at timestamptz;

drop policy if exists "Notary can upload RON handoff documents" on storage.objects;
create policy "Notary can upload RON handoff documents"
  on storage.objects for insert
  with check (
    bucket_id = 'client-documents'
    and (storage.foldername(name))[1] = 'ron-handoff'
    and (public.is_notary() or public.is_admin())
  );

-- Mail-in requests (client mails a notarized original; address emailed after request)
alter table public.platform_settings add column if not exists mail_in_address text;
alter table public.orders add column if not exists mail_in_notified boolean not null default false;

-- Notarized true copy of a digitally signed document ($15/doc, priced server-side)
alter table public.orders add column if not exists notary_copy boolean not null default false;

-- Courier tips (tip at booking = extra checkout line, tip after delivery = courier-tip function; 100% to courier)
alter table public.courier_requests add column if not exists tip_cents integer not null default 0, add column if not exists late_tip_cents integer not null default 0, add column if not exists late_tip_session_id text;
-- courier_my_jobs() was re-created with an extra tip_cents column (see deployed definition)

-- Order numbers: TD-1001, TD-1002, ... (shown to clients, used on the public order status page)
create sequence if not exists public.order_number_seq start 1001 minvalue 1001;
alter table public.orders add column if not exists order_number text;
update public.orders o set order_number = 'TD-' || nextval('public.order_number_seq')::text
  from (select id from public.orders where order_number is null order by created_at) s where o.id = s.id;
alter table public.orders alter column order_number set default ('TD-' || nextval('public.order_number_seq')::text);
alter table public.orders alter column order_number set not null;
create unique index if not exists orders_order_number_key on public.orders (order_number);

-- Courier and online notary requests share the same TD- numbering
alter table public.courier_requests add column if not exists order_number text;
alter table public.ron_requests add column if not exists order_number text;
update public.courier_requests c set order_number = 'TD-' || nextval('public.order_number_seq')::text from (select id from public.courier_requests where order_number is null order by created_at) s where c.id = s.id;
update public.ron_requests c set order_number = 'TD-' || nextval('public.order_number_seq')::text from (select id from public.ron_requests where order_number is null order by created_at) s where c.id = s.id;
alter table public.courier_requests alter column order_number set default ('TD-' || nextval('public.order_number_seq')::text);
alter table public.ron_requests alter column order_number set default ('TD-' || nextval('public.order_number_seq')::text);
alter table public.courier_requests alter column order_number set not null;
alter table public.ron_requests alter column order_number set not null;
create unique index if not exists courier_requests_order_number_key on public.courier_requests (order_number);
create unique index if not exists ron_requests_order_number_key on public.ron_requests (order_number);

-- Google review link used in the "order completed" and "package delivered" emails (set it in Platform settings)
alter table public.platform_settings add column if not exists google_review_url text;

-- Online notary completion email is sent once per booking
alter table public.ron_requests add column if not exists completion_email_sent boolean not null default false;

-- Promo codes for document orders (admin-only table; customers check codes through the promo-check function)
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  percent_off integer check (percent_off between 1 and 99),
  amount_off_cents integer check (amount_off_cents > 0),
  max_customers integer check (max_customers > 0),
  expires_at timestamptz,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  constraint promo_one_kind check ((percent_off is not null)::int + (amount_off_cents is not null)::int = 1),
  constraint promo_code_upper check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$')
);
create unique index if not exists promo_codes_code_key on public.promo_codes (upper(code));
alter table public.promo_codes enable row level security;
drop policy if exists promo_admin_all on public.promo_codes;
create policy promo_admin_all on public.promo_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());
alter table public.orders add column if not exists promo_code text;
alter table public.orders add column if not exists discount_cents integer not null default 0;

-- Staff order page: delivery address and tracking, manual payments, internal notes and activity log
alter table public.orders
  add column if not exists ship_name text, add column if not exists ship_line1 text, add column if not exists ship_line2 text,
  add column if not exists ship_city text, add column if not exists ship_state text, add column if not exists ship_zip text,
  add column if not exists ship_country text, add column if not exists return_carrier text, add column if not exists return_tracking text,
  add column if not exists payment_method text, add column if not exists paid_at timestamptz;
create table if not exists public.order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note','event')),
  author_id uuid, author_name text, body text not null, created_at timestamptz not null default now()
);
create index if not exists order_notes_order_idx on public.order_notes (order_id, created_at desc);
alter table public.order_notes enable row level security;
-- (policies, the log_order_event trigger and the sanitize_order_insert trigger were applied directly in Supabase on 2026-12-14)

-- Open orders queue: agents see a limited preview of unassigned orders and can take one (first come, first served)
-- (functions open_orders(), claim_order(uuid), release_order(uuid) were applied directly in Supabase on 2026-12-14)

-- ---------------------------------------------------------------------------------------------
-- Refunds, staff alerts and reports (added Dec 2026; already applied to the live project)
-- ---------------------------------------------------------------------------------------------
-- orders.refunded_cents / refunded_at are written ONLY by the refund-order edge function (service role);
-- trigger orders_guard_refund blocks any other update.
alter table public.orders add column if not exists refunded_cents integer not null default 0 check (refunded_cents >= 0);
alter table public.orders add column if not exists refunded_at timestamptz;
-- (function guard_refund_fields + trigger orders_guard_refund: raise unless auth.role() = 'service_role')

-- Staff email alerts for new paid, untaken orders (edge function notify-open-orders, pg_cron every 5 minutes)
alter table public.profiles add column if not exists notify_new_orders boolean not null default true;
alter table public.orders add column if not exists open_alert_sent boolean not null default false;
-- rpc set_my_order_alerts(boolean): staff toggle their own alerts
-- cron job 'notify-open-orders-5min' posts to /functions/v1/notify-open-orders

-- rpc admin_stats(): admin-only jsonb used by /staff/reports

-- ---------------------------------------------------------------------------------------------
-- Promo codes on courier and notary, homepage reviews (added Dec 2026; already applied to the live project)
-- ---------------------------------------------------------------------------------------------
-- promo_codes.applies_to text[] ('document','courier','notary'); courier_requests / ron_requests gained promo_code + discount_cents.
-- rpc promo_lookup(code, email, scope): service-role only; one use per customer email across all three products; customer limit.
-- rpc admin_promo_usage(): admin-only usage numbers for the staff panel.
-- Courier and notary discounts come out of the platform fee only (capped at it), so provider pay never drops.
-- Founding code created: FOUNDING20, 20% off, first 25 customers, all three products (editable in Staff > Courier rates & platform fee > Promo codes).
-- site_reviews table (admin-managed, real reviews only) and rpc public_reviews() (published reviews + Google review link) for the homepage.

-- Courier availability toggle (added 2026-12-15): couriers can switch "available for new jobs" off.
-- courier-request-create skips unavailable couriers when picking who a customer pays.
alter table public.profiles add column if not exists courier_available boolean not null default true;
alter table public.profiles add column if not exists courier_available_changed_at timestamptz;
-- rpc set_my_courier_availability(p_available boolean): security definer, couriers only, updates own row.

-- Apostille pricing (2026-12-17): $175 first document, $75 each additional document in the same submission.
-- create-checkout-session stores the base fee it charged per document in orders.service_fee_cents (display only, never trusted as input).
alter table public.orders add column if not exists service_fee_cents integer;


-- 2026-12-21: courier_my_jobs() failed with 'column reference "id" is ambiguous'
-- (RETURNS TABLE column "id" clashed with platform_settings.id in the fee lookup).
-- Fixed in the live database by qualifying the lookup:
--   select ps.job_fee_cents into fee from public.platform_settings ps where ps.id = 1;

-- Admin alerts (added Dec 2026; already applied to the live project)
-- table admin_alerts(id, kind, title, body, link, meta jsonb, created_at, sent_at, read_at): RLS on, admins can select; no client writes.
-- rpc admin_alerts_set_read(ids bigint[], read boolean): admins only. helper admin_alert(kind,title,body,link,meta) is internal.
-- After-triggers write alerts for: orders paid/refunded, ron_requests paid/cancelled/refunded/payout_error, courier_requests
-- cancelled/refunded/payout_error, courier_jobs declined, contact_messages, subscribers, profiles (new account, access granted).
-- Edge function notify-admin-alerts (JWT off) emails unsent rows to ADMIN_NOTIFY_EMAIL (default info@truedocpros.com);
-- pg_cron job 'notify-admin-alerts-1min' calls it every minute. Admin inbox page: /staff/alerts.

-- Referral question (added Dec 2026; already applied to the live project)
alter table public.orders add column if not exists heard_from text;
alter table public.orders drop constraint if exists orders_heard_from_len;
alter table public.orders add constraint orders_heard_from_len check (heard_from is null or char_length(heard_from) <= 120);
-- Set from the order form ("How did you hear about us?"); shown on the staff order page and summed on /staff/reports.
-- Unpaid-order reminders already exist: edge function order-reminders (hourly cron) emails after 24h and 72h.
