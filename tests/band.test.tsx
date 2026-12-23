import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-band',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 6, bodyColumns: 80, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

const LIMITS = [
  { kind: 'five_hour', percentUsed: 60, resetsAt: '2026-11-09T04:00:00Z' },
  { kind: 'seven_day', percentUsed: 10, resetsAt: '2026-11-12T00:00:00Z' },
]

const stateFor = (cloud: boolean) => (_: unknown, e: any) => {
  const key = e?.key ?? e?.ref?.key
  if (key === 'isCloud') return { value: { value: cloud, version: 1 } }
  return { value: { value: LIMITS, version: 1 } }
}

test('local: thin band above the prompt with highlighted percentages', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', stateFor(false))
  for (const surface of ['desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /^40%$/ })).toBeTruthy()
    const hint = await $.ui.mount({ plugin: 'usage-band', component: 'SessionMode', surface, props: { modes: [] } } as any)
    expect(await hint.find({ type: 'Text', text: /^40%$/ })).toBeFalsy()
    await ui.unmount(); await hint.unmount()
  }
})

test('cloud and terminal: nothing above the prompt', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', stateFor(true))
  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /40%/ })).toBeFalsy()
    await ui.unmount()
  }
})

test('nothing is drawn above the prompt in the terminal', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', stateFor(false))
  for (const surface of ['terminal'] as const) {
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

test('cloud: footer row beside the model with highlighted percentages, no label', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', stateFor(true))
  for (const [surface, component, props] of [
    ['desktop', 'SessionMode', { modes: [] }],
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
  on('fs.stat', () => ({ deny: 'ENOENT' }))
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
  on('fs.stat', () => ({ value: {} }) as any)
  on('ui.status', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }) as any)
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: LIMITS, cost: {} } }) as any)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'usage-band', component: 'SessionMode', surface: 'desktop', props: { modes: [] } } as any)
  expect(await ui.find({ type: 'Text', text: /^4h00$/ })).toBeTruthy()
  await clock.advance(60_000)
  expect(await ui.find({ type: 'Text', text: /^3h59$/ })).toBeTruthy()
  await ui.unmount()
})

test('hours beyond a day, minutes within the last one', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  let resets = ''
  on('state.get', (_, e: any) =>
    (e?.key ?? e?.ref?.key) === 'isCloud'
      ? { value: { value: true, version: 1 } }
      : { value: { value: [{ kind: 'seven_day', percentUsed: 3, resetsAt: resets }], version: 1 } })
  for (const [resetsAt, shown] of [
    ['2026-11-15T01:23:00Z', /^6d1h$/],
    ['2026-11-10T00:00:00Z', /^1d0h$/],
    ['2026-11-09T23:59:00Z', /^23h59$/],
    ['2026-11-09T00:23:00Z', /^23m$/],
  ] as const) {
    resets = resetsAt
    const ui = await $.ui.mount({ plugin: 'usage-band', component: 'SessionMode', surface: 'desktop', props: { modes: [] } } as any)
    expect(await ui.find({ type: 'Text', text: shown })).toBeTruthy()
    await ui.unmount()
  }
})
