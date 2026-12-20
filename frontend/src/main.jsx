import { StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import Landing from './Landing'

// "/" is the landing page and "/#app" the app, so Back and reload both work.
const inApp = () => window.location.hash === '#app'

function Root() {
  const [showApp, setShowApp] = useState(inApp)
  useEffect(() => {
    const onHash = () => setShowApp(inApp())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  // The landing page may have been scrolled down; the app opens at its top.
  useLayoutEffect(() => { if (showApp) window.scrollTo(0, 0) }, [showApp])
  return showApp ? <App /> : <Landing />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>
)
