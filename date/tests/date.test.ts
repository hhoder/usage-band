import { expect, mock, test } from 'claude-code/testing'

const START = Date.parse('2026-12-23T08:36:56Z') // 17:36:56 in Tokyo
const MIN = 60_000
const HOUR = 60 * MIN
const at = (ms: number) => new Date(START + ms).toISOString()
const five = (percentUsed: number, ms = 4 * HOUR) => ({ kind: 'five_hour', percentUsed, resetsAt: at(ms) })
const week = (percentUsed: number, ms = 145 * HOUR) => ({ kind: 'seven_day', percentUsed, resetsAt: at(ms) })
const BEFORE = { limits: [five(49), week(9)], at: START - 10 * MIN } // a reply at 17:26

// The world beneath the plugin. `start` opens the session; `reply` ends a turn.
function world($: any, on: any, options: { usage?: unknown[]; stored?: unknown; surfaces?: string[] } = {}) {
  const clock = mock.clock(on, { now: START })
  const w = { usage: options.usage ?? [], stored: options.stored, sent: [] as (string | undefined)[] }
  on('session.surfaces', () => ({ value: options.surfaces ?? ['desktop'] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: w.usage, cost: {} } }))
  on('store.get', () => ({ value: w.stored }))
  on('store.set', (_: unknown, e: any) => { w.stored = JSON.parse(JSON.stringify(e.value)); return { value: undefined } })
  on('ui.status', (_: unknown, e: any) => { w.sent.push(e.text); return { value: undefined } })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('session.measure', (_: unknown, e: any) => ({ changed: e.changed }))
  on('turn.complete', (_: unknown, e: any) => ({ text: e.answer }))
  return {
    w,
    clock,
    line: () => w.sent.at(-1),
    start: () => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true }),
    measure: (rateLimits: unknown[]) => $.session.measure({ context: {}, rateLimits, changed: ['rateLimits'] }),
    end: (fields: object = {}) =>
      $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', ...fields }),
  }
}

test('usage first, then the time the reply ended', async ($, on) => {
  const s = world($, on, { usage: [week(9), five(49)] })
  await s.start()
  await s.end()
  expect(s.line()).toBe('51% 4h00 · 91% 6d1h · 2026.12.23 Wed 17:36')
})

test('between replies the time stands still while the countdown moves', async ($, on) => {
  const s = world($, on, { usage: [five(49), week(9)] })
  await s.start()
  await s.end()
  await s.clock.advance(4_000)
  await s.clock.advance(25 * MIN)
  expect(s.line()).toBe('51% 3h35 · 91% 6d0h · 2026.12.23 Wed 17:36')
  await s.end()
  expect(s.line()).toBe('51% 3h35 · 91% 6d0h · 2026.12.23 Wed 18:02')
})

for (const [name, fields] of [
  ['an interrupt', { reason: 'aborted', isAborted: true }],
  ['an error', { reason: 'error' }],
  ['a refusal', { reason: 'refusal', refusal: { category: null, explanation: null } }],
  ["a subagent's end", { agentId: 'a1' }],
] as const) {
  test(`${name} brings new figures and leaves the time`, async ($, on) => {
    const s = world($, on, { stored: BEFORE })
    await s.start()
    s.w.usage = [five(60), week(10)]
    await s.end(fields)
    expect(s.line()).toBe('40% 4h00 · 90% 6d1h · 2026.12.23 Wed 17:26')
    expect((s.w.stored as any).at).toBe(BEFORE.at)
  })
}

test('a measurement brings new figures and leaves the time', async ($, on) => {
  const s = world($, on, { stored: BEFORE })
  await s.start()
  await s.measure([five(60), week(10)])
  expect(s.line()).toBe('40% 4h00 · 90% 6d1h · 2026.12.23 Wed 17:26')
  expect((s.w.stored as any).at).toBe(BEFORE.at)
})

test('a measurement ahead of the start does not lose the stored time', async ($, on) => {
  const s = world($, on, { stored: BEFORE })
  await s.measure([five(60), week(10)])
  await s.start()
  expect(s.line()).toBe('40% 4h00 · 90% 6d1h · 2026.12.23 Wed 17:26')
  expect((s.w.stored as any).at).toBe(BEFORE.at)
})

test('a reply stores its figures and its time', async ($, on) => {
  const s = world($, on, { usage: [five(49), week(9)] })
  await s.start()
  await s.end()
  expect(s.w.stored).toEqual({ limits: [five(49), week(9)], at: START })
})

test('a new session opens on the last record', async ($, on) => {
  const s = world($, on, { stored: BEFORE })
  await s.start()
  expect(s.line()).toBe('51% 4h00 · 91% 6d1h · 2026.12.23 Wed 17:26')
})

test('a window that has reset since is left out', async ($, on) => {
  const s = world($, on, { stored: { ...BEFORE, limits: [five(49, -MIN), week(9)] } })
  await s.start()
  expect(s.line()).toBe('7d 91% 6d1h · 2026.12.23 Wed 17:26')
})

test('a record of the old form shows usage alone', async ($, on) => {
  const s = world($, on, { stored: [five(49), week(9)] })
  await s.start()
  expect(s.line()).toBe('51% 4h00 · 91% 6d1h')
})

test('with no record there is no line', async ($, on) => {
  const s = world($, on)
  await s.start()
  await s.clock.advance(2 * MIN)
  expect(s.w.sent.every(t => t === undefined)).toBe(true)
})

test('the opening line is sent at once and again after 1, 2, 4, 8, 15 and 30 seconds', async ($, on) => {
  const s = world($, on, { stored: { ...BEFORE, limits: [five(49, 4 * HOUR + 10_000), week(9, 145 * HOUR + 10_000)] } })
  // Clear of the minute's turn, which sends one of its own and moves the countdowns.
  await s.clock.advance(4_000)
  await s.start()
  const counts = [s.w.sent.length]
  let passed = 0
  for (const second of [1, 2, 4, 8, 15, 30]) {
    await s.clock.advance((second - passed) * 1000 - 1)
    counts.push(s.w.sent.length)
    await s.clock.advance(1)
    counts.push(s.w.sent.length)
    passed = second
  }
  expect(counts).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7])
  expect(new Set(s.w.sent).size).toBe(1)
})

test('🔻 at 20% or less, not at 21%', async ($, on) => {
  const s = world($, on, { stored: { ...BEFORE, limits: [five(80), week(79)] } })
  await s.start()
  expect(s.line()).toBe('🔻20% 4h00 · 21% 6d1h · 2026.12.23 Wed 17:26')
})

test('another zone can be set', { options: { timezone: 'America/New_York' } }, async ($, on) => {
  const s = world($, on, { stored: BEFORE })
  await s.start()
  expect(s.line()).toMatch(/2026\.12\.23 Wed 03:26$/)
})

test('a zone that is none falls back to the default, not to UTC', { options: { timezone: 'Nowhere' } }, async ($, on) => {
  const s = world($, on, { stored: BEFORE })
  await s.start()
  expect(s.line()).toMatch(/17:26$/)
})

test('nothing in a terminal session', async ($, on) => {
  const s = world($, on, { stored: BEFORE, usage: [five(49)], surfaces: ['terminal'] })
  await s.start()
  await s.end()
  expect(s.w.sent.every(t => t === undefined)).toBe(true)
})
