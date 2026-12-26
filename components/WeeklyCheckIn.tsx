import { CalendarCheck, ChevronRight, Scale } from 'lucide-react'
import { dateLabel, fmt, type Key, type Nutrition } from '@/lib/engine'
import type { weeklyReview } from '@/lib/weekly-review'
import { Dialog } from './ui'

type Review = ReturnType<typeof weeklyReview>

const reviewNutrients: [Key, string, string, number][] = [
  ['calories', 'Calories', 'kcal', 0],
  ['protein', 'Protein', 'g', 1],
  ['carbs', 'Carbs', 'g', 1],
  ['fat', 'Fat', 'g', 1],
  ['fiber', 'Fibre', 'g', 1],
  ['sodium', 'Sodium', 'mg', 0],
]

const periodLabel = (review: Review) => dateLabel(review.start) + ' – ' + dateLabel(review.end, true)
const weightLabel = (weight: number | null) => (weight === null ? '—' : fmt(weight, 2) + ' kg')
const signedWeight = (weight: number | null) =>
  weight === null ? '—' : (weight >= 0.005 ? '+' : '') + weightLabel(weight)

export function WeeklyCheckInCard({ review, open }: { review: Review; open: () => void }) {
  return (
    <section className="card weekly-card">
      <div className="weekly-card-info">
        <span className="tile">
          <CalendarCheck size={22} />
        </span>
        <div>
          <h2>Weekly check-in</h2>
          <small>
            {periodLabel(review)} ·{' '}
            {review.accepted ? 'Plan applied' : `${review.loggedDays}/7 days logged`}
          </small>
        </div>
      </div>
      <button className="secondary" onClick={open}>
        Review last week <ChevronRight size={17} />
      </button>
    </section>
  )
}

export function WeeklyCheckIn({
  review,
  close,
  recheck,
  apply,
  openPlan,
}: {
  review: Review
  close: () => void
  recheck: () => void
  apply: (targets: Nutrition) => void
  openPlan: () => void
}) {
  const { proposed, accepted, latest } = review
  const target = proposed ?? review.current
  const delta = proposed ? proposed.calories - review.current.calories : 0

  return (
    <Dialog title="Weekly check-in" close={close} wide>
      <div className="stack">
        <p className="weekly-period">
          {periodLabel(review)} · {review.loggedDays} of 7 days with food logged
        </p>
        <section className="stack">
          <div className="row">
            <h3>Weight recheck</h3>
            <button className="link" onClick={recheck}>
              <Scale size={16} /> Log today’s weight
            </button>
          </div>
          <div className="metrics weekly-weight">
            <div>
              <small>Latest reading</small>
              <b>{weightLabel(latest?.weight_kg ?? null)}</b>
              <small>{latest ? dateLabel(latest.date) : 'No weigh-ins yet'}</small>
            </div>
            <div>
              <small>Last week’s average</small>
              <b>{weightLabel(review.weekAverage)}</b>
              <small>{review.weighIns} weigh-ins</small>
            </div>
            <div>
              <small>Change vs prior week</small>
              <b>{signedWeight(review.weightChange)}</b>
              <small>{review.priorWeighIns} prior weigh-ins</small>
            </div>
          </div>
          {review.priorAverage !== null && review.weightChange !== null && (
            <small>Previous week averaged {weightLabel(review.priorAverage)}.</small>
          )}
        </section>
        <section className="stack">
          <h3>Last week’s intake</h3>
          {review.intake && review.typicalTarget ? (
            <>
              <div className="table-wrap weekly-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Nutrient</th>
                      <th scope="col">Average logged</th>
                      <th scope="col">Average target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reviewNutrients.map(([key, label, unit, decimals]) => (
                      <tr key={key}>
                        <th scope="row">{label}</th>
                        <td>
                          {review.intake![key] === null
                            ? 'Incomplete'
                            : fmt(review.intake![key]!, decimals) + ' ' + unit}
                        </td>
                        <td>
                          {fmt(review.typicalTarget![key], decimals)} {unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <small>
                {review.nearTargetDays} of {review.loggedDays} logged days were within 20% of their
                calorie target. Averages use only days with entries.
              </small>
            </>
          ) : (
            <p className="inset">No meals were logged in the review week.</p>
          )}
        </section>
        <section className="stack weekly-next">
          <div>
            <h3>{proposed ? 'Suggested plan' : 'Plan to follow'}</h3>
            <p className="mt-2">{review.reason}</p>
          </div>
          {proposed && (
            <small>
              Starts today if applied · {delta > 0 ? '+' : '−'}
              {fmt(Math.abs(delta))} kcal/day
            </small>
          )}
          <div className="table-wrap weekly-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Daily target</th>
                  {proposed && <th scope="col">Current</th>}
                  <th scope="col">{proposed ? 'Suggested' : 'Active'}</th>
                </tr>
              </thead>
              <tbody>
                {reviewNutrients.slice(0, 5).map(([key, label, unit]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    {proposed && (
                      <td>
                        {fmt(review.current[key])} {unit}
                      </td>
                    )}
                    <td>
                      {fmt(target[key])} {unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="weekly-actions">
            {review.dietActions.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
          {proposed ? (
            <div className="actions">
              <button className="secondary" onClick={close}>
                Keep current plan
              </button>
              <button className="primary grow" onClick={() => apply(proposed)}>
                Apply new plan
              </button>
            </div>
          ) : (
            <button className="link" onClick={openPlan}>
              View my plan <ChevronRight size={16} />
            </button>
          )}
          {accepted && (
            <small role="status">
              Weekly plan applied on {dateLabel(accepted.effective_date, true)}.
            </small>
          )}
        </section>
      </div>
    </Dialog>
  )
}
