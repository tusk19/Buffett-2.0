import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@fontsource-variable/geologica/wght.css'
import './index.css'
import { preloadPdfReader } from './local/pdfText'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

window.addEventListener('load', () => void preloadPdfReader())
