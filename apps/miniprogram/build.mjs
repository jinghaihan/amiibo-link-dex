import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import { icons } from '@iconify-json/lucide'
import { build } from 'esbuild'

const keyHash = '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e'

async function loadRetailKey() {
  const key = await readFile(new URL('../web/public/key_retail.bin', import.meta.url)).catch(() => {
    throw new Error('Missing apps/web/public/key_retail.bin: amiibo generation would fail in the Mini Program')
  })
  if (key.length !== 160 || createHash('sha256').update(key).digest('hex') !== keyHash)
    throw new Error('Invalid apps/web/public/key_retail.bin: refusing to bundle broken amiibo generation')
  return key.toString('hex')
}

async function main() {
  const mode = process.argv[2] ?? 'mixed'
  if (!['mixed', 'skyline', 'webview'].includes(mode))
    throw new Error('Choose mixed, skyline or webview.')

  const retailKeyHex = await loadRetailKey()
  const pages = ['catalog', 'detail', 'devices', 'files']
  const files = new Map()
  const addJSON = (name, value) => files.set(name, JSON.stringify(value, null, 2))
  const result = await build({
    entryPoints: ['src/runtime.ts'],
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    target: 'es2019',
    minify: true,
    charset: 'utf8',
    define: { __KEY_RETAIL_HEX__: JSON.stringify(retailKeyHex) },
    write: false,
  })
  files.set('runtime.js', result.outputFiles[0].contents)
  files.set('app.js', 'App({})')
  files.set('app.wxss', await readFile('src/app.wxss'))
  const themeLocation = 'theme.json'
  addJSON(themeLocation, {
    light: { background: '#ffffff', navText: 'black', loadingText: 'dark' },
    dark: { background: '#000000', navText: 'white', loadingText: 'light' },
  })
  addJSON('app.json', {
    usingComponents: { 'dex-art': '/components/artwork/index' },
    pages: pages.map(name => `pages/${name}/index`),
    window: {
      navigationStyle: 'custom',
      disableScroll: true,
      navigationBarTitleText: 'AmiiboLink Dex',
      navigationBarBackgroundColor: '@background',
      navigationBarTextStyle: '@navText',
      backgroundColor: '@background',
      backgroundColorTop: '@background',
      backgroundColorBottom: '@background',
      backgroundTextStyle: '@loadingText',
    },
    lazyCodeLoading: 'requiredComponents',
    componentFramework: 'glass-easel',
    renderer: mode === 'skyline' ? 'skyline' : 'webview',
    rendererOptions: { skyline: { defaultDisplayBlock: true, defaultContentBox: true, disableABTest: true } },
    darkmode: true,
    themeLocation,
    style: 'v2',
  })
  for (const theme of ['dark', 'light']) {
    const color = theme === 'dark' ? '#eeeef0' : '#171717'
    for (const name of ['folder-open', 'ellipsis', 'chevron-left', 'moon', 'sun', 'languages', 'bluetooth', 'search', 'arrow-left', 'x', 'chevron-down', 'chevron-right', 'upload', 'copy', 'check', 'plus', 'trash-2', 'plug', 'send', 'gamepad-2', 'box']) {
      const body = icons.icons[icons.aliases[name]?.parent ?? name].body.replaceAll('currentColor', color)
      files.set(`icons/${theme}/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${body}</svg>`)
    }
    for (const name of ['nintendo-switch', 'nintendo-switch-2']) {
      const svg = await readFile(`../web/src/assets/${name}.svg`, 'utf8')
      files.set(`icons/${theme}/${name}.svg`, svg.replaceAll('#a1a1a1', theme === 'light' ? '#606060' : '#a1a1a1'))
    }
  }
  for (const shell of ['switch', 'next', 'ds', 'wii'])
    files.set(`shells/${shell}.png`, await readFile(`src/shells/${shell}.png`))
  const component = 'components/artwork/index'
  addJSON(`${component}.json`, { component: true })
  files.set(`${component}.js`, 'require(\'../../runtime.js\').artwork()\n')
  for (const path of [...pages.map(name => `pages/${name}/index`), component]) {
    const markup = await readFile(`src/${path}.wxml`, 'utf8')
    if (/<web-view\b/i.test(markup))
      throw new Error('Use native Mini Program components only.')
    files.set(`${path}.wxml`, markup)
    files.set(`${path}.wxss`, await readFile(`src/${path}.wxss`))
  }
  for (const name of pages) {
    const path = `pages/${name}/index`
    const renderer = mode === 'mixed' ? (name === 'catalog' ? 'skyline' : 'webview') : mode
    addJSON(`${path}.json`, { renderer, navigationStyle: 'custom', disableScroll: true })
    files.set(`${path}.js`, `require('../../runtime.js').${name}()\n`)
  }
  const bytes = Array.from(files.values()).reduce((sum, value) => sum + Buffer.byteLength(value), 0)
  if (bytes >= 2 * 1024 * 1024)
    throw new Error(`Mini Program exceeds the main package budget (${bytes} bytes).`)
  await rm('dist', { recursive: true, force: true })
  for (const directory of new Set(Array.from(files.keys(), dirname)))
    await mkdir(`dist/${directory}`, { recursive: true })
  for (const [file, contents] of files)
    await writeFile(`dist/${file}`, contents)
  process.stdout.write(`Mini Program (${mode}): ${bytes} bytes\n`)
}

main()
