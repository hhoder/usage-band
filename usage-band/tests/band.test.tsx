import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-band',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 80, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

const LIMITS = [
  { kind: 'five_hour', percentUsed: 60, resetsAt: '2026-11-09T04:00:00Z' },
  { kind: 'seven_day', percentUsed: 10, resetsAt: '2026-11-12T00:00:00Z' },
]

test('nothing is drawn above the prompt', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({ value: { value: LIMITS, version: 1 } }))
  for (const surface of ['terminal', 'desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /40%/ })).toBeFalsy()
    await ui.unmount()
  }
})

test('usage pane is one text line on every surface', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({
    value: { value: [{ kind: 'seven_day', percentUsed: 49, resetsAt: '2026-11-10T00:00:00Z' }], version: 1 },
  }))
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'usage-band', component: 'Pane', requestId: 'usage-band', surface,
      props: { title: 'Usage', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
    })
    expect(await ui.find({ type: 'Text', text: /7d .* 51% ⏲1d0h/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('line under the prompt with highlighted percentages, no label', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({ value: { value: LIMITS, version: 1 } }))
  for (const [surface, component, props] of [
    ['desktop', 'PromptHint', { isDraft: false, isWorking: false, hint: '' }],
  ] as const) {
    const ui = await $.ui.mount({ plugin: 'usage-band', component, surface, props } as any)
    expect(await ui.find({ type: 'Text', text: /^40%$/ })).toBeTruthy()
    // Short countdowns, no clock glyph: the slot is cut at about 160px.
    expect(await ui.find({ type: 'Text', text: /^4h00$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^3d0h$/ })).toBeTruthy()
    // No window names: a "7d" beside a countdown in days is easily misread.
    expect(await ui.find({ type: 'Text', text: /^(5h|7d)$/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /⏲/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /usage-band/ })).toBeFalsy()
    await ui.unmount()
  }
})

test('before the first reply: last known figures, minus windows that have reset', async ($, on) => {
  const written: any[] = []
  on('clock.now', () => ({ value: Date.parse('2026-11-09T05:00:00Z') }))
  on('command.register', () => ({ value: { command: 'x' } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [], cost: {} } }) as any)
  on('store.get', () => ({ value: LIMITS }) as any)
  on('state.set', (_, e: any) => { written.push(e); return { value: { isSet: true, version: 1 } } as any })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }) as any)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const text = JSON.stringify(written)
  expect(text).toMatch(/seven_day/)
  expect(/five_hour/.test(text)).toBe(false)
})

test('the countdown moves each minute with no reply', async ($, on) => {
  const start = Date.parse('2026-11-09T00:00:00Z')
  const clock = mock.clock(on, { now: start })
  on('command.register', () => ({ value: { command: 'x' } }))
  on('ui.status', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }) as any)
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: LIMITS, cost: {} } }) as any)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'usage-band', component: 'PromptHint', surface: 'desktop', props: { isDraft: false, isWorking: false, hint: '' } } as any)
  expect(await ui.find({ type: 'Text', text: /^4h00$/ })).toBeTruthy()
  await clock.advance(60_000)
  expect(await ui.find({ type: 'Text', text: /^3h59$/ })).toBeTruthy()
  await ui.unmount()
})

test('hours beyond a day, minutes within the last one', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  let resets = ''
  on('state.get', () => ({ value: { value: [{ kind: 'seven_day', percentUsed: 3, resetsAt: resets }], version: 1 } }))
  for (const [resetsAt, shown] of [
    ['2026-11-15T01:23:00Z', /^6d1h$/],
    ['2026-11-10T00:00:00Z', /^1d0h$/],
    ['2026-11-09T23:59:00Z', /^23h59$/],
    ['2026-11-09T00:23:00Z', /^23m$/],
  ] as const) {
    resets = resetsAt
    const ui = await $.ui.mount({ plugin: 'usage-band', component: 'PromptHint', surface: 'desktop', props: { isDraft: false, isWorking: false, hint: '' } } as any)
    expect(await ui.find({ type: 'Text', text: shown })).toBeTruthy()
    await ui.unmount()
  }
})

const footer = { plugin: 'usage-band', component: 'PromptHint', surface: 'desktop', props: { isDraft: false, isWorking: false, hint: '' } } as any

test('date, weekday and time lead, in the set zone where the machine runs on UTC', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-12-23T08:36:56Z') }))
  on('state.get', () => ({ value: { value: [], version: 1 } }))
  const ui = await $.ui.mount(footer)
  // Drawn even with no usage data yet.
  expect(await ui.find({ type: 'Text', text: /^2026\.12\.23 Wed 17:36$/ })).toBeTruthy()
  await ui.unmount()
})

test('the badge holds date and usage, in the slot beside the model', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({ value: { value: LIMITS, version: 1 } }))
  const ui = await $.ui.mount({ plugin: 'usage-band', component: 'SessionMode', surface: 'desktop', props: { modes: [] } } as any)
  const svg = await ui.find({ type: 'Svg' })
  expect(JSON.stringify(svg)).toMatch(/2026\.11\.09 Mon 09:00/)
  expect(JSON.stringify(svg)).toMatch(/40%.*4h00.*90%.*3d0h/)
  await ui.unmount()
})
