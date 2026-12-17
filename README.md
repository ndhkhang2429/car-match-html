# car-match-html

**Play it: https://ndhkhang2429.github.io/car-match-html/** (portrait, phone or desktop)

A remake of the core loop of "Car Match - Traffic Puzzle", built with simple colored shapes
for the VNG Launchpad Apprentice "Builder" take-home test.

Tap a car. If it has a free route to an exit gate, it drives out of the lot into the holder.
Three cars of one color in the holder clear. Empty the lot and the holder to win; you lose
when the holder fills up with no match, or when no car can move.

Hearts: you have up to 5. Losing a level (or leaving it after the first move) costs one heart;
winning costs nothing. One heart comes back every 30 minutes. **Reviewers:** if you run out,
the "Out of hearts" panel has a *Refill hearts (for testing)* button, so you are never locked out.

Gold: you start with 50, and the first win of each level gives 20 more. When you lose because the
row is full, you can pay 30 gold once per try for 3 extra slots and keep playing; after a loss you
can also pay 20 gold so it does not cost a heart.

Boosters (buttons at the bottom; 2 free of each, then bought with gold): **undo** the last move,
**shuffle** the colors of the parked cars (only into an order that can still be won), **push out**
2 cars from the row to a waiting row (tap them to bring them back), **magnet** a triple of the
color you hold most of.

Plain HTML, CSS and JavaScript (ES modules + Canvas 2D). No frameworks, no build step,
no runtime dependencies.

## Run

Requires Node.js (only for the dev server, tests and tools).

```
npm start        # http://localhost:8080/
npm test         # unit tests for the game logic (node:test)
npm run check    # validate + solve every level, print a difficulty table
npm run check -- --solution   # also print one winning tap order per level
```

The game is static files with relative paths, so it also runs on GitHub Pages.

## Project structure

```
src/core/     pure game logic, no DOM (runs in Node): level parsing, board BFS, rules, solver
src/render/   canvas drawing and animations (reads the game state, never changes rules)
src/ui/       DOM screens: menu, level select, HUD, win/lose panels; progress in localStorage
src/main.js   boot: loads levels/index.json and wires everything
levels/       level data (JSON) - add a level by adding a file and listing it in index.json
tools/        dev server and level checker
tests/        unit tests for src/core
```

Level format: see `levels/level-01.json` and the "Architecture" section of `CLAUDE.md`.

## Levels

Difficulty is measured by `npm run check` (1000 simulated games per player type, fixed seed):

| # | Name         | Cars | Colors | Hidden | Tunnel cars | Min holder | Random win | Greedy win |
|---|--------------|------|--------|--------|-------------|------------|------------|------------|
| 1 | First Drive  | 9    | 3      | 0      | 0           | 6          | 100%       | 100%       |
| 2 | The Tunnel   | 15   | 5      | 0      | 4           | 4          | 22%        | 81%        |
| 3 | Two Ways Out | 15   | 5      | 1      | 0           | 5          | 8%         | 61%        |
| 4 | Busy Lot     | 24   | 7      | 3      | 3           | 4          | 1%         | 35%        |
| 5 | Gridlock     | 27   | 8      | 6      | 3           | 5          | 0%         | 11%        |

Each level adds one idea: level 1 teaches the tap, level 2 adds a tunnel, level 3 hidden cars ("?"),
levels 4 and 5 mix both (in level 5 a tunnel even holds a hidden car).

"Greedy" completes a triple whenever it can, otherwise taps a random movable car.
"Min holder" is the smallest holder size that still allows a win with perfect play.

Why "min holder" and not "minimum steps": every tap moves exactly one car out of the lot, so every
win takes exactly as many taps as there are cars - the step count says nothing about difficulty.
What makes a level hard is how full the holder must get, so the solver searches for the smallest
holder that still wins (and `npm run check -- --solution` prints one winning tap order).

## Development history and AI use

This project was built with Claude Code. `docs/AI_LOG.md` sums up each stage of the work in one
line: what the AI did and what I fixed. `CLAUDE.md` holds the rules the AI worked under.

The first part of the work (project skeleton through levels 1-5) was committed in one batch
on 16/12/2026, split into six commits by feature, because I forgot to commit after each task.
From then on there is one commit per task. The git history of `docs/AI_LOG.md` keeps the
earlier task-by-task version of the log.

## Credits

No third-party code, art, audio or text. All shapes are drawn on a canvas and all levels
were designed for this project.
