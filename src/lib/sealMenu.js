export function getContextualMenu(pathname, { isStaff, isAdmin, isCourier, isNotary }) {
  // Everything under /staff has its own sidebar, so the seal menu only holds account actions
  if (pathname.startsWith('/staff')) {
    return {
      section: 'Account',
      items: [
        { to: '/portal', label: 'My documents' },
        { to: '/', label: 'Public site' },
        { to: '/app', label: 'Get the app' },
      ],
    }
  }
  // Online notary dashboard
  if (pathname === '/notary') {
    return {
      section: 'Online notary',
      items: [
        { to: '/online-notary', label: 'Public booking page' },
        { to: '/portal', label: 'My documents' },
      ],
    }
  }
  // Courier portal
  if (pathname === '/courier') {
    return {
      section: 'Courier',
      items: [
        { to: '/portal', label: 'My documents' },
        { to: '/app', label: 'Get the app' },
      ],
    }
  }
  // Viewing a specific client order
  if (pathname.startsWith('/portal/orders/')) {
    return {
      section: 'This document',
      items: [
        { to: '/portal', label: '← My documents' },
        { to: '/portal/new', label: 'Submit another document' },
        { to: '/app', label: 'Get the app' },
        { to: '/contact', label: 'Questions? Contact us' },
      ],
    }
  }
  // Submitting a new document
  if (pathname === '/portal/new') {
    return {
      section: 'Submitting a document',
      items: [
        { to: '/portal', label: 'My documents' },
        { to: '/services', label: 'View pricing' },
        { to: '/contact', label: 'Questions? Contact us' },
      ],
    }
  }
  // Client portal dashboard
  if (pathname === '/portal') {
    const items = [{ to: '/portal/new', label: '+ Submit a document' }]
    if (isStaff) items.push({ to: '/staff', label: 'Staff home' })
    if (isCourier || isAdmin) items.push({ to: '/courier', label: isCourier ? 'Courier jobs' : 'Courier page (preview)' })
    if (isNotary || isAdmin) items.push({ to: '/notary', label: 'Online notary dashboard' })
    items.push({ to: '/app', label: 'Get the app' }, { to: '/blog', label: 'Blog & updates' })
    return { section: 'Your documents', items }
  }
  // Blog
  if (pathname.startsWith('/blog')) {
    return {
      section: 'Blog',
      items: [
        { to: '/portal/new', label: 'Submit a document' },
        { to: '/portal', label: 'My documents' },
        { to: '/services', label: 'View pricing' },
      ],
    }
  }
  // Marketing pages: home, services, how-it-works, contact, app install
  const items = [
    { to: '/portal/new', label: 'Submit a document' },
    { to: '/courier-service', label: 'Courier service' },
    { to: '/online-notary', label: 'Online notary' },
    { to: '/portal', label: 'My documents' },
  ]
  if (isStaff) items.push({ to: '/staff', label: 'Staff home' })
  if (isCourier || isAdmin) items.push({ to: '/courier', label: isCourier ? 'Courier jobs' : 'Courier page (preview)' })
  if (isNotary || isAdmin) items.push({ to: '/notary', label: 'Online notary dashboard' })
  items.push({ to: '/app', label: 'Get the app' }, { to: '/blog', label: 'Blog & updates' })
  return { section: 'Quick links', items }
}
