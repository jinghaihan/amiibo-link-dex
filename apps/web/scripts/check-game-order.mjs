import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
const executablePath = process.env.DEX_CHROMIUM || [
  join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
  chromium.executablePath(),
].find(path => existsSync(path))
const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1512, height: 982 } })
  page.setDefaultTimeout(10_000)
  await page.addInitScript(() => localStorage.setItem('dex.locale', 'en'))
  await page.goto(server.resolvedUrls.local[0])
  const checks = await page.evaluate(async () => {
    const { loadCatalog } = await import('/src/domain/catalog.ts')
    const { orderGameDetails, gameReleaseDate, gameReleases: releaseData } = await import('/test/browser.ts')
    const catalog = await loadCatalog()
    const sourceKeys = new Set(Object.values(releaseData.sources).flat())
    for (const [key, date] of Object.entries(releaseData.dates)) {
      if (!catalog.games.some(game => `${game.platform}:${game.name}` === key) || !sourceKeys.has(key) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date)
        throw new Error(`Invalid or unsourced release date: ${key}`)
    }
    const record = (name, platform, hasDetails = true) => {
      const index = catalog.games.findIndex(game => game.name === name && game.platform === platform)
      if (index < 0)
        throw new Error(`Missing test game: ${name}`)
      return { index, game: catalog.games[index], matchesReward: false, hasDetails }
    }
    const botw = record('The Legend of Zelda: Breath of the Wild', 'Switch')
    const totk = record('The Legend of Zelda: Tears of the Kingdom', 'Switch')
    const edition = record('The Legend of Zelda: Breath of the Wild – Nintendo Switch 2 Edition', 'Switch 2')
    const crossing = record('Animal Crossing: New Horizons – Nintendo Switch 2 Edition', 'Switch 2')
    const unknown = { index: 999, game: { name: 'Unknown', platform: 'Switch' }, matchesReward: false, hasDetails: true }
    const input = [unknown, botw, crossing, totk, edition]
    const defaultOrder = orderGameDetails(input, catalog, null)
    const seriesOrder = orderGameDetails(input, catalog, null, '塞尔达')
    const undetailed = { ...crossing, hasDetails: false }
    return {
      defaultOrder: defaultOrder.map(item => item.game.name),
      newestFirst: defaultOrder.slice(0, -1).every((item, index, list) => !index || gameReleaseDate(list[index - 1].game) >= gameReleaseDate(item.game)),
      unknownLast: defaultOrder.at(-1) === unknown,
      detailsFirst: orderGameDetails([undetailed, botw, unknown], catalog, null).at(-1) === undetailed,
      seriesFirst: seriesOrder.slice(0, 3).every(item => item.game.gameSeries === 'The Legend of Zelda'),
      gameFirst: orderGameDetails(input, catalog, botw.index)[0] === botw,
      relatedSeriesNext: orderGameDetails(input, catalog, botw.index).slice(1, 3).every(item => item.game.gameSeries === 'The Legend of Zelda'),
      stable: orderGameDetails(input.toReversed(), catalog, null).map(item => item.index).join() === defaultOrder.map(item => item.index).join(),
      untouched: input[0] === unknown,
      dates: { botw: gameReleaseDate(botw.game), totk: gameReleaseDate(totk.game), edition: gameReleaseDate(edition.game), crossing: gameReleaseDate(crossing.game) },
      covered: catalog.games.filter(game => gameReleaseDate(game)).length,
      total: catalog.games.length,
    }
  })
  for (const key of ['newestFirst', 'unknownLast', 'detailsFirst', 'seriesFirst', 'gameFirst', 'relatedSeriesNext', 'stable', 'untouched'])
    assert.equal(checks[key], true, key)
  assert.deepEqual(checks.dates, { botw: '2017-03-03', totk: '2023-05-12', edition: '2025-06-05', crossing: '2026-01-15' })
  console.log('PASS: relevance, reward detail, version-specific release date, missing dates, stable ties, and no input mutation')
  console.log(JSON.stringify({ coverage: `${checks.covered}/${checks.total}`, defaultOrder: checks.defaultOrder }))

  const search = page.locator('.search-field input')
  const titles = () => page.locator('[data-detail] .game-detail > summary > span:first-child').allTextContents()
  const rows = page.locator('[data-detail] details.game-detail')
  const expanded = page.locator('[data-detail] details.game-detail[open]')
  await page.locator('[data-figure="0100000000040002"]').click()
  assert.deepEqual((await titles()).slice(0, 2), ['The Legend of Zelda: Tears of the Kingdom', 'The Legend of Zelda: Breath of the Wild'])
  assert.equal(await expanded.count(), 1)
  await rows.nth(1).locator('summary').first().click()
  assert.equal(await expanded.count(), 2)
  await page.locator('[data-figure="0100000003540902"]').click()
  assert.equal(await expanded.count(), 1)
  await page.locator('.detail-close').click()
  console.log('PASS: original series, merged platforms, and independent expansion reset for the next figure')

  for (const [query, id] of [['神兽兵装', ''], ['伊波娜', '0100000000040002'], ['Epona', '01000000034d0902']]) {
    await search.fill(query)
    await search.press('Enter')
    const cards = page.locator(id ? `[data-figure="${id}"]` : '[data-figure]')
    const count = id ? 1 : 4
    assert.equal(await cards.count(), count)
    for (let i = 0; i < count; i++) {
      await cards.nth(i).click()
      assert.equal(await expanded.count(), 1)
      assert.equal(await rows.nth(1).evaluate(row => row.matches('.game-match:not([open])')), true)
      const top = (await titles()).slice(0, 2)
      assert.ok(top.some(name => name.includes('Breath of the Wild')), `${query}: ${top}`)
      assert.ok(top.some(name => name.includes('Tears of the Kingdom')), `${query}: ${top}`)
      await page.locator('.detail-close').click()
    }
  }
  console.log('PASS: matching rewards put both Zelda titles first on all four Champions and both Links')

  for (const [query, title] of [['阴影之镜的布料', 'Tears of the Kingdom'], ['海拉鲁赛手服', 'Mario Kart 8 Deluxe']]) {
    await search.fill(query)
    await search.press('Enter')
    await page.locator('[data-figure="0100000000040002"]').click()
    assert.ok((await titles())[0].includes(title), query)
    await page.locator('.detail-close').click()
  }
  console.log('PASS: the same figure prioritizes different games for different rewards')

  await search.fill('塞尔达')
  await search.press('Enter')
  await page.locator('[data-figure="0100000003540902"]').click()
  const series = await titles()
  assert.match(series[0], /Zelda|Hyrule Warriors/)
  const crossingIndex = series.findIndex(name => name.includes('Animal Crossing'))
  const botwIndex = series.findIndex(name => name.includes('Breath of the Wild'))
  const totkIndex = series.findIndex(name => name.includes('Tears of the Kingdom'))
  assert.ok(botwIndex >= 0 && totkIndex >= 0 && crossingIndex > botwIndex && crossingIndex > totkIndex)
  console.log('PASS: a Chinese series query prioritizes Zelda games in the actual drawer')

  await page.getByRole('button', { name: 'Close details', exact: true }).click()
  await search.fill('Breath of the Wild')
  await page.getByRole('option', { name: /Breath of the Wild.*Switch/ }).first().click()
  await page.locator('[data-figure="0100000003540902"]').click()
  const selected = await titles()
  assert.equal(selected[0].trim(), 'The Legend of Zelda: Breath of the Wild')
  console.log('PASS: selecting the original game keeps that exact edition first after deduplication')
  await mkdir(new URL('../../../.local/game-order/', import.meta.url), { recursive: true })
  await page.screenshot({ path: new URL('../../../.local/game-order/selected-game.png', import.meta.url).pathname })

  await page.locator('.catalog-views a[href="#games"]').click()
  await page.locator('.game-card').first().waitFor()
  const covers = await page.locator('.game-card').evaluateAll(cards => cards.map(card => ({
    platform: card.querySelector('.cartridge').dataset.platform,
    systems: Array.from(card.querySelectorAll('.game-system'), item => item.querySelector('img')?.alt ?? item.textContent.trim()),
  })))
  const platforms = ['Switch 2', 'Switch', 'Wii U', '3DS']
  const groups = covers.filter((item, index) => item.platform !== covers[index - 1]?.platform)
  assert.deepEqual(groups.map(item => item.platform), platforms)
  for (const item of covers)
    assert.equal(item.platform, platforms.find(platform => item.systems.includes(platform)))
  console.log(`PASS: newest supported platform on all ${covers.length} game covers`)

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const aligned = await page.locator('.game-card').evaluateAll((cards) => {
      const rows = new Map()
      for (const card of cards) {
        const { top } = card.getBoundingClientRect()
        const y = card.querySelector('.game-meta').getBoundingClientRect().top
        if (rows.has(top) && Math.abs(rows.get(top) - y) > 0.5)
          return false
        rows.set(top, y)
      }
      return rows.size > 1 && document.documentElement.scrollWidth <= window.innerWidth
    })
    assert.ok(aligned, `Check game card alignment at ${width}px`)

    const cards = page.locator('.game-card')
    const lastColumn = await cards.evaluateAll(items => items.findLastIndex(item => item.offsetTop === items[0].offsetTop))
    for (const [index, atHeader] of [[0, false], [lastColumn, false], [0, true], [lastColumn + 1, true]]) {
      const card = cards.nth(index)
      if (atHeader) {
        await card.evaluate((node) => {
          const header = document.querySelector('.search-shell').getBoundingClientRect()
          window.scrollBy(0, Math.floor(node.getBoundingClientRect().top - header.bottom))
        })
      }
      // Locator.hover() can auto-scroll the page away from the edge being tested.
      const box = await card.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + 50)
      const visible = await card.evaluate(async (node) => {
        const media = node.querySelector('.cartridge')
        await Promise.all(media.getAnimations().map(animation => animation.finished))
        const { top, left, right } = media.getBoundingClientRect()
        const header = document.querySelector('.search-shell').getBoundingClientRect()
        return node.matches(':hover') && top >= header.bottom && left >= 0 && right <= window.innerWidth
      })
      assert.ok(visible, `Hovered cartridge ${index + 1} is clipped at ${width}px (at header: ${atHeader})`)
    }
    await page.mouse.move(0, 0)
    await page.evaluate(() => window.scrollTo(0, 0))
  }

  await search.fill('塞尔达')
  await page.locator('.game-card').filter({ hasText: 'Tears of the Kingdom' }).click()
  await page.locator('.game-back').waitFor()
  await search.fill('神兽兵装')
  await search.press('Enter')
  assert.equal(await page.locator('[data-figure]').count(), 4)
  await page.locator('[data-figure]').first().click()
  const table = page.locator('[data-detail] section.game-detail .reward-table')
  await table.locator('.drop-group[open] .drop-match').waitFor()
  assert.equal(await table.locator('.drop-group[open]').count(), 1)
  assert.equal(await table.locator('.drop-match').count(), 1)
  const progress = table.locator('.progress-options button')
  await progress.first().click()
  assert.equal(await table.locator('.drop-match').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('dex.progress.totk')), 'start')
  await page.locator('.detail-close').click()
  await page.locator('[data-figure]').nth(1).click()
  await table.locator('.drop-group[open] .drop-match').waitFor()
  assert.equal(await progress.nth(1).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.evaluate(() => localStorage.getItem('dex.progress.totk')), 'start')
  assert.equal(await page.evaluate(() => localStorage.getItem('dex.progress.botw')), null)
  console.log('PASS: search reveals the matching reward group without overwriting saved progress')
  assert.equal(await page.locator('[data-detail] .game-detail').count(), 1)
  await page.locator('.game-back').click()
  await page.locator('.game-card').first().waitFor()
  assert.equal(await search.inputValue(), '塞尔达')
  console.log('PASS: aligned game cards, isolated rewards, and library search restoration')
}
finally {
  await browser.close()
  await server.close()
}
