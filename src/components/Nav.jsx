import { Link, NavLink } from 'react-router-dom'
import { CATEGORIES, CATEGORY_META } from '../data/sampleRecipes'
import styles from './Nav.module.css'

export default function Nav() {
  return (
    <header className={styles.bar}>
      <nav className={`container ${styles.nav}`} aria-label="Main">
        <Link to="/" className={styles.logo}>
          <span className={styles.logoIcon} aria-hidden="true">🍊</span>
          RecipeKeeper
        </Link>

        <div className={styles.categories}>
          {CATEGORIES.map(cat => (
            <NavLink
              key={cat}
              to={`/category/${cat}`}
              className={({ isActive }) => `${styles.catLink} ${isActive ? styles.active : ''}`}
            >
              <span className={styles.catEmoji} aria-hidden="true">{CATEGORY_META[cat].emoji}</span>
              {CATEGORY_META[cat].label}
            </NavLink>
          ))}
        </div>

        <Link to="/add" className={styles.addBtn}>+ Add Recipe</Link>
      </nav>
    </header>
  )
}
