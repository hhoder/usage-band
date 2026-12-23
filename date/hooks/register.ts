import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Limit } from '../types'

// One line in the footer, left of the model name:
//   · 72% 4h13 · 94% 6d0h · 2026.12.23 Wed 18:11
// Usage leads, as a narrow window cuts the line from its end.
// All of it is the client's status line, so it shares one font and baseline.
// That line is gray and takes no color, but an emoji brings its own: 🔻
// marks a window that is nearly used up. (The slot beside the model name does
// take color, but its text sits a pixel lower, and nothing here can move it.)
const LOW = 20

const limits = atom({ plugin: '·', key: 'limits' } as const, [] as Limit[])
const REMEMBERED = 'last-limits'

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

// 6d1h beyond a day; to the minute within the last one: 23h10, 4h58, 23m.
function untilText(ms: number): string {
  if (!(ms > 0)) return 'now'
  const m = Math.round(ms / 60000)
  if (m >= 1440) return `${Math.floor(m / 1440)}d${Math.floor((m % 1440) / 60)}h`
  if (m >= 60) return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
  return `${m}m`
}

const NAMES: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: '$' }

// The 5-hour window, then the weekly one, then any other. The two go unnamed,
// as "7d" beside "6d1h" reads as two durations, and their order tells them
// apart. Alone, a window has no order, so it keeps its name.
function words(list: readonly Limit[], now: number): string[] {
  const order = Object.keys(NAMES)
  const rank = (l: Limit) => (order.includes(l.kind) ? order.indexOf(l.kind) : order.length)
  return [...list].sort((a, b) => rank(a) - rank(b)).map(l => {
    const left = Math.max(0, Math.min(100, Math.round(100 - l.percentUsed)))
    const isUnnamed = list.length > 1 && (l.kind === 'five_hour' || l.kind === 'seven_day')
    const name = isUnnamed ? '' : (NAMES[l.kind] ?? l.kind.replace('seven_day', '7d').replace(/_/g, '-'))
    const until = l.resetsAt ? untilText(Date.parse(l.resetsAt) - now) : ''
    return (left <= LOW ? '🔻' : '') + [name, `${left}%`, until].filter(Boolean).join(' ')
  })
}

// Nothing in a terminal session.
async function show($: EngineInterface, zone: string) {
  const surfaces = await $.session.surfaces()
  const isTerminalOnly = surfaces.length > 0 && surfaces.every(s => s === 'terminal')
  const now = await $.clock.now()
  const line = [...words(await read($, limits), now), clockText(now, zone)].join(' · ')
  $.ui.status(isTerminalOnly ? undefined : line)
}

async function refresh($: EngineInterface, zone: string, list?: readonly Limit[]) {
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
  await show($, zone)
}

export const register: Register = (on, options) => {
  const zone = typeof options.timezone === 'string' ? options.timezone : 'UTC'
  let tick: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await refresh($, zone)
    // Redraw as each minute turns.
    tick?.cancel()
    tick = $.clock.after(60_000 - ((await $.clock.now()) % 60_000), () => {
      void show($, zone)
      tick = $.clock.every(60_000, () => void show($, zone))
    })
    return r
  })

  on('session.measure', async ($, e, next) => {
    await refresh($, zone, e.rateLimits)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    await refresh($, zone)
    return r
  })
}
