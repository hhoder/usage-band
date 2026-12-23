import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Limit, Last } from '../types'

// One line in the footer, left of the model name:
//   · 51% 3h35 · 91% 6d0h · 2026.12.23 Wed 18:44
// Usage leads, as a narrow window cuts the line from its end. The time is when
// the last reply ended, not a clock: it stands still between replies.
// All of it is the client's status line, so it shares one font and baseline.
// That line is gray and takes no color, but an emoji brings its own: 🔻
// marks a window that is nearly used up. (The slot beside the model name does
// take color, but its text sits a pixel lower, and nothing here can move it.)
const LOW = 20
const DEFAULT_ZONE = 'Asia/Tokyo'

const last = atom({ plugin: '·', key: 'last' } as const, { limits: [] } as Last)

// What the store holds: a Last, or from 0.5.0 and before the bare list.
const STORED = 'last-limits'

// The app may miss a line sent as the session opens, so it is sent again.
const RESEND_SECONDS = [1, 2, 4, 8, 15, 30]

// The zone of the time: this machine's own, unless it is set to UTC as cloud
// containers are; then the one the person set (`timezone` in the plugin config).
function timeText(at: number, fallbackZone: string): string {
  const format = (timeZone: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(at)
    const get = (type: string) => parts.find(part => part.type === type)?.value ?? ''
    return `${get('year')}.${get('month')}.${get('day')} ${get('weekday')} ${get('hour')}:${get('minute')}`
  }
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (own && !/^(Etc\/)?(UTC|GMT)$/.test(own)) return format(own)
  try {
    return format(fallbackZone)
  } catch {
    return format(DEFAULT_ZONE) // not a zone name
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

// A window whose reset has passed is left out: its figure no longer holds.
// With nothing known there is no line, and none in a terminal session.
async function show($: EngineInterface, zone: string) {
  const surfaces = await $.session.surfaces()
  const isTerminalOnly = surfaces.length > 0 && surfaces.every(s => s === 'terminal')
  const now = await $.clock.now()
  const { limits, at } = await read($, last)
  const current = limits.filter(l => l.resetsAt === undefined || Date.parse(l.resetsAt) > now)
  const line = [...words(current, now), ...(at === undefined ? [] : [timeText(at, zone)])].join(' · ')
  $.ui.status(isTerminalOnly || line === '' ? undefined : line)
}

function fromStore(value: unknown): Last {
  if (Array.isArray(value)) return { limits: value as Limit[] }
  const { limits, at } = (value ?? {}) as Partial<Last>
  return { limits: Array.isArray(limits) ? limits : [], ...(typeof at === 'number' ? { at } : {}) }
}

// Reads the stored record back, once per load and before anything is written:
// a measurement can come ahead of the session's start, and would otherwise
// store its figures without the time.
let restoring: Promise<void> | undefined
async function restore($: EngineInterface) {
  const stored = fromStore(await $.store.get(STORED).catch(() => undefined))
  await update($, last, held => (held.limits.length > 0 || held.at !== undefined ? held : stored))
}

// Takes in new figures, and the end of a reply where there is one. An empty
// list is no news (nothing reported yet), so what is known stays.
async function record($: EngineInterface, zone: string, list: readonly Limit[], at?: number) {
  await (restoring ??= restore($))
  if (list.length > 0 || at !== undefined) {
    await update($, last, held => ({
      ...held,
      ...(list.length > 0 ? { limits: list.map((l: Limit): Limit => ({ ...l })) } : {}),
      ...(at !== undefined ? { at } : {}),
    }))
    // Best effort: a store that cannot be written must not hide the line.
    await $.store.set(STORED, await read($, last)).catch(() => undefined)
  }
  await show($, zone)
}

export const register: Register = (on, options) => {
  const zone = typeof options.timezone === 'string' && options.timezone ? options.timezone : DEFAULT_ZONE
  let timers: { cancel: () => void }[] = []

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await record($, zone, (await $.session.usage()).rateLimits)
    timers.forEach(t => t.cancel())
    timers = RESEND_SECONDS.map(s => $.clock.after(s * 1000, () => void show($, zone)))
    // The countdowns move as each minute turns.
    timers.push(
      $.clock.after(60_000 - ((await $.clock.now()) % 60_000), () => {
        void show($, zone)
        timers.push($.clock.every(60_000, () => void show($, zone)))
      }),
    )
    return r
  })

  on('session.measure', async ($, e, next) => {
    await record($, zone, e.rateLimits)
    return next(e)
  })

  // Only the main conversation's answer moves the time: not an interrupt, an
  // error, a refusal, or a subagent's end.
  on('turn.complete', async ($, e, next) => {
    const endedAt = await $.clock.now()
    const r = await next(e)
    const isReply = e.reason === 'answer' && e.agentId === undefined
    await record($, zone, (await $.session.usage()).rateLimits, isReply ? endedAt : undefined)
    return r
  })
}
