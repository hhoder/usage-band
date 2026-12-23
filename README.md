# usage-band

A Claude Code mod for the **Claude desktop app** that keeps your remaining plan usage and reset countdowns in view, so you don't have to open the avatar menu → Usage.

```
· 72% 4h13 · 94% 6d0h · 2026.12.23 Wed 18:11    Opus
```

On the footer row, left of the model name, in local and cloud sessions alike. Nothing is drawn above the prompt, and the terminal shows nothing.

- The 5-hour window, then the weekly one: percentage left, then time to its reset. The two go unnamed; a window on its own is named (`5h`, `7d`).
- The line is gray. A window with 20% or less left is marked in red: `🔻14% 4h13`.
- Countdown: days and hours beyond a day (`6d1h`), hours and minutes within the last one (`4h56`, `23m`). It moves each minute.
- Date, weekday and time come last, as a narrow window cuts the line from its end. They follow the machine's own time zone; where that is UTC, as in cloud sessions, the `timezone` option (default `Asia/Tokyo`).

Two mods make it up:

- **`date`** draws the line. It is the client's status line, which always starts with the plugin's name, so the plugin is named `·`.
- **`usage-band`** holds the commands and a **Usage** side pane with character bars; `│` there marks how much of the window has passed, `⚡` usage running ahead of it.

- `/usage-pane` opens the pane, or prints the usage line where panes aren't supported. `/usage-raw` prints the raw rate-limit windows.

Data refreshes at session start, after every turn, and whenever a window moves a whole point. Before a session's first response it shows the last known figures from the same machine (a new cloud container has none, so there it appears after the first response).

Bar design inspired by [sirmalloc/ccstatusline](https://github.com/sirmalloc/ccstatusline).

## Install

At the prompt of a terminal session:

```
/plugin install usage-band --marketplace hhoder/usage-band
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```bash
claude plugin install usage-band --marketplace hhoder/usage-band
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `hhoder/usage-band`, then Add plugin.

### The footer line

A marketplace installs no plugin named `·`, so `date` loads from its folder instead. Adding the marketplace has already downloaded it; name the folder in the `env` block of your user `settings.json` (on Windows `C:\\Users\\<you>\\.claude\\...`), then start a new session:

```json
{ "env": { "CLAUDE_CODE_PLUGIN_DIRS": "~/.claude/plugins/marketplaces/usage-band/date" } }
```

`claude plugin marketplace update usage-band` updates it along with the rest.

## License

MIT
