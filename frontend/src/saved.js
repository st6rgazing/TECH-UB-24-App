// Keeps the bakery's data in the database (/api/state in app.py), one workspace per browser.
//
// The browser's own copy (localStorage, written by App.jsx) stays: the page opens
// from it at once, and it carries on by itself while the database can't be reached.
import { useEffect, useRef } from 'react'
import { DEFAULT_BATCH_MINS, DEFAULT_BATCH_SIZES } from './stock'

const PRODUCTS = Object.keys(DEFAULT_BATCH_MINS)
const known = row => PRODUCTS.includes(row.name)
const pad = n => String(n).padStart(2, '0')

function get(key) { try { return localStorage.getItem(key) } catch { return null } }
function put(key, value) { try { localStorage.setItem(key, value) } catch { /* storage full or blocked */ } }

// This browser's id: made up once, then sent with every request.
let workspace = null
function workspaceId() {
  workspace ??= get('mise-workspace')
  if (!workspace) {
    const hex = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
    workspace = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    put('mise-workspace', workspace)
  }
  return workspace
}

async function request(method, body) {
  const r = await fetch('/api/state', {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Workspace': workspaceId() },
    body,
  })
  if (!r.ok) throw new Error(`/api/state: ${r.status}`)
  return r.json()
}

// The page's data as the database holds it: known products and whole numbers only.
function toSaved({ onHand, sales, ovens, bakes, batchMins, batchSizes }) {
  const whole = (values, fallback) => Object.fromEntries(PRODUCTS.map(p => [p, Math.round(values[p] ?? fallback[p] ?? 0)]))
  return {
    on_hand: whole(onHand, {}),
    batch_mins: whole(batchMins, DEFAULT_BATCH_MINS),
    batch_sizes: whole(batchSizes, DEFAULT_BATCH_SIZES),
    ovens: ovens.map(o => ({ id: o.id, name: o.name.slice(0, 100) })),
    bakes: bakes.filter(b => known(b) && ovens.some(o => o.id === b.ovenId)).map(b => ({
      id: b.id, oven_id: b.ovenId, name: b.name, qty: Math.round(b.qty), start: Math.round(b.start), ready: Math.round(b.ready),
    })),
    sales: sales.map(s => ({
      id: s.id, name: s.article, at: new Date(`${s.date}T${s.time}`).getTime(), qty: s.quantity,
      unit_price: Number(String(s.unit_price).replace('€', '')),
    })).filter(known),
  }
}

export function saleRow(id, name, at, qty, price) {
  const d = new Date(at)
  return {
    id,
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    article: name,
    quantity: qty,
    unit_price: `€${price.toFixed(2)}`,
    line_total_eur: (qty * price).toFixed(2),
    _local: true,
  }
}

function fromSaved(s) {
  return {
    onHand: s.on_hand,
    batchMins: { ...DEFAULT_BATCH_MINS, ...s.batch_mins },
    batchSizes: { ...DEFAULT_BATCH_SIZES, ...s.batch_sizes },
    ovens: s.ovens,
    bakes: s.bakes.map(({ oven_id, ...b }) => ({ ...b, ovenId: oven_id })),
    sales: s.sales.map(x => saleRow(x.id, x.name, x.at, x.qty, x.unit_price)),
  }
}

// Load the saved data once, then save each change. "mise-unsaved" marks changes
// the database doesn't have yet; the next change or visit sends them.
export function useSavedData(data, apply) {
  const json = JSON.stringify(toSaved(data))
  const latest = useRef(json)
  latest.current = json
  const saved = useRef(null)      // what the database has; null until it has answered
  const sending = useRef(Promise.resolve())

  function send() {
    // One at a time, so an older save never lands after a newer one.
    sending.current = sending.current.then(async () => {
      const body = latest.current
      if (body === saved.current) return
      try {
        await request('PUT', body)
        saved.current = body
        if (body === latest.current) put('mise-unsaved', '')
      } catch { /* still marked unsaved */ }
    })
  }

  useEffect(() => {
    let gone = false
    const before = latest.current
    request('GET').then(({ state }) => {
      if (gone) return
      if (state && !get('mise-unsaved') && latest.current === before) {
        const next = fromSaved(state)
        saved.current = JSON.stringify(toSaved(next))
        if (saved.current !== before) apply(next)
      } else {
        saved.current = ''        // nothing there yet, or this browser is ahead: send its copy
        send()
      }
    }).catch(() => { /* no database: this browser's copy carries on */ })
    return () => { gone = true }
  }, [])

  const first = useRef(json)
  useEffect(() => {
    if (json === first.current && saved.current === null) return   // nothing has changed yet
    if (json === saved.current) return
    put('mise-unsaved', '1')
    const timer = setTimeout(send, 400)
    return () => clearTimeout(timer)
  }, [json])
}
