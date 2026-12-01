import { useState, useEffect } from 'react'
import './App.css'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function App() {
  const [sampleRows, setSampleRows] = useState(null)
  const [form, setForm] = useState({
    hour: 10,
    day_of_week: 0,
    month: 6,
    temp_c: 15.0,
    precip_mm: 0.0,
  })
  const [result, setResult] = useState(null)

  useEffect(() => {
    fetch('/api/sample')
      .then(r => r.json())
      .then(setSampleRows)
  }, [])

  function handleChange(e) {
    const { id, value } = e.target
    setForm(f => ({ ...f, [id]: value }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hour:        parseInt(form.hour),
        day_of_week: parseInt(form.day_of_week),
        month:       parseInt(form.month),
        temp_c:      parseFloat(form.temp_c),
        precip_mm:   parseFloat(form.precip_mm),
      }),
    })
      .then(r => r.json())
      .then(setResult)
  }

  const recClass = result
    ? result.recommendation === 'FULL batch' ? 'full'
    : result.recommendation === 'HALF batch' ? 'half'
    : 'minimal'
    : ''

  return (
    <>
      <h1>MISE — Bakery Revenue Predictor</h1>
      <p>Predicts hourly revenue so the baker knows how much to prepare.</p>

      <h2>Sample: Bakery Sales Table</h2>
      <table>
        <thead>
          <tr><th>Date</th><th>Time</th><th>Article</th><th>Qty</th><th>Unit Price</th><th>Line total</th></tr>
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
              <td>Total</td>
              <td></td>
              <td></td>
              <td>{sampleRows.reduce((sum, row) => sum + row.quantity, 0)}</td>
              <td></td>
              <td>€{sampleRows.reduce((sum, row) => sum + Number(row.line_total_eur), 0).toFixed(2)}</td>
            </tr>
          )}
        </tbody>
      </table>

      <h2>Predict an Hour</h2>
      <form onSubmit={handleSubmit}>
        <label>
          Hour of day (6–20)
          <input type="number" id="hour" min="6" max="20"
            value={form.hour} onChange={handleChange} required />
        </label>
        <label>
          Day of week
          <select id="day_of_week" value={form.day_of_week} onChange={handleChange}>
            {DAYS.map((name, i) => (
              <option key={i} value={i}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Month (1–12)
          <input type="number" id="month" min="1" max="12"
            value={form.month} onChange={handleChange} required />
        </label>
        <label>
          Temperature (°C)
          <input type="number" id="temp_c" step="0.1"
            value={form.temp_c} onChange={handleChange} required />
        </label>
        <label>
          Precipitation (mm)
          <input type="number" id="precip_mm" step="0.1" min="0"
            value={form.precip_mm} onChange={handleChange} required />
        </label>
        <button type="submit">Predict</button>
      </form>

      {result && (
        <div className="result">
          <div className="revenue">Predicted revenue: €{result.predicted_revenue_eur}</div>
          <div className={`rec ${recClass}`}>Recommendation: {result.recommendation}</div>
        </div>
      )}
    </>
  )
}
