# usage-band

A Claude Code mod for the **Claude desktop app** that keeps your remaining plan usage and reset countdowns in view, so you don't have to open the avatar menu → Usage.

```
5h ████████│█ 95% ⏲4h10m   7d ██│██····· 51% ⏲1d4h
```

- One bar per rate-limit window the API reports (`5h`, `7d`, and any others such as a per-model weekly window). A window that isn't reported for your plan is simply not drawn.
- `│` is a time cursor: how much of the window has elapsed. `⚡` appears when usage runs more than 10 points ahead of elapsed time.
- `⏲` is the countdown to reset: days and hours beyond a day, hours and minutes within the last one.
- **Local sessions** (desktop app): one thin band above the prompt, a slim level bar per window with the remaining percentage bold and colored (green > 50%, orange 20–50%, red < 20%) and the reset countdown.
- **Cloud sessions**: the same readout without bars on the footer row, left of the model name, with no plugin label no window names and a packed countdown, as that slot is narrow: `99% 4h56 · 97% 6d1h` is the 5-hour window, then the weekly one. The terminal shows nothing.
- A **Usage** side pane (same line, opened only by `/usage-pane`).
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
