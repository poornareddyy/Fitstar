import { useState } from 'react'
import {
  Area,
  Line,
  ComposedChart,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { Plus, Scale, Flame } from 'lucide-react'
import { type Store, type NutritionPlan, dayKey, dateLabel, fmt, moveDay } from '@/lib/engine'
import { type Commit, streak } from '@/lib/store'
import { insights } from '@/lib/analytics'
import { Dialog, Meter } from './ui'
import { upsertPlans, weeklyReview } from '@/lib/weekly-review'
import { WeeklyCheckIn, WeeklyCheckInCard } from './WeeklyCheckIn'

export default function Progress({
  s,
  day,
  today,
  commit,
  openPlan,
}: {
  s: Store
  day: string
  today: string
  commit: Commit
  openPlan: () => void
}) {
  const [period, choose] = useState(30)
  const [adding, add] = useState(false)
  const [reviewOpen, showReview] = useState(false)
  const [rechecking, recheck] = useState(false)
  const [date, setDate] = useState(day)
  const d = insights(s, day, period)
  const review = weeklyReview(s, today)
  const existing = s.weights.find((w) => w.date === date)
  const weights = s.weights.filter((w) => w.date <= day).sort((a, b) => b.date.localeCompare(a.date))
  const number = (n: number | null, unit: string, d = 0) => (n == null ? '—' : fmt(n, d) + ' ' + unit)
  const tooltip = { background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 10 }
  const ticks = { fill: 'var(--muted)', fontSize: 11 }
  const axis = (
    <XAxis
      dataKey="date"
      tickFormatter={(v) => dateLabel(v)}
      axisLine={false}
      tickLine={false}
      minTickGap={20}
      tick={ticks}
      dy={6}
    />
  )
  const log = () => {
    setDate(day)
    add(true)
  }
  function closeLog() {
    add(false)
    if (rechecking) {
      recheck(false)
      showReview(true)
    }
  }
  return (
    <div className="stack pb-10">
      <WeeklyCheckInCard review={review} open={() => showReview(true)} />
      <section className="card stack">
        <div className="row">
          <div>
            <h2>Weekly summary</h2>
            <small>
              {dateLabel(moveDay(day, -6))} – {dateLabel(day, true)} · {d.logged} logged days
            </small>
          </div>
          <div className="status near">
            <Flame size={16} /> {streak(s, day)} day streak
          </div>
        </div>
        <div className="metrics summary">
          {[
            ['Average calories', number(d.avgKcal, 'kcal')],
            ['Average protein', number(d.avgProtein, 'g', 1)],
            ['Weight change', number(d.weightChange, 'kg', 1)],
            ['Projected goal', /^\d{4}-/.test(d.projected) ? dateLabel(d.projected, true) : d.projected],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="inset">
          <b>{d.takeaway}</b>
          <small className="block mt-2">
            {['No weigh-ins', 'More data needed'].includes(d.projected)
              ? 'A goal-date estimate needs at least three weigh-ins spanning a week in the last 30 days.'
              : d.projected === 'No clear trend'
                ? 'Recent weigh-ins do not show a steady trend toward your goal.'
                : /^\d{4}-/.test(d.projected)
                  ? 'The estimate uses your weight trend over the last 30 days and adjusts as you log more.'
                  : 'Nutrition averages use days with logged food.'}
          </small>
        </div>
      </section>
      <div className="row chart-controls">
        <h2>Trends</h2>
        <div className="tabs">
          {[7, 30, 90].map((t) => (
            <button key={t} className={period === t ? 'active' : ''} onClick={() => choose(t)}>
              {t} days
            </button>
          ))}
        </div>
      </div>
      <div className="layout">
        <div className="col">
          <section className="card stack">
            <div className="row">
              <h2>Weight (kg)</h2>
              <button className="link" onClick={log}>
                <Plus size={17} />
                Log weight
              </button>
            </div>
            <div className="legend">
              <span>Weigh-ins</span>
              <span>Goal line</span>
              <span className="rolling-key">7-day average</span>
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart data={d.points} margin={{ right: 16, top: 10, left: -14 }}>
                  <defs>
                    <linearGradient id="weight" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.19} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  {axis}
                  <YAxis
                    domain={['dataMin - 1', 'dataMax + 1']}
                    tick={ticks}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(n) => fmt(n, 1)}
                  />
                  <Tooltip
                    contentStyle={tooltip}
                    labelFormatter={(v) => dateLabel(String(v))}
                    formatter={(value) => (typeof value === 'number' ? fmt(value, 2) + ' kg' : value)}
                  />
                  <Area
                    name="Weigh-ins"
                    dataKey="weight"
                    connectNulls
                    type="monotone"
                    fill="url(#weight)"
                    stroke="var(--primary)"
                    strokeWidth={1.5}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    name="7-day average"
                    dataKey="rollingWeight"
                    stroke="var(--orange)"
                    strokeWidth={3}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    name="Goal line"
                    dataKey="target"
                    stroke="var(--green)"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            {!d.points.some((q) => q.weight) && (
              <small>No weigh-ins during this period. Log your weight to see the trend.</small>
            )}
          </section>
          <section className="card stack">
            <h2>Checklist completion</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={d.points} margin={{ left: -12, right: 10, top: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  {axis}
                  <YAxis domain={[0, 100]} tick={ticks} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip
                    contentStyle={tooltip}
                    labelFormatter={(v) => dateLabel(String(v))}
                    cursor={{ fill: 'var(--light)' }}
                  />
                  <Bar
                    name="Completed"
                    dataKey="adherence"
                    unit="%"
                    fill="var(--primary)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={44}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
        <div className="col">
          <section className="card stack">
            <h2>Consistency</h2>
            {(
              [
                ['Checklist', d.adherence, 'var(--primary)'],
                ['Calorie goal', d.calorieRate, 'var(--orange)'],
                ['Protein goal', d.proteinRate, 'var(--pink)'],
              ] as const
            ).map(([l, v, c]) => (
              <div key={l}>
                <div className="row mb-2">
                  <b>{l}</b>
                  {fmt(v)}%
                </div>
                <Meter value={v / 100} color={c} />
              </div>
            ))}
            <small>
              Percentages cover days since your plan began within this period, including missed days.
            </small>
          </section>
          <section className="card stack">
            <h2>Weight history</h2>
            {weights.slice(0, 8).map((w) => (
              <button
                key={w.date}
                className="row text-left"
                onClick={() => {
                  setDate(w.date)
                  add(true)
                }}
              >
                <Scale size={18} />
                <span className="grow">
                  {dateLabel(w.date, true)}
                  <small className="block break-all">{w.notes}</small>
                </span>
                <b className="whitespace-nowrap">{w.weight_kg} kg</b>
              </button>
            ))}
            <button className="secondary" onClick={log}>
              <Plus size={17} />
              Log weight
            </button>
          </section>
        </div>
      </div>
      {reviewOpen && (
        <WeeklyCheckIn
          review={review}
          close={() => showReview(false)}
          openPlan={() => {
            showReview(false)
            openPlan()
          }}
          recheck={() => {
            showReview(false)
            setDate(today)
            recheck(true)
            add(true)
          }}
          apply={(targets) => {
            const plan: NutritionPlan = {
              effective_date: today,
              review_week_start: review.start,
              targets,
            }
            commit(
              { ...s, nutritionPlans: upsertPlans(s.nutritionPlans, [plan]) },
              { type: 'weekly-plan', plan },
            )
          }}
        />
      )}
      {adding && (
        <Dialog title="Log weight" close={closeLog}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const value = {
                date,
                weight_kg: Number(form.get('weight')),
                notes: String(form.get('notes')),
              }
              commit(
                { ...s, weights: [...s.weights.filter((w) => w.date !== date), value] },
                { type: 'weight', value },
              )
              closeLog()
            }}
          >
            <label>
              Date
              <input
                type="date"
                required
                max={dayKey()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Weight (kg)
              <input
                key={date}
                name="weight"
                type="number"
                step={0.1}
                min={30}
                max={400}
                required
                defaultValue={existing?.weight_kg}
              />
            </label>
            <label>
              Notes
              <textarea key={date} name="notes" maxLength={250} defaultValue={existing?.notes} />
            </label>
            <button className="primary">{existing ? 'Update' : 'Save'} weight</button>
          </form>
        </Dialog>
      )}
    </div>
  )
}
