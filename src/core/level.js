// Parse + validate level JSON into a normalized level object.
// Pure: no DOM, no fetch. Collects every problem and throws one readable error.
import { CONFIG } from '../config.js';

export const SIDES = ['top', 'right', 'bottom', 'left'];

const EMPTY = '.';
const WALL = '#';

/**
 * @param {object} json     raw level data (one levels/level-XX.json file)
 * @param {object} palette  color key -> { name, fill, symbol } (from levels/index.json)
 * @returns {{ name, holderSize, exits, width, height, walls, cars }}
 *   exits: [{ side, index, col, row }]  (col,row = the gate cell on the border)
 *   walls: [{ col, row }]
 *   cars:  [{ id, color, col, row, hidden }]  (id = index in this array)
 */
export function parseLevel(json, palette) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('Invalid level: expected a JSON object.');
  }

  const problems = [];

  const name = typeof json.name === 'string' && json.name.trim() !== '' ? json.name : null;
  if (name === null) problems.push('"name" must be a non-empty string.');

  const holderSize = json.holderSize ?? CONFIG.DEFAULT_HOLDER_SIZE;
  if (!Number.isInteger(holderSize) || holderSize < CONFIG.MATCH_COUNT) {
    problems.push(`"holderSize" must be an integer >= ${CONFIG.MATCH_COUNT}.`);
  }

  const { width, height, walls, cars } = parseGrid(json.grid, palette, problems);
  const exits = parseExits(json.exits, json.grid, width, height, problems);

  if (problems.length > 0) {
    throw new Error(`Invalid level "${name ?? '?'}":\n- ${problems.join('\n- ')}`);
  }
  return { name, holderSize, exits, width, height, walls, cars };
}

/**
 * Exit gates: cells on the lot border where cars drive out.
 * JSON: [{ "side": "top", "index": 2 }]  index = column for top/bottom, row for left/right.
 * Returns [{ side, index, col, row }] with the gate cell filled in.
 */
function parseExits(rawExits, grid, width, height, problems) {
  if (!Array.isArray(rawExits) || rawExits.length === 0) {
    problems.push('"exits" must be a non-empty array like [{ "side": "top", "index": 0 }].');
    return [];
  }

  const exits = [];
  const seen = new Set();
  rawExits.forEach((exit, i) => {
    if (!exit || typeof exit !== 'object') {
      problems.push(`exit ${i} must be an object like { "side": "top", "index": 0 }.`);
      return;
    }
    const { side, index } = exit;
    if (!SIDES.includes(side)) {
      problems.push(`exit ${i}: unknown side "${side}" (use ${SIDES.join(', ')}).`);
      return;
    }
    if (width === 0 || height === 0) return; // grid is broken, already reported
    const max = side === 'top' || side === 'bottom' ? width - 1 : height - 1;
    if (!Number.isInteger(index) || index < 0 || index > max) {
      problems.push(`exit ${i}: "index" must be an integer from 0 to ${max}.`);
      return;
    }

    const cell = gateCell(side, index, width, height);
    const label = `exit ${i} (${side} ${index})`;
    if (grid[cell.row]?.[cell.col] === WALL) problems.push(`${label} is on a wall.`);
    if (seen.has(`${side} ${index}`)) problems.push(`${label} is listed twice.`);
    seen.add(`${side} ${index}`);
    exits.push({ side, index, col: cell.col, row: cell.row });
  });
  return exits;
}

// The border cell that a gate opens from.
function gateCell(side, index, width, height) {
  if (side === 'top') return { col: index, row: 0 };
  if (side === 'bottom') return { col: index, row: height - 1 };
  if (side === 'left') return { col: 0, row: index };
  return { col: width - 1, row: index }; // right
}

// Reads the grid strings. Pushes problems into the given array instead of throwing.
function parseGrid(grid, palette, problems) {
  const result = { width: 0, height: 0, walls: [], cars: [] };

  if (!Array.isArray(grid) || grid.length === 0 || !grid.every((line) => typeof line === 'string')) {
    problems.push('"grid" must be a non-empty array of strings (one string per row).');
    return result;
  }

  result.height = grid.length;
  result.width = grid[0].length;
  if (result.width === 0) problems.push('"grid" rows must not be empty.');

  const counts = {}; // color key -> number of cars
  grid.forEach((line, row) => {
    if (line.length !== result.width) {
      problems.push(`grid row ${row} has ${line.length} cells, expected ${result.width}.`);
    }
    [...line].forEach((ch, col) => {
      if (ch === EMPTY) return;
      if (ch === WALL) {
        result.walls.push({ col, row });
        return;
      }
      const color = ch.toUpperCase();
      if (!/^[A-Z]$/.test(color)) {
        problems.push(`grid row ${row} col ${col}: unknown character "${ch}".`);
        return;
      }
      if (!palette || !palette[color]) {
        problems.push(`grid row ${row} col ${col}: color "${color}" is not in the palette.`);
        return;
      }
      result.cars.push({ id: result.cars.length, color, col, row, hidden: ch !== color });
      counts[color] = (counts[color] || 0) + 1;
    });
  });

  if (result.cars.length === 0) problems.push('"grid" has no cars.');
  for (const [color, count] of Object.entries(counts)) {
    if (count % CONFIG.MATCH_COUNT !== 0) {
      problems.push(`color "${color}" has ${count} cars, must be a multiple of ${CONFIG.MATCH_COUNT}.`);
    }
  }
  return result;
}
