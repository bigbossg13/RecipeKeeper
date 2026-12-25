import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import CardPhoto from '../components/CardPhoto'
import Dialog from '../components/Dialog'
import PhotoGallery from '../components/PhotoGallery'
import ShareDialog from '../components/ShareDialog'
import { useFamily } from '../hooks/useFamily'
import { useRecipes } from '../hooks/useRecipes'
import { useScale } from '../hooks/useScale'
import { useShopping } from '../hooks/useShopping'
import { useTicks } from '../hooks/useTicks'
import { useToast } from '../hooks/useToast'
import { usePageTitle } from '../hooks/usePageTitle'
import { CATEGORY_META } from '../data/sampleRecipes'
import { getPhoto } from '../lib/photos'
import { countOf, formatDate, splitSteps } from '../lib/recipeText'
import { canScale } from '../lib/scale'
import { openShareMenu, recipeText } from '../lib/share'
import styles from './RecipePage.module.css'

const AMOUNTS = [[0.5, 'Half'], [1, 'As written'], [2, 'Double'], [3, 'Triple']]

export default function RecipePage({ id }) {
  const navigate = useNavigate()
  const showToast = useToast()
  const { recipes, getRecipeById, updateRecipe, deleteRecipe, undoDelete } = useRecipes()
  const [ticked, setTick, clearTicks] = useTicks(id)
  const { factor, choose, scale } = useScale(id)
  const [dialog, setDialog] = useState('')
  const family = useFamily()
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

  const ingredients = scale(recipe.ingredients)
  const text = recipeText(recipe, ingredients)

  function toggleFavorite() {
    if (!updateRecipe(id, { favorite: !recipe.favorite })) {
      showToast({ message: "That couldn't be saved because this browser's storage is full." })
    }
  }

  async function handleSend() {
    const photos = (await Promise.all(recipe.photos.map(p => getPhoto(p).catch(() => null)))).filter(Boolean)
    if (!await openShareMenu({ title: recipe.title, text, photos })) setDialog('send')
  }

  function handleDelete() {
    const question = family.code ? `Delete “${recipe.title}” for the whole family?` : `Delete “${recipe.title}”?`
    if (!confirm(question)) return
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
        <div className={`${styles.actions} no-print`}>
          {steps.length > 0 && (
            <Link to={`/cook/${id}`} className="btn btn-primary"><span aria-hidden="true">🍳</span> Start cooking</Link>
          )}
          <button type="button" className="btn btn-light" aria-pressed={recipe.favorite} onClick={toggleFavorite}>
            <span className={styles.heart} aria-hidden="true">{recipe.favorite ? '♥' : '♡'}</span> Favorite
          </button>
          {ingredients.length > 0 && (
            <button type="button" className="btn btn-light" onClick={() => setDialog('shopping')}>
              <span aria-hidden="true">🛒</span> Shopping list
            </button>
          )}
          <button type="button" className="btn btn-light" onClick={() => window.print()}>
            <span aria-hidden="true">🖨️</span> Print
          </button>
          <button type="button" className="btn btn-light" onClick={handleSend}>
            <span aria-hidden="true">✉️</span> Send
          </button>
        </div>

        <div className={styles.main}>
          {recipe.image && !brokenImage && (
            <img src={recipe.image} alt="" className={`${styles.image} no-print`} onError={() => setBrokenImage(true)} />
          )}

          {recipe.description && <p className={styles.description}>{recipe.description}</p>}

          {recipe.url && (
            <a href={recipe.url} target="_blank" rel="noreferrer" className={`btn btn-light no-print ${styles.original}`}>
              See the original website <span aria-hidden="true">↗</span>
            </a>
          )}

          {recipe.photos.length > 0 && (
            <section>
              <div className={styles.sectionHead}><h2>Recipe card</h2></div>
              <div className="no-print"><PhotoGallery photos={recipe.photos} title={recipe.title} /></div>
              <div className={styles.printPhotos}>
                {recipe.photos.map(p => <CardPhoto key={p} id={p} alt="" />)}
              </div>
            </section>
          )}

          {ingredients.length > 0 && (
            <section>
              <div className={styles.sectionHead}>
                <h2>Ingredients</h2>
                {ticked.length > 0 && (
                  <button type="button" className={styles.clear} onClick={clearTicks}>Clear ticks</button>
                )}
              </div>
              {canScale(recipe.ingredients) && (
                <fieldset className={`${styles.amounts} no-print`}>
                  <legend>How much are you making?</legend>
                  {AMOUNTS.map(([value, label]) => (
                    <label key={value}>
                      <input type="radio" name="amount" checked={factor === value} onChange={() => choose(value)} />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <p role="status" className={styles.amountNote}>
                {factor !== 1 && `Showing ${factor === 0.5 ? 'half' : factor === 2 ? 'double' : 'triple'} the amounts. Lines without a number, and amounts in the steps, haven't changed.`}
              </p>
              <ul className="check-list">
                {ingredients.map((item, i) => (
                  <li key={i}>
                    <label>
                      <input
                        type="checkbox"
                        checked={ticked.includes(i)}
                        onChange={e => setTick(i, e.target.checked)}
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

          {!recipe.ingredients.length && !steps.length && !recipe.photos.length && (
            <p className="no-print">
              No ingredients or steps yet.{' '}
              <Link to={`/edit/${recipe.id}`} className={styles.inlineLink}>Add them</Link>
            </p>
          )}
        </div>

        <aside className={`${styles.sidebar} no-print`} aria-label="About this recipe">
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

      {dialog === 'send' && (
        <ShareDialog heading="Send this recipe" title={recipe.title} text={text} onClose={() => setDialog('')} />
      )}
      {dialog === 'shopping' && (
        <ShoppingDialog recipe={recipe} ingredients={ingredients} onClose={() => setDialog('')} />
      )}
    </>
  )
}

function ShoppingDialog({ recipe, ingredients, onClose }) {
  const navigate = useNavigate()
  const showToast = useToast()
  const { add } = useShopping()
  const [chosen, setChosen] = useState([])
  const all = chosen.length === ingredients.length

  function handleAdd() {
    const added = add(ingredients.filter((_, i) => chosen.includes(i)), recipe.title)
    onClose()
    showToast(added
      ? { message: `${countOf(chosen.length, 'thing')} added to your shopping list.`, actionLabel: 'See the list', onAction: () => navigate('/shopping') }
      : { message: "That couldn't be added because this browser's storage is full." })
  }

  return (
    <Dialog title="What do you need to buy?" onClose={onClose}>
      <div>
        <button type="button" className="btn btn-light" onClick={() => setChosen(all ? [] : ingredients.map((_, i) => i))}>
          {all ? 'Choose none' : 'Choose everything'}
        </button>
      </div>
      <ul className="check-list choose-list">
        {ingredients.map((item, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={chosen.includes(i)}
                onChange={e => setChosen(e.target.checked ? [...chosen, i] : chosen.filter(c => c !== i))}
              />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className={`btn btn-primary ${styles.addToList}`} disabled={!chosen.length} onClick={handleAdd}>
        {chosen.length ? `Add ${countOf(chosen.length, 'thing')} to my list` : 'Tap what you need'}
      </button>
    </Dialog>
  )
}
