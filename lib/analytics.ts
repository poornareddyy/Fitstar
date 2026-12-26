import {
  type Store,
  type Weight,
  moveDay,
  daysApart,
  check,
  sum,
  goalsOf,
  freshHabits,
  planForDay,
} from './engine'
export function series(s: Store, end: string, length: number) {
  const p = s.profile
  const weights = new Map(s.weights.map((w) => [w.date, w.weight_kg]))
  return Array.from({ length }, (_, i) => {
    const date = moveDay(end, i - length + 1)
    const h = s.habits[date] || freshHabits()
    const items = Object.values(s.diary[date] || {}).flat()
    const total = sum(items)
    const { calories, protein } = total
    const plan = planForDay(s, date)
    const goals = goalsOf(p, plan?.targets)
    const historical = h.goals?.protein ? h.goals : goals
    const status = check(
      h,
      total,
      plan ? { ...historical, calories: goals.calories, protein: goals.protein } : historical,
    )
    const recentWeights = Array.from({ length: 7 }, (_, offset) =>
      weights.get(moveDay(date, -offset)),
    ).filter((weight): weight is number => weight !== undefined)
    return {
      date,
      rollingWeight:
        recentWeights.length >= 2
          ? recentWeights.reduce((total, weight) => total + weight, 0) / recentWeights.length
          : null,
      weight: weights.get(date) ?? null,
      target:
        date < p.start_date
          ? null
          : +(
              p.weight_kg +
              (p.target_kg - p.weight_kg) * Math.min(1, daysApart(date, p.start_date) / (p.weeks * 7))
            ).toFixed(2),
      calories,
      protein,
      logged: items.length > 0,
      adherence: Math.round(status.rate * 100),
      calorieHit: status.calories,
      proteinHit: status.protein,
    }
  })
}
export function forecast(weights: Weight[], goal: number, start: number) {
  if (!weights.length) return 'No weigh-ins'
  const last = weights.at(-1)!
  const dir = Math.sign(goal - start)
  if (dir === 0) return 'Maintenance'
  if ((goal - last.weight_kg) * dir <= 0) return 'Goal reached'
  if (weights.length < 3 || daysApart(last.date, weights[0].date) < 7) return 'More data needed'
  // Least-squares trend in kg per calendar day.
  const xs = weights.map((w) => daysApart(w.date, last.date))
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const slope =
    xs.reduce((a, x, i) => a + (x - mean) * weights[i].weight_kg, 0) /
    xs.reduce((a, x) => a + (x - mean) ** 2, 0)
  if (!Number.isFinite(slope) || slope * dir <= 0) return 'No clear trend'
  const days = Math.ceil((goal - last.weight_kg) / slope)
  return days > 3650 ? 'No clear trend' : moveDay(last.date, days)
}
export function insights(s: Store, end: string, length: number) {
  const points = series(s, end, length)
  const logged = points.slice(-7).filter((d) => d.logged)
  const weights = s.weights
    .filter((w) => w.date <= end && daysApart(end, w.date) < 30)
    .sort((a, b) => a.date.localeCompare(b.date))
  const week = weights.filter((w) => daysApart(end, w.date) < 7)
  const count = points.filter((p) => p.date >= s.profile.start_date).length || points.length
  const active = points.slice(-count)
  const proteinDays = logged.filter((day) => day.proteinHit).length
  const takeaway =
    logged.length === 0
      ? 'Log a meal to start seeing your weekly nutrition trends.'
      : `You reached your protein target on ${proteinDays} of ${logged.length} days with food logged this week.`
  return {
    points,
    takeaway,
    logged: logged.length,
    avgKcal: logged.length ? logged.reduce((a, d) => a + d.calories, 0) / logged.length : null,
    avgProtein: logged.length ? logged.reduce((a, d) => a + d.protein, 0) / logged.length : null,
    weightChange: week.length > 1 ? week.at(-1)!.weight_kg - week[0].weight_kg : null,
    projected: forecast(weights, s.profile.target_kg, s.profile.weight_kg),
    adherence: active.reduce((a, d) => a + d.adherence, 0) / count,
    calorieRate: (active.filter((d) => d.calorieHit).length / count) * 100,
    proteinRate: (active.filter((d) => d.proteinHit).length / count) * 100,
  }
}
