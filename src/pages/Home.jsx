import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CATEGORIES, CATEGORY_META } from '../data/sampleRecipes'
import { useRecipes } from '../hooks/useRecipes'
import { usePageTitle } from '../hooks/usePageTitle'
import { countOf } from '../lib/recipeText'
import { lastBackupDate, recipesNotBackedUp } from '../lib/storage'
import styles from './Home.module.css'

export default function Home() {
  const { recipes } = useRecipes()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  usePageTitle('')

  const unsaved = recipesNotBackedUp(recipes, lastBackupDate()).length

  function handleSearch(e) {
    e.preventDefault()
    const q = search.trim()
    navigate(q ? `/recipes?q=${encodeURIComponent(q)}` : '/recipes')
  }

  return (
    <>
      <div className={`banner ${styles.hero}`}>
        <div className={`container ${styles.heroRow}`}>
          <div className={styles.heroContent}>
            <h1 className={styles.heroTitle}>Your Kitchen, Your Story</h1>
            <form className={styles.search} role="search" onSubmit={handleSearch}>
              <label htmlFor="home-search">Find a recipe</label>
              <div className={styles.searchRow}>
                <input
                  id="home-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Try “chicken”"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                <button type="submit" className="btn btn-light">Search</button>
              </div>
            </form>
          </div>
          <div className={styles.heroDecor} aria-hidden="true">
            <span>🍳</span><span>🥗</span><span>🍰</span><span>🥘</span>
          </div>
        </div>
      </div>

      <section className={`container ${styles.section}`}>
        <h2 className={styles.sectionTitle}>Your recipes</h2>
        <div className={styles.categoryList}>
          {CATEGORIES.map(cat => (
            <CategoryRow
              key={cat}
              to={`/category/${cat}`}
              emoji={CATEGORY_META[cat].emoji}
              name={CATEGORY_META[cat].label}
              description={CATEGORY_META[cat].description}
              count={recipes.filter(r => r.category === cat).length}
            />
          ))}
          <CategoryRow to="/recipes" emoji="📖" name="All Recipes" description="Everything in one list" count={recipes.length} />
        </div>
      </section>

      <section className={`container ${styles.section}`}>
        <h2 className={styles.sectionTitle}>Add a recipe</h2>
        <div className={styles.addOptions}>
          <div className={`card ${styles.addOption}`}>
            <span className={styles.addIcon} aria-hidden="true">🔗</span>
            <h3>From a website</h3>
            <p>Paste the link and we'll fill in what we can.</p>
            <Link to="/add?type=url" className="btn btn-primary">Add from a website</Link>
          </div>
          <div className={`card ${styles.addOption}`}>
            <span className={styles.addIcon} aria-hidden="true">📝</span>
            <h3>A family recipe</h3>
            <p>Type it in just as it's written on the card.</p>
            <Link to="/add?type=manual" className="btn btn-primary">Write a recipe</Link>
          </div>
        </div>
      </section>

      <section className={`container ${styles.section}`}>
        <div className={`card ${styles.backup}`}>
          <div>
            <h2 className={styles.backupTitle}>Keep your recipes safe</h2>
            <p>
              {unsaved > 0
                ? `You have ${countOf(unsaved, 'recipe')} without a backup copy.`
                : 'Recipes are kept only on this device. A backup copy protects them.'}
            </p>
          </div>
          <Link to="/backup" className="btn btn-light">{unsaved > 0 ? 'Save a backup' : 'Backups'}</Link>
        </div>
      </section>
    </>
  )
}

function CategoryRow({ to, emoji, name, description, count }) {
  return (
    <Link to={to} className={styles.categoryRow}>
      <span className={styles.categoryEmoji} aria-hidden="true">{emoji}</span>
      <span className={styles.categoryInfo}>
        <span className={styles.categoryName}>{name}</span>
        <span className={styles.categoryDesc}>{description}</span>
      </span>
      <span className={styles.recipeCount}>{countOf(count, 'recipe')}</span>
      <span className={styles.arrow} aria-hidden="true">›</span>
    </Link>
  )
}
