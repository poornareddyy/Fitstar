import type { Recipe } from './food-planning'

export const activities = {
  Sedentary: 1.2,
  'Lightly Active': 1.375,
  'Moderately Active': 1.55,
  'Very Active': 1.725,
  Athlete: 1.9,
}
export const diets = ['Vegetarian', 'Eggetarian', 'Non-Vegetarian', 'Vegan'] as const
export const meals = [
  'Breakfast',
  'Lunch',
  'Evening Snack',
  'Dinner',
  'Pre-Workout',
  'Post-Workout',
] as const
export type Meal = (typeof meals)[number]
export type Diet = (typeof diets)[number]
export type Profile = {
  name: string
  age: number
  sex: 'Male' | 'Female'
  height_cm: number
  weight_kg: number
  target_kg: number
  weeks: number
  activity: keyof typeof activities
  diet_type: Diet
  start_date: string
  water_goal: number
  sleep_goal: number
  supplements: string[]
}
export const nutrients = {
  calories: ['Calories', 'kcal'],
  protein: ['Protein', 'g'],
  carbs: ['Carbs', 'g'],
  fat: ['Fats', 'g'],
  fiber: ['Fiber', 'g'],
  iron: ['Iron', 'mg'],
  calcium: ['Calcium', 'mg'],
  vitamin_d: ['Vitamin D', 'µg'],
  b12: ['Vitamin B12', 'µg'],
  vitamin_c: ['Vitamin C', 'mg'],
  sodium: ['Sodium limit', 'mg'],
}
export type Key = keyof typeof nutrients
export type Nutrition = Record<Key, number>
// Energy and primary macros are required. A null measurement is unreported.
export type Intake = Pick<Nutrition, 'calories' | 'protein' | 'carbs' | 'fat'> &
  Record<Key, number | null>
export const keys = Object.keys(nutrients) as Key[]
export const macros = keys.slice(1, 5)
export const micros = keys.slice(5)
export const round = (n: number, d = 1) => Number(n.toFixed(d))
export const fmt = (n: number, d = 0) => n.toLocaleString('en-IN', { maximumFractionDigits: d })
export const dayKey = (d = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(d)
export const moveDay = (day: string, by: number) =>
  new Date(Date.parse(day) + by * 86400000).toISOString().slice(0, 10)
export const daysApart = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86400000
export const dateLabel = (day: string, year = false) =>
  new Date(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
export function startProfile(): Profile {
  return {
    name: '',
    age: 28,
    sex: 'Male',
    height_cm: 175,
    weight_kg: 75,
    target_kg: 70,
    weeks: 16,
    activity: 'Lightly Active',
    diet_type: 'Vegetarian',
    start_date: dayKey(),
    water_goal: 3500,
    sleep_goal: 8,
    supplements: ['Multivitamin', 'Omega-3'],
  }
}
export const toCm = (feet: number, inches: number) => round((feet * 12 + inches) * 2.54, 2)
export function calculate(p: Profile) {
  const { height_cm: h, weight_kg: w, target_kg: target, sex, age, activity, weeks } = p
  if (![h, w, target, age, weeks].every((n) => Number.isFinite(n) && n > 0) || !activities[activity])
    throw Error('Check profile values')
  const area = (h / 100) ** 2,
    bmi = w / area
  const category = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy' : bmi < 30 ? 'Overweight' : 'Obese'
  const male = sex === 'Male'
  const bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161)
  const tdee = bmr * activities[activity]
  const diff = target - w
  const change = (diff * 7700) / (7 * weeks)
  const goal = diff < 0 ? 'Fat loss' : diff > 0 ? 'Lean bulk' : 'Maintenance'
  const floor = male ? 1500 : 1200
  const unsafe = change < -1000 || tdee + change < floor
  const capacity = Math.min(1000, tdee - floor)
  const recommended = capacity > 0 && diff < 0 ? Math.ceil((-diff * 7700) / (7 * capacity)) : null
  const calories = Math.round(Math.max(tdee + change, tdee - 1000, floor))
  const targets = targetsForCalories(p, calories)
  return {
    bmi: round(bmi),
    category,
    min: round(18.5 * area),
    max: round(24.9 * area),
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    goal,
    change: Math.round(change),
    unsafe,
    recommended,
    floor,
    targets,
    requested: Math.round(tdee + change),
    underweight: target / area < 18.5,
  }
}
export function targetsForCalories(p: Profile, calories: number): Nutrition {
  const { weight_kg: w, target_kg, age, sex } = p
  const male = sex === 'Male'
  const diff = target_kg - w
  const protein = Math.round(
    Math.min(w * (diff < 0 ? 1.8 : diff > 0 ? 1.6 : 1.4), (calories * 0.35) / 4),
  )
  const fat = Math.round((calories * (diff < 0 ? 0.27 : diff > 0 ? 0.25 : 0.3)) / 9)
  const carbs = Math.round((calories - protein * 4 - fat * 9) / 4)
  // Adult planning references, ICMR–NIN 2020. Sodium is a ceiling.
  return {
    calories,
    protein,
    carbs,
    fat,
    fiber: Math.round(calories * 0.014),
    iron: male ? 19 : age >= 51 ? 19 : 29,
    calcium: !male && age >= 51 ? 1200 : 1000,
    vitamin_d: 15,
    b12: 2.2,
    vitamin_c: male ? 80 : 65,
    sodium: 2000,
  }
}
export type NutritionPlan = {
  effective_date: string
  review_week_start: string | null
  targets: Nutrition
}
export type Plan = ReturnType<typeof calculate>
export type Food = Omit<Intake, 'calories'> & {
  calories_per_100g: number
  id: string
  name: string
  category: string
  diet_type: Diet | null
  aliases: string[]
  serving_units: Record<string, number>
  default_unit: string
  source: string
}
export type Portion = { food_id: string; unit: string; quantity: number }
export type Item = Portion & { id: string; totals: Intake; grams: number }
export type Combo = { id: string; name: string; items: Portion[] }
export type Diary = Partial<Record<Meal, Item[]>>
export type Weight = { date: string; weight_kg: number; notes: string }
export type Goals = {
  water_goal: number
  sleep_goal: number
  supplements: string[]
  calories: number
  protein: number
}
export type Habits = {
  water_ml: number
  sleep_hours: number
  workout_done: boolean
  vitamins_taken: string[]
  goals?: Goals
}
export type Store = {
  profile: Profile
  diary: Record<string, Diary>
  habits: Record<string, Habits>
  weights: Weight[]
  combos: Combo[]
  recipes?: Recipe[]
  nutritionPlans?: NutritionPlan[]
  demo: boolean
}
export const freshHabits = (): Habits => ({
  water_ml: 0,
  sleep_hours: 0,
  workout_done: false,
  vitamins_taken: [],
})
export const emptyStore = (profile: Profile): Store => ({
  profile,
  diary: {},
  habits: {},
  weights: [{ date: profile.start_date, weight_kg: profile.weight_kg, notes: 'Starting weight' }],
  combos: [],
  demo: false,
})
export const mapNutrients = (fn: (k: Key) => number) =>
  Object.fromEntries(keys.map((k) => [k, fn(k)])) as Nutrition
export const mapIntake = (fn: (k: Key) => number | null) =>
  Object.fromEntries(keys.map((k) => [k, fn(k)])) as Intake
export const scaleIntake = (input: Intake, ratio: number) =>
  mapIntake((k) => (input[k] === null ? null : input[k] * ratio))
export function portion(food: Food, unit: string, quantity: number) {
  const grams = food.serving_units[unit] * quantity
  if (!(grams > 0 && grams <= 50000 && quantity <= 10000)) throw Error('Invalid serving size')
  return {
    food_id: food.id,
    unit,
    quantity,
    grams,
    totals: mapIntake((k) => {
      const v = k === 'calories' ? food.calories_per_100g : food[k]
      return v === null ? null : (v * grams) / 100
    }),
  }
}
export function sum(items: { totals: Intake }[]) {
  return mapIntake((k) => {
    let total = 0
    for (const item of items) {
      const v = item.totals[k]
      if (v === null) return null
      total += v
    }
    return total
  })
}
export function remaining(targets: Nutrition, total: Intake) {
  return mapIntake((k) => (total[k] === null ? null : round(targets[k] - total[k], 2)))
}
export function planForDay(s: Store, date: string) {
  return s.nutritionPlans?.reduce<NutritionPlan | undefined>((latest, plan) => {
    if (plan.effective_date <= date && (!latest || plan.effective_date > latest.effective_date))
      return plan
    return latest
  }, undefined)
}
export function nutritionTargets(s: Store, date: string) {
  return planForDay(s, date)?.targets ?? calculate(s.profile).targets
}
export function goalsOf(p: Profile, { calories, protein } = calculate(p).targets): Goals {
  return {
    water_goal: p.water_goal,
    sleep_goal: p.sleep_goal,
    supplements: p.supplements,
    calories,
    protein,
  }
}
export function check(h: Habits, total: Intake, g: Goals) {
  const done = {
    water: h.water_ml >= g.water_goal,
    sleep: h.sleep_hours >= g.sleep_goal,
    protein: total.protein >= g.protein * 0.95,
    calories: Math.abs(total.calories - g.calories) <= 100,
    workout: h.workout_done,
    vitamins: g.supplements.every((v) => h.vitamins_taken.includes(v)),
  }
  const count = Object.values(done).filter(Boolean).length - Number(!g.supplements.length)
  const size = g.supplements.length ? 6 : 5
  return { ...done, count, size, rate: count / size }
}
export function status(n: number, t: number) {
  return n > t * 1.1
    ? 'Over target'
    : n > t
      ? 'Slightly over'
      : n >= t * 0.9
        ? 'Near target'
        : 'On track'
}
