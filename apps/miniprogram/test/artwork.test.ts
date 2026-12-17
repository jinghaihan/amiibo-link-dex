import { afterEach, expect, it, vi } from 'vitest'
import { artwork } from '../src/runtime'

afterEach(() => vi.unstubAllGlobals())

it('reveals only the current image, keeps cached images visible and falls back on errors', () => {
  const register = vi.fn()
  vi.stubGlobal('Component', register)
  artwork()
  const { data, methods, observers } = register.mock.calls[0][0]
  const component = {
    data,
    setData: (patch: object) => Object.assign(data, patch),
  }
  const event = (src: string) => ({ currentTarget: { dataset: { src } } })
  function load(src: string) {
    data.src = src
    observers.src.call(component, src)
  }
  load('first')
  expect(data.loaded).toBe('')
  methods.reveal.call(component, event('first'))
  load('first')
  expect(data.loaded).toBe('first')
  load('second')
  methods.reveal.call(component, event('first'))
  methods.fail.call(component, event('first'))
  expect(data).toMatchObject({ loaded: '', failed: '' })
  methods.fail.call(component, event('second'))
  expect(data.failed).toBe('second')
  load('third')
  methods.reveal.call(component, event('third'))
  expect(data).toMatchObject({ loaded: 'third', failed: '' })
})
