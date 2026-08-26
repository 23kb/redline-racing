import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

console.log('[REDLINE] build aug26-3 · welded collider + audio v3')

// No StrictMode on purpose: it double-invokes effects, which would double-create
// the Rapier vehicle controller and the audio graph. We want single, stable mounts.
createRoot(document.getElementById('root')).render(<App />)
