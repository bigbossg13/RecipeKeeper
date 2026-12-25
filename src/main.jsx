import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import FamilyProvider from './components/FamilyProvider.jsx'
import RecipesProvider from './components/RecipesProvider.jsx'
import ShoppingProvider from './components/ShoppingProvider.jsx'
import ToastProvider from './components/ToastProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <RecipesProvider>
        <FamilyProvider>
          <ShoppingProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </ShoppingProvider>
        </FamilyProvider>
      </RecipesProvider>
    </HashRouter>
  </StrictMode>,
)
