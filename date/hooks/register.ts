import type { Register, EngineInterface } from 'claude-code'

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

// The status line is always labelled with the plugin's name, so this one is
// named "·" and the label reads as a separator. A marketplace installs no such
// name: see the README for how it loads. Nothing in a terminal session.
async function show($: EngineInterface, zone: string) {
  const surfaces = await $.session.surfaces()
  const isTerminalOnly = surfaces.length > 0 && surfaces.every(s => s === 'terminal')
  $.ui.status(isTerminalOnly ? undefined : clockText(await $.clock.now(), zone))
}

export const register: Register = (on, options) => {
  const zone = typeof options.timezone === 'string' ? options.timezone : 'UTC'
  let tick: { cancel: () => void } | undefined

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await show($, zone)
    // Redraw as each minute turns.
    tick?.cancel()
    tick = $.clock.after(60_000 - ((await $.clock.now()) % 60_000), () => {
      void show($, zone)
      tick = $.clock.every(60_000, () => void show($, zone))
    })
    return r
  })
}
