import { useState, useEffect, useCallback } from 'react'
import './App.css'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const DEFAULT_BATCH_MINS = {
  'TRADITIONAL BAGUETTE': 120,
  'CROISSANT':             90,
  'PAIN AU CHOCOLAT':      90,
  'BANETTE':               120,
  'BAGUETTE':              120,
}

const DEFAULT_BATCH_SIZES = {
  'TRADITIONAL BAGUETTE': 12,
  'CROISSANT':             12,
  'PAIN AU CHOCOLAT':      12,
  'BANETTE':               12,
  'BAGUETTE':              12,
}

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

function startTime(sellH, sellM, batchMins) {
  const total = Math.max(sellH * 60 + sellM - batchMins, 6 * 60)
  return { h: Math.floor(total / 60), m: total % 60 }
}

function fmtBatch(mins) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

function Toggle({ checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-slider" />
    </label>
  )
}

function BatchModal({ batchDurations, setBatchDurations, batchSizes, setBatchSizes, onClose }) {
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
          <div key={name} className="modal-row">
            <span className="modal-row-name">{titleCase(name)}</span>
            <div className="modal-input-group">
              <input
                type="number" min="15" max="480"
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

function nextDateFor(dow) {
  const d = new Date()
  d.setDate(d.getDate() + (dow - (d.getDay() + 6) % 7 + 7) % 7)  // next such weekday, counting today
  return d
}

function rowNumbers(product, adjustment, onHand, batchMins, batchSize) {
  const forecastQty = Math.round(product.predicted_qty * (1 + adjustment * 0.1))
  const toBake = Math.max(0, forecastQty - onHand)
  const { full, half } = batchRec(toBake, batchSize)
  const start = startTime(product.sell_out_hour, product.sell_out_minute, batchMins)
  return { forecastQty, toBake, full, half, start }
}

function PrintSheet({ rows, dow, date, demo }) {
  const printedAt = new Date()
  const totals = rows.reduce((t, r) => ({
    forecast: t.forecast + r.forecastQty,
    onHand: t.onHand + r.onHand,
    toBake: t.toBake + r.toBake,
  }), { forecast: 0, onHand: 0, toBake: 0 })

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
            <th className="ps-c">Sells out</th>
            <th className="ps-r">Forecast</th>
            <th className="ps-r">On hand</th>
            <th className="ps-r ps-strong">To bake</th>
            <th>Batches</th>
            <th className="ps-c">Baked</th>
            <th className="ps-c">Done</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.name}>
              <td className="ps-num">{i + 1}</td>
              <td className="ps-name">
                {titleCase(r.name)}
                {r.adjustment !== 0 && (
                  <span className="ps-adj">{r.adjustment > 0 ? '+' : ''}{r.adjustment * 10}%</span>
                )}
              </td>
              <td className="ps-c ps-strong">{fmt(r.start.h, r.start.m)}</td>
              <td className="ps-c">{fmt(r.sellH, r.sellM)}</td>
              <td className="ps-r">{r.forecastQty}</td>
              <td className="ps-r">{r.onHand || '—'}</td>
              <td className="ps-r ps-strong ps-big">{r.toBake}</td>
              <td className="ps-batches">
                {[r.full > 0 && `${r.full}× full`, r.half > 0 && `${r.half}× half`].filter(Boolean).join(' + ') || '—'}
                <div className="ps-sub">{r.batchSize}/batch · {fmtBatch(r.batchMins)}</div>
              </td>
              <td className="ps-c"><span className="ps-line" /></td>
              <td className="ps-c"><span className="ps-box" /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            <td>Total</td>
            <td /><td />
            <td className="ps-r">{totals.forecast}</td>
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

function PencilIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}

function ProductRow({ rank, product, adjustment, onAdjust, batchMins, onBatchChange, showBatchCounts, batchSize, onHand, onHandChange, showSellout }) {
  const [editingBatch, setEditingBatch] = useState(false)
  const [draftMins, setDraftMins] = useState(batchMins)
  const [editingOnHand, setEditingOnHand] = useState(false)
  const [draftOnHand, setDraftOnHand] = useState(onHand)

  const adjQty = Math.round(product.predicted_qty * (1 + adjustment * 0.1))
  const needToBake = Math.max(0, adjQty - onHand)
  const hasOnHand = onHand > 0
  const displayQty = hasOnHand ? needToBake : adjQty
  const isUrgent = hasOnHand && onHand < adjQty * 0.15
  const isCovered = hasOnHand && needToBake === 0

  const { full, half } = batchRec(displayQty, batchSize)
  const start = startTime(product.sell_out_hour, product.sell_out_minute, batchMins)

  function saveBatch() {
    const v = Math.max(15, Math.min(480, Number(draftMins)))
    onBatchChange(v)
    setDraftMins(v)
    setEditingBatch(false)
  }

  function saveOnHand() {
    const v = Math.max(0, Number(draftOnHand) || 0)
    onHandChange(v)
    setDraftOnHand(v)
    setEditingOnHand(false)
  }

  const batchStr = [
    full > 0 && `${full}× full`,
    half > 0 && `${half}× half`,
  ].filter(Boolean).join(' · ')

  return (
    <div className="row">
      <div className="row-rank">{rank}</div>

      <div className="row-content">
        <div className="row-header">
          <span className="row-name">{titleCase(product.name)}</span>
          <span className="row-price">€{product.unit_price_eur.toFixed(2)}</span>
        </div>

        <div className="row-body">
          <div className="row-qty-block">
            <span className={`row-qty${isCovered ? ' covered' : ''}`}>
              {displayQty}
            </span>
            <div className="row-qty-meta">
              <span className="row-qty-unit">{hasOnHand ? 'to bake' : 'units'}</span>
              <div className="on-hand-row">
                {editingOnHand ? (
                  <span className="on-hand-edit">
                    <span className="on-hand-label">on hand</span>
                    <input
                      type="number" min="0"
                      value={draftOnHand}
                      onChange={e => setDraftOnHand(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveOnHand(); if (e.key === 'Escape') setEditingOnHand(false) }}
                      onBlur={saveOnHand}
                      autoFocus
                    />
                  </span>
                ) : (
                  <button className="on-hand-btn" onClick={() => { setDraftOnHand(onHand); setEditingOnHand(true) }}>
                    <span className="on-hand-label">on hand</span>
                    <span className={`on-hand-val${isUrgent ? ' urgent' : ''}`}>{onHand}</span>
                    <span className="on-hand-icon"><PencilIcon /></span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="row-info">
            {showBatchCounts && batchStr && (
              <div className="row-batch">{batchStr}</div>
            )}

            <div className="row-timing">
              {showSellout && (
                <>
                  <span>Sells out {fmt(product.sell_out_hour, product.sell_out_minute)}</span>
                  <span className="timing-sep">·</span>
                </>
              )}
              <span>Start <span className="timing-strong">{fmt(start.h, start.m)}</span></span>
              <span className="timing-sep">·</span>
              {editingBatch ? (
                <span className="batch-edit-inline">
                  <input
                    type="number" min="15" max="480"
                    value={draftMins}
                    onChange={e => setDraftMins(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveBatch()}
                    autoFocus
                  />
                  <span className="batch-unit">min</span>
                  <button className="save-btn" onClick={saveBatch}>Save</button>
                </span>
              ) : (
                <button
                  className="timing-edit"
                  onClick={() => { setDraftMins(batchMins); setEditingBatch(true) }}
                >
                  Batch {fmtBatch(batchMins)} · <PencilIcon />
                </button>
              )}
            </div>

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
  const [page, setPage] = useState('plan')
  const [forecast, setForecast] = useState(null)
  const [sortBy, setSortBy] = useState('start')
  const [adjustments, setAdjustments] = useState({})
  const [batchDurations, setBatchDurations] = useState(DEFAULT_BATCH_MINS)
  const [batchSizes, setBatchSizes] = useState(DEFAULT_BATCH_SIZES)
  const [showBatchCounts, setShowBatchCounts] = useState(false)
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [onHand, setOnHand] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mise-on-hand') || '{}') } catch { return {} }
  })
  const [sampleRows, setSampleRows] = useState(null)
  const [localSales, setLocalSales] = useState([])

  // Demo mode
  const [demoOpen, setDemoOpen] = useState(false)
  const [demoDow, setDemoDow] = useState(() => (new Date().getDay() + 6) % 7)
  const [demoTemp, setDemoTemp] = useState(12)
  const [demoPrecip, setDemoPrecip] = useState(0)
  const [demoHoliday, setDemoHoliday] = useState(false)
  const [demoVacances, setDemoVacances] = useState(false)

  const todayDow = (new Date().getDay() + 6) % 7
  const activeDow = demoOpen ? demoDow : todayDow

  // Persist on-hand to localStorage
  useEffect(() => {
    localStorage.setItem('mise-on-hand', JSON.stringify(onHand))
  }, [onHand])

  // New day: clear the ↑/↓ adjustments. Sliders and switches leave them alone.
  useEffect(() => {
    setAdjustments({})
    fetch('/api/sample').then(r => r.json()).then(setSampleRows)
  }, [activeDow])

  // Forecast from the v2 model (on-hand is persisted separately, so it is not reset).
  // Demo closed: the day at the model's default weather. Demo open: the controls are the inputs.
  useEffect(() => {
    const d = nextDateFor(activeDow)
    const pad = n => String(n).padStart(2, '0')
    const body = { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
    if (demoOpen) {
      body.temp_c = demoTemp
      body.precip_mm = demoPrecip
      body.is_jour_ferie = demoHoliday ? 1 : 0
      body.is_vacances = demoVacances ? 1 : 0
    }
    let stale = false
    fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
      .then(r => r.json())
      .then(data => { if (!stale && data.products) setForecast(data) })
    return () => { stale = true }
  }, [activeDow, demoOpen, demoTemp, demoPrecip, demoHoliday, demoVacances])

  function handleAdjust(name, delta) {
    setAdjustments(a => ({ ...a, [name]: Math.max(-3, Math.min(3, (a[name] || 0) + delta)) }))
  }

  function handleOnHand(name, val) {
    setOnHand(h => ({ ...h, [name]: Math.max(0, val) }))
  }

  function handleSale(name, price) {
    const now = new Date()
    const pad = n => String(n).padStart(2, '0')
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`
    setOnHand(h => ({ ...h, [name]: Math.max(0, (h[name] || 0) - 1) }))
    setLocalSales(s => [...s, {
      date: dateStr, time: timeStr, article: name,
      quantity: 1, unit_price: `€${price.toFixed(2)}`,
      line_total_eur: price.toFixed(2),
      _local: true,
    }])
  }

  // Demo inputs against the same day at the default weather, as a whole percent.
  const demandPct = Math.round(((forecast?.vs_baseline ?? 1) - 1) * 100)

  const sorted = forecast ? [...forecast.products].sort((a, b) => {
    if (sortBy === 'sellout')
      return (a.sell_out_hour * 60 + a.sell_out_minute) - (b.sell_out_hour * 60 + b.sell_out_minute)
    if (sortBy === 'qty') {
      const aq = Math.round(a.predicted_qty * (1 + (adjustments[a.name] || 0) * 0.1))
      const bq = Math.round(b.predicted_qty * (1 + (adjustments[b.name] || 0) * 0.1))
      return bq - aq
    }
    const aS = startTime(a.sell_out_hour, a.sell_out_minute, batchDurations[a.name] || 120)
    const bS = startTime(b.sell_out_hour, b.sell_out_minute, batchDurations[b.name] || 120)
    return (aS.h * 60 + aS.m) - (bS.h * 60 + bS.m)
  }) : []

  const printRows = sorted.map(p => {
    const batchMins = batchDurations[p.name] || 120
    const batchSize = batchSizes[p.name] || 12
    const adjustment = adjustments[p.name] || 0
    const hand = onHand[p.name] || 0
    return {
      name: p.name, adjustment, onHand: hand, batchMins, batchSize,
      sellH: p.sell_out_hour, sellM: p.sell_out_minute,
      ...rowNumbers(p, adjustment, hand, batchMins, batchSize),
    }
  })

  return (
    <>
      {forecast && (
        <PrintSheet
          rows={printRows}
          dow={activeDow}
          date={nextDateFor(activeDow)}
          demo={demoOpen ? { temp: demoTemp, precip: demoPrecip, holiday: demoHoliday, vacances: demoVacances } : null}
        />
      )}

      <div className="screen-ui">
      {showBatchModal && (
        <BatchModal
          batchDurations={batchDurations}
          setBatchDurations={setBatchDurations}
          batchSizes={batchSizes}
          setBatchSizes={setBatchSizes}
          onClose={() => setShowBatchModal(false)}
        />
      )}

      <div className="app-nav">
        <h1>MISE</h1>
        <div className="tab-bar">
          {[
            { key: 'plan',     label: 'Plan' },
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

      {page === 'plan' && (
        <div className="plan-subheader">
          <button
            className={`day-label-btn${demoOpen ? ' demo-active' : ''}`}
            onClick={() => setDemoOpen(o => !o)}
            title="Click to explore model parameters"
          >
            Production Plan — {DAYS[demoOpen ? demoDow : todayDow]}
            <span className="demo-caret">{demoOpen ? '▲' : '▼'}</span>
          </button>
          <div className="sort-bar">
            <span className="sort-label">Sort by</span>
            {[
              { key: 'start',   label: 'Start time' },
              { key: 'sellout', label: 'Sell-out' },
              { key: 'qty',     label: 'Quantity' },
            ].map(({ key, label }) => (
              <button
                key={key}
                className={`sort-btn${sortBy === key ? ' active' : ''}`}
                onClick={() => setSortBy(key)}
              >{label}</button>
            ))}
            <button className="print-btn" onClick={() => window.print()} title="Print production sheet">
              <PrintIcon />
            </button>
          </div>
        </div>
      )}

      {page === 'plan' && demoOpen && (
        <div className="demo-panel">
          <div className="demo-panel-label">Model parameters — demo mode</div>
          <div className="demo-grid">
            <label className="demo-field">
              <span className="demo-field-label">Day</span>
              <select
                value={demoDow}
                onChange={e => setDemoDow(Number(e.target.value))}
              >
                {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
            </label>
            <label className="demo-field">
              <span className="demo-field-label">Temperature</span>
              <div className="demo-slider-row">
                <input
                  type="range" min="-5" max="35" step="1"
                  value={demoTemp}
                  onChange={e => setDemoTemp(Number(e.target.value))}
                />
                <span className="demo-slider-val">{demoTemp}°C</span>
              </div>
            </label>
            <label className="demo-field">
              <span className="demo-field-label">Precipitation</span>
              <div className="demo-slider-row">
                <input
                  type="range" min="0" max="30" step="1"
                  value={demoPrecip}
                  onChange={e => setDemoPrecip(Number(e.target.value))}
                />
                <span className="demo-slider-val">{demoPrecip}mm</span>
              </div>
            </label>
            <label className="demo-field demo-toggle-field">
              <span className="demo-field-label">Public holiday</span>
              <Toggle checked={demoHoliday} onChange={setDemoHoliday} />
            </label>
            <label className="demo-field demo-toggle-field">
              <span className="demo-field-label">School holidays</span>
              <Toggle checked={demoVacances} onChange={setDemoVacances} />
            </label>
          </div>
          {demandPct !== 0 && (
            <div className="demo-effect">
              Demand {demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`} vs baseline
            </div>
          )}
        </div>
      )}

      {page === 'plan' && (
        forecast ? (
          <div className="product-list">
            {sorted.map((p, i) => (
              <ProductRow
                key={p.name}
                rank={i + 1}
                product={p}
                adjustment={adjustments[p.name] || 0}
                onAdjust={delta => handleAdjust(p.name, delta)}
                batchMins={batchDurations[p.name] || 120}
                onBatchChange={mins => setBatchDurations(d => ({ ...d, [p.name]: mins }))}
                showBatchCounts={showBatchCounts}
                batchSize={batchSizes[p.name] || 12}
                onHand={onHand[p.name] || 0}
                onHandChange={val => handleOnHand(p.name, val)}
                showSellout={sortBy === 'sellout'}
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
          </div>
        </div>
      )}
      </div>
    </>
  )
}
