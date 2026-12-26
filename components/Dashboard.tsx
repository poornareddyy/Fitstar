import { useState } from 'react'
import {
  ChevronRight,
  Flame,
  Sparkles,
  Droplets,
  Moon,
  Beef,
  Pill,
  Dumbbell,
  SlidersHorizontal,
  Plus,
} from 'lucide-react'
import {
  type Profile,
  type Store,
  type Nutrition,
  type Intake,
  type Habits,
  dayKey,
  nutritionTargets,
  goalsOf,
  check,
  fmt,
  nutrients,
  macros,
  keys,
  sum,
  remaining,
  status,
  round,
} from '@/lib/engine'
import { type Commit, dayHabits, streak } from '@/lib/store'
import { Ring, Dialog, Meter, Done, macroStyle } from './ui'

export function Breakdown({ total, targets }: { total: Intake; targets?: Nutrition }) {
  const left = targets && remaining(targets, total)
  return (
    <>
      {targets && (
        <div className="macro-rings">
          {macros.map((k) => {
            const [Icon, color] = macroStyle[k]!
            return (
              <div key={k}>
                <Ring value={(total[k] ?? 0) / targets[k]} size={65} width={6} color={color}>
                  <Icon size={22} />
                </Ring>
                <b>{nutrients[k][0]}</b>
                <small>{total[k] === null ? '—' : fmt((total[k] / targets[k]) * 100) + '%'}</small>
              </div>
            )
          })}
        </div>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nutrient</th>
              <th>{targets ? 'Eaten' : 'Per serving'}</th>
              {targets && (
                <>
                  <th>Target</th>
                  <th>Left</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const value = (n: number | null) =>
                n === null ? '—' : (n > 0 && n < 0.001 ? '<0.001' : fmt(n, 3)) + ' ' + nutrients[k][1]
              return (
                <tr key={k}>
                  <td>{!targets && k === 'sodium' ? 'Sodium' : nutrients[k][0]}</td>
                  <td>{value(total[k])}</td>
                  {targets && left && (
                    <>
                      <td>{value(targets[k])}</td>
                      <td className={(left[k] ?? 0) < 0 ? 'excess' : ''}>{value(left[k])}</td>
                    </>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {keys.some((k) => total[k] === null) && (
        <small>
          — means at least one food has no reported value for this nutrient. Its total is unknown.
        </small>
      )}
      {targets && (
        <small>
          Negative amounts show how far you’re over a target. Sodium is a maximum. Values are estimates.
        </small>
      )}
    </>
  )
}
export function NutritionCard({ s, day, suggest }: { s: Store; day: string; suggest: () => void }) {
  const total = sum(Object.values(s.diary[day] || {}).flat()),
    targets = nutritionTargets(s, day)
  const left = remaining(targets, total)
  const flag = status(total.calories, targets.calories)
  const [full, show] = useState(false)
  return (
    <section className="card nutrition">
      <div className="row">
        <div className="flex items-center gap-3">
          <h2>Nutrition overview</h2>
          <span
            className={
              'status ' + (flag === 'On track' ? 'ok' : flag === 'Over target' ? 'high' : 'near')
            }
          >
            <i />
            {flag}
          </span>
        </div>
        <button className="link" onClick={() => show(true)}>
          View details <ChevronRight size={16} />
        </button>
      </div>
      <div className="nutrition-body">
        <div className="cal-wrap">
          <Ring value={total.calories / targets.calories} size={198} width={16}>
            <Flame fill="currentColor" size={29} strokeWidth={1.6} />
            <strong>{fmt(total.calories)}</strong>
            <span>of {fmt(targets.calories)} kcal</span>
          </Ring>
        </div>
        <div className="macro-list">
          {macros.map((k) => {
            const [Icon, color] = macroStyle[k]!
            return (
              <div className="macro" key={k} style={{ color }}>
                <span className="tile">
                  <Icon size={20} strokeWidth={2.2} />
                </span>
                <div className="grow">
                  <div className="row">
                    <b>{nutrients[k][0]}</b>
                    <span>
                      <b>{total[k] === null ? '—' : fmt(total[k])}</b> / {targets[k]} g
                    </span>
                  </div>
                  <Meter
                    color={(total[k] ?? 0) > targets[k] * 1.1 ? 'var(--danger)' : color}
                    value={(total[k] ?? 0) / targets[k]}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <button
        className={'remaining ' + (flag === 'Over target' ? 'high' : '')}
        onClick={() => show(true)}
      >
        <Sparkles fill="currentColor" size={19} />
        <span>
          {left.calories >= 0 && left.protein > 0 ? (
            <>
              <span className="intro">You have </span>
              <b>{fmt(left.calories)} kcal</b> and <b>{fmt(left.protein, 1)} g protein</b> left{' '}
              {day === dayKey() ? 'today' : 'for the day'}.
            </>
          ) : (
            <>
              <b>{fmt(Math.abs(left.calories))} kcal</b> {left.calories < 0 ? 'over target' : 'left'} ·{' '}
              {left.protein > 0 ? (
                <>
                  <b>{fmt(left.protein, 1)} g protein</b> left
                </>
              ) : (
                'Protein goal met'
              )}
            </>
          )}
        </span>
      </button>
      <button className="link suggestion-link" onClick={suggest}>
        What can I eat next? <ChevronRight size={16} />
      </button>
      {full && (
        <Dialog wide title="Daily nutrition" close={() => show(false)}>
          <Breakdown total={total} targets={targets} />
        </Dialog>
      )}
    </section>
  )
}
export function StreakCard({ s, day, progress }: { s: Store; day: string; progress: () => void }) {
  const n = streak(s, day)
  return (
    <button
      className="streak"
      onClick={progress}
      aria-label={n + ' day food logging streak. View progress'}
    >
      <span className="streak-kicker">
        <Flame size={18} fill="#ffd46c" stroke="#ffd46c" /> LOGGING STREAK
      </span>
      <strong>
        {n} {n === 1 ? 'day' : 'days'}
      </strong>
      <span>{n ? 'Keep the momentum going!' : 'Log a meal to get started.'}</span>
    </button>
  )
}
type HabitDialog = 'goals' | 'sleep' | 'water' | 'vitamins' | 'protein' | 'calories' | null
export function Checklist({ s, day, commit }: { s: Store; day: string; commit: Commit }) {
  const [modal, show] = useState<HabitDialog>(null)
  const p = s.profile,
    h = dayHabits(s, day)
  const targets = nutritionTargets(s, day)
  const g = goalsOf(p, targets)
  const total = sum(Object.values(s.diary[day] || {}).flat())
  const status = check(h, total, g)
  function save(changes: Partial<Habits>) {
    const value = { ...h, ...changes, goals: g }
    commit({ ...s, habits: { ...s.habits, [day]: value } }, { type: 'habit', date: day, value })
  }
  const addWater = (amount: number) =>
    save({ water_ml: Math.min(20000, Math.max(0, h.water_ml + amount)) })
  const rows = [
    {
      key: 'sleep',
      name: 'Sleep',
      label: h.sleep_hours + ' / ' + g.sleep_goal + ' hrs',
      color: 'var(--primary)',
      Icon: Moon,
    },
    {
      key: 'protein',
      name: 'Protein goal',
      label: fmt(total.protein) + ' / ' + g.protein + ' g',
      color: 'var(--pink)',
      Icon: Beef,
    },
    {
      key: 'calories',
      name: 'Calorie goal',
      label: fmt(total.calories) + ' / ' + fmt(g.calories) + ' kcal',
      color: 'var(--orange)',
      Icon: Flame,
    },
    {
      key: 'vitamins',
      name: 'Supplements',
      label:
        g.supplements.filter((v) => h.vitamins_taken.includes(v)).length +
        ' / ' +
        g.supplements.length +
        ' taken',
      color: 'var(--green)',
      Icon: Pill,
    },
    {
      key: 'workout',
      name: 'Workout',
      label: status.workout ? 'Completed' : 'Mark complete',
      color: 'var(--blue)',
      Icon: Dumbbell,
    },
  ] as const
  return (
    <section className="card habits">
      <div className="row">
        <div className="flex items-center gap-3">
          <h2>Daily checklist</h2>
          <span className="count">
            {status.count}/{status.size}
          </span>
        </div>
        <button className="icon-btn" aria-label="Customize checklist" onClick={() => show('goals')}>
          <SlidersHorizontal size={19} />
        </button>
      </div>
      <div className="habit water">
        <button onClick={() => show('water')} className="habit-main">
          <span className="tile" style={{ color: 'var(--blue)' }}>
            <Droplets size={21} />
          </span>
          <span>
            <b>Water intake</b>
            <small>
              {round(h.water_ml / 1000, 3)} / {g.water_goal / 1000} L
            </small>
          </span>
          {status.water && <Done done />}
        </button>
        <button className="water-btn" disabled={h.water_ml >= 20000} onClick={() => addWater(250)}>
          <Plus size={15} strokeWidth={2.5} />
          250 ml
        </button>
      </div>
      <div className="waters" aria-label="Water progress">
        {Array.from({ length: Math.min(20, Math.ceil(g.water_goal / 250)) }, (_, i) => (
          <i
            key={i}
            className={
              i < Math.floor((h.water_ml / g.water_goal) * Math.min(20, Math.ceil(g.water_goal / 250)))
                ? 'filled'
                : ''
            }
          />
        ))}
      </div>
      {rows.map(({ key, name, Icon, label, color }) =>
        key === 'vitamins' && !g.supplements.length ? null : (
          <button
            key={key}
            className="habit"
            onClick={() => (key === 'workout' ? save({ workout_done: !h.workout_done }) : show(key))}
          >
            <span className="habit-main">
              <span className="tile" style={{ color }}>
                <Icon size={20} />
              </span>
              <span>
                <b>{name}</b>
                <small>{label}</small>
              </span>
            </span>
            {key === 'sleep' && !h.sleep_hours ? (
              <span className="link">
                Log <Plus size={15} />
              </span>
            ) : (
              <Done done={status[key]} />
            )}
          </button>
        ),
      )}
      {modal === 'goals' && (
        <Dialog title="Checklist settings" close={() => show(null)}>
          <Settings
            p={p}
            save={(profile) => {
              const updated = { ...h, goals: goalsOf(profile, targets) }
              const next = { ...s, profile, habits: { ...s.habits, [day]: updated } }
              commit(next, { type: 'profile', initial: false })
              commit(next, { type: 'habit', date: day, value: updated })
              show(null)
            }}
          />
        </Dialog>
      )}
      {(modal === 'water' || modal === 'sleep') && (
        <Dialog title={modal === 'water' ? 'Water intake' : 'Log sleep'} close={() => show(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number(new FormData(e.currentTarget).get('value'))
              save(modal === 'water' ? { water_ml: n } : { sleep_hours: n })
              show(null)
            }}
          >
            <label>
              {modal === 'water' ? 'Total water (ml)' : 'Hours slept'}
              <input
                name="value"
                type="number"
                required
                defaultValue={modal === 'water' ? h.water_ml : h.sleep_hours}
                min={0}
                max={modal === 'water' ? 20000 : 24}
                step={modal === 'water' ? 1 : 0.1}
              />
            </label>
            <button className="primary">Save</button>
          </form>
        </Dialog>
      )}
      {modal === 'vitamins' && (
        <Dialog title="Supplements" close={() => show(null)}>
          <div className="stack">
            {g.supplements.map((v) => {
              const done = h.vitamins_taken.includes(v)
              return (
                <button
                  key={v}
                  className="row inset"
                  onClick={() =>
                    save({
                      vitamins_taken: done
                        ? h.vitamins_taken.filter((x) => x !== v)
                        : [...h.vitamins_taken, v],
                    })
                  }
                >
                  {v}
                  <Done done={done} />
                </button>
              )
            })}
            <button className="link" onClick={() => show('goals')}>
              Edit supplements
            </button>
          </div>
        </Dialog>
      )}
      {(modal === 'protein' || modal === 'calories') && (
        <Dialog title={modal === 'protein' ? 'Protein goal' : 'Calorie goal'} close={() => show(null)}>
          <p className="mb-3">
            Automatically checked{' '}
            {modal === 'protein'
              ? 'at 95% of your protein target.'
              : 'when you’re within 100 kcal of your target.'}
          </p>
          <Breakdown total={total} targets={targets} />
        </Dialog>
      )}
    </section>
  )
}
function Settings({ p, save }: { p: Profile; save: (p: Profile) => void }) {
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const d = new FormData(e.currentTarget)
        save({
          ...p,
          water_goal: Number(d.get('water')),
          sleep_goal: Number(d.get('sleep')),
          supplements: [
            ...new Set(
              String(d.get('supplements'))
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ],
        })
      }}
    >
      <label>
        Water target (ml)
        <input
          name="water"
          type="number"
          defaultValue={p.water_goal}
          min={250}
          max={8000}
          step={50}
          required
        />
      </label>
      <label>
        Sleep target (hours)
        <input
          name="sleep"
          type="number"
          defaultValue={p.sleep_goal}
          min={1}
          max={24}
          step={0.1}
          required
        />
      </label>
      <label>
        Supplements
        <textarea name="supplements" maxLength={300} defaultValue={p.supplements.join(', ')} />
      </label>
      <small>Separate names with commas or leave blank to hide.</small>
      <button className="primary">Save changes</button>
    </form>
  )
}
