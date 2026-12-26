import { useMemo, useState } from 'react'
import {
  Search,
  ExternalLink,
  ChevronRight,
  Plus,
  Trash2,
  Bookmark,
  Sunrise,
  Sun,
  Moon,
  Apple,
  Dumbbell,
  ArrowLeft,
  Copy,
  Pencil,
  PlusCircle,
} from 'lucide-react'
import {
  type Diary,
  type Food,
  type Meal,
  type Portion,
  type Item,
  type Store,
  type Diet,
  fmt,
  meals,
  portion,
  sum,
  diets,
  dateLabel,
  dayKey,
  moveDay,
  remaining,
  nutritionTargets,
} from '@/lib/engine'
import { fitsDiet, isServing, editServing, mealSuggestions } from '@/lib/food-planning'
import { type Commit, makeItems, recentServings } from '@/lib/store'
import { catalogIndex, searchFoods, sourceInfo } from '@/lib/catalog'
import { Dialog } from './ui'
import { Breakdown } from './Dashboard'

type Index = Record<string, Food>
type Props = { s: Store; day: string; index: Index; commit: Commit }
export type OpenFood = { type: 'search' | 'details' | 'explore' | 'suggest'; meal: Meal; id?: string }
const icons = [Sunrise, Sun, Apple, Moon, Dumbbell, Dumbbell]
const pics: Record<string, number> = {
  'vegetable-poha': 0,
  'dal-tadka': 1,
  'oats-dry': 2,
  'chicken-curry': 3,
  'masala-dosa': 4,
  'plain-dosa': 4,
  roti: 5,
  'boiled-egg': 7,
  'egg-white': 7,
}
function Picture({ food, meal }: { food?: Food; meal: Meal }) {
  const Icon = icons[meals.indexOf(meal)]
  const photo = food && (pics[food.id] ?? (food.category === 'Fruit' ? 6 : undefined))
  return photo === undefined ? (
    <span className="photo no-photo">
      <Icon size={24} />
    </span>
  ) : (
    <span
      className="photo"
      style={{ backgroundPosition: (photo % 3) * 50 + '% ' + Math.floor(photo / 3) * 50 + '%' }}
    />
  )
}
export function MealList({
  diary,
  index,
  open,
  all = false,
  viewAll,
  title,
}: {
  diary: Diary
  index: Index
  open: (info: OpenFood) => void
  all?: boolean
  viewAll?: () => void
  title: string
}) {
  return (
    <section className="card meals">
      <div className="row">
        <h2>{title}</h2>
        {viewAll && (
          <button className="link" onClick={viewAll}>
            View all <ChevronRight size={16} />
          </button>
        )}
      </div>
      {meals.map((meal) => {
        const items = diary[meal] || []
        if (!all && meal.includes('Workout') && !items.length) return null
        return (
          <div key={meal} className="meal">
            <button
              className="meal-open"
              onClick={() => open({ type: items.length ? 'details' : 'search', meal })}
            >
              <Picture food={items[0] && index[items[0].food_id]} meal={meal} />
              <span className="min-w-0 grow">
                <b>{meal}</b>
                <small className="truncate">
                  {items.length ? items.map((i) => index[i.food_id].name).join(', ') : 'No food logged'}
                </small>
              </span>
              <span className="kcal">
                <b>{fmt(sum(items).calories)}</b> kcal
              </span>
            </button>
            <button
              className="add"
              aria-label={'Add to ' + meal}
              onClick={() => open({ type: 'search', meal })}
            >
              <Plus size={20} />
            </button>
          </div>
        )
      })}
    </section>
  )
}

function FoodSearch({
  index,
  select,
  explorer,
  preference,
}: {
  index: Index
  select: (id: string) => void
  explorer?: boolean
  preference: Diet
}) {
  const [q, query] = useState(''),
    [category, filter] = useState('All categories'),
    [diet, prefer] = useState<Diet | 'All diets'>(explorer ? 'All diets' : preference),
    [source, setSource] = useState('All sources'),
    [full, setFull] = useState(false),
    [limit, more] = useState(24)
  const { categories, sources } = catalogIndex(index)
  const matches = useMemo(
    () => searchFoods(index, q, diet, category, source, full),
    [index, q, diet, category, source, full],
  )
  const filtered =
    source !== 'All sources' || category !== 'All categories' || full || diet !== 'All diets'
  function reset() {
    setSource('All sources')
    filter('All categories')
    prefer('All diets')
    setFull(false)
    more(24)
  }
  return (
    <div className="stack">
      <div className="search">
        <Search size={20} />
        <input
          autoFocus={!explorer}
          aria-label="Search foods"
          type="search"
          placeholder="Search foods, dishes or recipes"
          value={q}
          onChange={(e) => {
            query(e.target.value)
            more(24)
          }}
        />
      </div>
      <div className="catalog-filters" onChange={() => more(24)}>
        <select aria-label="Food source" value={source} onChange={(e) => setSource(e.target.value)}>
          {['All sources', ...sources].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => filter(e.target.value)}>
          {['All categories', ...categories].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Diet" value={diet} onChange={(e) => prefer(e.target.value as Diet)}>
          {['All diets', ...diets].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="catalog-complete" title="Only foods with all 11 nutrient values available">
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
          All 11 nutrients
        </label>
      </div>
      <div className="row flex-wrap">
        <small aria-live="polite">
          <b>{fmt(matches.length)}</b> {matches.length === 1 ? 'result' : 'results'} · Per 100 g
        </small>
        {filtered && (
          <button className="link" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>
      <div className={explorer ? 'explore-grid' : 'matches'}>
        {matches.slice(0, limit).map((f) => {
          const { label } = sourceInfo(f)
          return (
            <button className="food-match" key={f.id} onClick={() => select(f.id)}>
              <span
                className={
                  !f.diet_type
                    ? 'food-dot unknown'
                    : 'food-dot ' +
                      (f.diet_type === 'Non-Vegetarian' || f.diet_type === 'Eggetarian' ? 'egg' : '')
                }
                title={f.diet_type ?? 'Diet unverified'}
              >
                <i />
              </span>
              <span className="grow text-left">
                <b>{f.name}</b>
                <small>
                  {label} · {fmt(f.protein, 1)} g protein
                </small>
              </span>
              <span className="kcal">{fmt(f.calories_per_100g)} kcal</span>
              <ChevronRight size={17} />
            </button>
          )
        })}
        {!matches.length && (
          <p className="inset">
            {full && (source === 'Indian recipes' || category === 'Indian recipes')
              ? 'INDB recipes have no vitamin B12 data. Turn off “All 11 nutrients” to see them.'
              : 'No foods found. Try another name or change the filters.'}
          </p>
        )}
        {matches.length > limit && (
          <button className="secondary my-3 w-full" onClick={() => more(limit + 36)}>
            Show more
          </button>
        )}
      </div>
    </div>
  )
}
export function Explorer({
  index,
  select,
  preference,
  onCreateRecipe,
}: {
  index: Index
  select: (id: string) => void
  preference: Diet
  onCreateRecipe: () => void
}) {
  return (
    <section className="card mb-10">
      <div className="row mb-4">
        <h2>Browse foods & recipes</h2>
        <button className="secondary" onClick={onCreateRecipe}>
          <PlusCircle size={17} /> Create recipe
        </button>
      </div>
      <FoodSearch explorer index={index} select={select} preference={preference} />
      <details className="catalog-info">
        <summary>About the nutrition data</summary>
        <p>
          Values refer to 100 g of the named preparation. Select a result to change the serving or follow
          its source link. Recipe ingredients, cooking methods and portion weights vary.
        </p>
        <p>
          “All 11 nutrients” shows only entries with calories, protein, carbs, fat, fibre, iron, calcium,
          vitamins D, B12 and C, and sodium. A dash marks an unavailable measurement. A grey outline
          indicates an unknown diet tag. Check ingredients before relying on a diet filter.
        </p>
        <p>
          Indian recipes come from the Indian Nutrient Databank (INDB). International foods come from
          USDA FoodData Central, UK CoFID and AUSNUT. FITSTAR estimates and your own recipes are labelled
          separately.
        </p>
        <p>
          Contains public sector information licensed under the{' '}
          <a
            href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Government Licence v3.0
          </a>
          . AUSNUT 2023 © Food Standards Australia New Zealand. Adapted under{' '}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            CC BY 4.0
          </a>
          . FITSTAR selected nutrients, converted energy units and added search and diet tags.
        </p>
      </details>
    </section>
  )
}
function Serving({
  food: f,
  save,
  initial,
  editing,
}: {
  food: Food
  save: (entry: Portion) => void
  initial?: Portion
  editing?: Item
}) {
  const [unit, setUnit] = useState(initial?.unit ?? f.default_unit)
  const { url } = sourceInfo(f)
  const [q, qty] = useState(String(initial?.quantity ?? (unit === 'g' ? 100 : 1)))
  const quantity = Number(q)
  const valid =
    isServing(f, unit, quantity) &&
    (!editing || unit !== editing.unit || (editing.grams * quantity) / editing.quantity <= 50000)
  const entry = valid
    ? editing
      ? editServing(editing, f, unit, quantity)
      : portion(f, unit, quantity)
    : null
  return (
    <div className="stack">
      <div>
        <h2>{f.name}</h2>
        <small>
          {f.category} · {f.diet_type ?? 'Diet unverified'}
        </small>
        <div className="row mt-2 flex-wrap">
          {url ? (
            <a className="link" href={url} target="_blank" rel="noopener noreferrer">
              {f.source} <ExternalLink size={13} />
            </a>
          ) : (
            <small>{f.source}</small>
          )}
          {!editing && (unit !== 'g' || quantity !== 100) && (
            <button
              className="link"
              onClick={() => {
                setUnit('g')
                qty('100')
              }}
            >
              Use 100 g
            </button>
          )}
        </div>
      </div>
      <div className="fields">
        <label>
          Quantity
          <input type="number" min=".01" step="any" value={q} onChange={(e) => qty(e.target.value)} />
        </label>
        <label>
          Serving unit
          <select
            value={unit}
            onChange={(e) => {
              const u = e.target.value
              setUnit(u)
              qty(
                editing && entry
                  ? String(Number((entry.grams / f.serving_units[u]).toFixed(4)))
                  : ['g', 'ml'].includes(u)
                    ? '100'
                    : '1',
              )
            }}
          >
            {Object.entries(f.serving_units).map(([u, g]) => (
              <option key={u} value={u}>
                {u}
                {u !== 'g' ? ' (' + fmt(g, 4) + ' g)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {entry ? (
        <>
          <div className="inset row">
            <b>{fmt(entry.grams, 2)} g total</b>
            <h3>{fmt(entry.totals.calories, 1)} kcal</h3>
          </div>
          <button className="primary" onClick={() => save(entry)}>
            {editing ? (
              <>
                <Pencil size={17} /> Save portion
              </>
            ) : (
              <>
                <Plus size={18} /> Add to meal
              </>
            )}
          </button>
          <Breakdown total={entry.totals} />
        </>
      ) : (
        <p role="alert">Enter a valid amount.</p>
      )}
      <small>
        {url && 'Diet tags are inferred. Check the ingredients for dietary restrictions. '}
        Recipes and serving sizes vary. Weigh your portion in grams for a closer estimate.
      </small>
    </div>
  )
}
export function FoodDialog({
  s,
  day,
  index,
  commit,
  initial,
  close,
  notify,
}: { initial: OpenFood; close: () => void; notify: (msg: string) => void } & Props) {
  const [meal, choose] = useState(initial.meal),
    [id, select] = useState(initial.id),
    [tab, view] = useState<'search' | 'combos' | 'details' | 'suggest'>(
      initial.type === 'suggest' ? 'suggest' : initial.type === 'details' ? 'details' : 'search',
    )
  const [editingId, setEditingId] = useState<string>()
  const [selectedPortion, setSelectedPortion] = useState<Portion>()
  const [saving, save] = useState(false),
    [name, setName] = useState('')
  const diary = s.diary[day] || {},
    items = diary[meal] || []
  const editing = items.find((item) => item.id === editingId)
  const recent = recentServings(s, day, meal)
  const previousItems = s.diary[moveDay(day, -1)]?.[meal] ?? []
  const canCopy =
    !items.length &&
    previousItems.length > 0 &&
    previousItems.every((item) => isServing(index[item.food_id], item.unit, item.quantity))
  const mealTitle =
    day === dayKey() ? 'yesterday’s ' + meal.toLowerCase() : 'from ' + dateLabel(moveDay(day, -1))
  const left = remaining(nutritionTargets(s, day), sum(Object.values(diary).flat()))
  const suggestions =
    tab === 'suggest' ? mealSuggestions(catalogIndex(index).ideas, s.profile.diet_type, left) : []
  const savedPortion = id ? (selectedPortion ?? recent.get(id)) : undefined
  function chooseFood(foodId?: string, initialPortion?: Portion) {
    select(foodId)
    setSelectedPortion(initialPortion)
  }
  const update = (entries: Item[]) => ({
    ...s,
    diary: { ...s.diary, [day]: { ...diary, [meal]: entries } },
  })
  function add(portions: Portion[], onlyEmpty = false) {
    const added = makeItems(portions, index)
    commit(update([...items, ...added]), { type: 'log', meal, items: added, date: day, onlyEmpty })
    notify('Added to ' + meal + ' · ' + fmt(sum(added).calories) + ' kcal')
    close()
  }
  function savePortion(entry: Portion) {
    if (!editing) return add([entry])
    const updated = editServing(editing, index[entry.food_id], entry.unit, entry.quantity)
    commit(update(items.map((item) => (item.id === editing.id ? updated : item))), {
      type: 'edit-serving',
      item: updated,
    })
    setEditingId(undefined)
    chooseFood(undefined)
    notify('Portion updated')
  }
  function saveCombo() {
    const combo = {
      id: crypto.randomUUID(),
      name: name.trim(),
      items: items.map(({ food_id, unit, quantity }) => ({ food_id, unit, quantity })),
    }
    commit({ ...s, combos: [...s.combos, combo] }, { type: 'combo', combo })
    setName('')
    save(false)
    view('combos')
  }
  return (
    <Dialog
      title={
        editing
          ? 'Edit portion'
          : initial.type === 'explore'
            ? 'Food details'
            : id
              ? 'Log food'
              : tab === 'suggest'
                ? 'What can I eat next?'
                : meal + ' · ' + dateLabel(day)
      }
      close={close}
      wide
    >
      <div className="stack">
        <div className="row">
          <b>Meal</b>
          <div className="grow max-w-60">
            <select
              aria-label="Meal"
              value={meal}
              disabled={!!editing}
              onChange={(e) => choose(e.target.value as Meal)}
            >
              {meals.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
        {id ? (
          <>
            {initial.type !== 'explore' && (
              <button
                className="link"
                onClick={() => {
                  chooseFood(undefined)
                  setEditingId(undefined)
                }}
              >
                <ArrowLeft size={16} />{' '}
                {editing ? 'Back to meal' : tab === 'suggest' ? 'Back to suggestions' : 'Back to foods'}
              </button>
            )}
            <Serving
              key={editing?.id ?? id}
              food={index[id]}
              initial={
                editing ??
                (savedPortion && isServing(index[id], savedPortion.unit, savedPortion.quantity)
                  ? savedPortion
                  : undefined)
              }
              editing={editing}
              save={savePortion}
            />
          </>
        ) : (
          <>
            {canCopy && tab !== 'suggest' && (
              <button className="secondary" onClick={() => add(previousItems, true)}>
                <Copy size={16} /> Copy {mealTitle}
              </button>
            )}
            <div className="tabs food-tabs">
              {(['search', 'combos', 'details', 'suggest'] as const).map((t, i) => (
                <button key={t} className={tab === t ? 'active' : ''} onClick={() => view(t)}>
                  {['Search', 'My combos', 'Logged (' + items.length + ')', 'Ideas'][i]}
                </button>
              ))}
            </div>
            <div hidden={tab !== 'search'}>
              {recent.size > 0 && (
                <div className="mb-4">
                  <h3 className="mb-2">Recent foods</h3>
                  <div className="recent-foods">
                    {Array.from(recent.values())
                      .filter((item) => index[item.food_id])
                      .slice(0, 6)
                      .map((item) => (
                        <button
                          key={item.id}
                          className="quick-food"
                          onClick={() => chooseFood(item.food_id)}
                        >
                          <b>{index[item.food_id].name}</b>
                          <small>
                            {fmt(item.quantity, 2)} × {item.unit}
                          </small>
                        </button>
                      ))}
                  </div>
                </div>
              )}
              <FoodSearch index={index} select={chooseFood} preference={s.profile.diet_type} />
            </div>
            {tab === 'suggest' && (
              <div className="stack">
                <small>
                  {s.profile.diet_type} · {fmt(Math.max(0, left.calories))} kcal and{' '}
                  {fmt(Math.max(0, left.protein), 1)} g protein left
                </small>
                {suggestions.length ? (
                  suggestions.map(({ food, entry }) => (
                    <button
                      key={food.id}
                      className="food-match"
                      onClick={() => chooseFood(food.id, entry)}
                    >
                      <span className="grow text-left">
                        <b>{food.name}</b>
                        <small>
                          {entry.quantity} × {entry.unit} · {fmt(entry.grams, 1)} g
                        </small>
                      </span>
                      <span className="text-right">
                        <b>{fmt(entry.totals.calories)} kcal</b>
                        <small>{fmt(entry.totals.protein, 1)} g protein</small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                  ))
                ) : (
                  <p className="inset">
                    {left.sodium === null
                      ? 'Some foods have no sodium value. Ideas need a known sodium total.'
                      : 'No suggested portions fit your remaining calorie and sodium targets.'}{' '}
                    You can still browse and log foods.
                  </p>
                )}
              </div>
            )}
            {tab === 'combos' && (
              <>
                {!s.combos.length && (
                  <p className="inset">
                    Add foods to a meal, then open Logged to save your first combo.
                  </p>
                )}
                {s.combos.map((c) => (
                  <div key={c.id} className="row">
                    <div className="min-w-0 grow">
                      <b>{c.name}</b>
                      <small className="block">
                        {c.items.map((p) => index[p.food_id].name).join(', ')} ·{' '}
                        {fmt(
                          sum(c.items.map((p) => portion(index[p.food_id], p.unit, p.quantity)))
                            .calories,
                        )}{' '}
                        kcal
                      </small>
                    </div>
                    <button className="add" aria-label={'Log ' + c.name} onClick={() => add(c.items)}>
                      <Plus size={20} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={'Remove ' + c.name}
                      onClick={() =>
                        commit(
                          { ...s, combos: s.combos.filter((a) => a.id !== c.id) },
                          { type: 'forget', id: c.id },
                        )
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
              </>
            )}
            {tab === 'details' && (
              <>
                {!items.length && <p>No food logged for this meal yet.</p>}
                {items.map((i) => (
                  <div key={i.id} className="row">
                    <div className="grow">
                      <b>{index[i.food_id].name}</b>
                      <small className="block">
                        {i.quantity} × {i.unit} · {fmt(i.grams, 2)} g
                      </small>
                    </div>
                    <span className="kcal">{fmt(i.totals.calories)} kcal</span>
                    <button
                      className="icon-btn"
                      aria-label={'Edit portion for ' + index[i.food_id].name}
                      onClick={() => {
                        setEditingId(i.id)
                        chooseFood(i.food_id)
                      }}
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={'Remove ' + index[i.food_id].name}
                      onClick={() =>
                        commit(update(items.filter((a) => a.id !== i.id)), { type: 'remove', id: i.id })
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
                <button className="primary" onClick={() => view('search')}>
                  <Plus size={18} /> Add food
                </button>
                {!!items.length && (
                  <>
                    {saving ? (
                      <form
                        className="actions"
                        onSubmit={(e) => {
                          e.preventDefault()
                          saveCombo()
                        }}
                      >
                        <input
                          aria-label="Combo name"
                          placeholder="Combo name"
                          maxLength={80}
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                        <button className="primary" disabled={!name.trim()}>
                          Save
                        </button>
                      </form>
                    ) : (
                      <button className="secondary" onClick={() => save(true)}>
                        <Bookmark size={17} />
                        Save as combo
                      </button>
                    )}
                    <Breakdown total={sum(items)} />
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
