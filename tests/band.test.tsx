import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-band',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 6, bodyColumns: 80, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

const LIMITS = [
  { kind: 'five_hour', percentUsed: 60, resetsAt: '2026-11-09T04:00:00Z' },
  { kind: 'seven_day', percentUsed: 10, resetsAt: '2026-11-12T00:00:00Z' },
]

test('nothing is drawn above the prompt on any surface', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({ value: { value: LIMITS, version: 1 } }))
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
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

test('footer shows highlighted percentages without a label', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-09T00:00:00Z') }))
  on('state.get', () => ({ value: { value: LIMITS, version: 1 } }))
  for (const [surface, component, props] of [
    ['desktop', 'PromptHint', { isDraft: false, isWorking: false, hint: '' }],
    ['mobile', 'PromptHint', { isDraft: false, isWorking: false, hint: '' }],
  ] as const) {
    const ui = await $.ui.mount({ plugin: 'usage-band', component, surface, props } as any)
    expect(await ui.find({ type: 'Text', text: /^40%$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /usage-band/ })).toBeFalsy()
    await ui.unmount()
  }
})
