import { useRef, useEffect, type ReactNode } from 'react'
import { X, Beef, Wheat, Droplet, Leaf, Flame, Check, ChevronRight, TriangleAlert } from 'lucide-react'
import { type Key, fmt, type Plan, keys, nutrients } from '@/lib/engine'

export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <div className="modal-title row">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Brand() {
  return (
    <div className="brand" aria-label="Fitstar">
      <svg width="43" height="41" viewBox="0 0 50 46" aria-hidden>
        <path fill="var(--primary)" d="M29 1q1-2 2 0l3 14h15L36 25l3 16-13-9L9 44l7-18L2 15h18z" />
        <path fill="var(--panel)" d="M1 19h26l-2 5 13-6-19 16 2-9H1z" />
        <path fill="var(--primary)" d="M0 21h21l-1 2H4z" />
      </svg>
      <span>
        FIT<span>STAR</span>
      </span>
    </div>
  )
}
export function Ring({
  value,
  size = 186,
  width = 15,
  color = 'var(--primary)',
  children,
}: {
  value: number
  size?: number
  width?: number
  color?: string
  children: ReactNode
}) {
  const r = (size - width) / 2,
    c = 2 * Math.PI * r
  return (
    <div className="nutrition-ring" style={{ width: size, minWidth: 0, aspectRatio: 1, color }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          opacity=".115"
          strokeWidth={width}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={width}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, value))}
          opacity={value > 0 ? 1 : 0}
          strokeLinecap="round"
        />
      </svg>
      <div>{children}</div>
    </div>
  )
}
export const macroStyle: Partial<Record<Key, [typeof Beef, string]>> = {
  calories: [Flame, 'var(--primary)'],
  protein: [Beef, 'var(--pink)'],
  carbs: [Wheat, 'var(--orange)'],
  fat: [Droplet, 'var(--blue)'],
  fiber: [Leaf, 'var(--green)'],
}
export function Meter({ value, color }: { value: number; color?: string }) {
  return (
    <div className="meter" style={{ color }}>
      <div style={{ width: Math.min(100, value * 100) + '%', background: color || 'var(--primary)' }} />
    </div>
  )
}
export function PlanResults({ plan: r, extend }: { plan: Plan; extend?: (weeks: number) => void }) {
  return (
    <div className="stack">
      <div className="inset">
        <div className="row">
          <b>BMI {r.bmi}</b>
          <strong>{r.category}</strong>
        </div>
        <div className="gauge">
          <i style={{ left: Math.min(99, Math.max(1, ((r.bmi - 12) / 26) * 100)) + '%' }} />
        </div>
        <div className="row tiny">
          <span>Underweight</span>
          <span>Healthy</span>
          <span>Overweight</span>
          <span>Obese</span>
        </div>
        <p className="mt-4">
          Healthy weight range{' '}
          <b>
            {r.min}–{r.max} kg
          </b>
        </p>
      </div>
      <div className="metrics">
        {[
          ['BMR', r.bmr],
          ['Maintenance', r.tdee],
          ['Daily target', r.targets.calories],
        ].map(([l, v]) => (
          <div key={l}>
            <small>{l}</small>
            <b>{fmt(+v)}</b> kcal
          </div>
        ))}
      </div>
      <p>
        <b>{r.goal}</b> ·{' '}
        {r.change === 0
          ? 'Maintain your weight'
          : `Requested ${r.change < 0 ? 'deficit' : 'surplus'} of ${fmt(Math.abs(r.change))} kcal/day`}
      </p>
      {r.unsafe && (
        <div className="warning">
          <TriangleAlert size={18} /> This pace would mean {fmt(r.requested)} kcal/day. We’ve limited the
          deficit to 1,000 kcal and kept your target at or above {fmt(r.floor)} kcal.
          {r.recommended && r.recommended <= 520 ? (
            <p>
              Allow at least {r.recommended} weeks.{' '}
              {extend && (
                <button className="link" onClick={() => extend(r.recommended!)}>
                  Use {r.recommended} weeks <ChevronRight size={15} />
                </button>
              )}
            </p>
          ) : (
            <p>Check your goal with a dietitian before changing your intake.</p>
          )}
        </div>
      )}
      {(r.underweight || r.change > 1000) && (
        <div className="warning">
          This {r.underweight ? 'target is below the healthy BMI range' : 'surplus is unusually high'}.
          Please review your goal with a clinician.
        </div>
      )}
      <h3>Daily nutrients</h3>
      <div className="pair-grid">
        {keys.slice(1).map((k) => (
          <div key={k} className="row">
            <span>{nutrients[k][0]}</span>
            <b>
              {fmt(r.targets[k], 1)} {nutrients[k][1]}
            </b>
          </div>
        ))}
      </div>
      <small>
        Estimates for adults using Mifflin–St Jeor and ICMR–NIN reference intakes. Sodium is a limit.
        Individual needs vary.
      </small>
    </div>
  )
}
export function Done({ done }: { done: boolean }) {
  return (
    <span className={'done ' + (done ? 'checked' : '')}>
      {done && <Check size={15} strokeWidth={3} />}
    </span>
  )
}
