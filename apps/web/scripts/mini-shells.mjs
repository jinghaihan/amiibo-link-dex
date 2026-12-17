import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

// Export the CSS shells without the remote game artwork.
async function exportShells() {
  const destination = fileURLToPath(new URL('../../miniprogram/src/shells/', import.meta.url))
  await mkdir(destination, { recursive: true })
  const executablePath = process.env.DEX_CHROMIUM || [
    join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
    chromium.executablePath(),
  ].find(path => existsSync(path))
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2 })
    await page.setContent('<div class="game-card"><span class="cartridge"><span class="game-cover"></span></span></div>')
    await page.addStyleTag({ path: fileURLToPath(new URL('../src/assets/main.css', import.meta.url)) })
    await page.addStyleTag({ content: ':root, body { background: transparent; } .game-card { width: 200px; }' })
    const platforms = { next: 'Switch 2', switch: 'Switch', ds: '3DS', wii: 'Wii U' }
    for (const [file, platform] of Object.entries(platforms)) {
      await page.locator('.cartridge').evaluate((node, name) => node.setAttribute('data-platform', name), platform)
      await page.locator('.game-card').screenshot({ path: join(destination, `${file}.png`), omitBackground: true })
    }
  }
  finally {
    await browser.close()
  }
}

exportShells()
