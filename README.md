# Snowdrift Sleigh

**Snowdrift Sleigh** is a self-contained winter arcade mini-game built with plain HTML, CSS, and JavaScript. No build tools, external packages, or backend server are required.

## How to Run Locally

You can play immediately in either of two ways:

1. **Open directly in your browser**: Double-click `index.html` (or open it via `File -> Open File...` in Chrome, Firefox, Safari, or Edge).
2. **Optional local static server**: If you prefer serving over `http://localhost`:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000` in your browser.

## How to Play

- **Goal**: Steer your sleigh across the snowy meadow to catch falling gifts and rack up streak multipliers while dodging frosty icicles.
- **Controls**:
  - **Keyboard**: `Left` / `Right` arrow keys or `A` / `D` to glide; `Space` or `Shift` to dash.
  - **Mouse / Touch**: Move your cursor or drag your finger across the canvas to steer; click with a mouse or use the on-screen **Dash** button on touch to dash.
  - **Shortcuts**: `P` (or `Esc`) to pause/resume, `R` to restart immediately, `M` to mute/unmute sound effects.
- **Scoring & Items**:
  - **Wrapped Gift**: `+10` base points and builds your consecutive catch streak (`x2` at 5, `x3` at 10, `x4` at 18, `x5` at 28). Missing a wrapped gift resets your streak.
  - **Golden Star Gift**: `+35` base points (multiplied by your current combo).
  - **Hot Cocoa**: Appears occasionally when you are below 3 hearts; restores `+1` heart and awards `+15` base points.
  - **Frosty Icicle**: Look for the `!` warning glint at the top edge and dodge it—getting hit costs 1 heart and resets your streak.
- **Best Score**: Saved locally in your browser via `localStorage`.

## Project Files

- `index.html` — Single-page layout, HUD, overlays, and on-screen how-to-play strip.
- `styles.css` — Responsive winter theme styling and layout.
- `game.js` — Canvas game loop, physics, input handling, synthesized Web Audio effects, and HUD updates.
- `README.md` — Local setup and gameplay guide.
