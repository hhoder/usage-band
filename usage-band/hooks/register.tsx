import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Limit } from '../types'

// Bar design borrowed from sirmalloc/ccstatusline (Block/Weekly Usage):
// remaining-bar colored by level, plus a time cursor showing how much of the window has passed.

const limits = atom({ plugin: 'usage-band', key: 'limits' } as const, [] as Limit[])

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
  if (d > 0) return `${d}d${h}h`
  if (h > 0) return `${h}h${m % 60}m`
  return `${m}m`
}

// The footer's countdown, packed: 6d1h, and to the minute in the last day: 23h10, 4h58, 23m.
function shortUntil(ms: number): string {
  if (!(ms > 0)) return 'now'
  const m = Math.round(ms / 60000)
  if (m >= 1440) return `${Math.floor(m / 1440)}d${Math.floor((m % 1440) / 60)}h`
  if (m >= 60) return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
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

// The clock's zone: this machine's own, unless it is set to UTC as cloud
// containers are; then the one the person set (`timezone` in the plugin config).
function clockText(now: number, fallbackZone: string): string {
  const format = (timeZone: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(now)
    const get = (type: string) => parts.find(part => part.type === type)?.value ?? ''
    return `${get('year')}.${get('month')}.${get('day')} ${get('weekday')} ${get('hour')}:${get('minute')}`
  }
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (own && !/^(Etc\/)?(UTC|GMT)$/.test(own)) return format(own)
  try {
    return format(fallbackZone)
  } catch {
    return format('UTC') // not a zone name
  }
}

// The two everyday windows go unnamed: "7d" beside a "6d1h" countdown reads as
// two durations. They keep one order, 5-hour then weekly; any other is named.
const UNNAMED = new Set(['5h', '7d'])

// Drawn as a picture, so in fixed colors: ones that read on light and dark.
const INK = { success: '#1F9D3A', warning: '#D97706', error: '#DC2626', dim: '#8A8A8A' } as const

// The footer badge: date over usage, two small rows in one slot. The client
// cuts that slot at about 160px of width, which one row of all this exceeds.
function badgeSvg(when: string, rs: Row[]): string {
  const words = rs.map((r, i) =>
    `${i > 0 ? ' · ' : ''}${rs.length < 2 || !UNNAMED.has(r.name) ? `${r.name.replace(/[<&]/g, '')} ` : ''}` +
    `<tspan font-weight="700" fill="${INK[r.color]}">${r.left}%</tspan> ${r.short}`)
  const row = (y: number, text: string) =>
    `<text x="${BADGE.width}" y="${y}" text-anchor="end" fill="${INK.dim}">${text}</text>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${BADGE.width}" height="${BADGE.height}" ` +
    `viewBox="0 0 ${BADGE.width} ${BADGE.height}" font-family="'Segoe UI', system-ui, -apple-system, sans-serif" font-size="10.5">` +
    (rs.length > 0 ? row(10.5, when) + row(23, words.join('')) : row(17, when)) +
    `</svg>`
  )
}
const BADGE = { width: 146, height: 27 }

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

export const register: Register = (on, options) => {
  const zone = typeof options.timezone === 'string' ? options.timezone : 'UTC'
  let tick: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await $.command.register({ name: 'usage-raw', description: 'Show raw rate-limit windows' })
    await $.command.register({ name: 'usage-pane', description: 'Open the usage pane' })
    await refresh($)
    // Clock and countdowns are to the minute: redraw as each minute turns.
    tick?.cancel()
    tick = $.clock.after(60_000 - ((await $.clock.now()) % 60_000), () => {
      $.ui.invalidate('ui.render')
      tick = $.clock.every(60_000, () => $.ui.invalidate('ui.render'))
    })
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

  // App sessions, local and cloud alike: one line of its own under the prompt.
  // (On the row above, the slot beside the model name is cut at about 160px, too
  // narrow for a date, and the status line always leads with the plugin's name.)
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    const now = await $.clock.now()
    const rs = rows(await read($, limits), now)
    // Alone, a window has no order to be known by, so it keeps its name.
    const isNamed = (r: Row) => rs.length < 2 || !UNNAMED.has(r.name)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box gap="md">
        {await next(e)}
        <Text>{clockText(now, zone)}</Text>
        {rs.map(r => (
          <Box key={r.name} gap="xs">
            <Text dimColor>·</Text>
            {isNamed(r) ? <Text dimColor>{r.name}</Text> : null}
            <Text bold color={r.color}>{r.left}%</Text>
            {r.short ? <Text dimColor>{r.short}</Text> : null}
          </Box>
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (e.surface === 'terminal') return next(e)
    const now = await $.clock.now()
    const rs = rows(await read($, limits), now)
    const when = clockText(now, zone)
    const { Box, Svg } = $.ui.resolve(e)
    return (
      <Box gap="md">
        <Svg
          source={badgeSvg(when, rs)}
          alt={rs.map(r => `${r.left}% ${r.short}`).join(' · ') || when}
          width={BADGE.width}
          height={BADGE.height}
        />
        {await next(e)}
      </Box>
    )
  })
}
