// Stock planning: turns a day's forecast, an intraday sales curve and the
// stock on hand into run-out time, start time, units to bake and a batch
// schedule. Knows nothing about the forecast model; it only takes its number.

// Which curve a weekday (0 = Monday … 6 = Sunday) uses.
export function dayKind(curves, dow) {
  for (const [kind, dows] of Object.entries(curves.day_kinds)) {
    if (dows.includes(dow)) return kind
  }
  return 'weekday'
}

// Expected units sold in each minute of the day, as a function of the minute.
function demandRate(curves, shares, dayQty) {
  const { open_min: open, bin_min: bin } = curves
  return m => {
    const i = Math.floor((m - open) / bin)
    return i >= 0 && i < shares.length ? (dayQty * shares[i]) / bin : 0
  }
}

// Minute the shelf runs short by half a unit or more (so the rounded count
// is at least 1), starting with `stock` at `fromMin`. null: lasts the day.
function runOutMin(rate, stock, fromMin, closeMin) {
  let s = stock
  for (let m = fromMin; m < closeMin; m++) {
    s -= rate(m)
    if (s <= -0.5) return m
  }
  return null
}

/**
 * Plan one product for the rest of the day.
 *
 * curves     the /api/curves payload
 * shares     this product's curve for the day's kind
 * dayQty     forecast units for the whole day (after ↑/↓ adjustments)
 * onHand     units on the shelf now
 * fromMin    minute of the day to plan from (now, or opening for another day)
 * batchMins  time from starting a batch to it being on the shelf
 * batchSize  units per batch
 */
export function planProduct({ curves, shares, dayQty, onHand, fromMin, batchMins, batchSize }) {
  const close = curves.close_min
  const from = Math.max(fromMin, curves.open_min)
  const rate = demandRate(curves, shares, dayQty)

  let remaining = 0
  for (let m = from; m < close; m++) remaining += rate(m)

  const toBake = Math.max(0, Math.round(remaining - onHand))
  const runOut = runOutMin(rate, onHand, from, close)

  // Each batch has to be on the shelf by the time the stock before it runs out.
  const batches = []
  let stock = onHand
  let t = runOut
  while (t !== null && batches.length < 50) {
    batches.push({ start: t - batchMins, readyBy: t })
    stock += batchSize
    t = runOutMin(rate, stock, from, close)
  }

  return {
    remaining: Math.round(remaining),
    toBake,
    runOut,                                   // minute, or null when covered
    start: batches.length ? batches[0].start : null,
    batches,
  }
}

export function fmtMin(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
