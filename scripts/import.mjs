import { readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const rows = JSON.parse(readFileSync(process.argv[2] || 'data/foods.json', 'utf8'))
const numbers =
  'calories_per_100g protein carbs fat fiber iron calcium vitamin_d b12 vitamin_c sodium'.split(' ')
const strings = ['id', 'name', 'category', 'default_unit', 'source']
const columns = [...strings, 'diet_type', ...numbers, 'aliases', 'serving_units']
const ids = new Set()
if (!Array.isArray(rows) || !rows.length) throw Error('Expected a nonempty array')
for (const [i, f] of rows.entries()) {
  const u = f.serving_units
  if (
    strings.some((k) => typeof f[k] !== 'string' || !f[k].trim()) ||
    !/^[a-z0-9_-]+$/.test(f.id) ||
    ids.has(f.id) ||
    ![null, 'Vegan', 'Vegetarian', 'Eggetarian', 'Non-Vegetarian'].includes(f.diet_type) ||
    !Array.isArray(f.aliases) ||
    f.aliases.some((a) => typeof a !== 'string') ||
    numbers.some(
      (k, j) =>
        !(j >= 4 && f[k] === null) &&
        (!Number.isFinite(f[k]) || f[k] < 0 || f[k] > [1000, 100, 100, 100, 100][j]),
    ) ||
    u?.g !== 1 ||
    !Object.hasOwn(u, f.default_unit) ||
    Object.entries(u).some(([k, v]) => !k.trim() || !Number.isFinite(v) || v <= 0) ||
    Object.keys(f).some((k) => !columns.includes(k))
  )
    throw Error('Invalid or duplicate food at row ' + (i + 1) + ': ' + f.name)
  ids.add(f.id)
}
const upload = process.argv.includes('--upload')
let db,
  sql = 'begin;\n'
if (upload)
  db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  })
for (let i = 0; i < rows.length; i += 250) {
  const batch = rows.slice(i, i + 250)
  if (db) {
    const { error } = await db.from('foods').upsert(batch, { onConflict: 'id' })
    if (error) throw new Error(error.message)
  } else {
    const json = JSON.stringify(batch).replaceAll("'", "''")
    sql +=
      "insert into public.foods select * from jsonb_populate_recordset(null::public.foods, '" +
      json +
      "'::jsonb) on conflict (id) do update set " +
      columns
        .slice(1)
        .map((k) => k + '=excluded.' + k)
        .join(', ') +
      ';\n'
  }
}
if (!db) writeFileSync(process.argv[3] || 'supabase/seed.sql', sql + 'commit;\n')
console.log(rows.length, upload ? 'foods upserted' : 'foods validated and written to SQL')
