import { expect, mock, test } from 'claude-code/testing'

const START = Date.parse('2026-12-23T08:36:56Z')
const at = (ms: number) => new Date(START + ms).toISOString()
const HOUR = 3_600_000
const five = (percentUsed: number) => ({ kind: 'five_hour', percentUsed, resetsAt: at(4 * HOUR) })
const week = (percentUsed: number, hours = 145) => ({ kind: 'seven_day', percentUsed, resetsAt: at(hours * HOUR) })
const DATE = '2026.12.23 Wed 17:36'

// Starts a session on this usage; answers what the status line and the slot beside the model show.
async function start($: any, on: any, rateLimits: unknown[], surface = 'desktop', stored?: unknown) {
  const clock = mock.clock(on, { now: START })
  const shown: (string | undefined)[] = []
  on('session.surfaces', () => ({ value: [surface] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits, cost: {} } }))
  on('store.set', () => ({ value: undefined }))
  on('store.get', () => ({ value: stored }))
  on('ui.status', (_: unknown, e: any) => { shown.push(e.text); return { value: undefined } })
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  const red = async () => {
    const ui = await $.ui.mount({ plugin: '·', component: 'SessionMode', surface: 'desktop', props: { modes: [] } })
    const text = (await ui.find({ type: 'Text', text: /%/ }))?.text
    await ui.unmount()
    return text
  }
  return { clock, status: () => shown.at(-1), red }
}

test('one gray line while there is enough of both', async ($, on) => {
  const s = await start($, on, [week(6), five(28)])
  expect(s.status()).toBe(`${DATE} · 72% 4h00 · 94% 6d1h`)
  expect(await s.red()).toBe(undefined)
})

test('a window with 20% or less turns red beside the model', async ($, on) => {
  const s = await start($, on, [five(80), week(6)])
  expect(s.status()).toBe(`${DATE} · 94% 6d1h`)
  expect(await s.red()).toBe('20% 4h00')
})

test('21% is not low yet', async ($, on) => {
  const s = await start($, on, [five(79), week(6)])
  expect(s.status()).toBe(`${DATE} · 21% 4h00 · 94% 6d1h`)
})

test('split up and both in hours, the windows are named', async ($, on) => {
  const s = await start($, on, [five(28), week(90, 3)])
  expect(s.status()).toBe(`${DATE} · 5h 72% 4h00`)
  expect(await s.red()).toBe('7d 10% 3h00')
})

test('date and countdown move as the minute turns', async ($, on) => {
  const s = await start($, on, [five(28), week(6)])
  await s.clock.advance(4_000)
  expect(s.status()).toBe('2026.12.23 Wed 17:37 · 72% 4h00 · 94% 6d1h')
  await s.clock.advance(60_000)
  expect(s.status()).toBe('2026.12.23 Wed 17:38 · 72% 3h59 · 94% 6d0h')
})

test('before the first reply: last known figures, minus windows that have reset', async ($, on) => {
  const s = await start($, on, [], 'desktop', [five(28), { ...week(6), resetsAt: at(-HOUR) }])
  expect(s.status()).toBe(`${DATE} · 5h 72% 4h00`)
})

test('nothing in the terminal', async ($, on) => {
  const s = await start($, on, [five(28)], 'terminal')
  expect(s.status()).toBe(undefined)
})
