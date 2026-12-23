# usage-band

A Claude Code mod for the **Claude desktop app** that keeps your remaining plan usage and reset countdowns in view, so you don't have to open the avatar menu → Usage.

```
17:36 96% 4h51 97% 6d1h        Opus
```

- Shown on the footer row, left of the model name, in local and cloud sessions alike. Nothing is drawn above the prompt, and the terminal shows nothing.
- First the current time. It follows the machine's own time zone; where that is UTC, as in cloud sessions, the plugin's `timezone` option (default `Asia/Tokyo`).
- Then the 5-hour window, then the weekly one: percentage left, then time to its reset. Any other window the API reports is named.
- The percentage is bold and colored: green > 50%, orange 20–50%, red < 20%.
- Countdown: days and hours beyond a day (`6d1h`), hours and minutes within the last one (`4h56`, `23m`). It moves each minute. Where the line would be cut by the client, the weekly countdown keeps its largest unit only (`6d`, `23h`).
- A **Usage** side pane with character bars, opened only by `/usage-pane`; `│` there marks how much of the window has passed, `⚡` usage running ahead of it.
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

## License

MIT
