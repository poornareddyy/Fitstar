import { useState } from 'react'
import { ArrowRight, ArrowLeft, Check } from 'lucide-react'
import { type Profile, activities, diets, calculate, toCm, round } from '@/lib/engine'
import { Meter, PlanResults } from './ui'
export function Onboarding({
  initial,
  save,
  creating,
}: {
  initial: Profile
  save: (profile: Profile) => void
  creating: boolean
}) {
  const [step, setStep] = useState(0),
    [p, set] = useState(
      creating ? { ...initial, age: 0, height_cm: 0, weight_kg: 0, target_kg: 0, weeks: 0 } : initial,
    )
  const [sexSelected, selectSex] = useState(!creating)
  const [height, setHeight] = useState(false),
    [months, setMonths] = useState(false)
  const [feet, ft] = useState(Math.floor(p.height_cm / 30.48)),
    [inches, inch] = useState(round((p.height_cm / 2.54) % 12, 2))
  const update = (v: Partial<Profile>) => set({ ...p, ...v })
  const [monthsInput, setMonthsInput] = useState(Math.round(p.weeks / 4.345))
  const [error, err] = useState('')
  const num = (
    field: 'age' | 'height_cm' | 'weight_kg' | 'target_kg' | 'weeks',
    min: number,
    max: number,
    step = 0.1,
  ) => (
    <input
      required
      type="number"
      min={min}
      max={max}
      step={step}
      value={p[field] || ''}
      onChange={(e) => update({ [field]: +e.target.value })}
    />
  )
  const progress = (n: number) => {
    err('')
    setStep(n)
    const dialog = document.querySelector('dialog[open]')
    if (dialog) dialog.scrollTo(0, 0)
    else window.scrollTo(0, 0)
  }
  return (
    <div className="stack">
      <Meter value={(step + 1) / 3} />
      <div>
        <small>STEP {step + 1} OF 3</small>
        <h2 className="mt-1">{['Your body metrics', 'Your fitness goal', 'Your daily plan'][step]}</h2>
      </div>
      {step < 2 ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (!p.name.trim()) return err('Enter your name.')
            if (p.height_cm < 100 || p.height_cm > 250)
              return err('Enter a height between 100 and 250 cm.')
            progress(step + 1)
          }}
        >
          {step === 0 ? (
            <>
              <label>
                First name
                <input
                  required
                  maxLength={60}
                  value={p.name}
                  placeholder="Your name"
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <div className="fields">
                <label>Age (years){num('age', 18, 100, 1)}</label>
                <label>
                  Biological sex
                  <select
                    required
                    value={sexSelected ? p.sex : ''}
                    onChange={(e) => {
                      selectSex(true)
                      update({ sex: e.target.value as Profile['sex'] })
                    }}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option>Male</option>
                    <option>Female</option>
                  </select>
                </label>
              </div>
              <div>
                <div className="row mb-2">
                  <b>Height</b>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      ft(Math.floor(p.height_cm / 30.48))
                      inch(round((p.height_cm / 2.54) % 12, 2))
                      setHeight(!height)
                    }}
                  >
                    Use {height ? 'cm' : 'ft / in'}
                  </button>
                </div>
                {height ? (
                  <div className="fields">
                    <label>
                      Feet
                      <input
                        type="number"
                        required
                        min={3}
                        max={8}
                        value={feet || ''}
                        onChange={(e) => {
                          ft(+e.target.value)
                          update({ height_cm: toCm(+e.target.value, inches) })
                        }}
                      />
                    </label>
                    <label>
                      Inches
                      <input
                        type="number"
                        required
                        min={0}
                        max={11.99}
                        step={0.01}
                        value={inches}
                        onChange={(e) => {
                          inch(+e.target.value)
                          update({ height_cm: toCm(feet, +e.target.value) })
                        }}
                      />
                    </label>
                  </div>
                ) : (
                  <label>Centimetres{num('height_cm', 100, 250, 0.01)}</label>
                )}
              </div>
              <label>Current weight (kg){num('weight_kg', 30, 400)}</label>
              <small>Designed for adults aged 18 and over.</small>
            </>
          ) : (
            <>
              <label>Target weight (kg){num('target_kg', 30, 400)}</label>
              <div className="fields">
                <label>
                  Timeline
                  {months ? (
                    <input
                      type="number"
                      required
                      min={1}
                      max={119}
                      value={monthsInput || ''}
                      onChange={(e) => {
                        setMonthsInput(+e.target.value)
                        update({ weeks: Math.round(+e.target.value * 4.345) })
                      }}
                    />
                  ) : (
                    num('weeks', 1, 520, 1)
                  )}
                </label>
                <label>
                  Time unit
                  <select
                    value={months ? 'Months' : 'Weeks'}
                    onChange={() => {
                      if (!months) {
                        const m = p.weeks ? Math.max(1, Math.round(p.weeks / 4.345)) : 0
                        setMonthsInput(m)
                        update({ weeks: Math.round(m * 4.345) })
                      }
                      setMonths(!months)
                    }}
                  >
                    <option>Weeks</option>
                    <option>Months</option>
                  </select>
                </label>
              </div>
              {months && p.weeks > 0 && <small>Approximately {p.weeks} weeks</small>}
              <label>
                Activity level
                <select
                  value={p.activity}
                  onChange={(e) => update({ activity: e.target.value as Profile['activity'] })}
                >
                  {Object.keys(activities).map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                Diet preference
                <select
                  value={p.diet_type}
                  onChange={(e) => update({ diet_type: e.target.value as Profile['diet_type'] })}
                >
                  {diets.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            {step === 1 && (
              <button type="button" className="secondary" onClick={() => progress(0)}>
                <ArrowLeft size={17} /> Back
              </button>
            )}
            <button className="primary grow">
              {step ? 'Calculate plan' : 'Continue'}
              <ArrowRight size={18} />
            </button>
          </div>
        </form>
      ) : (
        <>
          <p>
            {p.weight_kg} kg → {p.target_kg} kg in {p.weeks} weeks
          </p>
          <PlanResults
            plan={calculate(p)}
            extend={(weeks) => {
              update({ weeks })
              setMonths(false)
            }}
          />
          <div className="actions">
            <button className="secondary" onClick={() => progress(1)}>
              <ArrowLeft size={17} /> Back
            </button>
            <button className="primary grow" onClick={() => save({ ...p, name: p.name.trim() })}>
              <Check size={18} /> Save plan
            </button>
          </div>
        </>
      )}
    </div>
  )
}
