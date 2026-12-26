import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { searchFoods, sourceInfo } from '../lib/catalog'
import {
  calculate,
  type Food,
  keys,
  portion,
  sum,
  remaining,
  startProfile,
  emptyStore,
} from '../lib/engine'
import { createRecipe, editServing, recipeFood } from '../lib/food-planning'
import { weeklyReview } from '../lib/weekly-review'
import { foodIndex, starter, makeItems } from '../lib/store'

const references: Food[] = JSON.parse(readFileSync('public/catalog.json', 'utf8'))
const index = foodIndex([...starter, ...references])
const idli = index['indb-asc144']
const banana = index['fdc-173944']
test('Every reference has a distinct ID, source, usable servings and measured core values', () => {
  assert.ok(references.length >= 23000)
  assert.equal(Object.keys(index).length, references.length + starter.length)
  assert.equal(new Set(references.map((f) => f.name.toLowerCase())).size, references.length)
  for (const f of references) {
    assert.ok(sourceInfo(f).url)
    assert.equal(f.serving_units.g, 1)
    assert.ok(!Object.keys(f.serving_units).some((k) => k.startsWith('density')))
    assert.ok(f.serving_units[f.default_unit] > 0)
    const { totals } = portion(f, 'g', 100)
    for (const key of keys) {
      const v = totals[key]
      if (v === null) assert.ok(!['calories', 'protein', 'carbs', 'fat'].includes(key))
      else assert.ok(Number.isFinite(v) && v >= 0)
    }
  }
})
test('Reference values, unit conversions, and USDA nutrient number changes', () => {
  assert.equal(idli.calories_per_100g, 137.53526306152344)
  assert.ok(Math.abs(portion(idli, 'idli', 1).totals.calories - 34.469776) < 0.0001)
  assert.equal(banana.calories_per_100g, 89)
  assert.equal(banana.vitamin_c, 8.7)
  assert.equal(index['fdc-2709224'].calories_per_100g, 97)
  assert.equal(index['fdc-2709224'].carbs, 22.71)
  const egg = index['ausnut-17101001']
  assert.equal(egg.calories_per_100g, 533 / 4.184)
  assert.equal(egg.vitamin_d, 1.51)
  assert.equal(portion(egg, 'ml', 50).grams, 51)
  const ackee = index['cofid-13-145']
  assert.equal(ackee.default_unit, 'g')
  assert.equal(ackee.protein, 2.9)
  assert.equal(ackee.iron, 0.7)
  assert.equal(ackee.fiber, null)
  assert.equal(ackee.vitamin_d, 0)
})
test('Regional names, word order, source, completeness and diet filters', () => {
  assert.equal(searchFoods(index, 'पालक पनीर')[0].id, 'indb-asc215')
  assert.ok(searchFoods(index, 'राजमा').some((f) => f.id === 'indb-asc165'))
  assert.equal(searchFoods(index, 'chapati', 'Vegetarian')[0].id, 'roti')
  assert.ok(
    searchFoods(index, 'dosa masala', 'All diets', 'All categories', 'Indian recipes').length >= 3,
  )
  assert.ok(
    searchFoods(index, 'bhindi', 'All diets', 'All categories', 'USDA').some((r) =>
      /okra/i.test(r.name),
    ),
  )
  assert.ok(searchFoods(index, '', 'All diets', 'All categories', 'Indian recipes').length >= 950)
  assert.equal(searchFoods(index, '', 'All diets', 'All categories', 'Indian recipes', true).length, 0)
  assert.ok(searchFoods(index, '', 'All diets', 'All categories', 'USDA', true).length > 10000)
  assert.ok(
    searchFoods(index, '', 'Vegetarian').every(
      (r) => r.diet_type === 'Vegetarian' || r.diet_type === 'Vegan',
    ),
  )
  assert.equal(index['indb-asc057'].diet_type, 'Eggetarian')
})
test('Unreported values remain unknown across diary edits, recipes, target remainders and weekly averages', () => {
  const entries = makeItems(
    [
      { food_id: idli.id, unit: 'idli', quantity: 2 },
      { food_id: banana.id, unit: 'g', quantity: 100 },
    ],
    index,
  )
  assert.equal(entries[1].totals.b12, 0)
  const updated = editServing(entries[0], idli, 'g', 100)
  assert.equal(updated.totals.b12, null)
  assert.equal(sum([updated, entries[1]]).b12, null)
  const profile = { ...startProfile(), start_date: '2025-02-01' }
  assert.equal(remaining(calculate(profile).targets, sum(entries)).b12, null)
  const recipe = createRecipe(
    {
      name: 'Mixed dish',
      cooked_grams: 180,
      serving_grams: 90,
      serving_label: 'portion',
      ingredients: entries,
    },
    index,
  )
  assert.equal(portion(recipeFood(recipe), 'portion', 2).totals.b12, null)
  assert.ok(recipe.nutrition.protein > 0)
  const store = emptyStore(profile)
  store.diary['2025-02-06'] = { Breakfast: entries }
  store.diary['2025-02-07'] = {
    Lunch: makeItems([{ food_id: 'cofid-13-145', unit: 'g', quantity: 100 }], index),
  }
  const weekly = weeklyReview(store, '2025-02-10')
  assert.equal(weekly.intake?.fiber, null)
  assert.equal(weekly.intake?.b12, null)
  assert.ok(weekly.intake!.calories > 0)
})
