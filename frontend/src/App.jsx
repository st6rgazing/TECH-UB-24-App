import { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react'
import './App.css'
import { planProduct, dayKind, fmtMin, DEFAULT_BATCH_MINS, DEFAULT_BATCH_SIZES } from './stock'
import { useSavedData, saleRow } from './saved'
import DemoControls from './DemoControls'
import Toggle from './Toggle'
import { KitchenTab, KitchenPrintSheet, scheduleBatches, minuteOfDay } from './Kitchen'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function fmt(h, m) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function titleCase(s) {
  return s.split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')
}

function batchRec(qty, batchSize = 12) {
  const full = Math.floor(qty / batchSize)
  const halfSize = Math.floor(batchSize / 2)
  const half = qty % batchSize >= halfSize && halfSize > 0 ? 1 : 0
  return { full, half, total: full * batchSize + half * halfSize }
}

function fmtBatch(mins) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

function BatchModal({ batchDurations, setBatchDurations, batchSizes, setBatchSizes, onClose, focusName }) {
  const [draftDurations, setDraftDurations] = useState({ ...batchDurations })
  const [draftSizes, setDraftSizes] = useState({ ...batchSizes })

  const close = useCallback(onClose, [onClose])

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  function save() {
    setBatchDurations(draftDurations)
    setBatchSizes(draftSizes)
    close()
  }

  // From a product's "Batch" label: that product only. From Settings: every product.
  if (focusName) {
    const name = focusName
    return (
      <div className="modal-overlay" onClick={close}>
        <div className="modal modal-single" onClick={e => e.stopPropagation()} role="dialog" aria-label={`${titleCase(name)} batch`}>
          <div className="modal-header">
            <span className="modal-title">{titleCase(name)}</span>
            <button className="modal-close" onClick={close} aria-label="Close">✕</button>
          </div>
          <label className="single-field">
            <span className="single-label">Items per batch</span>
            <span className="modal-input-group">
              <input
                type="number" min="1" max="100" autoFocus
                value={draftSizes[name] ?? DEFAULT_BATCH_SIZES[name]}
                onChange={e => {
                  const v = Math.max(1, Math.min(100, Number(e.target.value) || 1))
                  setDraftSizes(d => ({ ...d, [name]: v }))
                }}
                onKeyDown={e => { if (e.key === 'Enter') save() }}
              />
              <span className="modal-unit">items</span>
            </span>
          </label>
          <label className="single-field">
            <span className="single-label">Bake time</span>
            <span className="modal-input-group">
              <input
                type="number" min="15" max="480"
                value={draftDurations[name] ?? DEFAULT_BATCH_MINS[name]}
                onChange={e => {
                  const v = Math.max(15, Math.min(480, Number(e.target.value) || 15))
                  setDraftDurations(d => ({ ...d, [name]: v }))
                }}
                onKeyDown={e => { if (e.key === 'Enter') save() }}
              />
              <span className="modal-unit">min</span>
            </span>
          </label>
          <div className="modal-footer">
            <button className="modal-cancel" onClick={close}>Cancel</button>
            <button className="modal-save" onClick={save}>Save</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Batch settings</span>
          <button className="modal-close" onClick={close}>✕</button>
        </div>
        <div className="modal-col-row">
          <span />
          <span className="modal-col-hd">Duration</span>
          <span className="modal-col-hd">Items/batch</span>
        </div>
        {Object.keys(DEFAULT_BATCH_MINS).map(name => (
          <div key={name} className={`modal-row${name === focusName ? ' focused' : ''}`}>
            <span className="modal-row-name">{titleCase(name)}</span>
            <div className="modal-input-group">
              <input
                type="number" min="15" max="480"
                autoFocus={name === focusName}
                value={draftDurations[name] ?? DEFAULT_BATCH_MINS[name]}
                onChange={e => {
                  const v = Math.max(15, Math.min(480, Number(e.target.value) || 15))
                  setDraftDurations(d => ({ ...d, [name]: v }))
                }}
              />
              <span className="modal-unit">min</span>
            </div>
            <div className="modal-input-group">
              <input
                type="number" min="1" max="100"
                value={draftSizes[name] ?? DEFAULT_BATCH_SIZES[name]}
                onChange={e => {
                  const v = Math.max(1, Math.min(100, Number(e.target.value) || 1))
                  setDraftSizes(d => ({ ...d, [name]: v }))
                }}
              />
              <span className="modal-unit">items</span>
            </div>
          </div>
        ))}
        <div className="modal-footer">
          <button className="modal-cancel" onClick={close}>Cancel</button>
          <button className="modal-save" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  )
}

function ListIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {[3, 8, 13].map(y => <rect key={y} x="1.5" y={y - 1} width="13" height="2" rx="1" fill="currentColor" />)}
    </svg>
  )
}

function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {[[1.5, 1.5], [9, 1.5], [1.5, 9], [9, 9]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="5.5" height="5.5" rx="1.2" fill="currentColor" />)}
    </svg>
  )
}

function PrintIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* paper going in (top) */}
      <rect x="6" y="1" width="8" height="5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
      {/* printer body */}
      <rect x="2" y="6" width="16" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4"/>
      {/* output tray / paper coming out */}
      <rect x="6" y="11" width="8" height="6" rx="1" stroke="currentColor" strokeWidth="1.4" fill="white"/>
      {/* ink dot */}
      <circle cx="15" cy="10" r="1" fill="currentColor"/>
    </svg>
  )
}

function isoDate(d) {
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// A YYYY-MM-DD string as a local date (new Date('YYYY-MM-DD') would be UTC).
function parseIsoDate(s) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December']

function batchStarts(batches) {
  return batches.map(b => fmtMin(b.start)).join(' · ')
}

function PrintSheet({ rows, dow, date, demo }) {
  const printedAt = new Date()
  const totals = rows.reduce((t, r) => ({
    remaining: t.remaining + r.plan.remaining,
    onHand: t.onHand + r.onHand,
    toBake: t.toBake + r.plan.toBake,
  }), { remaining: 0, onHand: 0, toBake: 0 })

  return (
    <div className="print-sheet" aria-hidden="true">
      <header className="ps-header">
        <div>
          <div className="ps-brand">MISE</div>
          <div className="ps-title">Production Sheet</div>
        </div>
        <div className="ps-meta">
          <div className="ps-day">{DAYS[dow]}</div>
          <div>{date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div className="ps-printed">
            Printed {printedAt.toLocaleDateString()} {fmt(printedAt.getHours(), printedAt.getMinutes())}
          </div>
        </div>
      </header>

      {demo && (
        <div className="ps-conditions">
          Scenario: {demo.temp}°C · {demo.precip} mm rain
          {demo.holiday && ' · public holiday'}
          {demo.vacances && ' · school holidays'}
        </div>
      )}

      <table className="ps-table">
        <thead>
          <tr>
            <th className="ps-num">#</th>
            <th>Product</th>
            <th className="ps-c">Start</th>
            <th className="ps-c">Runs out</th>
            <th className="ps-r">Forecast</th>
            <th className="ps-r">On hand</th>
            <th className="ps-r ps-strong">To bake</th>
            <th>Batches</th>
            <th className="ps-c">Baked</th>
            <th className="ps-c">Done</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const { plan } = r
            const { full, half } = batchRec(plan.toBake, r.batchSize)
            return (
              <tr key={r.name}>
                <td className="ps-num">{i + 1}</td>
                <td className="ps-name">
                  {titleCase(r.name)}
                  {r.adjustment !== 0 && (
                    <span className="ps-adj">{r.adjustment > 0 ? '+' : ''}{r.adjustment * 10}%</span>
                  )}
                </td>
                <td className="ps-c ps-strong">{plan.start === null ? '—' : fmtMin(plan.start)}</td>
                <td className="ps-c">{plan.runOut === null ? 'lasts' : fmtMin(plan.runOut)}</td>
                <td className="ps-r">{plan.remaining}</td>
                <td className="ps-r">{r.onHand || '—'}</td>
                <td className="ps-r ps-strong ps-big">{plan.toBake}</td>
                <td className="ps-batches">
                  {[full > 0 && `${full}× full`, half > 0 && `${half}× half`].filter(Boolean).join(' + ')
                    || (plan.toBake > 0 ? `${plan.toBake} of ${r.batchSize}` : '—')}
                  <div className="ps-sub">
                    {plan.batches.length > 1 ? `starts ${batchStarts(plan.batches)}` : `${r.batchSize}/batch · ${fmtBatch(r.batchMins)}`}
                  </div>
                </td>
                <td className="ps-c"><span className="ps-line" /></td>
                <td className="ps-c"><span className="ps-box" /></td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>Total</td>
            <td /><td />
            <td className="ps-r">{totals.remaining}</td>
            <td className="ps-r">{totals.onHand || '—'}</td>
            <td className="ps-r ps-strong ps-big">{totals.toBake}</td>
            <td colSpan={3} />
          </tr>
        </tfoot>
      </table>

      <section className="ps-notes">
        <div className="ps-notes-label">Notes</div>
        <div className="ps-rule" /><div className="ps-rule" /><div className="ps-rule" />
      </section>

      <footer className="ps-footer">
        <span>Baker: <span className="ps-sign" /></span>
        <span>Checked: <span className="ps-sign" /></span>
      </footer>
    </div>
  )
}

function OvenIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="1.75" stroke="currentColor" strokeWidth="1.3"/>
      <path d="M1.75 5H14.25" stroke="currentColor" strokeWidth="1.3"/>
      <rect x="4" y="7.25" width="8" height="4.75" rx=".75" stroke="currentColor" strokeWidth="1.2"/>
      <circle cx="4.25" cy="3.4" r=".7" fill="currentColor"/>
      <circle cx="6.75" cy="3.4" r=".7" fill="currentColor"/>
    </svg>
  )
}

function BoxIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 1.75L14 4.75V11.25L8 14.25L2 11.25V4.75L8 1.75Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
      <path d="M2 4.75L8 7.75L14 4.75M8 7.75V14.25" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

function signed(n) {
  const r = Math.round(n)
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0'
}

// One line per model input: what it was, where it came from, and how many
// units it added to or took from an average day.
// The inputs that moved this forecast, biggest first. Inputs with no effect are left out.
function whyInputs(exp, e, date) {
  const dow = (date.getDay() + 6) % 7
  const { temp_c, precip_mm, is_jour_ferie, is_vacances } = exp.inputs
  const describe = {
    weekday: [DAYS[dow]],
    season:  [MONTHS[date.getMonth()]],
    holiday: [is_jour_ferie ? 'Public holiday' : 'No public holiday'],
    school:  [is_vacances ? 'School holidays' : 'No school holidays'],
    temp:    [`${temp_c} °C`],
    rain:    [precip_mm > 0 ? `${precip_mm} mm rain` : 'No rain'],
    sales:   ['Recent sales', `${signed(e.sales_inputs.wow_change * 100)}% on the week before`],
  }
  return Object.entries(e.effects)
    .filter(([, effect]) => Math.round(effect) !== 0)
    .map(([group, effect]) => ({ group, effect, label: describe[group]?.[0] ?? group, source: describe[group]?.[1] ?? '' }))
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect))
}

function WhyPanel({ product, plan, adjustment, onHand, explanation, date }) {
  const exp = explanation
  const e = exp?.products.find(p => p.name === product.name)
  return (
    <div className="why-panel">
      <div className="why-title">Forecast</div>
      {!e ? (
        <div className="why-loading">…</div>
      ) : (
        <>
          <div className="why-line why-base">
            <span className="why-label">Average day</span>
            <span className="why-num">{Math.round(e.average_day_qty)}</span>
          </div>
          {whyInputs(exp, e, date).map(r => (
            <div key={r.group} className="why-line">
              <span className="why-label">{r.label}{r.source && <span className="why-source">{r.source}</span>}</span>
              <span className={`why-num ${Math.round(r.effect) > 0 ? 'up' : Math.round(r.effect) < 0 ? 'down' : 'zero'}`}>
                {signed(r.effect)}
              </span>
            </div>
          ))}
          <div className="why-line why-total">
            <span className="why-label">Model forecast</span>
            <span className="why-num">{product.predicted_qty}</span>
          </div>
          {adjustment !== 0 && (
            <div className="why-line">
              <span className="why-label">Your adjustment<span className="why-source">{adjustment > 0 ? '+' : ''}{adjustment * 10}%</span></span>
              <span className={`why-num ${adjustment > 0 ? 'up' : 'down'}`}>{signed(product.predicted_qty * adjustment * 0.1)}</span>
            </div>
          )}
          {plan.sold > 0 && (
            <div className="why-line">
              <span className="why-label">Still to sell<span className="why-source">{plan.sold} sold</span></span>
              <span className="why-num">{plan.remaining}</span>
            </div>
          )}
          {onHand > 0 && (
            <div className="why-line">
              <span className="why-label">On hand</span>
              <span className="why-num down">−{onHand}</span>
            </div>
          )}
          <div className="why-line why-total">
            <span className="why-label">To bake</span>
            <span className="why-num">{plan.toBake}</span>
          </div>
        </>
      )}
    </div>
  )
}

// The next free id in a list of { id } rows.
function nextId(rows) {
  return rows.reduce((max, r) => Math.max(max, r.id ?? 0), 0) + 1
}

// Saved rows from before ids were unique: a missing or repeated id gets a new one.
function withUniqueIds(rows) {
  const seen = new Set()
  let next = nextId(rows)
  return rows.map(r => {
    const id = r.id == null || seen.has(r.id) ? next++ : r.id
    seen.add(id)
    return { ...r, id }
  })
}

function ProductRow({ rank, product, plan, adjustment, onAdjust, batchMins, showBatchCounts, batchSize, onHand, onHandChange, onEditBatch, rowRef, whyOpen, onWhy, explanation, date, inOven, ovens, bakes, onStartBatch, onFinishBatch, onGoKitchen, picking, setPicking, nowMs, showSoldToday, showInOven, showWhy }) {
  const [showLater, setShowLater] = useState(false)   // all the later batch times, not just the next
  const [editingOnHand, setEditingOnHand] = useState(false)
  const [draftOnHand, setDraftOnHand] = useState(onHand)
  const [flash, setFlash] = useState(0)   // units just added, shown briefly

  const isCovered = plan.toBake === 0
  const isUrgent = onHand > 0 && onHand < plan.remaining * 0.15   // on hand covers under 15% of the day

  const { full, half } = batchRec(plan.toBake, batchSize)

  function saveOnHand() {
    const v = Math.max(0, Number(draftOnHand) || 0)
    onHandChange(v)
    setDraftOnHand(v)
    setEditingOnHand(false)
  }

  // Less than a batch still needed: the button offers just that many.
  const madeQty = plan.toBake > 0 && plan.toBake < batchSize ? plan.toBake : batchSize

  // This product's batch in an oven now (the one out soonest, if more than one).
  const myBake = bakes?.filter(b => b.name === product.name).sort((a, b) => a.ready - b.ready)[0]
  const myOven = myBake && ovens.find(o => o.id === myBake.ovenId)
  const bakeDone = myBake && myBake.ready <= nowMs

  function finishBatch() {
    onFinishBatch(myBake)
    setFlash(myBake.qty)
    setTimeout(() => setFlash(0), 900)
  }

  const batchStr = [
    full > 0 && `${full}× full`,
    half > 0 && `${half}× half`,
  ].filter(Boolean).join(' · ')

  const later = plan.batches.slice(1)

  return (
    <div className="row" ref={rowRef}>
      <div className="row-rank">{rank}</div>

      <div className="row-content">
        <div className="row-header">
          <span className="row-name">
            {titleCase(product.name)}
            {showWhy && (
              <button
                className={`why-btn${whyOpen ? ' open' : ''}`}
                onClick={onWhy}
                title="What drove this forecast"
                aria-expanded={whyOpen}
              >?</button>
            )}
          </span>
          {flash ? (
            <span className="made-batch-btn flash">+{flash} on hand</span>
          ) : myBake ? (
            <div className="start-batch">
              <button className={`made-batch-btn finish${bakeDone ? ' done' : ''}`} onClick={finishBatch}
                title={`Empty ${myOven?.name ?? 'the oven'} and add ${myBake.qty} to on hand`}>
                <span className="finish-icon"><OvenIcon /></span>
                Finish<span className="finish-more"> batch · {myOven?.name ?? 'oven'}</span>
              </button>
              {showInOven && (
                <div className="sold-today">
                  <span className="on-hand-label">in <span className="in-oven-word">oven</span><span className="in-oven-name">{myOven?.name ?? 'oven'}</span></span>
                  <span className="sold-today-val">{inOven}</span>
                </div>
              )}
            </div>
          ) : bakes ? (
            <div className="start-batch">
              <button className={`made-batch-btn start${picking ? ' open' : ''}`} onClick={() => setPicking(!picking)}
                title={`Start batch: choose the oven for ${madeQty}`} aria-label="Start batch">
                <span className="start-icon"><OvenIcon /></span>
                <span className="start-label">Start</span>
              </button>
              {picking && (
                <div className="oven-picker">
                  {ovens.length ? ovens.map(o => {
                    const busy = bakes.find(b => b.ovenId === o.id)
                    return (
                      <button key={o.id} className="oven-pick" disabled={!!busy}
                        onClick={() => { onStartBatch(madeQty, o.id); setPicking(false) }}>
                        {o.name}{busy && <span className="oven-pick-busy"> · till {fmtMin(minuteOfDay(busy.ready))}</span>}
                      </button>
                    )
                  }) : (
                    <button className="oven-pick" onClick={onGoKitchen}>Add an oven</button>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {whyOpen && (
          <WhyPanel product={product} plan={plan} adjustment={adjustment} onHand={onHand}
            explanation={explanation} date={date} />
        )}

        <div className="row-body">
          <div className="row-qty-block">
            <div className="row-qty-stack">
              <span className={`row-qty${isCovered ? ' covered' : ''}`}>
                {plan.toBake}
              </span>
              <span className="row-qty-label">To bake</span>
            </div>
            <div className="row-qty-meta">
              <div className="on-hand-row">
                {editingOnHand ? (
                  <span className="on-hand-edit" title="On hand">
                    <span className="on-hand-glyph"><BoxIcon /></span>
                    <span className="on-hand-label">on hand</span>
                    <input
                      type="number" min="0"
                      value={draftOnHand}
                      onChange={e => setDraftOnHand(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveOnHand(); if (e.key === 'Escape') setEditingOnHand(false) }}
                      onBlur={saveOnHand}
                      aria-label="On hand"
                      autoFocus
                    />
                  </span>
                ) : (
                  <button className="on-hand-btn" title="On hand. Click to edit." aria-label={`On hand: ${onHand}. Edit`} onClick={() => { setDraftOnHand(onHand); setEditingOnHand(true) }}>
                    <span className="on-hand-glyph"><BoxIcon /></span>
                    <span className="on-hand-label">on hand</span>
                    <span className={`on-hand-val${isUrgent ? ' urgent' : ''}`}>{onHand}</span>
                    <span className="on-hand-icon"><PencilIcon /></span>
                  </button>
                )}
              </div>
              {showSoldToday && plan.sold > 0 && (
                <div className="sold-today">
                  <span className="on-hand-label">sold today</span>
                  <span className="sold-today-val">{plan.sold}</span>
                </div>
              )}
            </div>
          </div>

          <div className="row-info">
            {showBatchCounts && batchStr && (
              <div className="row-batch">{batchStr}</div>
            )}

            <div className="row-timing">
              {isCovered ? (
                <span>No bake needed</span>
              ) : (
                <span>Start <span className="timing-strong">{fmtMin(plan.start)}</span></span>
              )}
              <span className="timing-sep">·</span>
              <button
                className="timing-edit"
                onClick={onEditBatch}
                title={`Batch of ${batchSize}, ${fmtBatch(batchMins)} in the oven. Click to edit.`}
              >
                Batch ×{batchSize}<span className="timing-pencil"> · <PencilIcon /></span>
              </button>
            </div>

            {later.length > 0 && (
              <div className="row-next">
                Then {(showLater ? later : later.slice(0, 1)).map(b => fmtMin(b.start)).join(' · ')}
                {later.length > 1 && (
                  <button className="row-next-more" onClick={() => setShowLater(v => !v)}
                    aria-expanded={showLater} title={showLater ? 'Show less' : `Show ${later.length - 1} more`}>
                    <span className={`k-chevron${showLater ? ' open' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {adjustment !== 0 && (
              <div className={`row-signal ${adjustment > 0 ? 'up' : 'down'}`}>
                {adjustment > 0 ? `+${adjustment * 10}%` : `${adjustment * 10}%`} demand signal
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="row-adj">
        <button className="adj-btn up" onClick={() => onAdjust(1)} disabled={adjustment >= 3} title="Increase estimate">↑</button>
        <button className="adj-btn down" onClick={() => onAdjust(-1)} disabled={adjustment <= -3} title="Decrease estimate">↓</button>
      </div>
    </div>
  )
}

export default function App() {
  const [page, setPageOnly] = useState('plan')
  // Each tab opens at its top, not wherever the last one was scrolled to.
  const setPage = key => { setPageOnly(key); window.scrollTo({ top: 0, behavior: 'instant' }) }
  const [forecast, setForecast] = useState(null)
  const [sortBy, setSortBy] = useState('start')
  const [adjustments, setAdjustments] = useState({})
  const [batchDurations, setBatchDurations] = useState(() => {
    try { return { ...DEFAULT_BATCH_MINS, ...JSON.parse(localStorage.getItem('mise-batch-mins') || '{}') } } catch { return DEFAULT_BATCH_MINS }
  })
  const [batchSizes, setBatchSizes] = useState(() => {
    try { return { ...DEFAULT_BATCH_SIZES, ...JSON.parse(localStorage.getItem('mise-batch-sizes') || '{}') } } catch { return DEFAULT_BATCH_SIZES }
  })
  const [showBatchCounts, setShowBatchCounts] = useState(false)
  // The plan as a list (one product per line) or a grid of cards; kept between visits.
  const [planView, setPlanView] = useState(() => (localStorage.getItem('mise-plan-view') === 'grid' ? 'grid' : 'list'))
  useEffect(() => { try { localStorage.setItem('mise-plan-view', planView) } catch { /* storage blocked */ } }, [planView])
  // Display options kept across visits: "sold today" under on hand (off), "in oven"
  // under Finish batch (on), the "?" forecast breakdown (on).
  const [display, setDisplay] = useState(() => {
    const d = { soldToday: false, inOven: true, why: true }
    try { return { ...d, ...JSON.parse(localStorage.getItem('mise-display') || '{}') } } catch { return d }
  })
  const setDisplayOpt = (key, value) => setDisplay(d => ({ ...d, [key]: value }))
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [batchModalFocus, setBatchModalFocus] = useState(null)
  const [onHand, setOnHand] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mise-on-hand') || '{}') } catch { return {} }
  })
  const [sampleRows, setSampleRows] = useState(null)
  const [localSales, setLocalSales] = useState(() => {
    try { return withUniqueIds(JSON.parse(localStorage.getItem('mise-sales') || '[]')) } catch { return [] }
  })
  const [ovens, setOvens] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mise-ovens')) || [{ id: 1, name: 'Oven 1' }] } catch { return [{ id: 1, name: 'Oven 1' }] }
  })
  const [pickingFor, setPickingFor] = useState(null)   // product whose oven choices are showing
  const [bakes, setBakes] = useState(() => {   // batches in an oven now: { id, ovenId, name, qty, start, ready } (ms)
    try { return withUniqueIds(JSON.parse(localStorage.getItem('mise-bakes') || '[]')) } catch { return [] }
  })
  const [curves, setCurves] = useState(null)
  const [, setClockTick] = useState(0)   // re-plan each minute: sales are compared with the curve up to now

  // Demo mode
  const [demoPanel, setDemoPanel] = useState(false)   // the controls are showing
  const [demoOn, setDemoOn] = useState(false)         // they set the day and the model's inputs
  const [demoDate, setDemoDate] = useState(() => isoDate(new Date()))   // YYYY-MM-DD
  const [demoTemp, setDemoTemp] = useState(12)
  const [demoPrecip, setDemoPrecip] = useState(0)
  const [demoHoliday, setDemoHoliday] = useState(false)
  const [demoVacances, setDemoVacances] = useState(false)
  const [demoMinute, setDemoMinute] = useState(null)       // demo time of day; null = the real time

  const [explainFor, setExplainFor] = useState(null)     // product whose "?" is open
  const [explanation, setExplanation] = useState(null)   // { body, data } from /api/explain

  // Changing any model input turns demo mode on.
  const demoSet = set => value => { set(value); setDemoOn(true) }
  function handleDemoOff() {
    setDemoOn(false)
    setDemoDate(isoDate(new Date()))
    setDemoTemp(12)
    setDemoPrecip(0)
    setDemoHoliday(false)
    setDemoVacances(false)
    setDemoMinute(null)
  }

  // The day being planned: today, or in demo mode the date picked.
  const activeDate = demoOn ? parseIsoDate(demoDate) : new Date()
  const activeDateStr = isoDate(activeDate)
  const activeDow = (activeDate.getDay() + 6) % 7
  // The model's inputs, as sent to /api/predict and /api/explain.
  const modelBody = JSON.stringify(demoOn ? {
    date: activeDateStr,
    temp_c: demoTemp,
    precip_mm: demoPrecip,
    is_jour_ferie: demoHoliday ? 1 : 0,
    is_vacances: demoVacances ? 1 : 0,
  } : { date: activeDateStr })

  // Intraday sales curves, for run-out and start times
  useEffect(() => {
    fetch('/api/curves').then(r => r.json()).then(setCurves)
  }, [])

  // This browser's own copy of the data (saved.js also keeps it in the database)
  useEffect(() => {
    localStorage.setItem('mise-on-hand', JSON.stringify(onHand))
  }, [onHand])
  useEffect(() => {
    try { localStorage.setItem('mise-sales', JSON.stringify(localSales)) } catch { /* storage full or blocked */ }
  }, [localSales])
  useEffect(() => {
    try { localStorage.setItem('mise-display', JSON.stringify(display)) } catch { /* storage full or blocked */ }
  }, [display])
  useEffect(() => {
    try {
      localStorage.setItem('mise-ovens', JSON.stringify(ovens))
      localStorage.setItem('mise-bakes', JSON.stringify(bakes))
    } catch { /* storage full or blocked */ }
  }, [ovens, bakes])
  useEffect(() => {
    try {
      localStorage.setItem('mise-batch-mins', JSON.stringify(batchDurations))
      localStorage.setItem('mise-batch-sizes', JSON.stringify(batchSizes))
    } catch { /* storage full or blocked */ }
  }, [batchDurations, batchSizes])

  // The same data in the database, for this browser.
  useSavedData({ onHand, sales: localSales, ovens, bakes, batchMins: batchDurations, batchSizes }, s => {
    setOnHand(s.onHand)
    setLocalSales(s.sales)
    setOvens(s.ovens)
    setBakes(s.bakes)
    setBatchDurations(s.batchMins)
    setBatchSizes(s.batchSizes)
  })

  useEffect(() => {
    const id = setInterval(() => setClockTick(t => t + 1), 60_000)
    return () => clearInterval(id)
  }, [])

  // New day: clear the ↑/↓ adjustments. Sliders and switches leave them alone.
  useEffect(() => {
    setAdjustments({})
    fetch('/api/sample').then(r => r.json()).then(setSampleRows)
  }, [activeDateStr])

  // Forecast from the v2 model (on-hand is persisted separately, so it is not reset).
  // Demo off: the day at the model's default weather. Demo on: the controls are the inputs.
  useEffect(() => {
    let stale = false
    fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: modelBody,
    })
      .then(r => r.json())
      .then(data => { if (!stale && data.products) setForecast(data) })
    return () => { stale = true }
  }, [modelBody])

  // What drove each prediction: fetched only while a product's "?" is open.
  useEffect(() => {
    if (!explainFor || explanation?.body === modelBody) return
    let stale = false
    fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: modelBody,
    })
      .then(r => r.json())
      .then(data => { if (!stale && data.products) setExplanation({ body: modelBody, data }) })
    return () => { stale = true }
  }, [explainFor, modelBody, explanation])

  function handleAdjust(name, delta) {
    setAdjustments(a => ({ ...a, [name]: Math.max(-3, Math.min(3, (a[name] || 0) + delta)) }))
  }

  function handleOnHand(name, val) {
    setOnHand(h => ({ ...h, [name]: Math.max(0, val) }))
  }

  function handleStartBatch(name, qty, ovenId, batchMins) {
    const start = now.getTime()   // the demo clock in demo mode
    setBakes(b => [...b, { id: nextId(b), ovenId, name, qty, start, ready: start + batchMins * 60_000 }])
  }

  // Change what's in an oven. A different product bakes for its own batch time.
  function handleEditBake(id, name, qty) {
    setBakes(bs => bs.map(b => (b.id !== id ? b : {
      ...b, name, qty,
      ready: b.name === name ? b.ready : b.start + (batchDurations[name] || 120) * 60_000,
    })))
  }

  function handleTakeOut(bake) {
    setOnHand(h => ({ ...h, [bake.name]: (h[bake.name] || 0) + bake.qty }))
    setBakes(b => b.filter(x => x.id !== bake.id))
  }

  function handleAddOven() {
    setOvens(o => {
      const id = nextId(o)
      return [...o, { id, name: `Oven ${id}` }]
    })
  }

  function handleSale(name, price) {
    setOnHand(h => ({ ...h, [name]: Math.max(0, (h[name] || 0) - 1) }))
    setLocalSales(s => [...s, saleRow(nextId(s), name, Date.now(), 1, price)])
  }

  // Demo inputs against the same day at the default weather, as a whole percent.
  const demandPct = Math.round(((forecast?.vs_baseline ?? 1) - 1) * 100)

  // Plan each product for the whole day, opening to close, whatever the time now.
  const kind = curves ? dayKind(curves, activeDow) : null

  // The clock: the real time, or the demo time picked (on the demo date, if one is picked).
  const realNow = new Date()
  const demoClock = demoOn || demoMinute !== null
  const now = demoClock ? new Date(activeDate) : realNow
  if (demoClock) {
    const m = demoMinute ?? realNow.getHours() * 60 + realNow.getMinutes()
    now.setHours(Math.floor(m / 60), m % 60, 0, 0)
  }
  const planningToday = activeDateStr === isoDate(now)
  // Sales recorded today count against today's plan only.
  const soldToday = {}
  if (planningToday) {
    for (const s of localSales) {
      if (s.date === activeDateStr) soldToday[s.article] = (soldToday[s.article] || 0) + s.quantity
    }
  }

  // Batches in an oven now are on their way to the shelf, so today's plan counts them as stock.
  const inOven = {}
  if (planningToday) for (const b of bakes) inOven[b.name] = (inOven[b.name] || 0) + b.qty

  const rows = forecast && curves ? forecast.products.map(p => {
    const batchMins = batchDurations[p.name] || 120
    const batchSize = batchSizes[p.name] || 12
    const adjustment = adjustments[p.name] || 0
    const hand = onHand[p.name] || 0
    const plan = planProduct({
      curves,
      shares: curves.products[p.name][kind],
      dayQty: p.predicted_qty * (1 + adjustment * 0.1),
      onHand: hand + (inOven[p.name] || 0),
      fromMin: curves.open_min,
      batchMins,
      batchSize,
      sold: soldToday[p.name] || 0,
      nowMin: planningToday ? now.getHours() * 60 + now.getMinutes() : null,
    })
    return { name: p.name, product: p, adjustment, onHand: hand, inOven: inOven[p.name] || 0, batchMins, batchSize, plan }
  }) : []

  // Suggested oven schedule. Today, an oven with a batch in it is taken until that batch is ready.
  const busy = {}
  if (planningToday) for (const b of bakes) busy[b.ovenId] = [minuteOfDay(b.start), minuteOfDay(b.ready)]
  const schedule = curves ? scheduleBatches(rows, ovens, busy, curves.close_min) : []

  // Reorder animation: after each render, slide every row from where it was
  // to where it is now; a row that just stopped needing a bake glows green.
  const rowEls = useRef(new Map())
  const lastLayout = useRef(new Map())   // name -> { top, covered }
  useLayoutEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const layout = new Map()
    for (const r of rows) {
      const el = rowEls.current.get(r.name)
      if (!el) continue
      const now = { top: el.offsetTop - el.parentElement.offsetTop, covered: r.plan.toBake === 0 }   // within the list, so panels opening above don't count
      const before = lastLayout.current.get(r.name)
      layout.set(r.name, now)
      if (!before || reduce) continue
      const dy = before.top - now.top
      if (dy !== 0) {
        const z = dy < 0 ? 2 : 1   // the row going down passes over the others
        el.animate(
          [{ transform: `translateY(${dy}px)`, zIndex: z }, { transform: 'translateY(0)', zIndex: z }],
          { duration: 550, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        )
      }
      if (now.covered && !before.covered) {
        el.animate(
          [{ backgroundColor: '#EBF4EF' }, { backgroundColor: '#F5F4F2' }],   // --green-soft to --bg
          { duration: 1400, easing: 'ease-out' },
        )
      }
    }
    lastLayout.current = layout
  })

  // Whatever the sort, products in an oven now stay at the top, and the rest
  // with nothing left to bake go to the bottom.
  const sorted = [...rows].sort((a, b) => {
    const baking = (b.inOven > 0) - (a.inOven > 0)
    if (baking) return baking
    const covered = (a.plan.toBake === 0) - (b.plan.toBake === 0)
    if (covered) return covered
    if (sortBy === 'qty') return b.plan.toBake - a.plan.toBake
    return (a.plan.start ?? Infinity) - (b.plan.start ?? Infinity)
  })

  return (
    <>
      {rows.length > 0 && (
        page === 'kitchen' ? <KitchenPrintSheet schedule={schedule} ovens={ovens} date={activeDate} /> : <PrintSheet
          rows={sorted}
          dow={activeDow}
          date={activeDate}
          demo={demoOn ? { temp: demoTemp, precip: demoPrecip, holiday: demoHoliday, vacances: demoVacances } : null}
        />
      )}

      <div className="screen-ui">
      {showBatchModal && (
        <BatchModal
          batchDurations={batchDurations}
          setBatchDurations={setBatchDurations}
          batchSizes={batchSizes}
          setBatchSizes={setBatchSizes}
          focusName={batchModalFocus}
          onClose={() => { setShowBatchModal(false); setBatchModalFocus(null) }}
        />
      )}

      <div className="app-nav">
        <h1>MISE</h1>
        <div className="tab-bar">
          {[
            { key: 'plan',     label: 'Plan' },
            { key: 'kitchen',  label: 'Kitchen' },
            { key: 'sales',    label: 'Sales' },
            { key: 'settings', label: 'Settings' },
          ].map(({ key, label }) => (
            <button
              key={key}
              className={`tab-btn${page === key ? ' active' : ''}`}
              onClick={() => setPage(key)}
            >{label}</button>
          ))}
        </div>
      </div>

      {page === 'kitchen' && (
        <div className="k-time">
          <label>
            <span>Time</span>
            <input type="range" min="240" max="1320" step="5" value={minuteOfDay(now)}
              onChange={e => setDemoMinute(Number(e.target.value))} />
          </label>
          <span className="k-time-val">{fmtMin(minuteOfDay(now))}</span>
          <button className="demo-link" onClick={() => setDemoMinute(null)} disabled={demoMinute === null}>Back to live</button>
        </div>
      )}

      {page === 'plan' && (
        <div className="plan-subheader">
          <h2 className="day-label">
            Production Plan — {DAYS[activeDow]}
            {activeDateStr !== isoDate(realNow) && (
              <span className="day-label-date">
                {activeDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            )}
          </h2>
          <div className="sort-bar">
            <span className="sort-label">Sort by</span>
            {[
              { key: 'start',   label: 'Start time' },
              { key: 'qty',     label: 'Quantity' },
            ].map(({ key, label }) => (
              <button
                key={key}
                className={`sort-btn${sortBy === key ? ' active' : ''}`}
                onClick={() => setSortBy(key)}
              >{label}</button>
            ))}
            <div className="view-switch" role="group" aria-label="Layout">
              {[
                { key: 'list', label: 'List view', Icon: ListIcon },
                { key: 'grid', label: 'Grid view', Icon: GridIcon },
              ].map(({ key, label, Icon }) => (
                <button key={key} className={`view-btn${planView === key ? ' active' : ''}`}
                  onClick={() => setPlanView(key)} aria-pressed={planView === key} title={label} aria-label={label}>
                  <Icon />
                </button>
              ))}
            </div>
            <button className="print-btn" onClick={() => window.print()} title="Print production sheet">
              <PrintIcon />
            </button>
          </div>
        </div>
      )}

      {(page === 'plan' || page === 'kitchen') && (
        <DemoControls
          open={demoPanel}
          setOpen={setDemoPanel}
          active={demoClock}
          date={demoOn ? demoDate : activeDateStr} setDate={demoSet(setDemoDate)}
          temp={demoTemp} setTemp={demoSet(setDemoTemp)}
          precip={demoPrecip} setPrecip={demoSet(setDemoPrecip)}
          holiday={demoHoliday} setHoliday={demoSet(setDemoHoliday)}
          vacances={demoVacances} setVacances={demoSet(setDemoVacances)}
          demandPct={demoOn ? demandPct : 0}
          onOff={handleDemoOff}
          onResetOnHand={Object.values(onHand).some(v => v > 0) ? () => setOnHand({}) : null}
        />
      )}

      {page === 'plan' && (
        rows.length > 0 ? (
          <div className={`product-list${planView === 'grid' ? ' grid' : ''}`}>
            {sorted.map((r, i) => (
              <ProductRow
                key={r.name}
                rank={i + 1}
                product={r.product}
                plan={r.plan}
                adjustment={r.adjustment}
                onAdjust={delta => handleAdjust(r.name, delta)}
                batchMins={r.batchMins}
                onEditBatch={() => { setBatchModalFocus(r.name); setShowBatchModal(true) }}
                showBatchCounts={showBatchCounts}
                showSoldToday={display.soldToday}
                showInOven={display.inOven}
                showWhy={display.why}
                batchSize={r.batchSize}
                onHand={r.onHand}
                onHandChange={val => handleOnHand(r.name, val)}
                inOven={r.inOven}
                ovens={ovens}
                bakes={planningToday ? bakes : null}
                onStartBatch={(qty, ovenId) => handleStartBatch(r.name, qty, ovenId, r.batchMins)}
                onFinishBatch={handleTakeOut}
                nowMs={now.getTime()}
                picking={pickingFor === r.name}
                setPicking={open => setPickingFor(open ? r.name : null)}
                onGoKitchen={() => setPage('kitchen')}
                rowRef={el => { if (el) rowEls.current.set(r.name, el); else rowEls.current.delete(r.name) }}
                whyOpen={display.why && explainFor === r.name}
                onWhy={() => setExplainFor(f => (f === r.name ? null : r.name))}
                explanation={explanation?.body === modelBody ? explanation.data : null}
                date={activeDate}
              />
            ))}
          </div>
        ) : (
          <p className="loading">Loading forecast…</p>
        )
      )}

      {page === 'sales' && (
        <>
          <div className="quick-add-bar">
            <span className="quick-add-label">Quick add</span>
            {forecast ? forecast.products.map(p => (
              <button
                key={p.name}
                className="quick-add-btn"
                onClick={() => handleSale(p.name, p.unit_price_eur)}
              >
                + {titleCase(p.name)}
              </button>
            )) : null}
          </div>

          {localSales.length > 0 && (
            <div className="local-sales-note">
              {localSales.length} sale{localSales.length !== 1 ? 's' : ''} recorded this session
            </div>
          )}

          <table>
            <thead>
              <tr>
                <th>Date</th><th>Time</th><th>Article</th>
                <th>Qty</th><th>Unit price</th><th>Line total</th>
              </tr>
            </thead>
            <tbody>
              {sampleRows === null ? (
                <tr><td colSpan={6}>Loading…</td></tr>
              ) : [...localSales].reverse().concat(sampleRows).map((row, i) => (
                <tr key={i} className={row._local ? 'local-row' : ''}>
                  <td>{row.date}</td>
                  <td>{row.time}</td>
                  <td>{titleCase(row.article)}</td>
                  <td>{row.quantity}</td>
                  <td>{row.unit_price}</td>
                  <td>€{Number(row.line_total_eur).toFixed(2)}</td>
                </tr>
              ))}
              {sampleRows !== null && (
                <tr className="totals-row">
                  <td>Total</td><td /><td />
                  <td>{[...localSales, ...sampleRows].reduce((s, r) => s + r.quantity, 0)}</td>
                  <td />
                  <td>€{[...localSales, ...sampleRows].reduce((s, r) => s + Number(r.line_total_eur), 0).toFixed(2)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}

      {page === 'kitchen' && (
        rows.length > 0 ? (
          <KitchenTab
            ovens={ovens}
            bakes={bakes}
            schedule={schedule}
            isToday={planningToday}
            now={now.getTime()}
            onAddOven={handleAddOven}
            onRenameOven={(id, name) => setOvens(o => o.map(x => (x.id === id ? { ...x, name } : x)))}
            onRemoveOven={id => setOvens(o => o.filter(x => x.id !== id))}
            onTakeOut={handleTakeOut}
            onStartBatch={handleStartBatch}
            products={rows.map(r => r.name)}
            productMins={Object.fromEntries(rows.map(r => [r.name, r.batchMins]))}
            onEditBake={handleEditBake}
          />
        ) : (
          <p className="loading">Loading forecast…</p>
        )
      )}

      {page === 'settings' && (
        <div className="settings-page">
          <div className="settings-group">
            <div className="settings-group-label">Batch settings</div>
            <div className="settings-row">
              <span className="settings-row-name">Duration &amp; items per batch</span>
              <button className="settings-open-btn" onClick={() => setShowBatchModal(true)}>Edit</button>
            </div>
          </div>

          <div className="settings-group">
            <div className="settings-group-label">Display</div>
            <div className="settings-row">
              <div>
                <span className="settings-row-name">Show batch counts</span>
                <p className="settings-row-hint">Display "2× full · 1× half" on each product row</p>
              </div>
              <Toggle checked={showBatchCounts} onChange={setShowBatchCounts} />
            </div>
            <div className="settings-row">
              <div>
                <span className="settings-row-name">Show sold today</span>
                <p className="settings-row-hint">Display how many of each product have sold today, under on hand</p>
              </div>
              <Toggle checked={display.soldToday} onChange={v => setDisplayOpt('soldToday', v)} />
            </div>
            <div className="settings-row">
              <div>
                <span className="settings-row-name">Show in oven</span>
                <p className="settings-row-hint">Display how many of each product are in the oven, under Finish batch</p>
              </div>
              <Toggle checked={display.inOven} onChange={v => setDisplayOpt('inOven', v)} />
            </div>
            <div className="settings-row">
              <div>
                <span className="settings-row-name">Show forecast breakdown</span>
                <p className="settings-row-hint">Display the "?" next to each product that explains its forecast</p>
              </div>
              <Toggle checked={display.why} onChange={v => setDisplayOpt('why', v)} />
            </div>
          </div>
        </div>
      )}
      </div>
    </>
  )
}
