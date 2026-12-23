import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface, ElementTable } from 'claude-code'

import type { Limit } from '../types'

// Bar design borrowed from sirmalloc/ccstatusline (Block/Weekly Usage):
// remaining-bar colored by level, plus a time cursor showing how much of the window has passed.

const limits = atom({ plugin: 'usage-band', key: 'limits' } as const, [] as Limit[])

// True in a Claude Code cloud session (its container has /root/.ccr). Local
// sessions get the band above the prompt; cloud ones the footer row beside the model name.
const isCloud = atom({ plugin: 'usage-band', key: 'isCloud' } as const, false)

const WINDOWS: Record<string, { name: string; ms?: number }> = {
  five_hour: { name: '5h', ms: 5 * 3600_000 },
  seven_day: { name: '7d', ms: 7 * 86400_000 },
  spend_limit: { name: '$' },
}

// Unknown kinds (e.g. a per-model weekly window): shorten "seven_day_fable" -> "7d-fable"
function shortName(kind: string): string {
  return kind.replace('five_hour', '5h').replace('seven_day', '7d').replace(/_/g, '-')
}

type Row = {
  name: string
  left: number
  elapsed?: number
  until: string
  short: string
  color: 'success' | 'warning' | 'error'
  fast: boolean
}

function untilText(ms: number): string {
  if (!(ms > 0)) return 'now'
  const m = Math.round(ms / 60000)
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  if (d > 0) return `${d}d${h}h${m % 60}m`
  if (h > 0) return `${h}h${m % 60}m`
  return `${m}m`
}

// The footer slot beside the model name is cut at about 160px, so there the
// countdown is packed, to the minute: 6d1h23, 4h58, 23m.
function shortUntil(ms: number): string {
  if (!(ms > 0)) return 'now'
  const m = Math.round(ms / 60000)
  const d = Math.floor(m / 1440)
  const clock = `${Math.floor((m % 1440) / 60)}h${String(m % 60).padStart(2, '0')}`
  if (d > 0) return `${d}d${clock}`
  if (m >= 60) return clock
  return `${m}m`
}

function rows(list: readonly Limit[], now: number): Row[] {
  const order = Object.keys(WINDOWS)
  const rank = (l: Limit) => (order.includes(l.kind) ? order.indexOf(l.kind) : order.length)
  return [...list].sort((a, b) => rank(a) - rank(b)).map(l => {
    const w = WINDOWS[l.kind] ?? { name: shortName(l.kind), ms: l.kind.startsWith('seven_day') ? 7 * 86400_000 : undefined }
    const left = Math.max(0, Math.min(100, Math.round(100 - l.percentUsed)))
    const toReset = l.resetsAt ? Date.parse(l.resetsAt) - now : NaN
    const elapsed =
      w.ms && toReset > 0 ? Math.max(0, Math.min(100, Math.round(100 - (toReset / w.ms) * 100))) : undefined
    return {
      name: w.name,
      left,
      elapsed,
      until: Number.isNaN(toReset) ? '' : untilText(toReset),
      short: Number.isNaN(toReset) ? '' : shortUntil(toReset),
      color: left > 50 ? 'success' : left > 20 ? 'warning' : 'error',
      fast: elapsed !== undefined && l.percentUsed > elapsed + 10,
    }
  })
}

// Terminal: character bar, │ is the time cursor
function textBar(r: Row, width = 10): string {
  const filled = Math.round((r.left / 100) * width)
  const cells: string[] = Array.from({ length: width }, (_, i) => (i < filled ? '█' : '·'))
  if (r.elapsed !== undefined) {
    cells[Math.min(width - 1, Math.round(((100 - r.elapsed) / 100) * width))] = '│'
  }
  return cells.join('')
}

// One-line text version with character bars, for footers and command output
function textLine(rs: Row[]): string {
  return rs
    .map(r => `${r.name} ${textBar(r)} ${r.left}%${r.until ? ` ⏲${r.until}` : ''}${r.fast ? ' ⚡' : ''}`)
    .join('   ')
}

// The two everyday windows go unnamed: "7d" beside a "6d1h" countdown reads as
// two durations. They keep one order, 5-hour then weekly; any other is named.
const UNNAMED = new Set(['5h', '7d'])

// Footer readout: percentage highlighted, then its countdown.
function readout({ Box, Text }: Pick<ElementTable, 'Box' | 'Text'>, rs: Row[]) {
  // Alone, a window has no order to be known by, so it keeps its name.
  const isNamed = (r: Row) => rs.length < 2 || !UNNAMED.has(r.name)
  return rs.map((r, i) => (
    <Box key={r.name} gap="xs">
      {i > 0 ? <Text dimColor>·</Text> : null}
      {isNamed(r) ? <Text dimColor>{r.name}</Text> : null}
      <Text bold color={r.color}>{r.left}%</Text>
      {r.short ? <Text dimColor>{r.short}</Text> : null}
    </Box>
  ))
}

async function refresh($: EngineInterface, list?: readonly Limit[]) {
  const fresh = list ?? (await $.session.usage()).rateLimits
  const got = fresh.map((l: Limit): Limit => ({ ...l }))
  if (got.length > 0) {
    // Best effort: a store that cannot be written must not hide the readout.
    await $.store.set(REMEMBERED, got).catch(() => undefined)
  } else {
    // No reply yet in this session: show the last known figures, leaving out
    // any window that has reset since, as its figure no longer holds.
    const now = await $.clock.now()
    const stored: unknown = await $.store.get(REMEMBERED).catch(() => undefined)
    const last = Array.isArray(stored) ? (stored as Limit[]) : []
    got.push(...last.filter(l => l.resetsAt !== undefined && Date.parse(l.resetsAt) > now))
  }
  await update($, limits, () => got)
  // The plain status line carries the plugin's name as a label, so it stays
  // empty; the render hooks below draw the readout instead.
  $.ui.status(undefined)
}

const PANE = 'usage-band'
const REMEMBERED = 'last-limits'

export const register: Register = on => {
  let tick: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await $.command.register({ name: 'usage-raw', description: 'Show raw rate-limit windows' })
    await $.command.register({ name: 'usage-pane', description: 'Open the usage pane' })
    const cloud = await $.fs.stat('/root/.ccr').then(() => true, () => false)
    await update($, isCloud, () => cloud)
    await refresh($)
    // Countdowns are to the minute, so redraw them each minute while idle too.
    tick?.cancel()
    tick = $.clock.every(60_000, () => $.ui.invalidate('ui.render'))
    return r
  })

  on('command.run', { command: 'usage-pane' }, async $ => {
    const { isPlaced } = await $.ui.open({ id: PANE, title: 'Usage' })
    await refresh($)
    if (isPlaced) return { text: 'Usage pane opened.' }
    const line = textLine(rows(await read($, limits), await $.clock.now()))
    return { text: line || 'No usage data yet — send a message.' }
  })

  // Side pane (only via /usage-pane): same one-line character bars as the band
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Text } = $.ui.resolve(e)
    const rs = rows(await read($, limits), await $.clock.now())
    if (rs.length === 0) return <Text dimColor>No usage data yet — send a message.</Text>

    return <Text>{textLine(rs)}</Text>
  })

  on('command.run', { command: 'usage-raw' }, async $ => {
    const got = (await $.session.usage()).rateLimits
    await refresh($, got)
    const surfaces = (await $.session.surfaces()).join(', ') || 'none'
    return { text: `surfaces: ${surfaces}\n` + (got.length ? JSON.stringify(got, null, 2) : 'No rate-limit data yet') }
  })

  on('session.measure', async ($, e, next) => {
    await refresh($, e.rateLimits)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    await refresh($)
    return r
  })

  // Cloud sessions: the footer row, left of the model name (the mode-label slot).
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (e.surface === 'terminal' || !(await read($, isCloud))) return next(e)
    const rs = rows(await read($, limits), await $.clock.now())
    if (rs.length === 0) return next(e)
    const { Box } = $.ui.resolve(e)
    return (
      <Box gap="md">
        {readout($.ui.resolve(e), rs)}
        {await next(e)}
      </Box>
    )
  })

  // Local sessions: the band above the prompt, one row; a thin level bar per
  // window with its remaining percentage highlighted.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'terminal' || e.props.hasSurvey || (await read($, isCloud))) return next(e)
    const rs = rows(await read($, limits), await $.clock.now())
    if (rs.length === 0) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box gap="lg">
        {rs.map(r => (
          <Box key={r.name} gap="sm" flexGrow={1}>
            <Text dimColor>{r.name}</Text>
            <Box flexGrow={1} flexDirection="column" justifyContent="center">
              <Box width="100%" height={0.12} backgroundColor="promptBorder">
                <Box width={`${r.left}%`} height={0.12} backgroundColor={r.color} />
              </Box>
            </Box>
            <Text bold color={r.color}>{r.left}%</Text>
            {r.until ? <Text dimColor>⏲{r.until}</Text> : null}
          </Box>
        ))}
      </Box>
    )
  })
}
