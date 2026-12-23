# CALC-3D

Interactive 3D desk calculator with a built-in retro LCD **Snake** game — built with pure HTML, CSS 3D transforms, vanilla JavaScript, and Web Audio synthesis. Zero dependencies, works offline.

## Features

- **True 3D Extruded Chassis** — 6-sided body with rubber feet, battery door, USB-C detail, solar strip, recessed LCD screen, and extruded mechanical keys that physically depress along the Z-axis.
- **Smooth 3D Orbit & Zoom** — Drag the background to rotate, scroll to zoom, double-click to reset, or use camera presets (`Desk`, `Front`, `Side`, `Back`, `360°`).
- **3 Material Themes** — **Classic** (Braun-inspired off-white + green LCD), **Obsidian** (dark titanium + amber OLED), and **Frost** (retro ice-blue + mint LCD).
- **Safe Expression Engine** — Shunting-yard parser (no `eval`) supporting operator precedence, parentheses, unary minus, floating-point cleanup, percentages, repeated `=`, history **Tape**, and click-to-copy LCD.
- **Scientific Mode (`SCI`)** — Smoothly expands the 3D chassis to reveal `DEG`/`RAD`, `sin`, `cos`, `tan`, `√x`, `x²`, `xʸ`, `ln`, `(`, and `)`.
- **Built-in LCD Snake Game (`Snake`)** — Play classic Snake directly on the 3D calculator display using either the physical 3D keypad (`8`↑ `2`/`5`↓ `4`← `6`→, `=` start/pause/retry, `AC` exit) or keyboard **Arrow keys / WASD**, with progressive speed, bonus fruit, synthesized retro SFX, and `localStorage` high score.

## Run Locally

Open `index.html` in any modern browser — no build step or server required.

```powershell
Start-Process .\index.html
```

## Keyboard Shortcuts

- **Calculator:** `0-9`, `.`, `+`, `-`, `*`, `/`, `^`, `%`, `(`, `)`, `Enter`/`=`, `Backspace`, `Esc`/`C`
- **Snake Mode:** `Arrow Keys` / `WASD` (or `8`, `2`, `4`, `6`) to move, `Space` / `Enter` / `=` to start, pause, or retry, `Esc` to exit back to the calculator
