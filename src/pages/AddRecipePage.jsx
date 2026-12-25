import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { CATEGORIES } from '../data/sampleRecipes'
import { useRecipes } from '../hooks/useRecipes'
import { useToast } from '../hooks/useToast'
import { usePageTitle } from '../hooks/usePageTitle'
import RecipeForm from '../components/RecipeForm'

export default function AddRecipePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const showToast = useToast()
  const { addRecipe } = useRecipes()
  usePageTitle('Add a recipe')

  const source = params.get('type') === 'url' ? 'url' : 'manual'
  const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : ''

  function handleSave(recipe) {
    const id = addRecipe(recipe)
    if (!id) return false
    navigate(`/recipe/${id}`, { replace: true })
    showToast({ message: `“${recipe.title}” is saved.` })
    return true
  }

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to="/" className="back-link">← Home</Link>
          <h1>Add a Recipe</h1>
        </div>
      </div>
      <RecipeForm
        key={`${source}-${category}`}
        recipe={{ source, category }}
        draftKey="recipekeeper_draft_new"
        onSave={handleSave}
        submitLabel="Save recipe"
        backTo="/"
      />
    </>
  )
}
