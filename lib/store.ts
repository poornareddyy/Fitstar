import raw from '@/data/foods.json'
import {
  type Portion,
  type Item,
  type NutritionPlan,
  type Food,
  type Meal,
  type Store,
  type Habits,
  type Weight,
  type Combo,
  portion,
  dayKey,
  moveDay,
  goalsOf,
  startProfile,
  emptyStore,
  freshHabits,
  round,
} from './engine'

import type { Recipe } from './food-planning'

export const starter = raw as unknown as Food[]
export const foodIndex = (foods: Food[]) => Object.fromEntries(foods.map((f) => [f.id, f]))
export const makeItems = (portions: Portion[], index: Record<string, Food>) =>
  portions.map((p) => ({ ...portion(index[p.food_id], p.unit, p.quantity), id: crypto.randomUUID() }))
export function demoStore() {
  const today = dayKey()
  const profile = {
    ...startProfile(),
    name: 'Aarav',
    height_cm: 178,
    weight_kg: 78,
    target_kg: 70,
    weeks: 20,
    activity: 'Moderately Active' as const,
    diet_type: 'Non-Vegetarian' as const,
    start_date: moveDay(today, -45),
  }
  const index = foodIndex(starter)
  const s: Store = { ...emptyStore(profile), demo: true }
  const food = (id: string, q = 1, u = index[id].default_unit) => ({ food_id: id, quantity: q, unit: u })
  const breakfast = [food('vegetable-poha', 1.5), food('boiled-egg', 2), food('masala-chai')]
  const lunch = [food('dal-tadka'), food('roti', 2), food('paneer-bhurji', 0.8)]
  const snack = [food('oats-dry', 30, 'g'), food('banana'), food('greek-yogurt')]
  s.combos = [{ id: crypto.randomUUID(), name: 'Morning Oats Bowl', items: snack }]
  for (let i = 44; i >= 0; i--) {
    const day = moveDay(today, -i)
    if (i % 3 === 0)
      s.weights.push({
        date: day,
        weight_kg: round(78 - (45 - i) * 0.071 + Math.sin(i * 2.1) * 0.32),
        notes: '',
      })
    if (i === 7 || i === 18 || i === 25 || i === 32) continue
    s.diary[day] = {
      Breakfast: makeItems(breakfast, index),
      Lunch: makeItems(lunch, index),
      'Evening Snack': makeItems(snack, index),
    }
    if (i)
      s.diary[day].Dinner = makeItems(
        [
          food('chicken-breast-grilled', i % 5 ? 1.4 : 0.7),
          food('white-rice', 0.9 + (i % 4) * 0.32),
          food('kachumber-salad'),
        ],
        index,
      )
    s.habits[day] = {
      water_ml: i ? (i % 4 ? 3500 : 2750) : 2000,
      sleep_hours: i % 4 === 1 ? 7 : 8,
      workout_done: i % 3 !== 1,
      vitamins_taken: i % 6 === 1 ? [] : [...profile.supplements],
      goals: goalsOf(profile),
    }
  }
  return s
}
export type Mutation =
  | { type: 'profile'; initial: boolean; plans?: NutritionPlan[] }
  | { type: 'weekly-plan'; plan: NutritionPlan }
  | { type: 'habit'; date: string; value: Habits }
  | { type: 'weight'; value: Weight }
  | { type: 'log'; date: string; meal: Meal; items: Item[]; onlyEmpty?: boolean }
  | { type: 'edit-serving'; item: Item }
  | { type: 'recipe'; recipe: Recipe }
  | { type: 'remove'; id: string }
  | { type: 'combo'; combo: Combo }
  | { type: 'forget'; id: string }
export type Commit = (next: Store, mutation: Mutation) => void
export function streak(s: Store, until: string) {
  let n = 0
  for (let i = 0; i <= Object.keys(s.diary).length; i++) {
    if (!Object.values(s.diary[moveDay(until, -i)] || {}).some((a) => a.length)) break
    n++
  }
  return n
}
export function dayHabits(s: Store, day: string) {
  return s.habits[day] || freshHabits()
}

export function recentServings(s: Store, day: string, meal: Meal) {
  const recent = new Map<string, Item>()
  for (const date of Object.keys(s.diary)
    .filter((date) => date <= day)
    .sort()
    .reverse()) {
    const diary = s.diary[date]
    const meals = [
      diary[meal],
      ...Object.entries(diary)
        .filter(([kind]) => kind !== meal)
        .map(([, items]) => items),
    ]
    for (const items of meals) {
      for (const item of [...(items ?? [])].reverse()) {
        if (!recent.has(item.food_id)) recent.set(item.food_id, item)
        if (recent.size === 12) return recent
      }
    }
  }
  return recent
}
