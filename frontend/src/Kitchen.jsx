import { useState } from 'react'
import { fmtMin } from './stock'
import baguette from './pastries/baguette.webp'
import banette from './pastries/banette.webp'
import croissant from './pastries/croissant.webp'
import painAuChocolat from './pastries/pain-au-chocolat.webp'

// What each product looks like in an oven window.
const PICTURES = {
  'TRADITIONAL BAGUETTE': baguette,
  'CROISSANT': croissant,
  'PAIN AU CHOCOLAT': painAuChocolat,
  'BANETTE': banette,
  'BAGUETTE': baguette,
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function titleCase(s) {
  return s.split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')
}

export function minuteOfDay(ms) {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

/**
 * Every batch still to bake, in start order, each given an oven.
 *
 * rows     the plan rows (name, plan, batchSize, batchMins)
 * ovens    [{ id, name }]
 * busy     { ovenId: [from, to] } minutes of the day an oven is taken (today's bakes)
 * closeMin closing time: a batch that can't start before it gets no oven
 *
 * A batch goes in the oven that can take it soonest. When none can by the
 * batch's planned start, it starts when one can, and is marked late.
 */
export function scheduleBatches(rows, ovens, busy, closeMin) {
  const batches = []
  for (const r of rows) {
    const n = r.plan.batches.length
    const last = r.plan.toBake - (n - 1) * r.batchSize
    r.plan.batches.forEach((b, i) => {
      const qty = i === n - 1 && last > 0 && last < r.batchSize ? last : r.batchSize
      batches.push({ name: r.name, qty, plannedStart: b.start, mins: r.batchMins })
    })
  }
  batches.sort((a, b) => a.plannedStart - b.plannedStart)

  const free = new Map(ovens.map(o => [o.id, -Infinity]))
  // Earliest start in oven o for batch b: after its last batch, and not overlapping a bake in it now.
  const earliest = (o, b) => {
    let t = Math.max(b.plannedStart, free.get(o.id))
    const taken = busy[o.id]
    if (taken && t < taken[1] && t + b.mins > taken[0]) t = taken[1]
    return t
  }
  return batches.map(b => {
    if (!ovens.length) return { ...b, start: b.plannedStart, ready: b.plannedStart + b.mins, oven: null, late: false }
    let oven = ovens[0]
    for (const o of ovens) if (earliest(o, b) < earliest(oven, b)) oven = o
    const start = earliest(oven, b)
    if (start >= closeMin) return { ...b, start: null, ready: null, oven: null, late: true }
    free.set(oven.id, start + b.mins)
    return { ...b, start, ready: start + b.mins, oven, late: start > b.plannedStart }
  })
}

// An oven drawn as an icon that carries its state: the display shows the minutes
// left, the window shows what's inside and fills up as it bakes.
function OvenItem({ oven, bake, now, next, nowMin, onRename, onRemove, onFinish, onPutIn }) {
  const [name, setName] = useState(oven.name)
  const state = !bake ? 'free' : bake.ready <= now ? 'ready' : 'baking'
  const left = bake ? Math.ceil((bake.ready - now) / 60000) : 0
  const progress = bake ? Math.min(1, Math.max(0, (now - bake.start) / (bake.ready - bake.start))) : 0

  function save() {
    const v = name.trim() || oven.name
    setName(v)
    if (v !== oven.name) onRename(v)
  }

  return (
    <div className={`k-oven ${state}`}>
      <div className="k-oven-box" title={bake ? `${titleCase(bake.name)} · ${bake.qty} · out ${fmtMin(minuteOfDay(bake.ready))}` : 'Free'}>
        <div className="k-oven-top">
          <span className="k-knob" /><span className="k-knob" />
          <span className="k-display">{state === 'baking' ? (left < 60 ? `${left} min` : `${Math.floor(left / 60)}h ${String(left % 60).padStart(2, '0')}`) : state === 'ready' ? 'Ready' : ''}</span>
        </div>
        <div className="k-handle" />
        <div className="k-window">
          <div className="k-fill" style={{ height: `${(state === 'ready' ? 1 : progress) * 100}%` }} />
          {bake ? (
            <>
              {PICTURES[bake.name]
                ? <img className="k-window-pic" src={PICTURES[bake.name]} alt={titleCase(bake.name)} />
                : <span className="k-window-text">{titleCase(bake.name)}</span>}
              <span className="k-window-qty">{bake.qty}</span>
            </>
          ) : <span className="k-window-text">Free</span>}
        </div>
      </div>

      <input
        className="k-oven-name"
        value={name}
        onChange={e => setName(e.target.value)}
        onBlur={save}
        onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
        aria-label="Oven name"
      />

      {bake ? (
        <button className="k-link k-oven-act" onClick={onFinish}>Finish</button>
      ) : next ? (
        <button className={`k-link k-oven-act${next.start <= nowMin ? ' late' : ''}`} onClick={onPutIn}
          title={`Put ${next.qty} in ${oven.name} at ${fmtMin(next.start)}`}>Put in {titleCase(next.name)}</button>
      ) : (
        <button className="k-link k-oven-act k-remove" onClick={onRemove}>Remove</button>
      )}
    </div>
  )
}

function PencilIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// A batch in an oven, with a pencil to change what went in and how many.
function BakeLine({ bake, products, onSave, ...line }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(bake.name)
  const [qty, setQty] = useState(String(bake.qty))

  function open() { setName(bake.name); setQty(String(bake.qty)); setEditing(true) }
  function save() {
    const n = Math.round(Number(qty))
    if (n > 0) onSave(bake.id, name, n)
    setEditing(false)
  }

  if (!editing) {
    return (
      <BatchLine {...line} focus
        edit={<button className="k-edit" onClick={open} title="Change product or quantity" aria-label="Edit batch"><PencilIcon /></button>} />
    )
  }
  return (
    <div className={`k-batch ${line.state} focus editing`}>
      <span className="k-time">{fmtMin(line.start)}</span>
      <select className="k-edit-name" value={name} onChange={e => setName(e.target.value)} aria-label="Product">
        {products.map(p => <option key={p} value={p}>{titleCase(p)}</option>)}
      </select>
      <input className="k-edit-qty" type="number" min="1" value={qty} autoFocus
        onChange={e => setQty(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false) }}
        aria-label="Quantity" />
      <span className="k-edit-actions">
        <button className="k-link" onClick={save}>Save</button>
        <button className="k-link quiet" onClick={() => setEditing(false)}>Cancel</button>
      </span>
    </div>
  )
}

// A batch to put in now, with a pencil to put in something else, a different
// amount, or in another oven. Starting it updates the plan and the schedule.
function PlannedLine({ products, productMins, ovens, bakes, onStart, ...line }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(line.name)
  const [qty, setQty] = useState(String(line.qty))
  const freeOvens = ovens.filter(o => !bakes.some(b => b.ovenId === o.id))
  const [ovenId, setOvenId] = useState(null)

  function open() {
    setName(line.name)
    setQty(String(line.qty))
    setOvenId((freeOvens.find(o => o.id === line.ovenId) ?? freeOvens[0])?.id ?? null)
    setEditing(true)
  }
  function start() {
    const n = Math.round(Number(qty))
    if (n > 0 && ovenId !== null) onStart(name, n, ovenId, productMins[name] ?? 120)
    setEditing(false)
  }

  if (!editing) {
    return (
      <BatchLine {...line} focus
        edit={<button className="k-edit" onClick={open} title="Put in something else or a different amount" aria-label="Edit batch"><PencilIcon /></button>} />
    )
  }
  return (
    <div className={`k-batch ${line.state} focus editing planned`}>
      <span className="k-time">{fmtMin(line.start)}</span>
      <select className="k-edit-name" value={name} onChange={e => setName(e.target.value)} aria-label="Product">
        {products.map(p => <option key={p} value={p}>{titleCase(p)}</option>)}
      </select>
      <input className="k-edit-qty" type="number" min="1" value={qty} autoFocus
        onChange={e => setQty(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') start(); if (e.key === 'Escape') setEditing(false) }}
        aria-label="Quantity" />
      <select className="k-edit-name" value={ovenId ?? ''} onChange={e => setOvenId(Number(e.target.value))}
        aria-label="Oven" disabled={!freeOvens.length}>
        {freeOvens.length ? freeOvens.map(o => <option key={o.id} value={o.id}>{o.name}</option>)
          : <option value="">No oven free</option>}
      </select>
      <span className="k-edit-actions">
        <button className="k-link" onClick={start} disabled={ovenId === null}>Put in</button>
        <button className="k-link quiet" onClick={() => setEditing(false)}>Cancel</button>
      </span>
    </div>
  )
}

function BatchLine({ start, ready, name, qty, oven, state, focus, edit }) {
  return (
    <div className={`k-batch ${state}${focus ? ' focus' : ''}`}>
      <span className="k-time">
        {start != null && <>{fmtMin(start)}{state !== 'later' && <span className="k-end">–{fmtMin(ready)}</span>}</>}
      </span>
      <span className="k-name">
        {titleCase(name)}<span className="k-qty">×{qty}</span>{edit}
      </span>
      <span className="k-where">{oven ? `→ ${oven}` : ''}</span>
    </div>
  )
}

export function KitchenTab({ ovens, bakes, schedule, isToday, now, products, productMins, onAddOven, onRenameOven, onRemoveOven, onTakeOut, onStartBatch, onEditBake }) {
  const nowMin = minuteOfDay(now)
  const [showDone, setShowDone] = useState(false)
  const [showUnplaced, setShowUnplaced] = useState(false)

  // What's in an oven is shown above, so the list is just the suggested batches:
  // still to start first, then what's done.
  const items = schedule.filter(s => s.start !== null).map(s => ({
    start: s.start, ready: s.ready, name: s.name, qty: s.qty, oven: s.oven.name, ovenId: s.oven.id, mins: s.mins,
    state: !isToday ? '' : s.ready <= nowMin ? 'done' : s.start <= nowMin ? 'overdue' : '',
  }))
  const todo = items.filter(i => i.state !== 'done')
  const done = items.filter(i => i.state === 'done')
  const next = isToday ? todo.find(i => i.state === '') : null
  if (next) next.state = 'next'
  // Batches in an oven now stay pinned at the top of the schedule.
  const inOven = isToday ? bakes.map(b => ({
    bake: b, start: minuteOfDay(b.start), ready: minuteOfDay(b.ready), name: b.name, qty: b.qty,
    oven: ovens.find(o => o.id === b.ovenId)?.name, state: b.ready <= now ? 'inoven ready' : 'inoven',
  })).sort((a, b) => a.ready - b.ready) : []
  const unplaced = schedule.filter(s => s.start === null)
  const unplacedByProduct = Object.values(unplaced.reduce((g, s) => {
    g[s.name] ??= { name: s.name, batches: 0, qty: 0 }
    g[s.name].batches += 1
    g[s.name].qty += s.qty
    return g
  }, {}))
  // What needs doing now: what's in the ovens, anything overdue, and the next batch.
  const nowRows = [...inOven, ...todo.filter(i => i.state === 'overdue' || i.state === 'next')]
  const later = todo.filter(i => i.state === '')

  return (
    <div className="kitchen">
      <section className="k-section">
        <div className="k-head">
          <h2>Ovens</h2>
          <button className="k-link" onClick={onAddOven}>+ Add oven</button>
        </div>
        <div className="k-ovens">
          {ovens.map(o => {
            const next = isToday ? todo.find(i => i.ovenId === o.id) : null
            return (
              <OvenItem
                key={o.id}
                oven={o}
                bake={bakes.find(b => b.ovenId === o.id)}
                now={now}
                nowMin={nowMin}
                next={next}
                onRename={name => onRenameOven(o.id, name)}
                onRemove={() => onRemoveOven(o.id)}
                onFinish={() => onTakeOut(bakes.find(b => b.ovenId === o.id))}
                onPutIn={() => onStartBatch(next.name, next.qty, o.id, next.mins)}
              />
            )
          })}
        </div>
      </section>

      <section className="k-section k-schedule">
        <div className="k-head">
          <h2>Schedule</h2>
          {schedule.length > 0 && <button className="k-link" onClick={() => window.print()}>Print</button>}
        </div>
        {!ovens.length ? (
          <p className="k-empty">Add an oven to see the schedule.</p>
        ) : !schedule.length ? (
          <p className="k-empty">Nothing left to bake.</p>
        ) : (
          <>
            {isToday ? (
              <>
                <div className="k-now"><span>Now {fmtMin(nowMin)}</span></div>
                {nowRows.map((i, n) => i.bake
                  ? <BakeLine key={i.bake.id} {...i} products={products} onSave={onEditBake} />
                  : <PlannedLine key={`n${n}-${i.name}-${i.start}`} {...i} products={products} productMins={productMins}
                      ovens={ovens} bakes={bakes} onStart={onStartBatch} />)}
                {later.length > 0 && <div className="k-later" />}
                {later.map((i, n) => <BatchLine key={`l${n}`} {...i} state="later" />)}
              </>
            ) : (
              todo.map((i, n) => <BatchLine key={n} {...i} />)
            )}
            {!todo.length && !inOven.length && !unplaced.length && <p className="k-empty">Nothing left to bake.</p>}

            {unplaced.length > 0 && (
              <div className="k-fold">
                <button className="k-fold-btn alert" onClick={() => setShowUnplaced(v => !v)} aria-expanded={showUnplaced}
                  title="No oven is free for these before closing">
                  {unplaced.length} {unplaced.length === 1 ? 'batch' : 'batches'} couldn’t be scheduled
                  <span className={`k-chevron${showUnplaced ? ' open' : ''}`} aria-hidden="true" />
                </button>
                {showUnplaced && (
                  <div className="k-fold-body compact">
                    {unplacedByProduct.map(g => (
                      <div key={g.name} className="k-batch unplaced">
                        <span className="k-time">{g.batches} {g.batches === 1 ? 'batch' : 'batches'}</span>
                        <span className="k-name">{titleCase(g.name)}<span className="k-qty">×{g.qty}</span></span>
                        <span />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {done.length > 0 && (
              <div className="k-fold">
                <button className="k-fold-btn" onClick={() => setShowDone(v => !v)} aria-expanded={showDone}>
                  Done <span className="k-fold-count">{done.length}</span>
                  <span className={`k-chevron${showDone ? ' open' : ''}`} aria-hidden="true" />
                </button>
                {showDone && (
                  <div className="k-fold-body">
                    {done.map((i, n) => <BatchLine key={n} {...i} />)}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}

export function KitchenPrintSheet({ schedule, ovens, date }) {
  const printedAt = new Date()
  const pad = n => String(n).padStart(2, '0')
  const placed = schedule.filter(s => s.start !== null)
  const unplaced = schedule.filter(s => s.start === null)
  const unplacedByProduct = Object.values(unplaced.reduce((g, s) => {
    g[s.name] ??= { name: s.name, batches: 0, qty: 0 }
    g[s.name].batches += 1
    g[s.name].qty += s.qty
    return g
  }, {}))
  const columns = ovens.map(o => ({ oven: o, batches: placed.filter(s => s.oven.id === o.id) }))
    .filter(c => c.batches.length)

  return (
    <div className="print-sheet" aria-hidden="true">
      <header className="ps-header">
        <div>
          <div className="ps-brand">MISE</div>
          <div className="ps-title">Oven Schedule</div>
        </div>
        <div className="ps-meta">
          <div className="ps-day">{DAYS[(date.getDay() + 6) % 7]}</div>
          <div>{date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div className="ps-printed">
            Printed {printedAt.toLocaleDateString()} {pad(printedAt.getHours())}:{pad(printedAt.getMinutes())}
          </div>
        </div>
      </header>

      <div className="kps-ovens" style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(columns.length, 1), 3)}, 1fr)` }}>
        {columns.map(({ oven, batches }) => (
          <section key={oven.id} className="kps-oven">
            <h3 className="kps-oven-name">{oven.name}</h3>
            {batches.map((b, i) => (
              <div key={i} className="kps-batch">
                <span className="ps-box" />
                <span className="kps-time">{fmtMin(b.start)}</span>
                <span className="kps-name">{titleCase(b.name)}</span>
                <span className="kps-qty">{b.qty}</span>
                <span className="kps-out">out {fmtMin(b.ready)}</span>
              </div>
            ))}
          </section>
        ))}
      </div>

      {unplacedByProduct.length > 0 && (
        <div className="kps-unplaced">
          <strong>Not scheduled (no oven free):</strong>{' '}
          {unplacedByProduct.map(g => `${titleCase(g.name)} ${g.qty} (${g.batches} ${g.batches === 1 ? 'batch' : 'batches'})`).join(' · ')}
        </div>
      )}
    </div>
  )
}
