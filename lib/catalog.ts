import { keys, type Food, type Diet } from './engine'
import { fitsDiet } from './food-planning'

let loading: Promise<Food[]> | undefined
export function loadReferences() {
  return (loading ??= fetch('/catalog.json').then(async (response) => {
    if (!response.ok) throw Error('Could not load food references. Check your connection and reload.')
    return (await response.json()) as Food[]
  }))
}

export function sourceInfo(food: Food) {
  if (food.id.startsWith('indb-'))
    return {
      group: 'Indian recipes',
      label: 'INDB',
      url: 'https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-',
    }
  if (food.id.startsWith('fdc-'))
    return {
      group: 'USDA',
      label: 'USDA',
      url: 'https://fdc.nal.usda.gov/food-details/' + food.id.slice(4) + '/nutrients',
    }
  if (food.id.startsWith('ausnut-'))
    return {
      group: 'Australia',
      label: 'AUSNUT',
      url: 'https://www.foodstandards.gov.au/science-data/food-nutrient-databases/ausnut/data-files',
    }
  if (food.id.startsWith('cofid-'))
    return {
      group: 'UK',
      label: 'CoFID',
      url: 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid',
    }
  if (food.id.startsWith('personal-recipe:')) return { group: 'My recipes', label: 'My recipe' }
  if (food.source === 'FITSTAR starter estimate') return { group: 'FITSTAR', label: 'Estimate' }
  return { group: 'Other', label: food.source }
}

const clean = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}%]+/gu, ' ')
    .trim()
const variants = [
  ['milk', 'doodh', 'दूध'],
  ['tea', 'chai', 'चाय'],
  ['rice flour', 'chawal atta', 'चावल का आटा'],
  ['egg', 'anda', 'अंडा'],
  ['chicken', 'murgh', 'चिकन'],
  ['fish', 'machli', 'मछली'],
  ['lentil', 'dal', 'daal', 'दाल'],
  ['ghee', 'घी'],
  ['wheat', 'gehun', 'गेहूं'],
  ['pearl barley', 'jau', 'जौ'],
  ['apple', 'seb', 'सेब'],
  ['lassi', 'लस्सी'],
  ['buttermilk', 'chaas', 'छाछ'],
  ['chickpea', 'chana', 'channa', 'चना', 'garbanzo', 'kabuli chana', 'chole', 'छोले'],
  ['kidney bean', 'rajma', 'राजमा'],
  ['mung bean', 'green gram', 'moong', 'mungbean', 'मूंग'],
  ['pigeon pea', 'arhar', 'toor dal', 'tur dal', 'अरहर'],
  ['black gram', 'urad', 'उड़द'],
  ['lentils', 'masoor', 'मसूर'],
  ['spinach', 'palak', 'पालक'],
  ['okra', 'bhindi', 'ladies finger', 'भिंडी'],
  ['bottle gourd', 'lauki', 'dudhi', 'लौकी'],
  ['bitter gourd', 'karela', 'करेला'],
  ['eggplant', 'brinjal', 'baingan', 'बैंगन'],
  ['cauliflower', 'gobhi', 'gobi', 'गोभी'],
  ['coriander', 'cilantro', 'dhaniya', 'धनिया'],
  ['fenugreek', 'methi', 'मेथी'],
  ['turmeric', 'haldi', 'हल्दी'],
  ['ginger', 'adrak', 'अदरक'],
  ['garlic', 'lehsun', 'लहसुन'],
  ['cumin', 'jeera', 'जीरा'],
  ['groundnut', 'peanut', 'moongphali', 'मूंगफली'],
  ['almond', 'badam', 'बादाम'],
  ['cashew', 'kaju', 'काजू'],
  ['finger millet', 'ragi', 'nachni', 'रागी'],
  ['sorghum', 'jowar', 'ज्वार'],
  ['pearl millet', 'bajra', 'बाजरा'],
  ['semolina', 'suji', 'sooji', 'rava', 'सूजी'],
  ['chickpea flour', 'gram flour', 'besan', 'बेसन'],
  ['yogurt', 'yoghurt', 'dahi', 'curd', 'दही'],
  ['rice', 'chawal', 'चावल'],
  ['potato', 'aloo', 'आलू'],
  ['chapati', 'chapatti', 'roti', 'रोटी'],
  ['poha', 'pohe', 'flattened rice', 'पोहा'],
  ['idli', 'idly', 'इडली'],
  ['biryani', 'biriyani', 'बिरयानी'],
  ['paratha', 'parantha', 'पराठा'],
  ['puri', 'poori', 'पूरी'],
  ['dosa', 'dosai', 'डोसा'],
  ['paneer', 'पनीर'],
  ['Indian gooseberry', 'amla', 'आंवला'],
  ['banana', 'kela', 'केला'],
  ['mango', 'aam', 'आम'],
].map((group) => group.map(clean))

// Surface popular Indian preparations before the long alphabetical lists.
const featured = new Set([
  'indb-bfp045',
  'indb-asc146',
  'indb-asc144',
  'indb-asc096',
  'indb-asc167',
  'indb-asc215',
  'indb-asc240',
  'indb-asc123',
  'indb-asc165',
  'indb-osr139',
  'indb-asc021',
  'indb-asc001',
  'indb-asc226',
  'indb-bfp043',
  'indb-asc170',
  'indb-asc105',
  'indb-asc162',
  'indb-asc126',
])
type Index = Record<string, Food>
function buildIndex(index: Index) {
  const entries = Object.values(index)
    .map((food) => {
      const names = [food.name, ...food.aliases].map(clean)
      const search = names.join(' ')
      const { group } = sourceInfo(food)
      const priority =
        group === 'My recipes' ? 0 : group === 'FITSTAR' ? 1 : group === 'Indian recipes' ? 2 : 3
      return {
        food,
        names,
        search,
        compact: search.replaceAll(' ', ''),
        group,
        priority,
        featured: featured.has(food.id),
        full: keys.every((k) => k === 'calories' || food[k] !== null),
      }
    })
    .sort((a, b) => (a.featured ? 0.5 : a.priority) - (b.featured ? 0.5 : b.priority))
  const categories = Array.from(new Set(entries.map((e) => e.food.category))).sort()
  const sources = ['Indian recipes', 'USDA', 'Australia', 'UK', 'FITSTAR', 'My recipes', 'Other'].filter(
    (source) => entries.some((e) => e.group === source),
  )
  const ideas = entries
    .filter((e) => e.priority <= 1 || (e.featured && e.food.default_unit !== 'g'))
    .map((e) => e.food)
  return { entries, categories, sources, ideas }
}
const cache = new WeakMap<Index, ReturnType<typeof buildIndex>>()
export function catalogIndex(index: Index) {
  let result = cache.get(index)
  if (!result) {
    result = buildIndex(index)
    cache.set(index, result)
  }
  return result
}
export function searchFoods(
  index: Index,
  q: string,
  diet: Diet | 'All diets' = 'All diets',
  category = 'All categories',
  source = 'All sources',
  full = false,
) {
  const needle = clean(q)
  const compact = needle.replaceAll(' ', '')
  const terms = needle.split(' ')
  const alternatives = variants.find((group) => group.includes(needle)) ?? []
  const translated = terms.map((term) =>
    /[\u0900-\u097f]/.test(term) ? (variants.find((group) => group.includes(term)) ?? [term]) : [term],
  )
  const buckets: Food[][] = Array.from({ length: 9 }, () => [])
  for (const item of catalogIndex(index).entries) {
    const { food, group, priority, names, search } = item
    if (
      (source !== 'All sources' && source !== group) ||
      (full && !item.full) ||
      (category !== 'All categories' && category !== food.category) ||
      !fitsDiet(food, diet)
    )
      continue
    if (!needle || names.includes(needle)) buckets[0].push(food)
    else if (search.includes(needle) || item.compact.includes(compact)) {
      const rank = names.some((n) => n.startsWith(needle)) ? 1 : 2
      buckets[priority <= 1 ? 1 : priority === 2 ? rank + 1 : rank + 3].push(food)
    } else if (
      terms.length > 1 &&
      translated.every((options) => options.some((t) => search.includes(t)))
    )
      buckets[6].push(food)
    else if (alternatives.some((t) => search.includes(t))) buckets[7].push(food)
  }
  return buckets.flat()
}
