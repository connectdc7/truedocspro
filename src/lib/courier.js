export const JOB_TYPES = {
  pickup: 'Pick up from client',
  dropoff_sos: 'Drop off at Secretary of State',
  dropoff_state_dept: 'Drop off at State Department',
  dropoff_embassy: 'Drop off at embassy / consulate',
  delivery: 'Deliver to client',
  return: 'Return to client',
  courier_run: 'Courier run (pickup → drop-off)',
}

export const STATUS_LABELS = {
  assigned: 'Assigned',
  en_route: 'On the way',
  picked_up: 'Documents in hand',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

// What the courier taps next, per current status
export function nextStep(job) {
  if (job.status === 'assigned') return { status: 'en_route', label: 'Start — I’m on my way' }
  if (job.job_type === 'courier_run') {
    if (job.status === 'en_route') return { status: 'picked_up', label: 'I picked up the package' }
    if (job.status === 'picked_up') return { status: 'completed', label: 'Delivered — complete', needsProof: true }
  }
  if (job.status === 'en_route') {
    return {
      status: 'picked_up',
      label: job.job_type === 'pickup' ? 'I picked up the documents' : 'I have the documents',
    }
  }
  if (job.status === 'picked_up') {
    return {
      status: 'completed',
      label: job.job_type === 'pickup' ? 'Handed off — complete' : 'Handed over — complete',
      needsProof: true,
    }
  }
  return null
}

export function eventLabel(e) {
  return e === 'note' ? 'Note' : STATUS_LABELS[e] || e
}

export const fmt = (d) =>
  d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

export const usd = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`
