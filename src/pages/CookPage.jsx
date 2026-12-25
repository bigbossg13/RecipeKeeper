import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../hooks/usePageTitle'
import { useRecipes } from '../hooks/useRecipes'
import { useScale } from '../hooks/useScale'
import { useTicks } from '../hooks/useTicks'
import { useWakeLock } from '../hooks/useWakeLock'
import { splitSteps } from '../lib/recipeText'
import styles from './CookPage.module.css'

const placeKey = id => `recipekeeper_cooking_${id}`

function loadPlace(id) {
  try { return Number(sessionStorage.getItem(placeKey(id))) || 0 } catch { return 0 }
}

// One thing at a time in large text: the ingredients first, then each step.
export default function CookPage({ id }) {
  const navigate = useNavigate()
  const { getRecipeById } = useRecipes()
  const recipe = getRecipeById(id)
  const { scale } = useScale(id)
  const [ticked, setTicked] = useTicks(id)
  const [place, setPlace] = useState(() => loadPlace(id))
  const contentRef = useRef(null)
  const awake = useWakeLock(true)
  usePageTitle(recipe ? `Cooking ${recipe.title}` : 'Recipe not found')

  const steps = recipe ? splitSteps(recipe.instructions) : []
  const hasIngredients = Boolean(recipe?.ingredients.length)
  const total = steps.length + (hasIngredients ? 1 : 0)
  const now = Math.min(Math.max(place, 0), Math.max(total - 1, 0))
  const stepIndex = hasIngredients ? now - 1 : now
  const isLast = now >= total - 1

  function goTo(next) {
    setPlace(next)
    // Remembered in case the phone locks or the page reloads mid-recipe.
    try { sessionStorage.setItem(placeKey(id), String(next)) } catch { /* starts from the beginning instead */ }
    window.scrollTo(0, 0)
    contentRef.current?.focus({ preventScroll: true })
  }

  function finish() {
    try { sessionStorage.removeItem(placeKey(id)) } catch { /* nothing to clear */ }
    navigate(`/recipe/${id}`, { replace: true })
  }

  useEffect(() => {
    function onKey(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' && !isLast) goTo(now + 1)
      if (e.key === 'ArrowLeft' && now > 0) goTo(now - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!recipe || !total) {
    return (
      <div className="container message-page">
        <h1>{recipe ? 'This recipe has no steps yet' : "We couldn't find that recipe"}</h1>
        <Link to={recipe ? `/recipe/${id}` : '/recipes'} className="btn btn-primary">
          {recipe ? 'Back to the recipe' : 'See all recipes'}
        </Link>
      </div>
    )
  }

  const ingredients = (
    <ul className={styles.ingredients}>
      {scale(recipe.ingredients).map((item, i) => (
        <li key={i}>
          <label>
            <input type="checkbox" checked={ticked.includes(i)} onChange={e => setTicked(i, e.target.checked)} />
            <span>{item}</span>
          </label>
        </li>
      ))}
    </ul>
  )

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <h1>{recipe.title}</h1>
        <Link to={`/recipe/${id}`} replace className="btn btn-light">Stop cooking</Link>
      </div>

      <div ref={contentRef} tabIndex={-1} className={styles.content} aria-live="polite">
        {stepIndex < 0 ? (
          <>
            <h2>Get these ready</h2>
            {ingredients}
          </>
        ) : (
          <>
            <h2>Step {stepIndex + 1} of {steps.length}</h2>
            <p className={styles.step}>{steps[stepIndex]}</p>
          </>
        )}
      </div>

      {stepIndex >= 0 && hasIngredients && (
        <details className={styles.more}>
          <summary>See the ingredients</summary>
          {ingredients}
        </details>
      )}

      <div className={styles.bottom}>
        {awake && <p>The screen will stay on while you cook.</p>}
        <div className={styles.buttons}>
          <button type="button" className="btn btn-light" disabled={now === 0} onClick={() => goTo(now - 1)}>← Back</button>
          {isLast
            ? <button type="button" className="btn btn-primary" onClick={finish}>All done</button>
            : <button type="button" className="btn btn-primary" onClick={() => goTo(now + 1)}>Next →</button>}
        </div>
      </div>
    </div>
  )
}
