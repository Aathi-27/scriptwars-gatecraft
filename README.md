# GateCraft (Lite) — digital logic simulator

**Live demo:** _deployed URL_
**Built for:** Script Wars 2026 (GeekHaven × OpenCode) — 24-hour solo vanilla web challenge.
**Tier:** Difficult · 400 points (Checkpoint 1: 150 · Checkpoint 2: 150 · Checkpoint 3: 100)

![SR-Latch running in the simulator](screenshot-1.png)

## What it does

A digital circuit workbench: drop AND, OR, NOT, XOR, Toggle Input and LED components on a fixed
grid, wire output pins to input pins, and run a discrete tick simulation. HIGH is green, LOW is
grey, on pins, wires and LEDs. Feedback circuits such as an SR-Latch settle correctly because the
engine is double-buffered: every gate reads the previous tick's outputs and writes the next buffer.

## Checkpoints

| Checkpoint | Where to see it |
|---|---|
| 1 — Workspace & wiring (150) | Pick a component from the palette, drag it, click its output pin then an input pin to wire it. Click a wire to delete it. Pins, wires and LEDs show HIGH (green) / LOW (grey) live. |
| 2 — Feedback-safe tick engine (150) | Press **Load SR-Latch**, then **Step** or **Play**. Toggle S: Q goes HIGH, Qbar goes LOW, and it holds after S is released. No stack overflow — the evaluation path has no recursion. Play/Pause/Step and 1–16 Hz speed. |
| 3 — Save, load & preset (100) | **Export JSON** downloads the circuit; the file input re-imports it; the board auto-saves to `localStorage` and reloads on refresh. Two presets: **Load Half Adder** and **Load SR-Latch**. |

## Acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Fixed-grid workspace in pure DOM + SVG, no libraries | Done |
| 2 | Place, drag, delete AND / OR / NOT / XOR / Toggle / LED | Done |
| 3 | Wire output pin → input pin; delete a wire by clicking it | Done |
| 4 | HIGH / LOW shown on pins, wires and LEDs in real time | Done |
| 5 | Double-buffered tick loop with Play / Pause / Step / speed | Done |
| 6 | Feedback circuit (SR-Latch) simulates without stack overflow | Done — verified in a real browser |
| 7 | Deleting a gate removes all attached wires | Done |
| 8 | One-click presets (Half Adder, SR-Latch) | Done |
| 9 | Export / import JSON, localStorage autosave | Done |
| 10 | Zero console errors | Done — verified in headless Chrome |
| 11 | Keyboard accessible | Done — pins and wires are focusable buttons, Escape cancels a pending wire, Delete removes the selected gate, Space plays/pauses |

## The two README questions

**Q1 — Two ticks of an SR-Latch, and what breaks without a second buffer.**

`step()` first snapshots every gate's output into `previous` (`Map<gateId, 0|1>`). Each gate then
reads its inputs from `previous` only, computes `next`, and the results are swapped into the model
afterwards. Take S=1, R=0 starting from Q=0, Qbar=1: in tick 1 the OR on the S side sees
(S=1, Qbar=1) and drives its NOT to 0, while the OR on the R side sees (R=0, Q=0) and drives its NOT
to 1 — both computed from the *old* values. Tick 2 then reads the new values and settles at Q=1,
Qbar=0. If I wrote wire values directly while iterating, the result would depend on the order gates
happen to sit in the array: a gate evaluated before its upstream neighbour would read a value from
the same tick and the latch would either settle differently or oscillate. That is also why the
evaluation is not a recursive `getOutput()`: the cross-coupling would recurse forever.

**Q2 — Deleting a gate with three wires, and id clashes after an import.**

`removeNode(id)` filters the node out, then filters `wires` so that every wire whose `from` or `to`
is that id is dropped, clears `pending` if it pointed at the gate, repaints and re-saves — so no
dangling wire survives in the model or the DOM. On import, `applyCircuit()` rebuilds the model and
then sets `nextId` to one past the largest numeric suffix found in any imported node or wire id, so a
gate added after loading a file can never reuse an id that the file already used.

## How to run

Plain static files:

```bash
python3 -m http.server 5173     # then open http://localhost:5173
```

## How it is built

The deployed build is three files: `index.html`, `styles.css` (design tokens, components and mission
styles) and `app.js` (the mission logic and its helpers, in one ES module). No frameworks, no
libraries, no build step, no network requests at runtime.


## Known limitations

There is no undo/redo for circuit edits (the brief lists it as optional); deleting is immediate.
