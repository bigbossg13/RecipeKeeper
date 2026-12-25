import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import RecipesProvider from './components/RecipesProvider.jsx'
import ToastProvider from './components/ToastProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <RecipesProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </RecipesProvider>
    </HashRouter>
  </StrictMode>,
)
