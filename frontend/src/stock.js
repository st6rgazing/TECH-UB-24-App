// Stock planning: turns a day's forecast, an intraday sales curve and the
// stock on hand into run-out time, start time, units to bake and a batch
// schedule. Knows nothing about the forecast model; it only takes its number.

// Starting points, until the baker changes them.
export const DEFAULT_BATCH_MINS = {
  'TRADITIONAL BAGUETTE': 120,
  'CROISSANT':             90,
  'PAIN AU CHOCOLAT':      90,
  'BANETTE':               120,
  'BAGUETTE':              120,
}

export const DEFAULT_BATCH_SIZES = {
  'TRADITIONAL BAGUETTE': 12,
  'CROISSANT':             12,
  'PAIN AU CHOCOLAT':      12,
  'BANETTE':               12,
  'BAGUETTE':              12,
}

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
 * sold       units already sold today (0 when planning another day)
 * nowMin     minute of the day now, when planning today; null otherwise
 */
export function planProduct({ curves, shares, dayQty, onHand, fromMin, batchMins, batchSize, sold = 0, nowMin = null }) {
  const close = curves.close_min
  const from = Math.max(fromMin, curves.open_min)
  const forecastRate = demandRate(curves, shares, dayQty)
  const demandFrom = start => {
    let s = 0
    for (let m = start; m < close; m++) s += forecastRate(m)
    return s
  }

  // What is sold has used up that much of the day's demand. When sales run
  // ahead of the curve, the rest of the day is still expected to sell what
  // the curve says it will, so each extra sale raises the amount to bake.
  const dayDemand = demandFrom(from)
  const curveLeft = nowMin === null ? 0 : demandFrom(Math.max(from, nowMin))
  const remaining = Math.max(0, dayDemand - sold, curveLeft)

  const toBake = Math.max(0, Math.round(remaining - onHand))

  // The shelf over the whole day: what was sold counts as stock that was
  // there, and the day sells what has sold plus what is still to sell.
  const scale = dayDemand > 0 ? (sold + remaining) / dayDemand : 1
  const rate = demandRate(curves, shares, dayQty * scale)
  const startStock = onHand + sold
  const runOut = runOutMin(rate, startStock, from, close)

  // Each batch has to be on the shelf by the time the stock before it runs out.
  const batches = []
  let stock = startStock
  let t = runOut
  while (t !== null && batches.length < 50) {
    batches.push({ start: t - batchMins, readyBy: t })
    stock += batchSize
    t = runOutMin(rate, stock, from, close)
  }

  return {
    remaining: Math.round(remaining),         // units still to sell today
    sold,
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
