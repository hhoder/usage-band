import { expect, mock, test } from 'claude-code/testing'

for (const [surface, first, second] of [
  ['desktop', '2026.12.23 Wed 17:36', '2026.12.23 Wed 17:37'],
  ['terminal', undefined, undefined],
] as const) {
  test(`${surface}: date, weekday and time, moving as the minute turns`, async ($, on) => {
    const clock = mock.clock(on, { now: Date.parse('2026-12-23T08:36:56Z') })
    const shown: unknown[] = []
    on('session.surfaces', () => ({ value: [surface] }) as any)
    on('ui.status', (_, e: any) => { shown.push(e.text); return { value: undefined } })
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    expect(shown.at(-1)).toBe(first)
    await clock.advance(4_000)
    expect(shown.at(-1)).toBe(second)
  })
}
