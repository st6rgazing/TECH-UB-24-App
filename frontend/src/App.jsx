import { useState, useEffect } from 'react'
import './App.css'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const DEFAULT_BATCH_MINS = {
  'TRADITIONAL BAGUETTE': 120,
  'CROISSANT':             90,
  'PAIN AU CHOCOLAT':      90,
  'BANETTE':               120,
  'BAGUETTE':              120,
}

function fmt(h, m) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function titleCase(s) {
  return s.split(' ').map(w => w[0] + w.slice(1).toLowerCase()).join(' ')
}

function batchRec(qty) {
  const full = Math.floor(qty / 12)
  const half = qty % 12 >= 6 ? 1 : 0
  return { full, half, total: full * 12 + half * 6 }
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

function ProductCard({ rank, product, adjustment, onAdjust, batchMins, onBatchChange }) {
  const [editing, setEditing] = useState(false)
  const [draftMins, setDraftMins] = useState(batchMins)

  const adjQty = Math.round(product.predicted_qty * (1 + adjustment * 0.1))
  const { full, half, total } = batchRec(adjQty)
  const start = startTime(product.sell_out_hour, product.sell_out_minute, batchMins)

  function saveEdit() {
    const v = Math.max(15, Math.min(480, Number(draftMins)))
    onBatchChange(v)
    setDraftMins(v)
    setEditing(false)
  }

  return (
    <div className="card">
      <div className="card-top">
        <span className="rank">#{rank}</span>
        <span className="product-name">{titleCase(product.name)}</span>
        <span className="unit-price">€{product.unit_price_eur.toFixed(2)}</span>
      </div>

      <div className="qty-row">
        <span className="qty-num">{adjQty}</span>
        <span className="qty-label">units today</span>
      </div>

      <div className="batch-rec">
        {full > 0 && <span className="batch-tag">{full}× full <span className="batch-size">(12)</span></span>}
        {half > 0 && <span className="batch-tag">{half}× half <span className="batch-size">(6)</span></span>}
        {total !== adjQty && <span className="batch-approx">≈ {total} made</span>}
      </div>

      <div className="sellout-row">
        <span className="sellout-label">
          Sells out ~{fmt(product.sell_out_hour, product.sell_out_minute)}
        </span>
        <div className="adj-btns">
          <button
            className="adj-btn up"
            onClick={() => onAdjust(1)}
            disabled={adjustment >= 3}
            title="Need more — increase estimate"
          >↑</button>
          <button
            className="adj-btn down"
            onClick={() => onAdjust(-1)}
            disabled={adjustment <= -3}
            title="Too much — decrease estimate"
          >↓</button>
        </div>
      </div>

      {adjustment !== 0 && (
        <div className={`adj-signal ${adjustment > 0 ? 'up' : 'down'}`}>
          {adjustment > 0
            ? `+${adjustment * 10}% demand signal applied`
            : `${adjustment * 10}% demand signal applied`}
        </div>
      )}

      <div className="start-row">
        <span>Start baking <strong>{fmt(start.h, start.m)}</strong></span>
        {editing ? (
          <span className="batch-edit">
            <input
              type="number" min="15" max="480"
              value={draftMins}
              onChange={e => setDraftMins(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveEdit()}
              autoFocus
            />
            <span className="batch-unit">min</span>
            <button className="save-btn" onClick={saveEdit}>Save</button>
          </span>
        ) : (
          <button className="edit-btn" onClick={() => { setDraftMins(batchMins); setEditing(true) }}>
            {fmtBatch(batchMins)} · edit
          </button>
        )}
      </div>
    </div>
  )
}

export default function App() {
  const [forecast, setForecast] = useState(null)
  const [sortBy, setSortBy] = useState('urgency')
  const [adjustments, setAdjustments] = useState({})
  const [batchDurations, setBatchDurations] = useState(DEFAULT_BATCH_MINS)
  const [sampleRows, setSampleRows] = useState(null)

  const todayDow = (new Date().getDay() + 6) % 7

  useEffect(() => {
    fetch(`/api/daily-forecast?dow=${todayDow}`)
      .then(r => r.json())
      .then(data => {
        setForecast(data)
        setAdjustments(Object.fromEntries(data.products.map(p => [p.name, 0])))
      })
    fetch('/api/sample').then(r => r.json()).then(setSampleRows)
  }, [])

  function handleAdjust(name, delta) {
    setAdjustments(a => ({ ...a, [name]: Math.max(-3, Math.min(3, (a[name] || 0) + delta)) }))
  }

  const sorted = forecast ? [...forecast.products].sort((a, b) => {
    if (sortBy === 'price') return b.unit_price_eur - a.unit_price_eur
    if (sortBy === 'sellout')
      return (a.sell_out_hour * 60 + a.sell_out_minute) - (b.sell_out_hour * 60 + b.sell_out_minute)
    // urgency = earliest start-baking time
    const aS = startTime(a.sell_out_hour, a.sell_out_minute, batchDurations[a.name] || 120)
    const bS = startTime(b.sell_out_hour, b.sell_out_minute, batchDurations[b.name] || 120)
    return (aS.h * 60 + aS.m) - (bS.h * 60 + bS.m)
  }) : []

  return (
    <>
      <div className="plan-header">
        <div className="header-title">
          <h1>MISE</h1>
          <p className="day-label">Production Plan — {DAYS[todayDow]}</p>
        </div>
        <div className="sort-bar">
          <span className="sort-label">Sort</span>
          {[
            { key: 'urgency', label: 'Urgency' },
            { key: 'sellout', label: 'Sell-out' },
            { key: 'price',   label: 'Price' },
          ].map(({ key, label }) => (
            <button
              key={key}
              className={`sort-btn${sortBy === key ? ' active' : ''}`}
              onClick={() => setSortBy(key)}
            >{label}</button>
          ))}
        </div>
      </div>

      {forecast ? (
        <div className="card-grid">
          {sorted.map((p, i) => (
            <ProductCard
              key={p.name}
              rank={i + 1}
              product={p}
              adjustment={adjustments[p.name] || 0}
              onAdjust={delta => handleAdjust(p.name, delta)}
              batchMins={batchDurations[p.name] || 120}
              onBatchChange={mins => setBatchDurations(d => ({ ...d, [p.name]: mins }))}
            />
          ))}
        </div>
      ) : (
        <p className="loading">Loading forecast…</p>
      )}

      <h2>Recent Sales</h2>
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
          ) : sampleRows.map((row, i) => (
            <tr key={i}>
              <td>{row.date}</td>
              <td>{row.time}</td>
              <td>{row.article}</td>
              <td>{row.quantity}</td>
              <td>{row.unit_price}</td>
              <td>€{Number(row.line_total_eur).toFixed(2)}</td>
            </tr>
          ))}
          {sampleRows !== null && (
            <tr className="totals-row">
              <td>Total</td><td /><td />
              <td>{sampleRows.reduce((s, r) => s + r.quantity, 0)}</td>
              <td />
              <td>€{sampleRows.reduce((s, r) => s + Number(r.line_total_eur), 0).toFixed(2)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  )
}
