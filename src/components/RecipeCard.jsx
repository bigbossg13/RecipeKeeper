import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_META, TYPE_EMOJI } from '../data/sampleRecipes'
import CardPhoto from './CardPhoto'
import styles from './RecipeCard.module.css'

export default function RecipeCard({ recipe, headingLevel: Heading = 'h2', showCategory = false }) {
  const [brokenImage, setBrokenImage] = useState('')
  const hasPhoto = recipe.image && recipe.image !== brokenImage
  const meal = CATEGORY_META[recipe.category]
  const placeholder = (
    <span className={styles.placeholder} aria-hidden="true">{TYPE_EMOJI[recipe.type] || meal.emoji}</span>
  )
  const badges = [showCategory && meal.label, recipe.cuisine, recipe.type].filter(b => b && b !== 'Other')

  return (
    <Link to={`/recipe/${recipe.id}`} className={styles.card}>
      <div className={styles.imageArea}>
        {hasPhoto ? (
          <img
            src={recipe.image}
            alt=""
            loading="lazy"
            className={styles.image}
            onError={() => setBrokenImage(recipe.image)}
          />
        ) : recipe.photos.length > 0 ? (
          <CardPhoto id={recipe.photos[0]} alt="" className={styles.image} fallback={placeholder} />
        ) : placeholder}
      </div>

      <div className={styles.content}>
        <Heading className={styles.title}>{recipe.title}</Heading>
        {recipe.description && <p className={styles.description}>{recipe.description}</p>}
        <p className={styles.source}>
          {recipe.source === 'manual' ? 'Family recipe' : 'From the web'}
          {recipe.favorite && <span className={styles.favorite} role="img" aria-label="Favorite">♥</span>}
        </p>
        {badges.length > 0 && (
          <div className={styles.meta}>
            {badges.map(b => <span key={b} className={styles.badge}>{b}</span>)}
          </div>
        )}
      </div>
    </Link>
  )
}
