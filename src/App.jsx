import { useRef } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import Nav from './components/Nav'
import Home from './pages/Home'
import RecipeListPage from './pages/RecipeListPage'
import RecipePage from './pages/RecipePage'
import AddRecipePage from './pages/AddRecipePage'
import EditRecipePage from './pages/EditRecipePage'
import BackupPage from './pages/BackupPage'
import { usePageChange } from './hooks/usePageChange'
import { usePageTitle } from './hooks/usePageTitle'
import { CATEGORY_META } from './data/sampleRecipes'

// The key gives each category (and recipe) a fresh start, so filters don't carry over.
function CategoryRoute() {
  const { category } = useParams()
  if (!Object.hasOwn(CATEGORY_META, category)) return <NotFound />
  return <RecipeListPage key={category} category={category} />
}

function RecipeRoute() {
  const { id } = useParams()
  return <RecipePage key={id} id={id} />
}

function EditRoute() {
  const { id } = useParams()
  return <EditRecipePage key={id} id={id} />
}

function NotFound() {
  usePageTitle('Page not found')
  return (
    <div className="container message-page">
      <h1>We couldn't find that page</h1>
      <p>Your recipes are still safe.</p>
      <Link to="/" className="btn btn-primary">Go to the home page</Link>
    </div>
  )
}

export default function App() {
  const mainRef = useRef(null)
  usePageChange(mainRef)

  return (
    <>
      <button type="button" className="skip-link" onClick={() => mainRef.current?.focus()}>
        Skip to main content
      </button>
      <Nav />
      <main ref={mainRef} tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/recipes" element={<RecipeListPage />} />
          <Route path="/category/:category" element={<CategoryRoute />} />
          <Route path="/recipe/:id" element={<RecipeRoute />} />
          <Route path="/add" element={<AddRecipePage />} />
          <Route path="/edit/:id" element={<EditRoute />} />
          <Route path="/backup" element={<BackupPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  )
}
