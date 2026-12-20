import { useEffect, useState } from 'react'
import baguette from './pastries/baguette.webp'
import { DEFAULT_BATCH_MINS, DEFAULT_BATCH_SIZES, dayKind, fmtMin, planProduct } from './stock'

const PRODUCT = 'TRADITIONAL BAGUETTE'
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const TODAY = (new Date().getDay() + 6) % 7

// The next date, from today on, that falls on this weekday (0 = Monday).
function nextDate(dow) {
  const d = new Date()
  d.setDate(d.getDate() + (dow - TODAY + 7) % 7)
  return d.toLocaleDateString('en-CA')   // YYYY-MM-DD
}

async function loadWeek() {
  const json = async (url, opts) => {
    const r = await fetch(url, opts)
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    return r.json()
  }
  const [curves, ...forecasts] = await Promise.all([
    json('/api/curves'),
    ...DAYS.map((_, dow) => json('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: nextDate(dow) }),
    })),
  ])
  return forecasts.map((f, dow) => planProduct({
    curves,
    shares: curves.products[PRODUCT][dayKind(curves, dow)],
    dayQty: f.products.find(p => p.name === PRODUCT).predicted_qty,
    onHand: 0,
    fromMin: curves.open_min,
    batchMins: DEFAULT_BATCH_MINS[PRODUCT],
    batchSize: DEFAULT_BATCH_SIZES[PRODUCT],
  }))
}

// One product's plan for any day of the coming week, worked out as the app does.
export default function Glance() {
  const [dow, setDow] = useState(TODAY)
  const [week, setWeek] = useState(null)
  useEffect(() => { loadWeek().then(setWeek, () => {}) }, [])   // no forecast: the dashes stay

  const plan = week?.[dow]
  const toBake = plan ? plan.toBake : '–'
  const start = plan?.start != null ? fmtMin(plan.start) : '–'

  return (
    <figure className="landing-example">
      <img className="landing-example-pastry" src={baguette} alt="" />
      <div className="landing-example-name">Traditional Baguette</div>
      <div className="glance-days" role="group" aria-label="Day to plan">
        {DAYS.map((day, i) => (
          <button key={day} aria-label={day} aria-pressed={i === dow} onClick={() => setDow(i)}>
            {day.slice(0, 3)}
          </button>
        ))}
      </div>
      <dl aria-live="polite">
        {/* The key restarts the fade when a number changes. */}
        <div><dt>To bake</dt><dd key={toBake}>{toBake}</dd></div>
        <div><dt>On hand</dt><dd>0</dd></div>
        <div><dt>Start</dt><dd key={start}>{start}</dd></div>
      </dl>
      <figcaption>Pick a day to see its forecast</figcaption>
    </figure>
  )
}
