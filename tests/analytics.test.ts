import test from 'node:test'
import assert from 'node:assert/strict'
import { forecast, insights } from '../lib/analytics'
import { demoStore, streak } from '../lib/store'
import { dayKey, emptyStore, startProfile } from '../lib/engine'
test('projection uses slope and treats reversed trends as indeterminate', () => {
  const w = [
    { date: '2026-01-01', weight_kg: 78, notes: '' },
    { date: '2026-01-08', weight_kg: 77, notes: '' },
  ]
  assert.equal(forecast(w, 76, 78), 'More data needed')
  w.push({ date: '2026-01-15', weight_kg: 76, notes: '' })
  assert.equal(forecast(w, 75, 78), '2026-01-22')
  assert.equal(forecast(w, 80, 78), 'No clear trend')
  assert.equal(forecast(w, 77, 78), 'Goal reached')
})
test('streak and weekly averages stay independent of chart window', () => {
  const s = demoStore(),
    d = dayKey()
  assert.equal(streak(s, d), 7)
  assert.equal(insights(s, d, 7).avgKcal, insights(s, d, 90).avgKcal)
  assert.equal(insights(s, d, 7).projected, insights(s, d, 90).projected)
  assert.ok(insights(s, d, 7).points.at(-1)?.rollingWeight)
  assert.equal(insights(emptyStore(startProfile()), d, 30).avgProtein, null)
})
