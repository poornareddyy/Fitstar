import {
  type Store,
  type Profile,
  type Nutrition,
  type NutritionPlan,
  type Weight,
  calculate,
  daysApart,
  fmt,
  mapNutrients,
  scaleIntake,
  moveDay,
  nutritionTargets,
  planForDay,
  sum,
  targetsForCalories,
} from './engine'

function completedWeek(today: string) {
  const weekday = new Date(today).getUTCDay()
  const currentMonday = moveDay(today, -((weekday + 6) % 7))
  return { start: moveDay(currentMonday, -7), end: moveDay(currentMonday, -1) }
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const supportedTrend = (weights: Weight[]) =>
  weights.length >= 2 && daysApart(weights.at(-1)!.date, weights[0].date) >= 2

export function weeklyReview(s: Store, today: string) {
  const { start, end } = completedWeek(today)
  const profile = s.profile
  const base = calculate(profile)
  const current = nutritionTargets(s, today)
  const activePlan = planForDay(s, today)

  const loggedDays = Array.from({ length: 7 }, (_, index) => moveDay(start, index))
    .filter((date) => date >= profile.start_date)
    .flatMap((date) => {
      const items = Object.values(s.diary[date] ?? {}).flat()
      return items.length ? [{ total: sum(items), target: nutritionTargets(s, date) }] : []
    })
  const intake = loggedDays.length
    ? scaleIntake(sum(loggedDays.map((day) => ({ totals: day.total }))), 1 / loggedDays.length)
    : null
  const typicalTarget = loggedDays.length
    ? mapNutrients((key) => average(loggedDays.map((day) => day.target[key])))
    : null
  const nearTargetDays = loggedDays.filter(({ total, target }) => {
    const ratio = total.calories / target.calories
    return ratio >= 0.8 && ratio <= 1.2
  }).length

  const weights = s.weights
    .filter((weight) => weight.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  const reviewedWeights = weights.filter((weight) => weight.date >= start && weight.date <= end)
  const priorWeights = weights.filter(
    (weight) => weight.date >= moveDay(start, -7) && weight.date < start,
  )
  const latest = weights.at(-1) ?? null
  const weekAverage = reviewedWeights.length ? average(reviewedWeights.map((w) => w.weight_kg)) : null
  const priorAverage = priorWeights.length ? average(priorWeights.map((w) => w.weight_kg)) : null
  const weightChange =
    supportedTrend(reviewedWeights) &&
    supportedTrend(priorWeights) &&
    weekAverage !== null &&
    priorAverage !== null
      ? weekAverage - priorAverage
      : null
  const accepted = s.nutritionPlans?.find((plan) => plan.review_week_start === start)

  let reason: string
  let proposed: Nutrition | null = null
  if (accepted) {
    reason = 'You already applied a plan from this review.'
  } else if (!intake || !typicalTarget || loggedDays.length < 5 || weightChange === null) {
    reason =
      'Keep your targets for now. A change needs at least five logged food days and two weigh-ins at least two days apart in each of the two completed weeks.'
  } else if (activePlan && activePlan.effective_date > moveDay(end, -4)) {
    reason =
      'Keep your current targets until you have at least five days on this plan in a completed review week.'
  } else if (nearTargetDays < 5 || Math.abs(intake.calories / typicalTarget.calories - 1) > 0.1) {
    reason =
      'Keep your targets while you work toward more consistent intake and complete food logs. The check-in can reassess your targets once the records are closer to your plan.'
  } else if (weekAverage !== null) {
    const currentKg =
      latest && latest.date > end && daysApart(today, latest.date) <= 7 ? latest.weight_kg : weekAverage
    const measured = calculate({ ...profile, weight_kg: currentKg })
    const distance = profile.target_kg - weekAverage
    const direction = Math.sign(profile.target_kg - profile.weight_kg)
    const onGoal =
      direction !== 0 &&
      (distance * direction <= 0.25 || (profile.target_kg - currentKg) * direction <= 0)
    if (
      Math.abs(weightChange) > Math.max(1.5, weekAverage * 0.02) ||
      Math.abs(currentKg - weekAverage) > Math.max(1.5, weekAverage * 0.02)
    ) {
      reason =
        'The weigh-ins differ more than expected. Recheck your weight under similar conditions before changing targets.'
    } else if (measured.category === 'Underweight' || measured.underweight) {
      reason =
        'Keep your targets and review your goal with a registered dietitian before changing calories.'
    } else if (onGoal) {
      reason =
        'Your recent weight is at or near your goal. Review your goal in My plan before setting a new calorie target.'
    } else {
      const expectedPace =
        direction < 0
          ? Math.max(-0.75, -weekAverage * 0.01, (base.change * 7) / 7700)
          : Math.min(0.35, (base.change * 7) / 7700)
      const drift = weightChange - expectedPace
      const adjustment = Math.abs(drift) <= 0.2 ? 0 : drift > 0 ? -100 : 100
      const floor = Math.max(measured.floor, measured.tdee - 1000, base.targets.calories - 300)
      const ceiling = Math.max(floor, Math.min(measured.tdee + 500, base.targets.calories + 300))
      const calories = Math.min(ceiling, Math.max(floor, current.calories + adjustment))
      if (
        adjustment &&
        Math.sign(calories - current.calories) === Math.sign(adjustment) &&
        Math.abs(calories - current.calories) <= 100
      ) {
        proposed = targetsForCalories({ ...profile, weight_kg: weekAverage }, calories)
        reason =
          weightChange > expectedPace
            ? 'Weight moved upward relative to your planned pace while your logged intake was close to target. Try a small reduction and reassess at the next check-in.'
            : 'Weight moved downward relative to your planned pace while your logged intake was close to target. Try a small increase and reassess at the next check-in.'
      } else {
        reason = adjustment
          ? 'Keep your current targets. A further adjustment would fall outside the limits of this check-in.'
          : 'Your average weight change is close to your planned pace. Keep your current targets for the next week.'
      }
    }
  } else {
    reason = 'Keep your current targets while you collect more weight data.'
  }

  const dietActions: string[] = []
  if (intake && typicalTarget) {
    if (intake.protein < typicalTarget.protein * 0.9) {
      const options = {
        Vegan: 'tofu, soy chunks or chana',
        Vegetarian: 'curd, tofu or dal',
        Eggetarian: 'eggs, curd or dal',
        'Non-Vegetarian': 'eggs, fish or dal',
      }
      dietActions.push(
        `Protein averaged ${fmt(intake.protein, 1)} g on logged days. Include a protein source such as ${options[profile.diet_type]} in a main meal.`,
      )
    }
    if (intake.fiber !== null && intake.fiber < typicalTarget.fiber * 0.85)
      dietActions.push('Add a serving of vegetables, fruit or pulses to a meal to increase fibre.')
    if (intake.sodium !== null && intake.sodium > typicalTarget.sodium)
      dietActions.push(
        'Try a lower-salt option in place of a salty snack, pickle or packaged accompaniment.',
      )
  }
  if (loggedDays.length < 7)
    dietActions.push('Log meals, snacks and drinks as you go for a more complete picture next week.')
  if (weightChange === null)
    dietActions.push(
      'Weigh in on two or more mornings at least two days apart, under similar conditions.',
    )
  if (!dietActions.length)
    dietActions.push('Repeat the meals and portions that helped you stay close to your targets.')

  return {
    start,
    end,
    latest,
    priorAverage,
    weekAverage,
    weightChange,
    weighIns: reviewedWeights.length,
    priorWeighIns: priorWeights.length,
    loggedDays: loggedDays.length,
    nearTargetDays,
    intake,
    typicalTarget,
    current,
    proposed,
    accepted,
    reason,
    dietActions,
  }
}

export function upsertPlans(existing: NutritionPlan[] = [], updates: NutritionPlan[]) {
  return [
    ...existing.filter(
      (plan) => !updates.some((update) => update.effective_date === plan.effective_date),
    ),
    ...updates,
  ]
}

export function profilePlanUpdates(s: Store, profile: Profile, today: string): NutritionPlan[] {
  const fields = ['weight_kg', 'target_kg', 'weeks', 'sex', 'age', 'height_cm', 'activity'] as const
  if (fields.every((field) => s.profile[field] === profile[field])) return []
  const existing = s.nutritionPlans ?? []
  const baseline =
    s.profile.start_date < today &&
    !existing.some((plan) => plan.effective_date === s.profile.start_date)
      ? [
          {
            effective_date: s.profile.start_date,
            review_week_start: null,
            targets: calculate(s.profile).targets,
          },
        ]
      : []
  return [
    ...baseline,
    {
      effective_date: today,
      review_week_start:
        existing.find((plan) => plan.effective_date === today)?.review_week_start ?? null,
      targets: calculate(profile).targets,
    },
  ]
}
