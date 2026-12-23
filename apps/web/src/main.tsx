import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { initObservability } from './lib/observability.ts'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Không tìm thấy phần tử #root trong index.html')
}

initObservability()

// React 19: root API mới (createRoot), API render cũ đã bị gỡ bỏ.
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
