import { expect, mock, test } from 'claude-code/testing'

const START = Date.parse('2026-12-23T08:36:56Z')
const at = (ms: number) => new Date(START + ms).toISOString()
const HOUR = 3_600_000
const five = (percentUsed: number) => ({ kind: 'five_hour', percentUsed, resetsAt: at(4 * HOUR) })
const week = (percentUsed: number, hours = 145) => ({ kind: 'seven_day', percentUsed, resetsAt: at(hours * HOUR) })
const DATE = '2026.12.23 Wed 17:36'

// Starts a session on this usage, and answers what the status line shows.
async function start($: any, on: any, rateLimits: unknown[], surface = 'desktop', stored?: unknown) {
  const clock = mock.clock(on, { now: START })
  const shown: (string | undefined)[] = []
  on('session.surfaces', () => ({ value: [surface] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits, cost: {} } }))
  on('store.set', () => ({ value: undefined }))
  on('store.get', () => ({ value: stored }))
  on('ui.status', (_: unknown, e: any) => { shown.push(e.text); return { value: undefined } })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  return { clock, status: () => shown.at(-1) }
}

test('one gray line while there is enough of both', async ($, on) => {
  const s = await start($, on, [week(6), five(28)])
  expect(s.status()).toBe(`72% 4h00 · 94% 6d1h · ${DATE}`)
})

test('🔻 marks a window with 20% or less, in its place', async ($, on) => {
  const s = await start($, on, [five(80), week(6)])
  expect(s.status()).toBe(`🔻20% 4h00 · 94% 6d1h · ${DATE}`)
})

test('both nearly used up', async ($, on) => {
  const s = await start($, on, [five(95), week(90, 3)])
  expect(s.status()).toBe(`🔻5% 4h00 · 🔻10% 3h00 · ${DATE}`)
})

test('21% is not low yet', async ($, on) => {
  const s = await start($, on, [five(79), week(6)])
  expect(s.status()).toBe(`21% 4h00 · 94% 6d1h · ${DATE}`)
})

test('date and countdown move as the minute turns', async ($, on) => {
  const s = await start($, on, [five(28), week(6)])
  await s.clock.advance(4_000)
  expect(s.status()).toBe('72% 4h00 · 94% 6d1h · 2026.12.23 Wed 17:37')
  await s.clock.advance(60_000)
  expect(s.status()).toBe('72% 3h59 · 94% 6d0h · 2026.12.23 Wed 17:38')
})

test('before the first reply: last known figures, minus windows that have reset', async ($, on) => {
  const s = await start($, on, [], 'desktop', [five(28), { ...week(6), resetsAt: at(-HOUR) }])
  expect(s.status()).toBe(`5h 72% 4h00 · ${DATE}`)
})

test('nothing in the terminal', async ($, on) => {
  const s = await start($, on, [five(28)], 'terminal')
  expect(s.status()).toBe(undefined)
})
