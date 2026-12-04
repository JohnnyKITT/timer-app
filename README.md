# Timer App

**A presentation timer for a big screen.** A huge clock in any timezone, one large countdown, your logos in the top
corners, and a background picture or a rotating set. Built for talks, training rooms, broadcasts and events. Plain
files: serve them from any web server, or open `index.html`.

![A huge 23:59 countdown over a lake picture, the clock small in the corner and the +1 +5 +20 +60 End@ buttons](docs/screenshots/countdown.jpg)

> 📸 **To add:** the Timer App on a projector or stage screen, with your logos (`docs/screenshots/on-stage.jpg`).

## What it does

- **Start in one tap.** **+1**, **+5**, **+20** and **+60** start a countdown, or add to the one running.
- **End @ a time.** Count down to a clock time ("end at 2:45"), in the timezone you've chosen. If that time has
  passed today, it means tomorrow.
- **Pause with a tap** on the countdown (it blinks while paused); **×** stops it. At zero it blinks and rings for five
  seconds, then clears.
- **A clock that knows its place.** Centred and huge when nothing's running; it steps aside to a corner while a timer
  runs. Pick any of six positions for the clock and for the timer, with an optional dark backing behind each.
- **Your branding.** A logo in each top corner: built-in or uploaded.
- **Backgrounds.** One picture, or a tag's pictures in turn (in order or shuffled), changing every 15 seconds or as
  often as you like. Upload your own and sort them with tags.
- **Settings beside the live screen,** so every change shows as you make it.

| The clock between sessions | Settings, beside the live screen |
|---|---|
| ![The big centred clock](docs/screenshots/clock.jpg) | ![The settings panel open on the right](docs/screenshots/settings.jpg) |

## Get started

Put the folder on any web server (or open `index.html` directly) and open it full screen (F11). Everything you set,
including uploaded backgrounds and logos, is kept in that browser.

**Built-in backgrounds and logos:** put the files in `pictures/` and `logos/`, and list them in each folder's
`list.js`:

```js
Screens.bundled = ["pictures/Backdrop_01.png", "pictures/Backdrop_02.png"];       // pictures/list.js
Screens.bundledLogos = ["logos/company-white.png"];                               // logos/list.js
```

The first three backgrounds named `Squares_01.png`…`Squares_03.png`, if present, form the default set; otherwise the
first three listed.

## How it's built

Plain HTML, CSS and JavaScript, no build step. `core/` is shared with its sibling apps; `app.js` is the timer screen.
Timers count to an end time, so they never drift.

**Sibling apps:** [Kitchen Timer](https://github.com/JohnnyKITT/kitchen-timer) ·
[WallFrames](https://github.com/JohnnyKITT/wallframes) ·
[Directory Slideshow](https://github.com/JohnnyKITT/directory-slideshow) ·
[Time Hacker 3000](https://github.com/JohnnyKITT/time-hacker-3000).

## Credits and licence

Screen-awake fallback by [NoSleep.js](https://github.com/richtr/NoSleep.js); gear icon from
[Feather](https://feathericons.com). Full list in [CREDITS.md](CREDITS.md).

[MIT](LICENSE) © Andy Kendrick. Written with AI help (Anthropic's Claude).
