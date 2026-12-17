```text
 ____                 _          _            _    
|  _ \ ___  __ _  ___| |__   ___| | ___   ___| | __
| |_) / _ \/ _` |/ __| '_ \ / __| |/ _ \ / __| |/ /
|  __/  __/ (_| | (__| | | | (__| | (_) | (__|   < 
|_|   \___|\__,_|\___|_| |_|\___|_|\___/ \___|_|\_\
```

> A quiet little corner for telling time. Warm peach tones by day and soft dusk by night — built in pure HTML, CSS, and JavaScript, free of clutter.

**Live demo:** https://plmiaww.github.io/peachclock/

---

## Features

- **Analog & Digital Clock** — Smooth sweep or tick second hand, 24h / 12h toggle, tabular numerals, and full ISO 8601 output with timezone offset.
- **Day, Month & Year Progress** — Clean progress rings and timeline markers showing how much of the day, month, and year has passed (DST-safe UTC math).
- **World Clocks** — Track time across multiple cities at a glance, automatically synced with your 24h / 12h preference.
- **Stopwatch with Laps** — Crisp timing with keyboard shortcuts and split-lap tracking that doesn't flicker on updates.
- **Light & Dark Mode** — Warm peach palette by day and soft dusk by night. Respects your system theme on first load, remembers your choice in `localStorage`, and prevents white flashes on refresh.
- **Zero Dependencies** — Pure vanilla HTML, CSS, and JS. Fast, lightweight, and respects `prefers-reduced-motion`.

## Keyboard Shortcuts

When using the stopwatch:

| Key | Action |
| --- | --- |
| `Space` | Start / Pause stopwatch |
| `L` | Record a lap |
| `R` | Reset stopwatch |

*(Shortcuts automatically ignore modifier keys like `Ctrl`/`Cmd`/`Alt` and focused buttons or links.)*

## Project Structure

```text
peachclock/
├── index.html   # Page structure and SVG clock dial
├── styles.css   # Themes, layout, and responsive styling
├── app.js       # Clocks, timezones, progress rings, and stopwatch logic
├── LICENSE      # MIT License
└── README.md
```

## Run Locally or Deploy

No build step or package manager required.

1. Download or clone this repository:

   ```bash
   git clone [https://github.com/plmiaww/peachclock.git](https://github.com/plmiaww/peachclock.git)
   ```

2. Open `index.html` in any modern browser.
3. To host it for free on **GitHub Pages**: go to **Settings → Pages**, select the `main` branch as the source, and save.

## License

Licensed under the [MIT License](LICENSE) — © 2026 [@plmiaww](https://github.com/plmiaww).
