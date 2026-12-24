import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Dev-only shader check page at /?shader-check. In production builds
// import.meta.env.DEV is the constant `false`, so the bundler drops this
// branch and the page's code isn't shipped at all.
const ShaderCheck = import.meta.env.DEV ? lazy(() => import('./dev/ShaderCheck')) : null
const showShaderCheck = new URLSearchParams(location.search).has('shader-check')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {ShaderCheck && showShaderCheck ? (
      <Suspense fallback={null}>
        <ShaderCheck />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
