# AI usage log

| Task | Tool | What the AI did | What I fixed |
|------|------|-----------------|--------------|
| Project skeleton | Claude Code | Created index.html, styles.css, src/config.js, src/main.js (full-window DPR-aware canvas), package.json scripts, tools/serve.mjs (node:http static server), check-levels stub, .gitignore, .gitkeep folders | |
| Sample level data | Claude Code | Created levels/index.json (palette + level list) and levels/level-01.json (5x5 grid, 3 colors x 3 cars, holder 7), started this log | |
| Exit rule | Claude Code | Wrote the "exit past any grid edge" rule into CLAUDE.md game rules | |
| Core logic | Claude Code | Wrote src/core level.js (validation, all errors in one message), board.js (BFS exit path to open sides, default all four), game.js (tap events, holder insert, clear 3, win/lose, hidden reveal); 8-color palette with symbols; level-01 with exits + a hidden car; 20 node:test tests | |
| Renderer + input | Claude Code | Wrote src/render/renderer.js (holder, road strip, lot with exit bands, cars with symbols, hidden "?", 0.25 s shake, layout that fits phone and desktop); main.js loads levels with fetch and maps Pointer Events to game.tap; sizes in config.js; error box for bad level data | |
| Exit gates | Claude Code | Changed the exit rule from "whole side" to gate cells ({ side, index }): level.js validation, board.js BFS stops at a gate, renderer draws gaps in a closed fence, level-01 redesigned with walls + 3 gates, tests updated (22), CLAUDE.md rule 2 rewritten | |
| Drive animation | Claude Code | Ring road around the lot; tapped car drives along its BFS path, out of the gate, along the ring and main road into its holder slot; renderer keeps its own holderView so matches shrink only after all 3 cars park, then the rest slide; speeds in config.js | |
| UI screens | Claude Code | Added src/ui/ui.js (menu, level select with locks, HUD, win/lose/error panels) and src/ui/progress.js (won levels in localStorage); main.js flow loads levels from index.json, shows bad level data as an error panel, rebuilds a new Game on restart, waits for animations before the result panel | |
| Solver + levels 1-5 | Claude Code | Wrote src/core/solver.js (DFS with failed-state memo keyed by parked cars, minimumPeak, seeded random/greedy win rates), Board.movableCarIds flood fill, tools/check-levels.mjs table + exit code, 8 solver tests; designed level shapes by hand and searched color layouts to hit greedy win 100/87/61/36/14% | |
| Git history | Claude Code | Split the uncommitted work into 6 commits by feature (each one passes npm test) and pushed to GitHub | |
| README | Claude Code | Wrote README.md: how to run/test/check, project structure, level difficulty table, AI use and an honest note about the batched first commits | |
| Juice + audio | Claude Code | Ease-out drive, pop + particle burst on match (renderer only, src/core untouched); src/audio/sfx.js with WebAudio-synthesized tap/blocked/match/win/lose sounds; mute button in HUD and menu (saved); vibration on match and lose; all values in config.js | |
| Code review | Claude Code | Strict review of the whole codebase: 13 findings (confirmed: dev server crash on bad URL, path traversal to a sibling folder, landscape cells 21-25px, level name hidden at 320px) | |
| Fix: iPhone audio | Claude Code | Audio unlock now also listens to pointerup/touchend/click/keydown (a finger's pointerdown is not a user activation), and resumes after iOS interruptions | |
| Fix: dev server crash | Claude Code | tools/serve.mjs answers 400 to a malformed URL instead of crashing (decodeURIComponent threw inside the async handler) | |
| Fix: dev server file exposure | Claude Code | tools/serve.mjs: containment check with path.relative (startsWith let a same-prefix sibling folder through), hidden files/folders like .git refused, listens on 127.0.0.1 unless HOST is set | |
| Fix: mobile touch behavior | Claude Code | styles.css: touch-action manipulation (no double-tap zoom, set on every UI element because it is not inherited), overscroll-behavior none, no text selection / long-press callout / tap highlight; error text stays selectable | |
