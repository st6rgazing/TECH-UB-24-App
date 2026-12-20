import { useEffect, useRef } from 'react'
import Toggle from './Toggle'
import { fmtMin } from './stock'

function FlaskIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7.5 14.5h9" />
    </svg>
  )
}

function Slider({ label, value, onChange, show, ...range }) {
  return (
    <label className="demo-field">
      <span>{label}</span>
      <span className="demo-value">{show}</span>
      <input type="range" value={value} onChange={e => onChange(Number(e.target.value))} {...range} />
    </label>
  )
}

// A button in the bottom-left corner that opens the demo inputs. Closing them
// keeps the scenario; the button stays filled in until "Back to live".
// setMinute is null where the time of day has no slider.
export default function DemoControls({
  open, setOpen, active, date, setDate, minute, setMinute, temp, setTemp, precip, setPrecip,
  holiday, setHoliday, vacances, setVacances, demandPct, onOff, onResetOnHand,
}) {
  const button = useRef(null)
  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  return (
    <div className="demo">
      <button ref={button} className={`demo-btn${active ? ' on' : ''}`} onClick={() => setOpen(!open)}
        aria-expanded={open} aria-label={active ? 'Demo mode, on' : 'Demo mode'} title="Demo mode">
        <FlaskIcon />
      </button>
      {open && (
        <div className="demo-panel" role="group" aria-label="Demo mode">
          <div className="demo-head">
            <h2>Demo mode</h2>
            <button className="demo-link" onClick={onOff} disabled={!active}>Back to live</button>
          </div>
          <label className="demo-field">
            <span>Date</span>
            <input type="date" value={date} onChange={e => { if (e.target.value) setDate(e.target.value) }} />
          </label>
          {setMinute && (
            <Slider label="Time" min="240" max="1320" step="5" value={minute} onChange={setMinute} show={fmtMin(minute)} />
          )}
          <Slider label="Temperature" min="-5" max="35" step="1" value={temp} onChange={setTemp} show={`${temp}°C`} />
          <Slider label="Rain" min="0" max="30" step="1" value={precip} onChange={setPrecip} show={`${precip} mm`} />
          <div className="demo-field"><span>Public holiday</span><Toggle label="Public holiday" checked={holiday} onChange={setHoliday} /></div>
          <div className="demo-field"><span>School holidays</span><Toggle label="School holidays" checked={vacances} onChange={setVacances} /></div>
          {demandPct !== 0 && (
            <p className="demo-effect">Demand {demandPct > 0 ? '+' : ''}{demandPct}% vs baseline</p>
          )}
          <button className="demo-link" onClick={onResetOnHand} disabled={!onResetOnHand}>Set all on hand to 0</button>
        </div>
      )}
    </div>
  )
}
