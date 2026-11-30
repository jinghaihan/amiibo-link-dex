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
  : new URL('../assets/', import.meta.url)
await mkdir(destination, { recursive: true })

const browser = await chromium.launch({ executablePath, headless: true, timeout: 10_000 })
try {
  const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1512, height: 982 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(12_000)
  await page.goto(base, { timeout: 20_000, waitUntil: 'domcontentloaded' })
  const cards = page.getByRole('button').filter({ has: page.locator('img') })
  const search = page.locator('.search-field input')
  const featured = page.locator('[data-figure="0100000000040002"]')
  await featured.waitFor()

  async function verifySearchLayout(target) {
    await target.evaluate(async () => {
      await document.fonts.ready
      if (document.documentElement.scrollWidth > window.innerWidth)
        throw new Error('Horizontal overflow')
      const field = document.querySelector('.search-field')
      const bounds = field.getBoundingClientRect()
      if (bounds.left > 28 || window.innerWidth - bounds.right > 28)
        throw new Error('The search field does not span the viewport')
      const logo = field.querySelector('img')
      await logo.decode()
      const input = field.querySelector('input').getBoundingClientRect()
      if (logo.getBoundingClientRect().right >= input.left || input.width < 64)
        throw new Error('The amiibo logo must leave the search input usable')
    })
  }

  async function capture(name) {
    await verifySearchLayout(page)
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('[data-catalog] img, [data-detail] img')]
        .filter(image => image.getBoundingClientRect().top < innerHeight)
      return images.length >= 5 && images.every(image => image.complete && image.naturalWidth > 0)
    }, null, { timeout: 25_000 })
    await page.evaluate(async () => {
      const images = [...document.querySelectorAll('[data-catalog] img, [data-detail] img')]
        .filter(image => image.getBoundingClientRect().top < innerHeight)
      await Promise.all(images.map(image => image.decode()))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await page.screenshot({ path: new URL(name, destination).pathname, timeout: 12_000, animations: 'disabled' })
    console.log(name)
  }

  async function verifyPrimaryAction(panel, label) {
    const button = panel.getByRole('button', { name: label, exact: true })
    await button.waitFor()
    const aligned = await button.evaluate((element) => {
      const row = element.parentElement.getBoundingClientRect()
      return Math.abs(row.right - element.getBoundingClientRect().right) < 1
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

  await capture('screenshot.png')
  await search.fill('王国之泪')
  await page.getByRole('option', { name: /王国之泪 Switch/ }).first().waitFor()
  await capture('search.png')
  await search.press('Enter')
  await featured.click()
  const detail = page.locator('[data-detail]')
  await detail.getByText('阴影之镜的布料', { exact: true }).waitFor()
  await verifyPrimaryAction(detail, '写入钥匙扣')
  await verifyDrawerScroll(detail)
  await capture('detail.png')

  if (await detail.getByRole('button', { name: '导入并写入钥匙扣' }).count())
    throw new Error('A generatable figure should only offer direct writing')
  await detail.getByRole('button', { name: '关闭详情' }).click()
  await page.getByRole('button', { name: '清除游戏筛选' }).click()
  await search.fill('Warp Star')
  await search.press('Escape')
  const kirbyId = '1f00000004c41e03'
  await page.locator(`[data-figure="${kirbyId}"]`).click()
  await verifyPrimaryAction(detail, '导入并写入钥匙扣')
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
  await capture('detail-2k.png')

  const footer = page.locator('.footer-tools')
  await footer.getByRole('button', { name: '导入并写入钥匙扣', exact: true }).waitFor()
  await footer.evaluate((element) => {
    if (element.querySelector('.locale-button').getBoundingClientRect().right >= element.querySelector('.global-write').getBoundingClientRect().left)
      throw new Error('The global import button must be to the right of the language selector')
  })
  const raw = Buffer.alloc(2048)
  Buffer.from('1f03010004c91e03', 'hex').copy(raw, 0x54)
  await detail.locator('input[type=file]').setInputFiles({ name: 'mismatch.bin', mimeType: 'application/octet-stream', buffer: raw })
  await detail.getByRole('alert').filter({ hasText: '这个文件与当前选择的 amiibo 不匹配。' }).waitFor()

  const mobile = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 } })
  mobile.on('pageerror', error => errors.push(error.message))
  await mobile.goto(base, { timeout: 20_000, waitUntil: 'domcontentloaded' })
  await verifySearchLayout(mobile)
  await mobile.locator('[data-figure="0100000000040002"]').click({ timeout: 12_000 })
  const mobileDetail = mobile.locator('[data-detail]')
  await mobileDetail.getByText('阴影之镜的布料', { exact: true }).waitFor({ timeout: 12_000 })
  await verifyPrimaryAction(mobileDetail, '写入钥匙扣')
  await verifyDrawerScroll(mobileDetail)
  if (!(await cards.count()) || errors.length)
    throw new Error(`Browser verification failed: ${errors.join('; ')}`)
  console.log('Verified desktop and mobile layout, game lookup, reward details, and 2K file matching.')
}
finally {
  await browser.close()
}
