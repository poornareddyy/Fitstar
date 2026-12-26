import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculate,
  check,
  freshHabits,
  goalsOf,
  portion,
  remaining,
  startProfile,
  sum,
  toCm,
  type Food,
} from '../lib/engine'
import foods from '../data/foods.json'
const p = {
  ...startProfile(),
  age: 30,
  height_cm: 180,
  weight_kg: 80,
  target_kg: 80,
  activity: 'Moderately Active' as const,
}
test('Mifflin–St Jeor, activity and BMI', () => {
  const r = calculate(p)
  assert.equal(r.bmr, 1780)
  assert.equal(r.tdee, 2759)
  assert.equal(r.bmi, 24.7)
  assert.equal(r.category, 'Healthy')
  assert.equal(r.min, 59.9)
  assert.equal(r.max, 80.7)
  assert.equal(r.targets.calories, r.tdee)
  assert.equal(calculate({ ...p, sex: 'Female' }).bmr, 1614)
  assert.equal(toCm(5, 10), 177.8)
})
test('surplus and goal dependent macros', () => {
  for (const n of [75, 80, 85]) {
    const { targets: t, change } = calculate({ ...p, target_kg: n, weeks: 10 })
    assert.equal(change, (n - 80) * 110)
    assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.calories) <= 2)
    assert.ok(t.fiber > 0 && t.iron > 0)
  }
})
test('daily deficit limit and timeline', () => {
  const r = calculate({ ...p, target_kg: 70, weeks: 10 })
  assert.equal(r.unsafe, true)
  assert.equal(r.recommended, 11)
  assert.equal(r.targets.calories, 1759)
  assert.equal(calculate({ ...p, target_kg: 70, weeks: 11 }).unsafe, false)
})
test('sex-specific floors, even for deficits below 1000', () => {
  for (const sex of ['Male', 'Female'] as const) {
    const q = {
      ...p,
      sex,
      height_cm: 160,
      weight_kg: 65,
      target_kg: 60,
      weeks: 7,
      activity: 'Sedentary' as const,
    }
    const r = calculate(q)
    assert.equal(r.unsafe, true)
    assert.equal(r.targets.calories, sex === 'Male' ? 1500 : 1200)
    assert.equal(calculate({ ...q, weeks: r.recommended! }).unsafe, false)
  }
  assert.throws(() => calculate({ ...p, weeks: 0 }))
})
test('household and metric servings, remaining targets and automatic habits', () => {
  const f = foods.find((f) => f.id === 'roti') as unknown as Food
  const t = sum([portion(f, 'medium roti', 2), portion(f, 'g', 30)])
  assert.equal(t.calories, 275)
  assert.equal(t.iron, 3.2)
  assert.equal(remaining(calculate(p).targets, t).protein, 103)
  assert.throws(() => portion(f, 'invalid', 1))
  const g = goalsOf(p)
  const result = check(freshHabits(), { ...t, protein: 0.95 * g.protein, calories: g.calories + 100 }, g)
  assert.ok(result.protein && result.calories)
  assert.equal(result.count, 2)
})
