import type { Figure, Locale } from '@amiibo-link/core'
import type { Reward } from '@amiibo-link/data'
import { figureDetails, figureKey, figureName, filterLibrary, gameLibrary, gameName, prepareCatalog, rewardGroups, rewardMatcher, rewardStage, searchFigures } from '@amiibo-link/core'
import { messages, rewardName } from '@amiibo-link/data'
import source from '@amiibo-link/data/catalog.json'

export const dex = prepareCatalog(source)
const library = gameLibrary(dex)
const figures = new Map(dex.figures.map(item => [figureKey(item), item]))

export function byKey(key: string) {
  return figures.get(key)
}

export function cards(locale: Locale, view: string, query: string, game: number | null) {
  if (view === 'games') {
    return filterLibrary(dex, library, query).map(entry => ({
      key: String(entry.index),
      title: gameName(entry.game, locale),
      subtitle: `${entry.count} amiibo`,
      image: entry.cover || '',
      platforms: entry.platforms,
      white: entry.cover?.includes('/jp/') ?? false,
      zoom: entry.cover?.endsWith('/niconico.jpg') ?? false,
      shell: { 'Switch 2': 'next', 'Switch': 'switch', 'Wii U': 'wii', '3DS': 'ds' }[entry.displayPlatform],
    }))
  }
  return searchFigures(dex, query, game, true).figures.map(item => ({
    key: figureKey(item),
    title: figureName(item, locale),
    image: item.image,
    subtitle: dex.seriesNames?.[item.series]?.[locale] ?? item.series,
    platforms: [],
    shell: '',
  }))
}

export type Card = ReturnType<typeof cards>[number]
export function records(figure: Figure, gameIndex: number | null, query: string) {
  return figureDetails({ catalog: dex, gameIndex, figure, query, scoped: gameIndex !== null })
}

type RecordEntry = ReturnType<typeof records>[number]
const percent = (n: number) => `${Number(n.toFixed(2))}%`

export function rewards(record: RecordEntry, locale: Locale, query: string, saved: string | null, selected?: number) {
  const text = messages[locale]
  const labels: Record<string, string> = text.drops
  const notes: Record<string, string> = text.rewardNotes
  const matches = rewardMatcher(query)
  const table = record.verified?.table
  const stages = table?.stages ?? []
  const stage = selected ?? (table ? rewardStage(table, saved, matches) : 0)
  const row = (name: string, note = '', key = name, hit = false) => ({ name, note, image: record.images?.[key] ?? '', hit })
  const reward = (item: Reward) => row(rewardName(item, locale), notes[item.note], item.name, matches(item))
  const rows = (table ? table.specials ?? [] : record.verified?.items ?? []).map(reward)
  const island = record.animalCrossing
  if (island) {
    const ac = text.acnh
    if (island.residents.length)
      rows.push(row(island.residents.map(names => names[locale] ?? names.en).join(' / '), island.collaboration ? ac.crossoverCamp : ac.camp))
    for (const poster of island.posters)
      rows.push(row(poster.names[locale] ?? poster.names.en, ac.poster.replace('{price}', String(poster.price)), poster.names.en))
    for (const key of ['photo', 'coffee', 'vacationHome', 'hotel'] as const) {
      if (island[key])
        rows.push(row(ac[key]))
    }
    for (const item of island.shop ?? [])
      rows.push(row(item.names[locale] ?? item.names.en, ac.bells.replace('{price}', String(item.price)), item.names.en))
  }
  if (!island && !record.verified)
    rows.push(...record.effects.map(effect => row(effect.text, effect.write ? text.writesToTag : '')))

  const groups = table ? rewardGroups(table, stage, matches) : []
  const hasHits = groups.some(group => group.hit)
  return {
    rows: rows.map((value, index) => ({ ...value, index })),
    stage,
    stages: stages.map(key => labels[key]),
    intro: table?.intro ? labels[table.intro] : '',
    source: island?.source ?? record.verified?.url ?? '',
    groups: groups.map((group, i) => {
      const hints = group.hints.map(hint => labels[hint])
      if (group.locked && group.lockedHint)
        hints.push(labels[group.lockedHint].replace('{rate}', percent(group.locked)))
      if (group.partial)
        hints.push(labels.partial.replace('{rate}', percent(group.total)))
      if (!group.items.length)
        hints.push(labels.noDrop)
      return {
        title: labels[group.label] + (group.quantity ? ` × ${group.quantity}` : ''),
        rate: group.items.length && group.rate != null ? percent(group.rate) : '',
        open: hasHits ? group.hit : i === 0,
        hints,
        column: group.column ? labels[group.column] : '',
        baseColumn: group.baseColumn ? labels[group.baseColumn] : '',
        items: group.items.map((item, index) => ({
          index,
          name: rewardName(item, locale) + (item.count ? ` ×${item.count}` : ''),
          hit: matches(item),
          value: item.value ?? (item.rate == null ? '' : percent(item.rate)),
          base: group.baseColumn && group.rate != null && item.rate != null ? percent(group.rate * item.rate / 100) : '',
          image: record.images?.[item.name] ?? '',
        })),
      }
    }),
  }
}
