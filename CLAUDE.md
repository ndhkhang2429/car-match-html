# Car Match remake (HTML5) - rules for Claude Code

## Context
- Take-home test for the VNG Launchpad Apprentice "Builder" track. Deadline: 17:00 Fri 18/12/2026 (UTC+7).
- Task: rebuild the core loop of "Car Match - Traffic Puzzle" (Grand Games) with simple colored shapes.
  Correct rules, a win, a loss, a restart button, smooth controls, 5 levels of rising difficulty.
- Level data lives outside the code. Adding level 6 must not need any code change.
- Bonus: a tool that checks whether a level is solvable and finds the minimum steps.
- The owner knows Unity/C# well but is new to web. When you introduce a JS/browser concept,
  relate it to the Unity/C# equivalent in one sentence (e.g. requestAnimationFrame ~ Update()).
- Answer in Vietnamese. Code, names and comments in English.
- In the interview the owner must explain the code and may be asked to add a level or change a rule live.
  Keep the code small, readable and boring. Prefer clarity over cleverness.

## Game rules (source of truth; update this section when a rule changes)
1. The board is a grid parking lot. Cells: empty, wall, or a car of one color.
2. Tap a car. If it has a free route (through empty cells) out of the lot, it drives to the holder.
   If not, it does not move (shake + sound).
   "Out of the lot" = through an exit gate. Each level lists its gates in "exits" (at least one):
   a gate is one border cell, given as a side + index. A car can leave when a route of empty cells
   (4-directional) reaches a gate cell, or the car itself stands on one. A gate cell with another
   car on it blocks the cars behind it. The rest of the border is a closed fence.
3. The holder has N slots (default 7, set per level). A new car is placed right after the cars
   of the same color already in the holder; otherwise at the end.
4. Three cars of the same color in the holder are cleared.
5. WIN: lot and holder are both empty.
6. LOSE: the holder is full with no match, or no car can move. (Optional per level: time runs out.)
7. Hidden cars (lowercase letter in level data) show a "?" until they have a free route.
8. Every color count in a level must be a multiple of 3 (validated on load).
9. Hearts: at most 5. Starting a level takes 1 heart and a win gives it back, so a loss - or leaving
   a level (Restart, Menu, closing the tab) after the first move - costs 1 heart. Leaving before the
   first move is free. One heart comes back every 30 minutes, also while the game is closed.
   With 0 hearts no level can start; the out-of-hearts panel has a "Refill" button for testing.
10. Gold: a new player starts with 50. The first win of each level gives +20; replays give nothing.
    When a level is lost because the holder is full, the player is offered once per try:
    +3 holder slots for 30 gold, and the game continues. Then (or right away for a "no car can
    move" loss, or if the offer was declined) the player is offered: pay 20 gold to keep the heart.
11. Boosters, usable only while playing. A new player owns 2 of each (saved); with 0 left, a tap buys
    one use for gold (undo 20, shuffle 30, eject 40, magnet 50). Nothing is spent if it cannot act.
    - Undo: back to before the last car move, repeatable. Revealed hidden cars stay revealed.
      Other boosters end the undo history.
    - Shuffle: lot cars keep their places and swap colors; only an order the solver can still win
      from the current state is kept.
    - Eject: the first 2 holder cars go to a waiting row above the holder; tapping a waiting car
      sends it back into the holder. Win needs the waiting row empty too; "no car can move" is
      not a loss while cars wait.
    - Magnet: the color with the most cars in the holder; its missing cars come from the waiting
      row, then the lot (even blocked or hidden), then inside tunnels, and the triple clears.
12. Tunnels: a tunnel fills one cell and blocks like a wall (also once empty). It opens to one side
    ("dir") and holds a queue of cars; its number = cars still inside, their colors are not shown.
    Whenever the cell in front of it is empty, the next car comes out into that cell (also at the
    start of a level). Tunnel cars count for rule 8 and for the win (lot = lot + tunnels).
    Undo sends a car that came out back into its tunnel. Shuffle only recolors cars in the lot.

## Tech constraints
- Plain HTML + CSS + JavaScript ES modules + Canvas 2D. No frameworks, no bundler, no build step,
  no runtime npm dependencies. Must run as static files on GitHub Pages (relative paths only).
- Node.js is used only for tests (`node --test`) and dev tools in `tools/`.
- Target: latest Chrome/Edge/Safari, desktop and mobile (touch). Use Pointer Events. Handle devicePixelRatio.

## Architecture
```
index.html, styles.css
src/
  config.js      all tunable constants (sizes, speeds, colors fallback) - no magic numbers elsewhere
  core/          PURE game logic, no DOM, no timing. Must run in Node.
    level.js     parse + validate level JSON (clear error messages)
    board.js     grid + BFS path finding
    game.js      rules, holder, win/lose, returns events from tap()
    solver.js    solvability check, minimum peak holder, difficulty metrics
    hearts.js    hearts (lives): spend, refund, refill over time - pure functions taking `now`
  render/        canvas drawing + tweens (reads core state, never changes rules)
  ui/            DOM screens: menu, level select, HUD, win/lose panels
  audio/         WebAudio synthesized sound effects (no audio files needed)
  main.js        boot: load levels/index.json, wire everything
levels/
  index.json     palette + ordered list of level files
  level-01.json ... level-05.json
tools/
  check-levels.mjs     validate + solve every level, print a difficulty table
  generate-level.mjs   optional design helper
tests/                 node:test unit tests for src/core
```
- Dependency direction: `core` <- `render`/`ui`/`audio` <- `main`. `core` never imports from the others.
- `Game.tap()` updates the logical state instantly and returns an event object; the renderer animates it.
  Logic never waits for animations.
- Level format: see `levels/level-01.json`. Fields: `name`, `grid`, `exits`, optional `holderSize` (default 7),
  optional `tunnels`: `[{ "col": 2, "row": 3, "dir": "up", "cars": "EDEE" }]` (dir: up/right/down/left,
  cars in the order they come out, lowercase = comes out hidden); the tunnel cell is `@` in the grid.
  `exits`: `[{ "side": "top", "index": 2 }]`, index = column for top/bottom, row for left/right.
  Legend: `.` empty, `#` wall (also shapes the lot), `@` tunnel, `A-Z` car color key, `a-z` hidden car.
  Palette in `levels/index.json`: key -> { name, fill, symbol } (symbol helps color-blind players).

## Working rules
- For any task touching more than 2 files: show a short plan first and wait for my OK.
- After changing `src/core`: run `npm test`. After changing `levels/`: run `npm run check`.
- Do not commit or push. I review the diff and commit myself.
- Stay inside the current task. List follow-up ideas at the end instead of doing them.
- Never copy code, art, audio or text from the original game or other projects.
  Any third-party asset must be credited in README.md.
- No `console.log` left in committed code except in `tools/`.
- At the end of each task, reply with:
  1. files changed and why (1 line each),
  2. how the key logic works in 5-10 lines (I must explain it in the interview),
  3. how I can test it by hand,
  4. one row for docs/AI_LOG.md: | Task | Claude Code | What the AI did | (leave "What I fixed" for me) |

## Definition of done (a task is done only when)
- Works in the browser with no console errors, on desktop and on a phone-size viewport.
- `npm test` and `npm run check` pass.
- I can explain every changed function.
