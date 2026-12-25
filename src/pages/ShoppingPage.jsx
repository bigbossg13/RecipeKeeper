import { useState } from 'react'
import { Link } from 'react-router-dom'
import ShareDialog from '../components/ShareDialog'
import { usePageTitle } from '../hooks/usePageTitle'
import { useShopping } from '../hooks/useShopping'
import { useToast } from '../hooks/useToast'
import { countOf } from '../lib/recipeText'
import { openShareMenu } from '../lib/share'
import { groupByRecipe, shoppingText } from '../lib/shopping'
import styles from './ShoppingPage.module.css'

export default function ShoppingPage() {
  const { items, add, setDone, removeDone, replaceAll } = useShopping()
  const showToast = useToast()
  const [text, setText] = useState('')
  const [sharing, setSharing] = useState(false)
  usePageTitle('Shopping list')

  const left = items.filter(i => !i.done).length
  const groups = groupByRecipe(items)

  function handleAdd(e) {
    e.preventDefault()
    if (!text.trim()) return
    if (add([text.trim()])) setText('')
    else showToast({ message: "That couldn't be added because this browser's storage is full." })
  }

  function clearAway(remove, message) {
    const before = items
    remove()
    showToast({ message, actionLabel: 'Undo', onAction: () => replaceAll(before) })
  }

  async function handleSend() {
    if (!await openShareMenu({ title: 'Shopping list', text: shoppingText(items) })) setSharing(true)
  }

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to="/" className="back-link">← Home</Link>
          <h1>Shopping List</h1>
          <p>{items.length === 0 ? 'Nothing on it yet' : left === 0 ? 'You have everything' : `${countOf(left, 'thing')} to buy`}</p>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        <form className={`${styles.add} no-print`} onSubmit={handleAdd}>
          <label htmlFor="shopping-add">Add something</label>
          <div className={styles.addRow}>
            <input id="shopping-add" type="text" autoComplete="off" value={text} onChange={e => setText(e.target.value)} />
            <button type="submit" className="btn btn-primary">Add</button>
          </div>
        </form>

        {items.length === 0 && (
          <div className="message-page">
            <h2>Your list is empty</h2>
            <p>Open a recipe and choose “Shopping list” to add what you need.</p>
            <Link to="/recipes" className="btn btn-light">See all recipes</Link>
          </div>
        )}

        {groups.map(([from, list]) => (
          <section key={from}>
            {(from || groups.length > 1) && <h2 className={styles.groupTitle}>{from || 'Other things'}</h2>}
            <ul className="check-list">
              {list.map(item => (
                <li key={item.id}>
                  <label>
                    <input type="checkbox" checked={item.done} onChange={e => setDone(item.id, e.target.checked)} />
                    <span>{item.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {items.length > 0 && (
          <div className="button-row no-print">
            {left > 0 && <button type="button" className="btn btn-primary" onClick={handleSend}>Send this list</button>}
            <button type="button" className="btn btn-light" onClick={() => window.print()}>Print</button>
            {left < items.length && (
              <button type="button" className="btn btn-light" onClick={() => clearAway(removeDone, 'The ticked things were removed.')}>
                Remove ticked
              </button>
            )}
            <button type="button" className="btn btn-danger" onClick={() => clearAway(() => replaceAll([]), 'The list was cleared.')}>
              Clear the list
            </button>
          </div>
        )}
      </div>

      {sharing && (
        <ShareDialog heading="Send this list" title="Shopping list" text={shoppingText(items)} onClose={() => setSharing(false)} />
      )}
    </>
  )
}
