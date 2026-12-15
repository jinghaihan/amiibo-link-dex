import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// An isolated headless browser and a simulated GATT device; never requests real Bluetooth access.
const server = process.env.DEX_BASE_URL ? undefined : await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server?.listen()
const base = process.env.DEX_BASE_URL ?? server.resolvedUrls.local[0]
const executablePath = process.env.DEX_CHROMIUM || [
  join(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
  chromium.executablePath(),
].find(path => existsSync(path))
const browser = await chromium.launch({ executablePath, headless: true })
try {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1200, height: 850 } })
  await context.addInitScript(() => {
    const ble = window.__ble = { connects: 0, disconnects: 0, choices: 0, connected: false, packets: [], payload: [], mode: 3, fail: '', pending: false, earlyDisconnect: false, serialDiscovery: false, activation: false, recoverOnChoice: false }
    Object.defineProperty(navigator, 'userActivation', { value: {
      get isActive() { return ble.activation },
    } })
    const device = Object.assign(new EventTarget(), { id: 'test-keychain', name: 'omllbolink' })
    const reader = Object.assign(new EventTarget(), { startNotifications: async () => {} })
    const respond = (bytes) => {
      const send = () => {
        ble.pending = false
        const payload = ble.encode ? ble.encode(Uint8Array.from(bytes)) : Uint8Array.from(bytes)
        reader.value = new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
        reader.dispatchEvent(new Event('characteristicvaluechanged'))
      }
      ble.pending = true
      setTimeout(send, 30)
    }
    const writer = {
      properties: { write: true },
      async writeValueWithResponse(packet) {
        if (!ble.connected)
          throw new Error('Device is not connected')
        ble.packets.push(Array.from(packet))
        if (ble.decode) {
          packet = ble.decode(packet)
          if (!packet)
            throw new Error('Unsupported probe protocol')
        }
        const command = (packet[0] << 8) | packet[1]
        if (ble.fail === 'write' && command === 0xDDAA)
          throw new Error('Simulated write rejection')
        if (ble.fail === 'mode' && command === 0xA1B1)
          throw new Error('Simulated mode rejection')
        if (ble.fail === 'probe' && (command === 0xA2B2 || command === 0xA0B0))
          throw new Error('Simulated probe rejection')
        if (ble.fail === 'reset' && command === 0xA3B3)
          throw new Error('Simulated reset rejection')
        if (packet[0] === 0x12 || packet[0] === 0x15 || packet[0] === 0x13) {
          if (ble.fail === 'file')
            throw new Error('Simulated file transfer rejection')
          respond([packet[0], 0, 0, 0, 1])
          return
        }
        const replies = { 0xA3B3: [0xA3, 0xB3], 0xA0B0: [0xB0, 0xA0], 0xACAC: [0xCA, 0xCA], 0xABAB: [0xBA, 0xBA], 0xDDAA: [0xAA, 0xDD], 0xBCBC: [0xCB, 0xCB], 0xCCDD: [0xDD, 0xCC] }
        if (command === 0xA2B2) {
          respond([0xA2, 0xB2, 0, 1, ble.mode])
        }
        else if (command === 0xA1B1) {
          ble.mode = packet[2]
          respond([0xB1, 0xA1])
        }
        else if (replies[command]) {
          if (command === 0xABAB)
            ble.payload = []
          if (command === 0xDDAA)
            ble.payload.push(...packet.slice(4, 4 + packet[3]))
          respond(replies[command])
        }
      },
    }
    device.gatt = {
      get connected() { return ble.connected },
      async connect() {
        ble.connects++
        if (ble.fail === 'reconnect-once') {
          ble.fail = ''
          throw new DOMException('Connection failed for unknown reason', 'NetworkError')
        }
        if (ble.fail === 'connect')
          throw new DOMException('Simulated connection failure', 'NetworkError')
        ble.connected = true
        return this
      },
      disconnect() {
        ble.earlyDisconnect ||= ble.pending
        ble.connected = false
        ble.disconnects++
        device.dispatchEvent(new Event('gattserverdisconnected'))
      },
      async getPrimaryService() {
        if (ble.fail === 'service')
          throw new DOMException('No Services matching UUID', 'NotFoundError')
        let discovering = false
        return { getCharacteristic: async (uuid) => {
          if (ble.serialDiscovery && discovering)
            throw new DOMException('GATT operation already in progress', 'NetworkError')
          discovering = true
          try {
            await new Promise(resolve => setTimeout(resolve, 0))
            return uuid.startsWith('6e400002') ? writer : reader
          }
          finally {
            discovering = false
          }
        } }
      },
    }
    Object.defineProperty(navigator, 'bluetooth', {
      value: { requestDevice: async () => {
        ble.choices++
        if (ble.fail === 'cancel')
          throw new DOMException('Cancelled', 'NotFoundError')
        if (ble.recoverOnChoice)
          ble.fail = ''
        return device
      } },
    })
    localStorage.setItem('dex.locale', 'en')
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base)
  await page.locator('[data-figure="0100000000040002"]').click()
  const detail = page.locator('[data-detail]')
  const write = detail.getByRole('button', { name: 'Write to keychain', exact: true })
  await page.getByRole('button', { name: 'Device management', exact: true }).click()
  const manager = page.locator('#device-manager')
  await manager.getByRole('button', { name: 'Add device', exact: true }).click()
  await manager.getByRole('button', { name: 'Select device', exact: true }).waitFor()
  const added = await page.evaluate(() => window.__ble)
  assert.equal(added.connects, 0, 'Adding a device must not open GATT')
  assert.equal(added.packets.length, 0, 'Adding a device must not send probes')
  assert.equal(await manager.locator('select').inputValue(), '')
  await manager.locator('select').selectOption('readWrite')
  assert.equal(await page.evaluate(() => window.__ble.connects), 0, 'Choosing a mode must wait for Apply when the current mode is unknown')
  await manager.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.waitForFunction(() => window.__ble.disconnects === 1)
  await idle()
  await manager.getByRole('button', { name: 'Close device management', exact: true }).click()
  console.log('PASS: adding stores a record without any connection; Apply temporarily connects and disconnects')
  const keyResponse = await context.request.get(new URL('key_retail.bin', base).href)
  assert.equal(keyResponse.status(), 200)
  assert.equal(createHash('sha256').update(await keyResponse.body()).digest('hex'), '7f9283654ec1097fbdff31de946651ae60c2854afb544abe8963d389639c710e')

  async function idle() {
    await page.waitForFunction(() => !window.__ble.connected)
    assert.equal((await page.evaluate(() => window.__ble)).earlyDisconnect, false)
    await write.waitFor({ state: 'visible' })
    await page.waitForFunction(() => !document.querySelector('[data-detail] .detail-actions button')?.disabled)
  }

  await write.click()
  await detail.locator('.success').waitFor()
  await idle()
  const first = await page.evaluate(() => window.__ble)
  assert.equal(first.payload.length, 540)
  assert.equal(Buffer.from(first.payload.slice(0x54, 0x5C)).toString('hex'), '0100000000040002')
  assert.equal(first.disconnects, 2)
  // Remount the detail actions by choosing another figure, without refreshing.
  const nextFigure = await page.locator('[data-figure]').evaluateAll(cards => cards.find(card => card.dataset.figure !== '0100000000040002').dataset.figure)
  await page.locator(`[data-figure="${nextFigure}"]`).click()
  await page.evaluate(() => {
    window.__ble.serialDiscovery = true
  })
  await write.click()
  await page.waitForFunction(() => window.__ble.disconnects === 3)
  await idle()
  const second = await page.evaluate(() => window.__ble)
  assert.equal(second.choices, 1, 'A remembered device must reconnect without another chooser')
  assert.equal(Buffer.from(second.payload.slice(0x54, 0x5C)).toString('hex'), nextFigure, 'The next write must contain the newly selected amiibo')
  assert.notDeepEqual(second.payload.slice(0, 8), first.payload.slice(0, 8), 'Different figures should have independent UIDs')
  console.log('PASS: changing amiibo reconnects without a refresh or chooser, serializes GATT discovery, and writes the new identity')

  await page.evaluate(() => {
    window.__ble.fail = 'reconnect-once'
  })
  await write.click()
  await detail.locator('.success').waitFor()
  await idle()
  const recovered = await page.evaluate(() => window.__ble)
  assert.deepEqual(recovered.payload.slice(0, 8), second.payload.slice(0, 8), 'Writing the same figure again must reuse its saved UID')
  assert.equal(recovered.connects, second.connects + 2, 'A transient reconnect failure should be retried before sending any commands')
  assert.equal(recovered.choices, 1, 'Connection recovery must not open a new chooser')
  const transferred = recovered.packets.slice(second.packets.length)
  assert.equal(transferred.filter(packet => packet[0] === 0xAB && packet[1] === 0xAB).length, 1, 'Recovering a connection must send the tag only once')
  console.log('PASS: a transient reconnect failure recovers in the same page before writing')

  await page.evaluate(() => {
    window.__ble.fail = 'write'
  })
  await write.click()
  await detail.getByRole('alert').waitFor()
  await idle()
  await page.evaluate(() => {
    window.__ble.fail = ''
  })
  await write.click()
  await detail.locator('.success').waitFor()
  await idle()
  console.log('PASS: transfer failure disconnects and a retry reconnects')

  for (const failure of ['connect', 'service']) {
    const before = await page.evaluate(() => window.__ble.choices)
    await page.evaluate((failure) => {
      window.__ble.fail = failure
      window.__ble.activation = true
      window.__ble.recoverOnChoice = true
    }, failure)
    await write.click()
    await detail.locator('.success').waitFor()
    await idle()
    assert.equal(await page.evaluate(() => window.__ble.choices), before + 1, 'A failed reconnect should reopen the chooser automatically while user activation is available')
  }
  await page.evaluate(() => {
    window.__ble.activation = false
    window.__ble.recoverOnChoice = false
  })
  console.log('PASS: a failed reconnect opens the chooser automatically and continues writing while user activation is available')

  for (const failure of ['connect', 'service']) {
    const beforeFailure = await page.evaluate(() => window.__ble)
    await page.evaluate(failure => window.__ble.fail = failure, failure)
    await write.click()
    await detail.getByRole('alert').waitFor()
    const chooseAgain = detail.getByRole('button', { name: 'Choose device again', exact: true })
    await chooseAgain.waitFor()
    assert.equal(await page.evaluate(() => window.__ble.choices), beforeFailure.choices, 'Expired user activation must wait for a new click before opening the chooser')
    assert.equal(await page.evaluate(() => window.__ble.packets.length), beforeFailure.packets.length, 'Connection failure must not send any tag data')
    await page.evaluate(() => window.__ble.fail = 'cancel')
    await chooseAgain.click()
    await chooseAgain.waitFor({ state: 'visible' })
    await page.waitForFunction(() => !document.querySelector('[data-detail] .detail-actions button')?.disabled)
    await page.evaluate(() => window.__ble.fail = '')
    await chooseAgain.click()
    await detail.locator('.success').waitFor()
    await idle()
    assert.equal(await page.evaluate(() => window.__ble.choices), beforeFailure.choices + 2, 'Cancel and retry must each open the chooser without a page refresh')
  }
  console.log('PASS: connection and missing-service failures offer a working chooser retry; cancellation preserves the retry action')

  await page.getByRole('button', { name: 'Device management', exact: true }).click()
  assert.match(await manager.locator('.device-meta').textContent(), /Selected/)
  await manager.getByRole('button', { name: 'Select device', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('#device-manager [aria-pressed]')?.disabled)
  await idle()
  const beforeMode = await page.evaluate(() => window.__ble.disconnects)
  await manager.locator('select').selectOption('sequential')
  await page.waitForFunction(before => window.__ble.disconnects > before, beforeMode)
  await idle()
  assert.equal(await manager.locator('select').inputValue(), 'sequential')
  await mkdir(new URL('../../../.local/write-qa/fixed/', import.meta.url), { recursive: true })
  await page.screenshot({ path: new URL('../../../.local/write-qa/fixed/device-manager.png', import.meta.url).pathname })
  await page.evaluate(() => {
    window.__ble.fail = 'mode'
  })
  await manager.locator('select').selectOption('readWrite')
  await manager.getByRole('alert').waitFor()
  await idle()
  assert.equal(await manager.locator('select').inputValue(), 'sequential')
  await page.evaluate(() => {
    window.__ble.fail = ''
  })
  await manager.getByRole('button', { name: 'Close device management', exact: true }).click()
  console.log('PASS: selection does not hold a connection; mode changes reconnect, disconnect, and roll back on failure')

  // Reload and generate the first figure again through the actual UI.
  const reloadPage = await context.newPage()
  await reloadPage.goto(base)
  await reloadPage.locator('[data-figure="0100000000040002"]').click()
  await reloadPage.locator('[data-detail]').getByRole('button', { name: 'Write to keychain', exact: true }).click()
  await reloadPage.locator('[data-detail] .success').waitFor()
  const reloaded = await reloadPage.evaluate(() => window.__ble)
  assert.deepEqual(reloaded.payload.slice(0, 8), first.payload.slice(0, 8), 'The first figure must retain its UID in a new page')
  await reloadPage.reload()
  await reloadPage.locator('[data-figure="0100000000040002"]').click()
  await reloadPage.locator('[data-detail]').getByRole('button', { name: 'Write to keychain', exact: true }).click()
  await reloadPage.locator('[data-detail] .success').waitFor()
  assert.deepEqual(await reloadPage.evaluate(() => window.__ble.payload.slice(0, 8)), first.payload.slice(0, 8), 'A reload must retain the same UID')
  await reloadPage.close()
  console.log('PASS: saved figure UIDs survive repeat writes, switching figures, opening a new page, and reloading')

  // A fresh page has no in-memory key cache. Reproduce the deployed HTML fallback.
  const broken = await context.newPage()
  await broken.route('**/key_retail.bin', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html>SPA fallback</html>' }))
  await broken.goto(base)
  await broken.locator('[data-figure="0100000000040002"]').click()
  await broken.locator('[data-detail]').getByRole('button', { name: 'Write to keychain', exact: true }).click()
  await broken.locator('[data-detail]').getByRole('alert').waitFor()
  assert.equal(await broken.evaluate(() => window.__ble.connected), false)
  assert.equal(await broken.evaluate(() => window.__ble.packets.length), 0, 'Generation failure must not send transfer commands')
  await broken.close()
  console.log('PASS: missing generation asset produces a recoverable error and releases Bluetooth')

  if (server) {
    const storageState = await context.storageState()
    const restoredContext = await browser.newContext({ storageState })
    try {
      const restoredPage = await restoredContext.newPage()
      await restoredPage.goto(base)
      const restored = await restoredPage.evaluate(async () => {
        const { generateDump } = await import('/src/domain/generate-dump.ts')
        const first = await generateDump({ id: '0100000000040002' })
        const normalized = await generateDump({ id: '0100000000040002', variant: '00000000' })
        const variant = await generateDump({ id: '0100000000040002', variant: '01000000' })
        const repeatedVariant = await generateDump({ id: '0100000000040002', variant: '01000000' })
        const setItem = Storage.prototype.setItem
        let rejected = false
        Storage.prototype.setItem = () => {
          throw new DOMException('Storage full', 'QuotaExceededError')
        }
        try {
          await generateDump({ id: '0000000000000002' })
        }
        catch {
          rejected = true
        }
        finally {
          Storage.prototype.setItem = setItem
        }
        return {
          uid: Array.from(first.slice(0, 8)),
          normalized: Array.from(normalized.slice(0, 8)),
          variant: Array.from(variant.slice(0, 8)),
          repeatedVariant: Array.from(repeatedVariant.slice(0, 8)),
          rejected,
        }
      })
      assert.deepEqual(restored.uid, first.payload.slice(0, 8), 'Restoring browser storage in a new context must preserve the UID')
      assert.deepEqual(restored.normalized, restored.uid, 'An omitted variant and the zero variant represent the same tag')
      assert.notDeepEqual(restored.variant, restored.uid, 'Different variants must have independent UIDs')
      assert.deepEqual(restored.repeatedVariant, restored.variant)
      assert.equal(restored.rejected, true, 'A failed storage write must not silently generate an unsaved identity')
      const concurrentPage = await restoredContext.newPage()
      await concurrentPage.goto(base)
      const generateConcurrent = async () => {
        const { generateDump } = await import('/src/domain/generate-dump.ts')
        return Array.from((await generateDump({ id: '0abcdef000000002' })).slice(0, 8))
      }
      const [left, right] = await Promise.all([
        restoredPage.evaluate(generateConcurrent),
        concurrentPage.evaluate(generateConcurrent),
      ])
      assert.deepEqual(left, right, 'Concurrent first generation in two tabs must produce the same saved UID')
    }
    finally {
      await restoredContext.close()
    }
    console.log('PASS: UIDs survive a restored browser session and concurrent tabs, variants remain independent, and unavailable storage prevents an unsaved identity')

    // Exercise the 2K failure and connection cancellation paths in the same real browser runtime.
    const result = await page.evaluate(async () => {
      const { useKeychain } = await import('/src/composables/keychain-connection.ts')
      const api = useKeychain()
      const file = new Uint8Array(2048)
      file.set([0x1F, 3, 1, 0, 4, 0xC9, 0x1E, 3], 0x54)
      await api.write('2k', file)
      const success = api.state.status === 'written' && !window.__ble.connected
      window.__ble.fail = 'file'
      await api.write('2k', file)
      const failure = api.state.status === 'fileFailed' && !window.__ble.connected
      const { encodePacket, decodePacket } = await import('/test/browser.ts')
      window.__ble.fail = ''
      window.__ble.encode = packet => encodePacket(packet, 'v2', length => crypto.getRandomValues(new Uint8Array(length)))
      window.__ble.decode = packet => decodePacket(packet, 'v2')
      localStorage.setItem('dex.protocol:test-keychain', 'v2')
      await api.selectDevice(api.device.value)
      await api.write('v2', new Uint8Array(540))
      const resetSuccess = await api.factoryReset(api.device.value.id) && !window.__ble.connected
      window.__ble.fail = 'reset'
      const resetFailure = !await api.factoryReset(api.device.value.id) && !window.__ble.connected
      window.__ble.fail = 'connect'
      await api.write('failed', new Uint8Array(540))
      const connectFailure = !api.state.busy && !window.__ble.connected
      api.removeDevice(api.device.value.id)
      window.__ble.fail = 'cancel'
      await api.write('cancelled', new Uint8Array(540))
      return { success, failure, resetSuccess, resetFailure, connectFailure, cancelled: api.state.status === '' && !api.state.busy }
    })
    assert.deepEqual(result, { success: true, failure: true, resetSuccess: true, resetFailure: true, connectFailure: true, cancelled: true })
    console.log('PASS: 2K success/failure, reset success/failure, failed connection, and cancelled chooser all leave the device disconnected')
  }
  assert.deepEqual(errors, [])
}
finally {
  await browser.close()
  await server?.close()
}
