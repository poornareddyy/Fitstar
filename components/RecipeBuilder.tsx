import { useState } from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { type Portion, type Food, fmt, portion, sum } from '@/lib/engine'
import { createRecipe, isServing, type Recipe } from '@/lib/food-planning'
import { searchFoods } from '@/lib/catalog'
import { Dialog } from './ui'

export function RecipeBuilder({
  index,
  close,
  save,
}: {
  index: Record<string, Food>
  close: () => void
  save: (recipe: Recipe) => void
}) {
  const [ingredients, setIngredients] = useState<Portion[]>([])
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Food>()
  const [grams, setGrams] = useState('')
  const [error, setError] = useState('')
  const needle = query.trim()
  const options = needle && !selected ? searchFoods(index, needle).slice(0, 12) : []
  function addIngredient() {
    if (!selected || !isServing(selected, 'g', Number(grams))) return
    setIngredients([...ingredients, { food_id: selected.id, unit: 'g', quantity: Number(grams) }])
    setSelected(undefined)
    setQuery('')
    setGrams('')
    setError('')
  }
  const totals = sum(ingredients.map((item) => portion(index[item.food_id], item.unit, item.quantity)))
  return (
    <Dialog title="Create a recipe" close={close} wide>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault()
          if (selected) return setError('Add the selected ingredient or clear it before saving.')
          const form = new FormData(event.currentTarget)
          try {
            save(
              createRecipe(
                {
                  name: String(form.get('name')),
                  cooked_grams: Number(form.get('cooked')),
                  serving_grams: Number(form.get('serving')),
                  serving_label: String(form.get('unit')),
                  ingredients,
                },
                index,
              ),
            )
          } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save recipe')
          }
        }}
      >
        <label>
          Recipe name
          <input name="name" placeholder="e.g. My moong dal" maxLength={80} required />
        </label>
        <div className="stack">
          <h3>Ingredients</h3>
          {ingredients.map((item, i) => (
            <div className="row" key={i}>
              <span>{index[item.food_id].name}</span>
              <div className="actions">
                <small>{fmt(item.quantity, 2)} g</small>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Remove ingredient ' + index[item.food_id].name}
                  onClick={() => setIngredients(ingredients.filter((_, j) => i !== j))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ))}
          {ingredients.length < 50 && (
            <div className="stack">
              <div className="search">
                <Search size={20} />
                <input
                  aria-label="Find an ingredient"
                  type="search"
                  placeholder="Find an ingredient"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setSelected(undefined)
                    setGrams('')
                  }}
                />
              </div>
              {!selected && needle && (
                <div className="recipe-options">
                  {options.length ? (
                    options.map((food) => (
                      <button
                        type="button"
                        key={food.id}
                        aria-label={food.name}
                        className="food-match"
                        onClick={() => {
                          setSelected(food)
                          setQuery(food.name)
                        }}
                      >
                        <span className="grow text-left">
                          <b>{food.name}</b>
                          <small>
                            {food.source} · {fmt(food.calories_per_100g, 1)} kcal / 100 g
                          </small>
                        </span>
                      </button>
                    ))
                  ) : (
                    <small>No matching ingredients.</small>
                  )}
                </div>
              )}
              {selected && (
                <div className="actions items-end">
                  <label className="grow">
                    Ingredient weight (g)
                    <input
                      type="number"
                      min=".01"
                      max="10000"
                      step="any"
                      value={grams}
                      onChange={(event) => setGrams(event.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!isServing(selected, 'g', Number(grams))}
                    onClick={addIngredient}
                  >
                    <Plus size={17} /> Add ingredient
                  </button>
                </div>
              )}
            </div>
          )}
          {!!ingredients.length && (
            <small>
              Whole recipe · {fmt(totals.calories)} kcal · {fmt(totals.protein, 1)} g protein
            </small>
          )}
        </div>
        <label>
          Cooked batch weight (g)
          <input name="cooked" type="number" min=".01" max="50000" step="any" required />
        </label>
        <div className="fields">
          <label>
            Serving name
            <input name="unit" placeholder="e.g. katori" maxLength={30} defaultValue="katori" required />
          </label>
          <label>
            One serving weight (g)
            <input name="serving" type="number" min=".01" max="50000" step="any" required />
          </label>
        </div>
        <small>
          Weigh the finished batch and one serving. FITSTAR uses those weights to calculate nutrients per
          portion.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!ingredients.length}>
          Save recipe
        </button>
      </form>
    </Dialog>
  )
}
