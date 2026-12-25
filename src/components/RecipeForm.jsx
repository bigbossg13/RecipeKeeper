import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES, CATEGORY_META, CUISINES, RECIPE_TYPES } from '../data/sampleRecipes'
import { fetchRecipe } from '../lib/fetchRecipe'
import PhotoPicker from './PhotoPicker'
import { countOf, normalizeUrl, splitIngredients } from '../lib/recipeText'
import styles from './RecipeForm.module.css'

const EMPTY = {
  source: 'manual', url: '', title: '', category: '', cuisine: '', type: '',
  ingredients: '', instructions: '', description: '', image: '', tags: '', photos: [],
}

// The form works in plain text: ingredients and steps are typed one per line.
function toForm(recipe) {
  const form = { ...EMPTY }
  for (const key of Object.keys(EMPTY)) if (recipe[key] != null) form[key] = recipe[key]
  if (Array.isArray(form.ingredients)) form.ingredients = form.ingredients.join('\n')
  if (Array.isArray(form.tags)) form.tags = form.tags.join(', ')
  return form
}

function loadDraft(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
function storeDraft(key, form) {
  try {
    if (form) localStorage.setItem(key, JSON.stringify(form))
    else localStorage.removeItem(key)
  } catch { /* a draft is only a safety net */ }
}

const FIELD_ORDER = ['url', 'title', 'category', 'image']

export default function RecipeForm({ recipe, draftKey, onSave, submitLabel, backTo, isEdit = false }) {
  const [initial] = useState(() => toForm(recipe))
  const [draft] = useState(() => loadDraft(draftKey))
  const [form, setForm] = useState(() => (draft ? { ...initial, ...draft, source: initial.source } : initial))
  const [draftRestored, setDraftRestored] = useState(Boolean(draft))
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [lookup, setLookup] = useState({ busy: false, message: '' })
  const [filledIn, setFilledIn] = useState({})
  const formRef = useRef(null)
  const lookupId = useRef(0)

  const isDirty = Object.keys(EMPTY).some(key => key !== 'source' && String(form[key]) !== String(initial[key]))

  // Keep a draft while typing, so a wrong tap or a closed tab doesn't lose the recipe.
  useEffect(() => {
    storeDraft(draftKey, isDirty ? form : null)
  }, [isDirty, draftKey, form])

  function set(field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }))
  }

  const setPhotos = change => setForm(prev => ({ ...prev, photos: change(prev.photos) }))

  function startOver() {
    storeDraft(draftKey, null)
    lookupId.current++
    setForm({ ...initial, source: form.source })
    setDraftRestored(false)
    setErrors({})
    setLookup({ busy: false, message: '' })
  }

  async function handleLookup(link) {
    const url = normalizeUrl(link)
    if (!url) {
      setErrors(prev => ({ ...prev, url: "That doesn't look like a web link. It should look like www.site.com/recipe." }))
      return
    }
    const id = ++lookupId.current
    set('url', url)
    setLookup({ busy: true, message: 'Reading the website. This can take up to half a minute…' })

    const found = await fetchRecipe(url)
    if (id !== lookupId.current) return

    const values = {
      title: found.title,
      category: found.category,
      cuisine: found.cuisine,
      type: found.type,
      ingredients: found.ingredients.join('\n'),
      instructions: found.steps.join('\n'),
      description: found.description,
      image: found.image,
    }
    // Fill in blanks, and replace what an earlier lookup put there, but never what was typed.
    setForm(prev => {
      const next = { ...prev }
      for (const [key, value] of Object.entries(values)) {
        if (value && (!prev[key].trim() || prev[key] === filledIn[key])) next[key] = value
      }
      return next
    })
    setFilledIn(values)
    setErrors({})
    setLookup({ busy: false, message: describeResult(found) })
  }

  function handleLinkPaste(e) {
    const link = e.clipboardData.getData('text')
    if (form.title.trim() || !normalizeUrl(link)) return
    e.preventDefault()
    handleLookup(link)
  }

  function validate() {
    const found = {}
    if (form.source === 'url') {
      if (form.url.trim() && !normalizeUrl(form.url)) {
        found.url = "That doesn't look like a web link. It should look like www.site.com/recipe."
      } else if (!form.url.trim() && !isEdit) {
        found.url = 'Paste the link to the recipe, or choose “Write it myself” above.'
      }
    }
    if (!form.title.trim()) found.title = 'Give the recipe a name.'
    if (!form.category) found.category = 'Choose where this recipe belongs.'
    if (form.image.trim() && !normalizeUrl(form.image)) {
      found.image = "That doesn't look like a web link. You can leave this blank."
    }
    return found
  }

  function handleSubmit(e) {
    e.preventDefault()
    const found = validate()
    setErrors(found)
    const first = FIELD_ORDER.find(name => found[name])
    if (first) {
      const field = formRef.current.querySelector(`#recipe-${first}`)
      const details = field.closest('details')
      if (details) details.open = true
      field.focus()
      field.scrollIntoView({ block: 'center' })
      return
    }

    const saved = onSave({
      ...form,
      title: form.title.trim(),
      url: normalizeUrl(form.url),
      image: normalizeUrl(form.image),
      ingredients: splitIngredients(form.ingredients),
      instructions: form.instructions.trim(),
      description: form.description.trim(),
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
    })
    if (saved) storeDraft(draftKey, null)
    else setSaveError("Your recipe couldn't be saved because this browser's storage is full or turned off. What you typed is still here.")
  }

  function handleCancel(e) {
    if (isDirty && !confirm('Leave without saving? What you typed will be lost.')) {
      e.preventDefault()
      return
    }
    storeDraft(draftKey, null)
  }

  const ingredientCount = splitIngredients(form.ingredients).length
  const field = { form, errors, set }

  return (
    <form ref={formRef} className={`container ${styles.form}`} onSubmit={handleSubmit} noValidate>
      {draftRestored && (
        <div className={styles.notice} role="status">
          <span>We kept what you were typing last time.</span>
          <button type="button" className="btn btn-light" onClick={startOver}>
            {isEdit ? 'Undo those changes' : 'Start a new one'}
          </button>
        </div>
      )}

      {!isEdit && (
        <fieldset className={styles.modes}>
          <legend>Where is the recipe from?</legend>
          {[['url', '🔗', 'From a website'], ['manual', '📝', 'Write it myself']].map(([value, icon, label]) => (
            <label key={value} className={styles.mode}>
              <input
                type="radio"
                name="source"
                value={value}
                checked={form.source === value}
                onChange={() => { set('source', value); setErrors({}) }}
              />
              <span aria-hidden="true">{icon}</span> {label}
            </label>
          ))}
        </fieldset>
      )}

      {form.source === 'url' && (
        <div className="card">
          <Field name="url" label="Link to the recipe" hint="Copy the link from the website, then paste it here." {...field}>
            {props => (
              <div className={styles.urlRow}>
                <input
                  {...props}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck="false"
                  onPaste={handleLinkPaste}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleLookup(form.url) } }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={lookup.busy}
                  onClick={() => handleLookup(form.url)}
                >
                  {lookup.busy ? 'Reading…' : 'Get the recipe'}
                </button>
              </div>
            )}
          </Field>
          <p className={lookup.message ? styles.lookup : undefined} role="status">{lookup.message}</p>
        </div>
      )}

      {(form.source === 'manual' || isEdit || form.photos.length > 0) && (
        <div className={`card ${styles.photoCard}`}>
          <h2>Photo of the recipe card <span className={styles.optional}>(optional)</span></h2>
          <p className={styles.hint}>
            Have it on paper? Take a picture, then just give it a name and a category. You don't have to type the rest.
          </p>
          <PhotoPicker photos={form.photos} onChange={setPhotos} />
        </div>
      )}

      <div className={`card ${styles.fields}`}>
        <Field name="title" label="Recipe name" {...field}>
          {props => <input {...props} type="text" autoComplete="off" />}
        </Field>

        <div className={styles.row3}>
          <Field name="category" label="Category" {...field}>
            {props => (
              <select {...props}>
                <option value="">Choose one…</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
              </select>
            )}
          </Field>
          <Field name="cuisine" label="Cuisine" optional {...field}>
            {props => <Choices {...props} options={CUISINES} />}
          </Field>
          <Field name="type" label="Type of dish" optional {...field}>
            {props => <Choices {...props} options={RECIPE_TYPES} />}
          </Field>
        </div>

        <Field
          name="ingredients"
          label="Ingredients"
          hint="Put each one on its own line. You can paste a whole list."
          {...field}
        >
          {props => <textarea {...props} rows={Math.min(20, Math.max(7, ingredientCount + 2))} />}
        </Field>

        <Field
          name="instructions"
          label="Steps"
          hint="Put each step on its own line. We'll number them for you."
          {...field}
        >
          {props => <textarea {...props} rows={8} />}
        </Field>

        <details className={styles.more} open={isEdit && Boolean(initial.description || initial.image || initial.tags)}>
          <summary>More details (optional)</summary>
          <div className={styles.fields}>
            <Field name="description" label="Description or story" {...field}>
              {props => <textarea {...props} rows={3} />}
            </Field>
            <Field name="image" label="Link to a photo" {...field}>
              {props => <input {...props} type="text" inputMode="url" autoComplete="off" autoCapitalize="none" />}
            </Field>
            <Field name="tags" label="Tags" hint="Put a comma between them, like: quick, holiday" {...field}>
              {props => <input {...props} type="text" autoComplete="off" />}
            </Field>
          </div>
        </details>
      </div>

      {saveError && <p className={styles.error} role="alert">{saveError}</p>}

      <div className={styles.submitRow}>
        <Link to={backTo} className="btn btn-light" onClick={handleCancel}>Cancel</Link>
        <button type="submit" className="btn btn-primary">{submitLabel}</button>
      </div>
    </form>
  )
}

function describeResult(found) {
  const parts = [
    found.title && 'the name',
    found.image && 'a photo',
    found.ingredients.length && countOf(found.ingredients.length, 'ingredient'),
    found.steps.length && countOf(found.steps.length, 'step'),
  ].filter(Boolean)
  const paste = 'Copy them from the website and paste them below.'

  if (!parts.length) {
    const reason = found.limited
      ? "We've reached today's limit for reading websites. The link is kept, and you can try again tomorrow. Or type"
      : "That website wouldn't let us read the recipe. The link is kept. Type"
    return reason
      + ' the name, then copy the ingredients and steps from the website and paste them below.'
  }
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
  const missing = [!found.ingredients.length && 'ingredients', !found.steps.length && 'steps'].filter(Boolean)
  return missing.length
    ? `We found ${list}, but not the ${missing.join(' or ')}. ${paste}`
    : `We found ${list}. Check it looks right, then press Save.`
}

function Field({ name, label, hint, optional, form, errors, set, children }) {
  const id = `recipe-${name}`
  const error = errors[name]
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}{optional && <span className={styles.optional}> (optional)</span>}</label>
      {hint && <p id={`${id}-hint`} className={styles.hint}>{hint}</p>}
      {children({
        id,
        value: form[name],
        onChange: e => set(name, e.target.value),
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {error && <p id={`${id}-error`} className={styles.error}>{error}</p>}
    </div>
  )
}

function Choices({ options, ...props }) {
  const list = !props.value || options.includes(props.value) ? options : [...options, props.value]
  return (
    <select {...props}>
      <option value="">Not sure</option>
      {list.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  )
}
