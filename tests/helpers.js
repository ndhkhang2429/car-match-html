// Shared test helpers (not a test file itself).
import { parseLevel } from '../src/core/level.js';
import { Game } from '../src/core/game.js';

export const TEST_PALETTE = {
  A: { name: 'red', fill: '#f00', symbol: '●' },
  B: { name: 'blue', fill: '#00f', symbol: '■' },
  C: { name: 'green', fill: '#0f0', symbol: '▲' },
};

// makeLevel(['AB.', ...], { exits: [{ side: 'top', index: 1 }] }) -> normalized level.
// Without "exits": a gate on every non-wall cell of the top row (keeps short tests short).
export function makeLevel(grid, extra = {}) {
  const exits = extra.exits ?? topRowGates(grid);
  return parseLevel({ name: 'test', grid, ...extra, exits }, TEST_PALETTE);
}

function topRowGates(grid) {
  return [...grid[0]].flatMap((ch, index) => (ch === '#' || ch === '@' ? [] : [{ side: 'top', index }]));
}

export const gate = (side, index) => ({ side, index });

export function makeGame(grid, extra = {}) {
  return new Game(makeLevel(grid, extra));
}

// Colors in the holder as one string, e.g. 'AAB'.
export function holderColors(game) {
  return game.holder.map((car) => car.color).join('');
}
