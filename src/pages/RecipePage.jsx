import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useRecipes } from '../hooks/useRecipes'
import { useToast } from '../hooks/useToast'
import { usePageTitle } from '../hooks/usePageTitle'
import { CATEGORY_META } from '../data/sampleRecipes'
import { formatDate, splitSteps } from '../lib/recipeText'
import styles from './RecipePage.module.css'

// Ticks last until the browser tab is closed, in case the phone locks mid-recipe.
const ticksKey = id => `recipekeeper_ticks_${id}`

function loadTicks(id) {
  try { return JSON.parse(sessionStorage.getItem(ticksKey(id))) || [] } catch { return [] }
}

export default function RecipePage({ id }) {
  const navigate = useNavigate()
  const showToast = useToast()
  const { recipes, getRecipeById, deleteRecipe, undoDelete } = useRecipes()
  const [ticked, setTicked] = useState(() => loadTicks(id))
  const [brokenImage, setBrokenImage] = useState(false)
  const recipe = getRecipeById(id)
  usePageTitle(recipe ? recipe.title : 'Recipe not found')

  if (!recipe) {
    return (
      <div className="container message-page">
        <h1>We couldn't find that recipe</h1>
        <p>It may have been deleted, or saved on a different device.</p>
        <Link to="/recipes" className="btn btn-primary">See all recipes</Link>
      </div>
    )
  }

  const meta = CATEGORY_META[recipe.category]
  const steps = splitSteps(recipe.instructions)
  const details = [
    ['Category', meta.label],
    ['Cuisine', recipe.cuisine],
    ['Type of dish', recipe.type],
    ['Added', formatDate(recipe.createdAt)],
  ].filter(([, value]) => value)

  function saveTicks(next) {
    setTicked(next)
    try { sessionStorage.setItem(ticksKey(id), JSON.stringify(next)) } catch { /* ticks just won't be remembered */ }
  }

  function handleDelete() {
    if (!confirm(`Delete “${recipe.title}”?`)) return
    const index = recipes.indexOf(recipe)
    if (!deleteRecipe(recipe.id)) {
      showToast({ message: "That didn't work. The recipe was not deleted." })
      return
    }
    navigate(`/category/${recipe.category}`)
    showToast({
      message: `“${recipe.title}” was deleted.`,
      actionLabel: 'Undo',
      onAction: () => undoDelete(recipe, index),
    })
  }

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to={`/category/${recipe.category}`} className="back-link">← {meta.label}</Link>
          <div className={styles.titleRow}>
            <div className={styles.titleText}>
              <h1>{recipe.title}</h1>
              <p>{recipe.source === 'manual' ? 'Family recipe' : 'From the web'}</p>
            </div>
            <Link to={`/edit/${recipe.id}`} className="btn btn-light">Edit recipe</Link>
          </div>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        <div className={styles.main}>
          {recipe.image && !brokenImage && (
            <img src={recipe.image} alt="" className={styles.image} onError={() => setBrokenImage(true)} />
          )}

          {recipe.description && <p className={styles.description}>{recipe.description}</p>}

          {recipe.url && (
            <a href={recipe.url} target="_blank" rel="noreferrer" className={`btn btn-light ${styles.original}`}>
              See the original website <span aria-hidden="true">↗</span>
            </a>
          )}

          {recipe.ingredients.length > 0 && (
            <section>
              <div className={styles.sectionHead}>
                <h2>Ingredients</h2>
                {ticked.length > 0 && (
                  <button type="button" className={styles.clear} onClick={() => saveTicks([])}>Clear ticks</button>
                )}
              </div>
              <ul className={styles.ingredients}>
                {recipe.ingredients.map((item, i) => (
                  <li key={i}>
                    <label className={styles.ingredient}>
                      <input
                        type="checkbox"
                        checked={ticked.includes(i)}
                        onChange={e => saveTicks(e.target.checked ? [...ticked, i] : ticked.filter(t => t !== i))}
                      />
                      <span>{item}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {steps.length > 0 && (
            <section>
              <div className={styles.sectionHead}><h2>Steps</h2></div>
              <ol className={styles.steps}>
                {steps.map((step, i) => <li key={i}>{step}</li>)}
              </ol>
            </section>
          )}

          {!recipe.ingredients.length && !steps.length && (
            <p>
              No ingredients or steps yet.{' '}
              <Link to={`/edit/${recipe.id}`} className={styles.inlineLink}>Add them</Link>
            </p>
          )}
        </div>

        <aside className={styles.sidebar} aria-label="About this recipe">
          <div className="card">
            <h2 className={styles.asideTitle}>Details</h2>
            <dl className={styles.details}>
              {details.map(([name, value]) => (
                <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
              ))}
              {recipe.tags.length > 0 && <div><dt>Tags</dt><dd>{recipe.tags.join(', ')}</dd></div>}
            </dl>
          </div>
          <button type="button" onClick={handleDelete} className="btn btn-danger">Delete recipe</button>
        </aside>
      </div>
    </>
  )
}
