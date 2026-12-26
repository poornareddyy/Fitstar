'use client'
import { useState, useEffect, useRef, useMemo } from 'react'
import dynamic from 'next/dynamic'
import {
  LayoutDashboard,
  Utensils,
  Compass,
  ChartNoAxesCombined,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  Plus,
  Target,
  LogOut,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import {
  type Food,
  type Store,
  type Meal,
  startProfile,
  calculate,
  planForDay,
  dayKey,
  dateLabel,
  moveDay,
  emptyStore,
} from '@/lib/engine'
import { loadReferences } from '@/lib/catalog'
import { type Commit, starter, foodIndex } from '@/lib/store'
import { cloud, readCloud, writeCloud } from '@/lib/cloud'
import { Onboarding } from '@/components/Onboarding'
import { Brand, Dialog, PlanResults } from '@/components/ui'
import { Checklist, StreakCard, NutritionCard } from '@/components/Dashboard'
import { FoodDialog, MealList, Explorer, type OpenFood } from '@/components/Food'
import { profilePlanUpdates, upsertPlans } from '@/lib/weekly-review'
import { RecipeBuilder } from '@/components/RecipeBuilder'
import { recipeFood, recipeFoodId } from '@/lib/food-planning'
const Progress = dynamic(() => import('@/components/Progress'), { ssr: false })
const sections = ['Dashboard', 'Meal Log', 'Food Explorer', 'Progress']
const icons = [LayoutDashboard, Utensils, Compass, ChartNoAxesCombined]
const key = 'fitstar-v1'
function currentMeal(): Meal {
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit' }).format(
    new Date(),
  )
  return hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 18 ? 'Evening Snack' : 'Dinner'
}
type Panel = 'account' | 'plan' | 'edit' | 'calendar' | 'auth' | 'recipe' | null
export default function App() {
  const [data, setData] = useState<Store | null>(null)
  const [catalog, setCatalog] = useState<Food[]>(starter)
  const recipes = data?.recipes
  const catalogIndex = useMemo(() => foodIndex(catalog), [catalog])
  const index = useMemo(
    () => (recipes?.length ? { ...catalogIndex, ...foodIndex(recipes.map(recipeFood)) } : catalogIndex),
    [catalogIndex, recipes],
  )
  const [page, nav] = useState(0),
    [day, when] = useState(dayKey),
    [today, now] = useState(dayKey)
  const [panel, open] = useState<Panel>(null),
    [food, showFood] = useState<OpenFood | null>(null)
  const [user, login] = useState(''),
    [dark, theme] = useState(false),
    [error, report] = useState(''),
    [toast, notify] = useState('')
  const queue = useRef(Promise.resolve()),
    failed = useRef(false)
  const [busy, pending] = useState(0)
  useEffect(() => {
    let alive = true
    const local = async () => {
      const saved = localStorage.getItem(key)
      const store: Store | null = saved ? JSON.parse(saved) : null
      // Start onboarding immediately. Restore diaries only after their foods are available.
      if (!store || store.demo) setData(emptyStore(startProfile()))
      const references = await loadReferences()
      if (!alive) return
      setCatalog([...starter, ...references])
      if (store && !store.demo) setData(store)
    }
    async function init() {
      theme(localStorage.getItem('fitstar-theme') === 'dark')
      const session = cloud ? (await cloud.auth.getSession()).data.session : null
      if (!alive) return
      if (session) {
        login(session.user.id)
        const { foods, store } = await readCloud()
        if (!alive) return
        setCatalog(foods)
        setData(store ?? emptyStore(startProfile()))
      } else await local()
    }
    init().catch((e) => report(e.message || 'Could not load data'))
    const timer = setInterval(() => {
      const next = dayKey()
      if (next !== today) {
        now(next)
        when(next)
      }
    }, 60000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [today])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(''), 2800)
      return () => clearTimeout(t)
    }
  }, [toast])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  const commit: Commit = (next, m) => {
    if (failed.current) return
    setData(next)
    if (!user) {
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        report('Browser storage is full. Your latest change could not be saved.')
      }
    } else {
      pending((n) => n + 1)
      queue.current = queue.current
        .then(async () => {
          if (!failed.current) await writeCloud(next, m, user)
        })
        .catch((e) => {
          failed.current = true
          report('Sync stopped. Recent changes may be unsaved. ' + e.message)
        })
        .finally(() => pending((n) => n - 1))
    }
  }
  const go = (i: number) => {
    nav(i)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const close = () => open(null)
  const log = () => showFood({ type: 'search', meal: currentMeal() })
  const signOut = async () => {
    await cloud?.auth.signOut()
    location.reload()
  }
  if (error)
    return (
      <main className="center">
        <div className="card stack">
          <Brand />
          <p role="alert">{error}</p>
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
          {user && <button onClick={signOut}>Sign out</button>}
        </div>
      </main>
    )
  if (!data)
    return (
      <main className="center">
        <Brand />
      </main>
    )
  const s = data,
    p = s.profile
  const onboarding = (start: boolean) => (
    <Onboarding
      initial={start ? startProfile() : p}
      creating={start}
      save={(profile) => {
        const plans = start ? [] : profilePlanUpdates(s, profile, dayKey())
        commit(
          start
            ? emptyStore(profile)
            : {
                ...s,
                profile,
                nutritionPlans: upsertPlans(s.nutritionPlans, plans),
              },
          { type: 'profile', initial: start, plans },
        )
        if (start) {
          go(0)
          when(today)
        }
        notify('Your plan is saved')
        close()
      }}
    />
  )
  if (!p.name)
    return (
      <main className="center">
        <div className="card stack">
          <Brand />
          <h1>Create your profile</h1>
          {onboarding(true)}
          {user ? (
            <button className="link" onClick={signOut}>
              Sign out
            </button>
          ) : (
            cloud && (
              <button className="link" onClick={() => open('auth')}>
                Sign in or create account
              </button>
            )
          )}
        </div>
        {panel === 'auth' && (
          <Dialog title="FITSTAR account" close={close}>
            <Auth />
          </Dialog>
        )}
      </main>
    )
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit' }).format(
    new Date(),
  )
  const greeting = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  const date = (
    <div className="date">
      <button className="icon-btn" aria-label="Previous day" onClick={() => when(moveDay(day, -1))}>
        <ChevronLeft size={17} />
      </button>
      <button onClick={() => open('calendar')}>
        <CalendarDays size={17} />
        {day === today ? 'Today, ' : ''}
        {dateLabel(day, day.slice(0, 4) !== today.slice(0, 4))}
      </button>
      <button
        className="icon-btn"
        disabled={day >= today}
        aria-label="Next day"
        onClick={() => when(moveDay(day, 1))}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  )
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <button onClick={() => go(0)} aria-label="Fitstar dashboard">
            <Brand />
          </button>
          <nav className="nav">
            {sections.map((name, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={name}
                  className={i === page ? 'active' : ''}
                  aria-current={i === page ? 'page' : undefined}
                  onClick={() => go(i)}
                >
                  <Icon size={19} strokeWidth={2} />
                  {name}
                </button>
              )
            })}
          </nav>
          <div className="user">
            <button
              className="icon-btn"
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              onClick={() => {
                localStorage.setItem('fitstar-theme', dark ? 'light' : 'dark')
                theme(!dark)
              }}
            >
              {dark ? <Sun size={21} /> : <Moon size={21} />}
            </button>
            <i />
            <button className="avatar" aria-label="Profile and goals" onClick={() => open('account')}>
              <span className="photo" style={{ backgroundImage: 'none' }}>
                {p.name[0].toUpperCase()}
              </span>
              <ChevronDown size={16} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="page-heading">
          <h1>
            {page ? (
              sections[page]
            ) : day === today ? (
              <>
                Good {greeting}, {p.name.split(' ')[0]} <span className="wave">👋</span>
              </>
            ) : (
              'Daily overview'
            )}
          </h1>
          <div className="actions">
            {date}
            <button className="primary" onClick={page === 3 ? () => open('plan') : log}>
              {page === 3 ? (
                <>
                  <Target size={18} />
                  My plan
                </>
              ) : (
                <>
                  <Plus size={20} strokeWidth={2.4} />
                  Log food
                </>
              )}
            </button>
          </div>
        </div>
        {page < 2 ? (
          <div className="layout">
            <div className="col">
              {page === 0 && (
                <NutritionCard
                  s={s}
                  day={day}
                  suggest={() => showFood({ type: 'suggest', meal: currentMeal() })}
                />
              )}
              <MealList
                diary={s.diary[day] || {}}
                index={index}
                title={day === today ? 'Today’s meals' : 'Meals · ' + dateLabel(day)}
                open={showFood}
                all={page === 1}
                viewAll={!page ? () => go(1) : undefined}
              />
              {page === 1 && (
                <NutritionCard
                  s={s}
                  day={day}
                  suggest={() => showFood({ type: 'suggest', meal: currentMeal() })}
                />
              )}
            </div>
            <aside className="col">
              <StreakCard s={s} day={day} progress={() => go(3)} />
              <Checklist s={s} day={day} commit={commit} />
            </aside>
          </div>
        ) : page === 2 ? (
          <Explorer
            index={index}
            preference={p.diet_type}
            onCreateRecipe={() => open('recipe')}
            select={(id) => showFood({ type: 'explore', meal: currentMeal(), id })}
          />
        ) : (
          <Progress s={s} day={day} today={today} commit={commit} openPlan={() => open('plan')} />
        )}
        <footer className="row">
          <span>FITSTAR · Fitness like a superstar</span>
          <button className="link" onClick={() => open('edit')}>
            Edit my plan <ArrowRight size={15} />
          </button>
        </footer>
      </main>
      {panel === 'recipe' && (
        <RecipeBuilder
          index={catalogIndex}
          close={close}
          save={(recipe) => {
            commit({ ...s, recipes: [...(recipes ?? []), recipe] }, { type: 'recipe', recipe })
            close()
            showFood({ type: 'explore', meal: currentMeal(), id: recipeFoodId(recipe.id) })
            notify('Recipe saved')
          }}
        />
      )}
      {food && (
        <FoodDialog
          initial={food}
          s={s}
          day={day}
          index={index}
          commit={commit}
          close={() => showFood(null)}
          notify={notify}
        />
      )}
      {panel === 'calendar' && (
        <Dialog title="Choose a date" close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              when(String(new FormData(e.currentTarget).get('date')))
              close()
            }}
          >
            <input
              aria-label="Date"
              type="date"
              name="date"
              required
              defaultValue={day}
              max={today}
              min="1900-01-01"
            />
            <div className="actions">
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  when(today)
                  close()
                }}
              >
                Today
              </button>
              <button className="primary grow">View day</button>
            </div>
          </form>
        </Dialog>
      )}
      {panel === 'account' && (
        <Dialog title="Profile and goals" close={close}>
          <div className="stack">
            <div className="inset">
              <h2>{p.name}</h2>
              <p>
                {p.diet_type} · {p.activity}
              </p>
              <small>
                {user ? 'Signed in · Supabase sync' : 'Local profile · Saved in this browser'}
              </small>
            </div>
            <button className="secondary" onClick={() => open('plan')}>
              <Target size={18} />
              Body analytics & goals
            </button>
            <button className="secondary" onClick={() => open('edit')}>
              Edit profile
            </button>
            {cloud &&
              (user ? (
                <button disabled={busy > 0} className="link" onClick={signOut}>
                  <LogOut size={16} />
                  Sign out
                </button>
              ) : (
                <button className="link" onClick={() => open('auth')}>
                  Sign in or create account
                </button>
              ))}
          </div>
        </Dialog>
      )}
      {panel === 'plan' && (
        <Dialog title="Body analytics & goals" close={close} wide>
          <div className="stack">
            <p>
              {p.weight_kg} kg → {p.target_kg} kg in {p.weeks} weeks
            </p>
            {planForDay(s, today)?.review_week_start && (
              <small className="inset">
                Daily targets reflect your accepted plan from the weekly check-in.
              </small>
            )}
            <PlanResults
              plan={{
                ...calculate(p),
                targets: planForDay(s, today)?.targets ?? calculate(p).targets,
              }}
            />
            <button className="primary" onClick={() => open('edit')}>
              Edit plan
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'edit' && (
        <Dialog title="Edit profile" close={close}>
          {onboarding(false)}
        </Dialog>
      )}
      {panel === 'auth' && (
        <Dialog title="FITSTAR account" close={close}>
          <Auth />
        </Dialog>
      )}
      {toast && (
        <div role="status" className="toast">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
    </>
  )
}
function Auth() {
  const [message, set] = useState(''),
    [register, change] = useState(false),
    [loading, busy] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        busy(true)
        const form = new FormData(e.currentTarget),
          auth = { email: String(form.get('email')), password: String(form.get('password')) }
        const result = register
          ? await cloud!.auth.signUp(auth)
          : await cloud!.auth.signInWithPassword(auth)
        busy(false)
        if (result.error) set(result.error.message)
        else if (!result.data.session) set('Check your email to confirm your account, then sign in.')
        else location.reload()
      }}
    >
      <p>
        Sync your diary across devices. Accounts have their own data, separate from this browser’s local
        plan.
      </p>
      <label>
        Email
        <input type="email" name="email" required />
      </label>
      <label>
        Password
        <input type="password" name="password" required minLength={8} />
      </label>
      {message && <p role="status">{message}</p>}
      <button disabled={loading} className="primary">
        {register ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        className="link"
        onClick={() => {
          change(!register)
          set('')
        }}
      >
        {register ? 'Already registered? Sign in' : 'Create an account'}
      </button>
    </form>
  )
}
