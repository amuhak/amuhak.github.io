# Shops

A shop is live content drawn onto surfaces that exist in a Cycles render: a monitor, a board, a ticket. The engine maps each canvas onto its surface, adds glass, glare and reflection, and lets it light the room.

## Module
`src/shops/<id>/index.js`

```js
export const surfaces = { screen: { w: 1024, h: 768 } };   // px; aspect ratio must match the render
export async function open(ctx) -> shop
```

`ctx`: `{ phone, reduced, sound(name), say(text), visit(url), signal }`
- `reduced`: prefers-reduced-motion. No flicker, no looping motion; results appear at once.
- `sound(name)`: names listed in the module's `export const sounds = [...]`. Never beeps.
- `say(text)`: screen-reader announcement (polite). Meaningful events only.
- `visit(url)`: opens a link in a new tab; call it from `up` only, on an object that would plausibly lead there.
- `signal`: AbortSignal, aborted when the visitor leaves.

`shop`:

| Member | |
|---|---|
| `canvas` | `{ [surface]: HTMLCanvasElement }` |
| `tick(t, dt, room)` | seconds; draw what changed, return an array of surface names redrawn (empty when idle: idle costs nothing). A device that cannot keep up is asked less often, with a longer `dt`. `room`: `new`, `fine`, or `late` while the room is making itself smaller |
| `spare()` | optional, for a shop with work of its own on the graphics chip: true while that work is running and can give way. The room keeps its size until then, and asks this shop every frame |
| `pointer(surface, type, u, v)` | `down/move/up/cancel`, 0..1 from top left |
| `cursor(surface, u, v)` | CSS cursor or `''` |
| `key(event)` | true if used. Never take Escape, Tab, or anything with ctrl/meta/alt |
| `controls` | HTMLElement or null: real buttons and inputs in thumb reach on phones, also the keyboard and screen-reader path |
| `close()` | free workers, canvases, listeners |

## Rules
- Everything on a surface belongs to the object it is on. No cards, tooltips, modals, "click here" or explanations of the interface.
- Screens draw light, so their black is `#000`; paper is lit by the engine, so draw it as plain ink on paper with no shadows.
- Fonts: `Oboro` (Latin), `Oboro JP` (Japanese), `Oboro Mono`. Run `python scripts/fonts.py` after adding Japanese text.
- Sign colors, sRGB: red `#ff3f31`, amber `#ffa84b`, magenta `#ff3f9d`, cyan `#38d6ff`, teal `#3fffcd`, warm `#ffe4bf`, cool `#d9efff`, green `#61ff82`, gold `#ffcd83`.
- No dependencies, no network at runtime unless the shop is about it. Files load through `new URL('./x', import.meta.url)`.
- Anything longer than about 4 ms runs in a worker.
- Real numbers only, each traceable to its repo.

`src/lab/index.html?shop=<id>` shows the surfaces flat, with pointer and keys wired. Serve the repo root over HTTP.
