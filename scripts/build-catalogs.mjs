import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const sources = {
  catalog: 'https://www.amiiboapi.org/api/amiibo/',
  games: 'https://raw.githubusercontent.com/8bitDream/AmiiboAPI/master/database/games_info.json',
  labels: 'https://raw.githubusercontent.com/solosky/pixl.js/main/fw/data/amiidb_amiibo.csv',
  fighters: 'https://www.smashbros.com/assets_v2/data/fighter.json',
}
const folder = new URL('../apps/web/public/catalogs/', import.meta.url)
const platforms = { gamesSwitch2: 'Switch 2', gamesSwitch: 'Switch', gamesWiiU: 'Wii U', games3DS: '3DS' }

async function download(name, url) {
  const local = process.env.CATALOG_INPUT
  if (local)
    return readFile(`${local}/${name}`, 'utf8')
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok)
    throw new Error(`${url}: ${response.status}`)
  return response.text()
}

const inputs = Object.fromEntries(await Promise.all(
  Object.entries(sources).map(async ([name, url]) => [name, await download(name, url)]),
))
const curated = JSON.parse(await readFile(new URL('./catalog-labels.json', import.meta.url), 'utf8'))
const seriesByGame = new Map(Object.entries(curated.gameSeries).flatMap(([series, data]) =>
  data.games.map(game => [game, series]),
))
const labels = Object.fromEntries(inputs.labels.split(/\r?\n/).flatMap((line) => {
  const fields = Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g), match => (match[1] ?? match[2]).replaceAll('""', '"'))
  const [id, , zh] = fields
  return /^[a-f\d]{16}$/i.test(id ?? '') && zh ? [[id.toLowerCase(), zh.trim()]] : []
}))
const { amiibo } = JSON.parse(inputs.catalog)
const { amiibos: usages } = JSON.parse(inputs.games)
const { fighters } = JSON.parse(inputs.fighters)
const games = new Map()
const descriptions = new Map()

const fighterKey = name => name.replace(/<br\s*\/?>/gi, ' ').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
const localizedFighters = new Map()
for (const { displayName } of fighters) {
  const names = [displayName.en_US, displayName.TC, displayName.ja_JP, displayName.ko_KR]
    .map(name => name?.replace(/<br\s*\/?>/gi, ' ').trim().split(/\s*\/\s*/) ?? [])
  if (names.some(column => column.length !== names[0].length))
    continue
  const simplified = displayName.SC?.replace(/<br\s*\/?>/gi, ' ').trim().split(/\s*\/\s*/)
  for (const [index, english] of names[0].entries()) {
    const chinese = simplified?.length === names[0].length ? simplified[index] : undefined
    localizedFighters.set(fighterKey(english), {
      ...(chinese && /\p{Script=Han}/u.test(chinese) ? { 'zh-Hans': chinese } : {}),
      'zh-Hant': names[1][index],
      'ja': names[2][index],
      'ko': names[3][index],
    })
  }
}

const figures = amiibo.map((entry) => {
  const id = (entry.head + entry.tail).toLowerCase()
  const variant = entry.variant?.toLowerCase()
  const key = fighterKey(entry.name)
  const curatedLabels = curated.figures[id]
  // Match the full name so themed figures retain their own names.
  const fighterNames = entry.type === 'Figure' && (entry.amiiboSeries === 'Super Smash Bros.' || fighterKey(entry.character) === key)
    ? localizedFighters.get(key)
    : undefined
  const names = {
    ...(labels[id] && { 'zh-Hans': labels[id] }),
    ...curatedLabels?.fallback,
    ...fighterNames,
    ...curatedLabels?.names,
  }
  const aliases = [...new Set([...(curatedLabels?.aliases ?? []), labels[id]])]
    .filter(alias => alias && !Object.values(names).includes(alias))
  const relations = []
  for (const [field, platform] of Object.entries(platforms)) {
    const upstreamGames = usages[`0x${id}`]?.[field] ?? []
    const additionalGames = curated.additionalGames.filter(game =>
      game.platform === platform && game.figures.includes(id)
      && !upstreamGames.some(upstream => upstream.gameName === game.gameName),
    )
    for (const game of [...upstreamGames, ...additionalGames]) {
      if (!game.amiiboUsage?.length || !game.gameName)
        continue
      const name = platform === '3DS' && game.gameName === 'Yoshi\'s Woolly World'
        ? 'Poochy & Yoshi\'s Woolly World'
        : game.gameName
      const key = `${platform}:${name}`
      if (!games.has(key)) {
        const base = name.replace(/\s*[–—-]\s*Nintendo Switch 2 Edition$/i, '')
        const gameSeries = seriesByGame.get(base)
        games.set(key, {
          index: games.size,
          name,
          platform,
          ...(gameSeries && { gameSeries }),
          ...curated.games[name.replace(/'/g, '’')],
        })
      }
      const effects = game.amiiboUsage.flatMap(({ Usage, write }) => {
        const text = Usage?.trim()
        if (!text)
          return []
        if (!descriptions.has(text))
          descriptions.set(text, descriptions.size)
        return [[descriptions.get(text), Boolean(write)]]
      })
      if (effects.length)
        relations.push([games.get(key).index, effects])
    }
  }
  return {
    id,
    ...(variant ? { variant } : {}),
    name: entry.name,
    character: entry.character,
    series: entry.amiiboSeries,
    ...(curated.gameSeries[entry.gameSeries] && { gameSeries: entry.gameSeries }),
    type: entry.type,
    image: entry.imgwebp || entry.image,
    ...(Object.keys(names).length ? { names } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(relations.length ? { games: relations } : {}),
  }
})
if (!figures.length || !games.size || figures.some(figure => !figure.image))
  throw new Error('The upstream catalog is incomplete.')
await mkdir(folder, { recursive: true })
await writeFile(new URL('catalog.json', folder), `${JSON.stringify({
  figures,
  games: Array.from(games.values(), ({ index, ...game }) => game),
  descriptions: Array.from(descriptions.keys()),
  seriesNames: {
    ...Object.fromEntries([...new Set(figures.map(figure => figure.series))]
      .filter(series => curated.gameSeries[series])
      .map(series => [series, curated.gameSeries[series].names])),
    ...curated.series,
  },
  gameSeries: curated.gameSeries,
})}\n`)
await writeFile(new URL('sources.json', folder), `${JSON.stringify(Object.fromEntries(
  Object.entries(sources).map(([name, url]) => [name, { url, sha256: createHash('sha256').update(inputs[name]).digest('hex') }]),
), null, 2)}\n`)
console.log(`${figures.length} figures, ${games.size} games: ${fileURLToPath(folder)}`)
