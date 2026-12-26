import {
  type Diet,
  type Food,
  type Item,
  type Intake,
  type Portion,
  scaleIntake,
  portion,
  sum,
} from './engine'

export type Recipe = {
  id: string
  name: string
  cooked_grams: number
  serving_grams: number
  serving_label: string
  ingredients: Portion[]
  nutrition: Intake
  diet_type: Diet | null
}

const recipePrefix = 'personal-recipe:'
export const recipeFoodId = (id: string) => recipePrefix + id
export const getRecipeId = (foodId: string) =>
  foodId.startsWith(recipePrefix) ? foodId.slice(recipePrefix.length) : null

export function recipeFood(recipe: Recipe): Food {
  const { calories, ...nutrients } = recipe.nutrition
  return {
    ...nutrients,
    calories_per_100g: calories,
    id: recipeFoodId(recipe.id),
    name: recipe.name,
    category: 'My recipes',
    diet_type: recipe.diet_type,
    aliases: [],
    serving_units: { g: 1, [recipe.serving_label]: recipe.serving_grams },
    default_unit: recipe.serving_label,
    source: 'Your recipe · estimated from ingredient nutrition and cooked yield',
  }
}

export function createRecipe(
  draft: Omit<Recipe, 'id' | 'nutrition' | 'diet_type'>,
  index: Record<string, Food>,
): Recipe {
  const { name, cooked_grams, serving_grams, serving_label, ingredients } = draft
  if (
    !name.trim() ||
    !ingredients.length ||
    ingredients.length > 50 ||
    !(serving_grams > 0 && serving_grams <= cooked_grams && cooked_grams <= 50000) ||
    !serving_label.trim() ||
    ['g', 'ml'].includes(serving_label.trim().toLowerCase())
  ) {
    throw Error('Enter a name, ingredients, cooked weight and a valid serving.')
  }
  const totals = sum(
    ingredients.map((ingredient) =>
      portion(index[ingredient.food_id], ingredient.unit, ingredient.quantity),
    ),
  )
  const diet = [null, 'Non-Vegetarian', 'Eggetarian', 'Vegetarian', 'Vegan'] as const
  return {
    ...draft,
    id: crypto.randomUUID(),
    name: name.trim(),
    serving_label: serving_label.trim().toLowerCase(),
    nutrition: scaleIntake(totals, 100 / cooked_grams),
    diet_type: diet.find((type) => ingredients.some((i) => index[i.food_id].diet_type === type))!,
  }
}

export const fitsDiet = (food: Food, diet: Diet | 'All diets') =>
  diet === 'All diets' ||
  diet === 'Non-Vegetarian' ||
  food.diet_type === diet ||
  food.diet_type === 'Vegan' ||
  (diet === 'Eggetarian' && food.diet_type === 'Vegetarian')

export function isServing(food: Food | undefined, unit: string, quantity: number) {
  if (!food || !Object.hasOwn(food.serving_units, unit)) return false
  const grams = food.serving_units[unit] * quantity
  return quantity > 0 && quantity <= 10000 && grams > 0 && grams <= 50000
}

export function editServing(item: Item, food: Food, unit: string, quantity: number): Item {
  const next = portion(food, unit, quantity)
  if (unit === item.unit) next.grams = item.grams * (quantity / item.quantity)
  if (next.grams > 50000) throw Error('Invalid serving size')
  const ratio = next.grams / item.grams
  return { ...next, id: item.id, totals: scaleIntake(item.totals, ratio) }
}

export function mealSuggestions(foods: Food[], diet: Diet, left: Intake) {
  const sodium = left.sodium
  if (left.calories < 40 || sodium === null || sodium < 0) return []
  const needs = (['protein', 'fiber', 'carbs', 'fat'] as const).filter((key) => (left[key] ?? 0) >= 2)
  if (!needs.length) return []
  const candidates = foods
    .filter((food) => fitsDiet(food, diet))
    .flatMap((food) => {
      const unit = food.default_unit
      return [0.5, 1, 1.5]
        .filter((quantity) => isServing(food, unit, quantity))
        .map((quantity) => {
          const entry = portion(food, unit, quantity)
          const score = needs.reduce((total, key) => {
            const fraction = (entry.totals[key] ?? 0) / left[key]!
            return (
              total + (key === 'protein' ? 2 : 1) * (Math.min(fraction, 1) - Math.max(0, fraction - 1))
            )
          }, 0)
          return { food, entry, score: score + (quantity === 1 ? 0.06 : 0) }
        })
    })
  const seen = new Set<string>()
  const ranked = candidates
    .filter(
      ({ entry }) =>
        entry.grams >= 25 &&
        entry.totals.calories >= 40 &&
        entry.totals.calories <= left.calories &&
        entry.totals.sodium !== null &&
        entry.totals.sodium <= sodium,
    )
    .sort((a, b) => b.score - a.score)
    .filter(({ food }) => {
      if (seen.has(food.id)) return false
      seen.add(food.id)
      return true
    })
  // Keep the strongest option from each category near the top so the list offers variety.
  const byCategory = new Map<string, (typeof ranked)[number]>()
  for (const option of ranked) {
    if (!byCategory.has(option.food.category)) byCategory.set(option.food.category, option)
  }
  const distinct = Array.from(byCategory.values())
  const chosen = new Set(distinct)
  return [...distinct, ...ranked.filter((option) => !chosen.has(option))].slice(0, 5)
}
