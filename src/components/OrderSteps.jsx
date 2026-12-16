// Guided step-by-step layout for the staff order page.
// The panels themselves stay in StaffOrderDetail; this file only holds the step list,
// the progress strip along the top and the Back / Continue bar.

export const STEPS = [
  { id: 'review', label: 'Review', hint: 'What the client ordered, their notes and anything they uploaded.' },
  { id: 'docs', label: 'Documents & contact', hint: 'Ask the client for anything missing and answer their messages.' },
  { id: 'process', label: 'Process', hint: 'Work through each government or notary step and tick it off.' },
  { id: 'fees', label: 'Fees & invoice', hint: 'Add pass-through fees and send the invoice. Fees must be paid before delivery.' },
  { id: 'deliver', label: 'Deliver', hint: 'Upload the finished document and the return shipping label.' },
  { id: 'close', label: 'Close', hint: 'Set the final status and mark the order completed.' },
]

// state per step: 'done' | 'attention' | 'todo'; note is a short badge under the label
export function Stepper({ current, onPick, info }) {
  return (
    <nav aria-label="Order steps" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ol className="flex min-w-max gap-2">
        {STEPS.map((s, i) => {
          const st = info[s.id] || { state: 'todo' }
          const active = current === s.id
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onPick(s.id)}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                  active ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:border-[var(--wax)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs ${
                    st.state === 'done'
                      ? 'bg-[var(--complete)] text-white'
                      : st.state === 'attention'
                        ? 'bg-amber-500 text-white'
                        : active ? 'bg-white/20 text-white' : 'bg-[var(--parchment-dim)] text-[var(--slate)]'
                  }`}
                >
                  {st.state === 'done' ? '✓' : st.state === 'attention' ? '!' : i + 1}
                </span>
                <span>
                  <span className="block text-sm font-medium leading-tight">{s.label}</span>
                  {st.note && <span className={`block text-[11px] leading-tight ${active ? 'opacity-80' : 'text-[var(--slate)]'}`}>{st.note}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function StepHeading({ step, index }) {
  return (
    <div className="pt-5">
      <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Step {index + 1} of {STEPS.length}</p>
      <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink)]">{step.label}</h2>
      <p className="mt-1 text-sm text-[var(--slate)]">{step.hint}</p>
    </div>
  )
}

export function StepNav({ current, onPick, warning }) {
  const i = STEPS.findIndex((s) => s.id === current)
  const prev = STEPS[i - 1]
  const next = STEPS[i + 1]
  return (
    <div className="mb-20 mt-8 rounded-2xl border border-[var(--line)] bg-white/60 p-4">
      {warning && <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-[var(--ink)]">{warning}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {prev ? (
          <button type="button" onClick={() => onPick(prev.id)} className="min-h-11 rounded-full border border-[var(--navy)] px-5 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-white">
            ← Back: {prev.label}
          </button>
        ) : <span />}
        {next ? (
          <button type="button" onClick={() => onPick(next.id)} className="min-h-11 rounded-full bg-[var(--wax)] px-6 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">
            Continue: {next.label} →
          </button>
        ) : (
          <span className="text-sm text-[var(--slate)]">That’s the last step.</span>
        )}
      </div>
    </div>
  )
}
