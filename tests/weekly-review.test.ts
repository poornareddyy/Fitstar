import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculate,
  emptyStore,
  mapNutrients,
  moveDay,
  nutritionTargets,
  startProfile,
} from '../lib/engine'
import { profilePlanUpdates, upsertPlans, weeklyReview } from '../lib/weekly-review'

const today = '2026-05-18'
const profile = { ...startProfile(), start_date: '2026-05-01', name: 'Aarav', target_kg: 67 }
const baseline = calculate(profile).targets

function populatedWeek(weight: number) {
  const s = emptyStore(profile)
  s.weights.push(
    { date: '2026-05-05', weight_kg: 75, notes: '' },
    { date: '2026-05-08', weight_kg: 75, notes: '' },
    { date: '2026-05-12', weight_kg: weight, notes: '' },
    { date: '2026-05-16', weight_kg: weight, notes: '' },
  )
  for (let i = 0; i < 5; i++) {
    s.diary[moveDay('2026-05-11', i)] = {
      Lunch: [
        {
          id: String(i),
          food_id: 'roti',
          unit: 'g',
          quantity: 100,
          grams: 100,
          totals: { ...baseline, protein: 70, fiber: 15 },
        },
      ],
    }
  }
  return s
}

test('the latest complete Monday–Sunday excludes current-week records and requires evidence', () => {
  const s = populatedWeek(75)
  s.diary[today] = s.diary['2026-05-11']
  s.weights.push({ date: today, weight_kg: 75, notes: '' })
  const review = weeklyReview(s, today)
  assert.equal(review.start, '2026-05-11')
  assert.equal(review.end, '2026-05-17')
  assert.equal(review.loggedDays, 5)
  assert.equal(review.weighIns, 2)
  assert.equal(review.latest?.date, today)
  assert.equal(review.weightChange, 0)
  assert.equal(review.proposed?.calories, baseline.calories - 100)
  assert.match(review.dietActions[0], /Protein averaged 70 g/)
  delete s.diary['2026-05-11']
  assert.equal(weeklyReview(s, today).proposed, null)
  assert.equal(weeklyReview(s, '2026-05-17').start, '2026-05-04')
})

test('keeps calories when on trend or when records show low intake or unusually large changes', () => {
  assert.equal(weeklyReview(populatedWeek(74.5), today).proposed, null)
  assert.equal(weeklyReview(populatedWeek(72), today).proposed, null)
  assert.equal(weeklyReview(populatedWeek(74.2), today).proposed?.calories, baseline.calories + 100)
  const s = populatedWeek(75)
  for (const diary of Object.values(s.diary))
    diary.Lunch![0].totals = mapNutrients((key) => baseline[key] * 0.6)
  assert.equal(weeklyReview(s, today).proposed, null)
  assert.match(weeklyReview(s, today).reason, /consistent intake/)
})

test('accepted plans start today and cannot be applied twice or change earlier targets', () => {
  const s = populatedWeek(75)
  const review = weeklyReview(s, today)
  s.nutritionPlans = upsertPlans(s.nutritionPlans, [
    { effective_date: today, review_week_start: review.start, targets: review.proposed! },
  ])
  assert.equal(nutritionTargets(s, review.end).calories, baseline.calories)
  assert.equal(nutritionTargets(s, today).calories, baseline.calories - 100)
  assert.ok(weeklyReview(s, today).accepted)
  assert.equal(weeklyReview(s, today).proposed, null)

  const edited = { ...profile, target_kg: 72 }
  const updates = profilePlanUpdates(s, edited, moveDay(today, 2))
  const changed = { ...s, profile: edited, nutritionPlans: upsertPlans(s.nutritionPlans, updates) }
  assert.equal(nutritionTargets(changed, review.end).calories, baseline.calories)
  assert.equal(nutritionTargets(changed, today).calories, baseline.calories - 100)
  assert.equal(nutritionTargets(changed, moveDay(today, 2)).calories, calculate(edited).targets.calories)
})

test('keeps targets at the calorie floor and waits after a recent plan change', () => {
  const s = populatedWeek(75)
  s.nutritionPlans = [
    {
      effective_date: '2026-05-15',
      review_week_start: null,
      targets: baseline,
    },
  ]
  assert.equal(weeklyReview(s, today).proposed, null)
  assert.match(weeklyReview(s, today).reason, /five days on this plan/)
  const smaller = {
    ...profile,
    weight_kg: 61,
    target_kg: 50,
    height_cm: 155,
    activity: 'Sedentary' as const,
  }
  const lowerTargets = calculate(smaller).targets
  const smallerWeek = populatedWeek(75)
  smallerWeek.profile = smaller
  smallerWeek.weights = smallerWeek.weights.map((w) => ({ ...w, weight_kg: 61 }))
  for (const diary of Object.values(smallerWeek.diary)) diary.Lunch![0].totals = lowerTargets
  assert.equal(lowerTargets.calories, 1500)
  assert.equal(weeklyReview(smallerWeek, today).proposed, null)
})
