import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// Public fee schedules (readable by anyone), loaded once and cached.
let cache = null
let inflight = null

function load() {
  if (cache) return Promise.resolve(cache)
  if (inflight) return inflight
  inflight = Promise.all([
    supabase.from('sos_fees').select('state, fee_cents'),
    supabase.from('embassy_fees').select('country, document_type, fee_cents'),
  ]).then(([sos, emb]) => {
    const sosByState = {}
    ;(sos.data || []).forEach((r) => { sosByState[r.state] = r.fee_cents })
    const embassy = {}
    ;(emb.data || []).forEach((r) => { embassy[`${r.country}|${r.document_type}`] = r.fee_cents })
    cache = { sosByState, embassy, loaded: true }
    return cache
  }).catch(() => ({ sosByState: {}, embassy: {}, loaded: true }))
  return inflight
}

export default function useFees() {
  const [fees, setFees] = useState(cache || { sosByState: {}, embassy: {}, loaded: false })
  useEffect(() => {
    let active = true
    load().then((f) => { if (active) setFees(f) })
    return () => { active = false }
  }, [])
  return fees
}
