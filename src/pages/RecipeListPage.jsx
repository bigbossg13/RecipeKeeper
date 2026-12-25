import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CATEGORY_META } from '../data/sampleRecipes'
import { useRecipes } from '../hooks/useRecipes'
import { usePageTitle } from '../hooks/usePageTitle'
import { countOf, dateValue } from '../lib/recipeText'
import RecipeCard from '../components/RecipeCard'
import styles from './RecipeListPage.module.css'

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'alpha-asc', label: 'Name, A to Z' },
  { value: 'alpha-desc', label: 'Name, Z to A' },
  { value: 'cuisine', label: 'Cuisine' },
  { value: 'type', label: 'Type of dish' },
]

const byTitle = (a, b) => a.title.localeCompare(b.title)

const SORTERS = {
  newest: (a, b) => dateValue(b.createdAt) - dateValue(a.createdAt),
  oldest: (a, b) => dateValue(a.createdAt) - dateValue(b.createdAt),
  'alpha-asc': byTitle,
  'alpha-desc': (a, b) => byTitle(b, a),
  cuisine: byTitle,
  type: byTitle,
}

function matches(recipe, words) {
  const text = [recipe.title, recipe.description, recipe.cuisine, recipe.type, ...recipe.tags, ...recipe.ingredients]
    .join(' ')
    .toLowerCase()
  return words.every(word => text.includes(word))
}

const optionsFor = (recipes, field) =>
  [...new Set(recipes.map(r => r[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b))

// One category's recipes, or every recipe when no category is given.
export default function RecipeListPage({ category }) {
  const { recipes } = useRecipes()
  // Choices live in the address, so the Back button returns to the same list.
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') || '')

  const meta = category ? CATEGORY_META[category] : null
  const title = meta ? meta.label : 'All Recipes'
  usePageTitle(title)

  const sortBy = SORTERS[params.get('sort')] ? params.get('sort') : 'newest'
  const cuisine = params.get('cuisine') || ''
  const type = params.get('type') || ''
  const onlyFavorites = params.get('favorites') === '1'
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)

  const inCategory = category ? recipes.filter(r => r.category === category) : recipes
  const shown = inCategory
    .filter(r => matches(r, words) && (!cuisine || r.cuisine === cuisine) && (!type || r.type === type) && (!onlyFavorites || r.favorite))
    .sort(SORTERS[sortBy])
  const cuisines = optionsFor(inCategory, 'cuisine')
  const types = optionsFor(inCategory, 'type')
  const isFiltered = Boolean(words.length || cuisine || type || onlyFavorites)
  const matchesElsewhere = category && words.length
    ? recipes.filter(r => r.category !== category && matches(r, words)).length
    : 0

  function setParam(name, value) {
    // Read from the address itself: `params` is out of date when two changes come close together.
    const next = new URLSearchParams(window.location.hash.split('?')[1])
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  function handleSearch(value) {
    setSearch(value)
    setParam('q', value)
  }

  function showAll() {
    setSearch('')
    setParams(sortBy === 'newest' ? {} : { sort: sortBy }, { replace: true })
  }

  const addLink = category ? `/add?category=${category}` : '/add'

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to="/" className="back-link">← Home</Link>
          <div className={styles.titleRow}>
            <span className={styles.emoji} aria-hidden="true">{meta ? meta.emoji : '📖'}</span>
            <div>
              <h1>{title}</h1>
              <p>{countOf(inCategory.length, 'recipe')}</p>
            </div>
          </div>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        {inCategory.length > 0 && (
          <div className={styles.controls} role="search" aria-label="Find a recipe">
            <div className={`${styles.control} ${styles.searchControl}`}>
              <label htmlFor="list-search">Search {meta ? meta.label.toLowerCase() : 'all recipes'}</label>
              <input
                id="list-search"
                type="search"
                autoComplete="off"
                value={search}
                onChange={e => handleSearch(e.target.value)}
              />
            </div>
            <div className={styles.control}>
              <label htmlFor="list-sort">Sort by</label>
              <select id="list-sort" value={sortBy} onChange={e => setParam('sort', e.target.value)}>
                {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            {(cuisines.length > 1 || cuisine) && (
              <Filter id="list-cuisine" label="Cuisine" all="All cuisines" options={cuisines} value={cuisine} onChange={v => setParam('cuisine', v)} />
            )}
            {(types.length > 1 || type) && (
              <Filter id="list-type" label="Type of dish" all="All types" options={types} value={type} onChange={v => setParam('type', v)} />
            )}
            {(inCategory.some(r => r.favorite) || onlyFavorites) && (
              <label className={styles.favorites}>
                <input type="checkbox" checked={onlyFavorites} onChange={e => setParam('favorites', e.target.checked ? '1' : '')} />
                Only favorites
              </label>
            )}
          </div>
        )}

        <div className={styles.status}>
          <p role="status">{isFiltered && `Showing ${shown.length} of ${countOf(inCategory.length, 'recipe')}`}</p>
          {isFiltered && (
            <button type="button" className="btn btn-light" onClick={showAll}>Show all again</button>
          )}
        </div>

        {shown.length === 0 && (
          <div className="message-page">
            <h2>{isFiltered ? 'No recipes match' : 'No recipes here yet'}</h2>
            {matchesElsewhere > 0 && (
              <Link to={`/recipes?q=${encodeURIComponent(search)}`} className="btn btn-primary">
                See {countOf(matchesElsewhere, 'match', 'matches')} in other categories
              </Link>
            )}
            {!isFiltered && <Link to={addLink} className="btn btn-primary">Add the first one</Link>}
          </div>
        )}

        {shown.length > 0 && (sortBy === 'cuisine' || sortBy === 'type'
          ? <GroupedGrid recipes={shown} groupBy={sortBy} showCategory={!category} />
          : <Grid recipes={shown} showCategory={!category} />)}
      </div>
    </>
  )
}

function Filter({ id, label, all, options, value, onChange }) {
  const choices = !value || options.includes(value) ? options : [...options, value]
  return (
    <div className={styles.control}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{all}</option>
        {choices.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

function Grid({ recipes, headingLevel, showCategory }) {
  return (
    <div className={styles.grid}>
      {recipes.map(r => (
        <RecipeCard key={r.id} recipe={r} headingLevel={headingLevel} showCategory={showCategory} />
      ))}
    </div>
  )
}

function GroupedGrid({ recipes, groupBy, showCategory }) {
  const groups = useMemo(() => {
    const map = new Map()
    for (const r of recipes) {
      const key = r[groupBy] || 'Other'
      map.set(key, [...(map.get(key) || []), r])
    }
    // "Other" goes last.
    return [...map].sort(([a], [b]) => (a === 'Other') - (b === 'Other') || a.localeCompare(b))
  }, [recipes, groupBy])

  return groups.map(([group, items]) => (
    <section key={group} className={styles.group}>
      <h2 className={styles.groupTitle}>{group}</h2>
      <Grid recipes={items} headingLevel="h3" showCategory={showCategory} />
    </section>
  ))
}
