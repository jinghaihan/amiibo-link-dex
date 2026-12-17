import { Buffer } from 'node:buffer'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { build } from 'esbuild'

async function main() {
  const mode = process.argv[2] ?? 'mixed'
  if (!['mixed', 'skyline', 'webview'].includes(mode))
    throw new Error('Choose mixed, skyline or webview.')

  const pages = ['catalog', 'detail', 'devices']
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
    write: false,
  })
  files.set('runtime.js', result.outputFiles[0].contents)
  files.set('app.js', 'App({})')
  files.set('app.wxss', await readFile('src/app.wxss'))
  addJSON('app.json', {
    pages: pages.map(name => `pages/${name}/index`),
    window: { navigationStyle: 'custom', disableScroll: true, navigationBarTitleText: 'AmiiboLink Dex' },
    lazyCodeLoading: 'requiredComponents',
    componentFramework: 'glass-easel',
    renderer: mode === 'skyline' ? 'skyline' : 'webview',
    rendererOptions: { skyline: { defaultDisplayBlock: true, defaultContentBox: true, disableABTest: true } },
    darkmode: true,
    style: 'v2',
  })
  for (const name of pages) {
    const path = `pages/${name}/index`
    const renderer = mode === 'mixed' ? (name === 'catalog' ? 'skyline' : 'webview') : mode
    const markup = await readFile(`src/${path}.wxml`, 'utf8')
    if (/<web-view\b/i.test(markup))
      throw new Error('Use native Mini Program components only.')
    addJSON(`${path}.json`, { renderer, navigationStyle: 'custom', disableScroll: true })
    files.set(`${path}.js`, `require('../../runtime.js').${name}()\n`)
    files.set(`${path}.wxml`, markup)
    files.set(`${path}.wxss`, await readFile(`src/${path}.wxss`))
  }
  const bytes = Array.from(files.values()).reduce((sum, value) => sum + Buffer.byteLength(value), 0)
  if (bytes >= 2 * 1024 * 1024)
    throw new Error(`Mini Program exceeds the main package budget (${bytes} bytes).`)
  await rm('dist', { recursive: true, force: true })
  for (const name of pages)
    await mkdir(`dist/pages/${name}`, { recursive: true })
  for (const [file, contents] of files)
    await writeFile(`dist/${file}`, contents)
  process.stdout.write(`Mini Program (${mode}): ${bytes} bytes\n`)
}

main()
