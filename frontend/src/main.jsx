import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import App from './App'
import Landing from './Landing'

// "/" is the landing page and "/#app" the app, so Back and reload both work.
const inApp = () => window.location.hash === '#app'

function Root() {
  const [showApp, setShowApp] = useState(inApp)
  const shown = useRef(showApp)       // what is on screen, for the hash listener
  const landingScroll = useRef(0)     // where the landing page was left
  const [returning, setReturning] = useState(false)

  useEffect(() => {
    let timer
    const onHash = () => {
      const next = inApp()
      if (next === shown.current) return   // "#how" only scrolls
      shown.current = next
      if (next) landingScroll.current = window.scrollY
      const swap = () => flushSync(() => { setShowApp(next); setReturning(!next) })

      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (still || !document.startViewTransition) return swap()

      // App.css moves the pieces. "arriving" lets the app build up piece by piece, this once only.
      clearTimeout(timer)
      document.documentElement.classList.toggle('arriving', next)
      timer = setTimeout(() => document.documentElement.classList.remove('arriving'), 2400)
      document.startViewTransition(swap).ready.catch(() => {})   // skipped, e.g. in a hidden tab
    }
    window.addEventListener('hashchange', onHash)
    return () => { window.removeEventListener('hashchange', onHash); clearTimeout(timer) }
  }, [])

  // The app opens at its top; Back returns to where the landing page was left.
  useLayoutEffect(() => {
    if (showApp) window.scrollTo({ top: 0, behavior: 'instant' })
    else if (returning) window.scrollTo({ top: landingScroll.current, behavior: 'instant' })
  }, [showApp, returning])
  return showApp ? <App /> : <Landing returning={returning} />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>
)
