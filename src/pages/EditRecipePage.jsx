import { useNavigate, Link } from 'react-router-dom'
import { useRecipes } from '../hooks/useRecipes'
import { useToast } from '../hooks/useToast'
import { usePageTitle } from '../hooks/usePageTitle'
import RecipeForm from '../components/RecipeForm'

export default function EditRecipePage({ id }) {
  const navigate = useNavigate()
  const showToast = useToast()
  const { getRecipeById, updateRecipe } = useRecipes()
  const recipe = getRecipeById(id)
  usePageTitle(recipe ? `Edit ${recipe.title}` : 'Recipe not found')

  if (!recipe) {
    return (
      <div className="container message-page">
        <h1>We couldn't find that recipe</h1>
        <Link to="/recipes" className="btn btn-primary">See all recipes</Link>
      </div>
    )
  }

  function handleSave(changes) {
    if (!updateRecipe(id, changes)) return false
    navigate(`/recipe/${id}`, { replace: true })
    showToast({ message: 'Your changes are saved.' })
    return true
  }

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to={`/recipe/${id}`} className="back-link">← Back to recipe</Link>
          <h1>Edit Recipe</h1>
        </div>
      </div>
      <RecipeForm
        recipe={recipe}
        draftKey={`recipekeeper_draft_${id}`}
        onSave={handleSave}
        submitLabel="Save changes"
        backTo={`/recipe/${id}`}
        isEdit
      />
    </>
  )
}
