import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) console.log(msg.text().slice(0, 200))
})
page.setDefaultTimeout(9000)
const button = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => button(name).click()
const text = (txt) => page.getByText(txt, { exact: true })
const fill = async (name, val) => page.getByLabel(name, { exact: true }).fill(val)
const check = async () => {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'page overflow',
  )
}
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png', fullPage: true })
}
try {
  await page.goto(process.env.APP_URL || 'http://localhost:3000/', { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: 'Create your profile' }).waitFor()
  assert.equal(await text('Nutrition overview').count(), 0)
  assert.equal(await page.getByLabel('Age (years)').inputValue(), '')
  await page.evaluate(() =>
    localStorage.setItem('fitstar-v1', JSON.stringify({ demo: true, profile: { name: 'Aarav' } })),
  )
  await page.reload()
  await page.getByRole('heading', { name: 'Create your profile' }).waitFor()
  assert.equal(await text('Nutrition overview').count(), 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await check()
  await fill('First name', 'Priya')
  await page.getByLabel('Biological sex').selectOption('Female')
  await fill('Age (years)', '28')
  await fill('Centimetres', '175')
  await fill('Current weight (kg)', '75')
  await click('Continue')
  await fill('Target weight (kg)', '61')
  await fill('Timeline', '3')
  await click('Calculate plan')
  await page.locator('.warning').waitFor()
  await page.locator('.warning button').first().click()
  assert.equal(await page.locator('.warning').count(), 0)
  await click('Save plan')
  await page.getByText(/Priya/).waitFor()
  await text('0 / 3.5 L').waitFor()
  await text('Nutrition overview').waitFor()
  assert.equal(await text('No food logged').count(), 4)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await shot('desktop')
  for (const width of [1024, 820, 768, 320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await check()
    if ([390, 820].includes(width)) await shot('mobile' + width)
  }
  await click('Dark mode')
  await shot('dark')
  await click('Light mode')
  await click('View details')
  await text('Vitamin D').waitFor()
  await click('Close')
  await page.locator('.water-btn').click()
  await text('0.25 / 3.5 L').waitFor()
  await page.reload()
  await text('0.25 / 3.5 L').waitFor()
  await click('Add to Dinner')
  await fill('Search foods', 'chapati')
  await page.locator('.food-match').first().click()
  await fill('Quantity', '2')
  await text('70 g total').waitFor()
  await click('Add to meal')
  await page.locator('.cal-wrap').getByText('193', { exact: true }).waitFor()
  await page.locator('.meal-open').last().click()
  await click('Save as combo')
  await fill('Combo name', 'Two rotis')
  await click('Save')
  await click('Log Two rotis')
  await page.locator('.cal-wrap').getByText('385', { exact: true }).waitFor()
  await page.locator('.meal-open').last().click()
  await button('Edit portion for Roti').first().click()
  await fill('Quantity', '1')
  await click('Save portion')
  await page.getByText('1 × medium roti · 35 g').waitFor()
  await click('Close')
  await click('Add to Dinner')
  await page.locator('.recent-foods').getByRole('button', { name: /Roti/ }).click()
  await text('70 g total').waitFor()
  await click('Close')
  await click('Previous day')
  await click('Add to Breakfast')
  await fill('Search foods', 'Idli')
  await page.locator('.matches .food-match').first().click()
  await click('Add to meal')
  await click('Next day')
  await click('Add to Breakfast')
  await click('Copy yesterday’s breakfast')
  await page.locator('.meal-open').first().getByText('Idli').waitFor()
  await click('What can I eat next?')
  await page
    .getByRole('dialog', { name: 'What can I eat next?' })
    .locator('.food-match:visible')
    .first()
    .click()
  await page
    .getByRole('dialog', { name: 'Log food' })
    .getByRole('button', { name: 'Add to meal' })
    .waitFor()
  await click('Close')
  await click('Food Explorer')
  await page.getByText('23,611', { exact: true }).waitFor()
  const source = page.getByLabel('Food source', { exact: true })
  await source.selectOption('USDA')
  await fill('Search foods', 'bhindi')
  await page.locator('.food-match').filter({ hasText: /okra/i }).first().waitFor()
  await page.getByLabel('All 11 nutrients').check()
  await page.locator('.food-match').first().click()
  await page.locator('a[href*="fdc.nal.usda.gov/food-details"]').waitFor()
  await click('Close')
  await click('Clear filters')
  await source.selectOption('Indian recipes')
  await fill('Search foods', 'dosa')
  await page.locator('.food-match').filter({ hasText: 'Masala dosa paneer fillings' }).waitFor()
  await check()
  await shot('catalog-mobile')
  await page.setViewportSize({ width: 320, height: 790 })
  await check()
  await page.setViewportSize({ width: 390, height: 844 })
  await fill('Search foods', 'Idli')
  await page.locator('.food-match').first().click()
  await text('INDB · ASC144').waitFor()
  await click('Use 100 g')
  await text('137.5 kcal').waitFor()
  await page.locator('tr').filter({ hasText: 'Vitamin B12' }).getByText('—').waitFor()
  await check()
  await shot('catalog-nutrients')
  await page.getByRole('combobox', { name: 'Meal', exact: true }).selectOption('Lunch')
  await click('Add to meal')
  await page.reload()
  await page.locator('.meal-open').nth(1).getByText('Idli').waitFor()
  await click('View details')
  assert.equal(await page.locator('tr').filter({ hasText: 'Vitamin B12' }).getByText('—').count(), 2)
  await click('Close')
  await click('Food Explorer')
  await fill('Search foods', 'Lassi')
  await page.locator('.food-match').first().click()
  await page.getByLabel('Serving unit').selectOption('ml')
  await text('104 g total').waitFor()
  await click('Close')
  await click('Create recipe')
  await fill('Recipe name', 'My curd rice')
  await fill('Find an ingredient', 'white rice')
  await page.locator('.recipe-options .food-match').first().click()
  await fill('Ingredient weight (g)', '200')
  await click('Add ingredient')
  await fill('Find an ingredient', 'Curd')
  await button('Curd').click()
  await fill('Ingredient weight (g)', '100')
  await click('Add ingredient')
  await fill('Cooked batch weight (g)', '400')
  await fill('One serving weight (g)', '150')
  await click('Save recipe')
  await text('150 g total').waitFor()
  await text('120.4 kcal').waitFor()
  await page.getByRole('combobox', { name: 'Meal', exact: true }).selectOption('Dinner')
  await click('Add to meal')
  await page.reload()
  await page
    .locator('.meal-open')
    .last()
    .getByText(/My curd rice/)
    .waitFor()
  await click('Progress')
  await text('Weekly summary').waitFor()
  await text('7-day average').waitFor()
  await click('90 days')
  await click('7 days')
  await button('Log weight').first().click()
  await fill('Weight (kg)', '73.5')
  await click('Update weight')
  await text('73.5 kg').waitFor()
  for (const offset of [2, 1]) {
    const priorWeighIn = await page.evaluate((days) => {
      const date = new Date(Date.now() - days * 86400000)
      return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(date)
    }, offset)
    await button('Log weight').first().click()
    await fill('Date', priorWeighIn)
    await fill('Weight (kg)', '74')
    await click('Save weight')
  }
  await page.locator('.recharts-line-curve[stroke="var(--orange)"]').waitFor()
  await page.waitForTimeout(500)
  await check()
  await shot('progress')
  await click('Dashboard')
  await click('Customize checklist')
  await fill('Water target (ml)', '3000')
  await click('Save changes')
  await text('0.25 / 3 L').waitFor()
  await click('Previous day')
  await text('Daily overview').waitFor()
  await click('Next day')
  await page.reload()
  await page.getByText(/Priya/).waitFor()
  await check()
  await click('Progress')
  await click('Review last week')
  await text('No meals were logged in the review week.').waitFor()
  assert.equal(await button('Apply new plan').count(), 0)
  await click('Log today’s weight')
  await fill('Weight (kg)', '75')
  await click('Update weight')
  await page.getByRole('dialog', { name: 'Weekly check-in' }).waitFor()
  await click('Close')

  const days = await page.evaluate(() => {
    const key = 'fitstar-v1'
    const data = JSON.parse(localStorage.getItem(key))
    const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })
    const today = format.format(new Date())
    const weekday = new Date(today).getUTCDay()
    const priorMondayDistance = ((weekday + 6) % 7) + 7
    const day = (before) => new Date(Date.parse(today) - before * 86400000).toISOString().slice(0, 10)
    Object.assign(data.profile, {
      start_date: day(35),
      weight_kg: 75,
      target_kg: 67,
      weeks: 16,
      height_cm: 175,
      age: 28,
      activity: 'Moderately Active',
      sex: 'Male',
    })
    data.diary = {}
    for (let i = 0; i < 5; i++) {
      data.diary[day(priorMondayDistance - i)] = {
        Lunch: [
          {
            id: crypto.randomUUID(),
            food_id: 'roti',
            unit: 'g',
            quantity: 100,
            grams: 100,
            totals: {
              calories: 2099,
              protein: 86,
              carbs: 250,
              fat: 70,
              fiber: 18,
              iron: 6,
              calcium: 500,
              vitamin_d: 5,
              b12: 2,
              vitamin_c: 50,
              sodium: 1800,
            },
          },
        ],
      }
    }
    data.weights = [12, 9, 5, 2].map((offset) => ({
      date: day(priorMondayDistance - 7 + offset),
      weight_kg: 75,
      notes: '',
    }))
    data.weights.push({ date: today, weight_kg: 75, notes: '' })
    localStorage.setItem(key, JSON.stringify(data))
    return { today, yesterday: day(1), reviewWeek: day(priorMondayDistance) }
  })
  await page.reload()
  await text('of 2,099 kcal').waitFor()
  await click('Progress')
  await click('Review last week')
  await text('Suggested plan').waitFor()
  await text('1,999 kcal').waitFor()
  assert.equal(
    await page.evaluate(() =>
      Boolean(JSON.parse(localStorage.getItem('fitstar-v1')).nutritionPlans?.length),
    ),
    false,
  )
  await click('Apply new plan')
  await page.getByRole('status').filter({ hasText: 'Weekly plan applied on' }).waitFor()
  assert.deepEqual(
    await page.evaluate(() => {
      const [plan] = JSON.parse(localStorage.getItem('fitstar-v1')).nutritionPlans
      return [plan.effective_date, plan.review_week_start, plan.targets.calories]
    }),
    [days.today, days.reviewWeek, 1999],
  )
  await click('Close')
  await click('Dashboard')
  await text('of 1,999 kcal').waitFor()
  await click('Previous day')
  await text('of 2,099 kcal').waitFor()
  await click('Next day')
  await page.reload()
  await text('of 1,999 kcal').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} catch (e) {
  console.error(errors, await page.locator('body').innerText())
  await shot('error')
  throw e
} finally {
  await browser.close()
}
