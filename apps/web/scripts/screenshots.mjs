import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const base = process.env.DEX_BASE_URL || 'http://127.0.0.1:4175/'
const executablePath = process.env.DEX_CHROMIUM || [
  join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
  chromium.executablePath(),
].find(path => existsSync(path))
const destination = process.env.DEX_SCREENSHOT_DIR
  ? pathToFileURL(`${resolve(process.env.DEX_SCREENSHOT_DIR)}/`)
  : new URL('../../../assets/', import.meta.url)
await mkdir(destination, { recursive: true })

const browser = await chromium.launch({ executablePath, headless: true, timeout: 10_000 })
try {
  const context = await browser.newContext({ locale: 'en-US', colorScheme: 'dark', viewport: { width: 1512, height: 982 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(12_000)
  await page.goto(base, { timeout: 20_000, waitUntil: 'domcontentloaded' })
  const cards = page.getByRole('button').filter({ has: page.locator('img') })
  const search = page.locator('.search-field input')
  const featured = page.locator('[data-figure="0100000000040002"]')
  await featured.waitFor()

  async function verifySearchLayout(target, showBrand = true) {
    await target.locator('.search-field').waitFor()
    await target.evaluate(async (showBrand) => {
      await document.fonts.ready
      if (document.documentElement.scrollWidth > window.innerWidth)
        throw new Error('Horizontal overflow')
      const field = document.querySelector('.search-field')
      const bounds = field.getBoundingClientRect()
      const views = document.querySelector('.catalog-views').getBoundingClientRect()
      if (bounds.left > 28 || window.innerWidth - views.right > 28 || views.left <= bounds.right || views.top !== bounds.top)
        throw new Error('Search and view controls must share the full row')
      const logo = field.querySelector('img')
      const input = field.querySelector('input').getBoundingClientRect()
      if (input.width < 64)
        throw new Error('The search input must be usable')
      if (Boolean(logo.getClientRects().length) !== showBrand)
        throw new Error('The amiibo logo should be visible on desktop only')
      if (showBrand) {
        await logo.decode()
        if (logo.getBoundingClientRect().right >= input.left)
          throw new Error('The amiibo logo must leave room for the search input')
      }
    }, showBrand)
  }

  async function captureDetails() {
    await verifySearchLayout(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-detail] .reward-thumbnail[data-loaded]')].filter((image) => {
      const bounds = image.getBoundingClientRect()
      const drawer = image.closest('.detail-main').getBoundingClientRect()
      return image.naturalWidth > 0 && bounds.top >= drawer.top && bounds.bottom <= drawer.bottom
    }).length >= 3, null, { timeout: 25_000 })
    const visibleImages = await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('[data-catalog] img, [data-detail] img')]
        .filter((image) => {
          const rect = image.getBoundingClientRect()
          return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && image.checkVisibility()
        })
      return images.length >= 5 && images.every(image => image.complete && image.naturalWidth > 0) ? images : false
    }, null, { timeout: 25_000 })
    await visibleImages.evaluate(async (images) => {
      await Promise.all(images.map(image => image.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await page.screenshot({ path: new URL('detail.png', destination).pathname, timeout: 12_000, animations: 'disabled' })
    console.log('detail.png')
  }

  async function verifyPrimaryAction(panel, label) {
    const button = panel.getByRole('button', { name: label, exact: true })
    await button.waitFor()
    const aligned = await button.evaluate((element) => {
      const row = element.parentElement
      const right = row.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(row).paddingRight)
      return Math.abs(right - element.getBoundingClientRect().right) < 1
    })
    if (!aligned)
      throw new Error(`Expected ${label} on the right of the details footer`)
  }

  async function verifyDrawerScroll(panel) {
    await panel.evaluate((element) => {
      const body = element.querySelector('.detail-main')
      const header = element.querySelector('.detail-header')
      const footer = element.querySelector('.detail-actions')
      const initialBottom = footer.getBoundingClientRect().bottom
      const initialTop = header.getBoundingClientRect().top
      if (window.innerHeight - initialBottom > 14 || body.scrollHeight <= body.clientHeight)
        throw new Error('The detail drawer must reach the bottom of the viewport and scroll internally')
      body.scrollTop = 64
      if (body.scrollTop === 0 || initialBottom !== footer.getBoundingClientRect().bottom || initialTop !== header.getBoundingClientRect().top)
        throw new Error('Scrolling the details must leave the drawer header and footer in place')
      body.scrollTop = 0
    })
  }

  await search.fill('Tears of the Kingdom')
  await page.getByRole('option', { name: /Tears of the Kingdom.*Switch/ }).first().click()
  await featured.click()
  const detail = page.locator('[data-detail]')
  await detail.getByText('Mirror of Twilight Fabric', { exact: true }).waitFor()
  await verifyPrimaryAction(detail, 'Write to keychain')
  await verifyDrawerScroll(detail)
  await captureDetails()

  if (await detail.getByRole('button', { name: 'Import and write to keychain' }).count())
    throw new Error('A generatable figure should only offer direct writing')
  await detail.getByRole('button', { name: 'Close details' }).click()
  await page.getByRole('button', { name: 'Clear game filter' }).click()
  await search.fill('Warp Star')
  await search.press('Escape')
  const kirbyId = '1f00000004c41e03'
  await page.locator(`[data-figure="${kirbyId}"]`).click()
  await verifyPrimaryAction(detail, 'Import and write to keychain')
  const marks = [
    detail.getByRole('img', { name: 'Nintendo Switch', exact: true }).first(),
    detail.getByRole('img', { name: 'Nintendo Switch 2', exact: true }).first(),
  ]
  const heights = await Promise.all(marks.map(mark => mark.evaluate(async (image) => {
    await image.decode()
    return image.getBoundingClientRect().height
  })))
  if (heights[0] !== heights[1] || !heights[0])
    throw new Error('Nintendo Switch and Switch 2 marks must have the same visible height')
  await search.fill('')

  const footer = page.locator('.footer-tools')
  await footer.getByRole('button', { name: 'Import and write to keychain', exact: true }).waitFor()
  await footer.evaluate((element) => {
    if (element.querySelector('.locale-button').getBoundingClientRect().right >= element.querySelector('.global-write').getBoundingClientRect().left)
      throw new Error('The global import button must be to the right of the language selector')
  })
  const raw = Buffer.alloc(2048)
  Buffer.from('1f03010004c91e03', 'hex').copy(raw, 0x54)
  await detail.locator('input[type=file]').setInputFiles({ name: 'mismatch.bin', mimeType: 'application/octet-stream', buffer: raw })
  await detail.getByRole('alert').filter({ hasText: 'This file does not match the selected amiibo.' }).waitFor()

  // Exercise file replacement without opening the browser's Bluetooth chooser.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'bluetooth', {
      value: { requestDevice: () => Promise.reject(new DOMException('Test disconnection', 'NetworkError')) },
    })
  })
  const importer = footer.locator('.global-write')
  const input = importer.locator('input[type=file]')
  const tag = Buffer.alloc(540)
  tag[0x5B] = 2
  await input.setInputFiles({ name: 'first.bin', mimeType: 'application/octet-stream', buffer: tag })
  await importer.getByRole('alert').filter({ hasText: 'Could not connect. Choose your device again.' }).waitFor()
  await input.setInputFiles({ name: 'invalid.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(1) })
  const invalidFile = importer.getByRole('alert').filter({ hasText: 'Choose a 540-' })
  await invalidFile.waitFor()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), importer.getByRole('button', { name: 'Import and write to keychain', exact: true }).click()])
  await chooser.setFiles([])
  await invalidFile.waitFor()
  if (await importer.getByText('first.bin', { exact: true }).isVisible())
    throw new Error('Cancelling file replacement restored the previous file')

  const mobile = await browser.newPage({ locale: 'en-US', viewport: { width: 390, height: 844 } })
  mobile.on('pageerror', error => errors.push(error.message))
  await mobile.goto(base, { timeout: 20_000, waitUntil: 'domcontentloaded' })
  await verifySearchLayout(mobile, false)
  await mobile.locator('[data-figure="0100000000040002"]').click({ timeout: 12_000 })
  const mobileDetail = mobile.locator('[data-detail]')
  await mobileDetail.getByText('Mirror of Twilight Fabric', { exact: true }).waitFor({ timeout: 12_000 })
  await verifyPrimaryAction(mobileDetail, 'Write to keychain')
  await verifyDrawerScroll(mobileDetail)
  if (!(await cards.count()) || errors.length)
    throw new Error(`Browser verification failed: ${errors.join('; ')}`)
  console.log('Verified desktop and mobile layout, game lookup, reward details, and 2K file matching.')
}
finally {
  await browser.close()
}
