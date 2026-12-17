// Parse + validate level JSON into a normalized level object.
// Pure: no DOM, no fetch. Collects every problem and throws one readable error.
import { CONFIG } from '../config.js';

export const SIDES = ['top', 'right', 'bottom', 'left'];
// Direction a tunnel opens to -> the step from the tunnel cell to the cell in front of it.
export const TUNNEL_DIRS = {
  up: { dc: 0, dr: -1 },
  right: { dc: 1, dr: 0 },
  down: { dc: 0, dr: 1 },
  left: { dc: -1, dr: 0 },
};

const EMPTY = '.';
const WALL = '#';
const TUNNEL = '@';

/**
 * @param {object} json     raw level data (one levels/level-XX.json file)
 * @param {object} palette  color key -> { name, fill, symbol } (from levels/index.json)
 * @returns {{ name, holderSize, exits, width, height, walls, tunnels, cars }}
 *   exits:   [{ side, index, col, row }]  (col,row = the gate cell on the border)
 *   walls:   [{ col, row }]
 *   tunnels: [{ col, row, dir, front: { col, row }, carIds }]  carIds in the order they come out
 *   cars:    [{ id, color, col, row, hidden, tunnel }]  (id = index in this array)
 *            A tunnel car has col,row = the cell in front of its tunnel (where it comes out)
 *            and tunnel = the tunnel's index; a car parked in the lot has tunnel = null.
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

  const { width, height, walls, tunnelCells, cars } = parseGrid(json.grid, palette, problems);
  const exits = parseExits(json.exits, json.grid, width, height, problems);
  const tunnels = parseTunnels(json.tunnels, json.grid, tunnelCells, palette, cars, problems);
  if (cars.length === 0) problems.push('the level has no cars.');
  checkColorCounts(cars, problems);

  if (problems.length > 0) {
    throw new Error(`Invalid level "${name ?? '?'}":\n- ${problems.join('\n- ')}`);
  }
  return { name, holderSize, exits, width, height, walls, tunnels, cars };
}

/**
 * Tunnels: an "@" cell in the grid plus one entry in "tunnels" that says where it opens and
 * which cars wait inside, in the order they come out:
 *   [{ "col": 2, "row": 1, "dir": "down", "cars": "ABb" }]   (lowercase = comes out hidden)
 * The tunnel cars are appended to `cars`.
 */
function parseTunnels(rawTunnels, grid, tunnelCells, palette, cars, problems) {
  const list = rawTunnels ?? [];
  if (!Array.isArray(list)) {
    problems.push('"tunnels" must be an array like [{ "col": 0, "row": 0, "dir": "down", "cars": "AB" }].');
    return [];
  }

  const tunnels = [];
  const listed = new Set();
  list.forEach((raw, i) => {
    const label = `tunnel ${i}`;
    if (!raw || typeof raw !== 'object') {
      problems.push(`${label} must be an object like { "col": 0, "row": 0, "dir": "down", "cars": "AB" }.`);
      return;
    }
    const { col, row, dir } = raw;
    if (grid?.[row]?.[col] !== TUNNEL) {
      problems.push(`${label}: grid row ${row} col ${col} must be "${TUNNEL}".`);
      return;
    }
    if (listed.has(`${col},${row}`)) {
      problems.push(`${label}: the tunnel at row ${row} col ${col} is listed twice.`);
      return;
    }
    listed.add(`${col},${row}`);

    const step = TUNNEL_DIRS[dir];
    if (!step) {
      problems.push(`${label}: unknown dir "${dir}" (use ${Object.keys(TUNNEL_DIRS).join(', ')}).`);
      return;
    }
    const front = { col: col + step.dc, row: row + step.dr };
    const frontCell = grid[front.row]?.[front.col];
    if (frontCell === undefined) problems.push(`${label} opens to outside the grid.`);
    else if (frontCell === WALL || frontCell === TUNNEL) problems.push(`${label} opens onto a wall or tunnel.`);

    if (typeof raw.cars !== 'string' || raw.cars.length === 0) {
      problems.push(`${label}: "cars" must be a non-empty string of color keys, like "ABa".`);
      return;
    }
    const carIds = [];
    for (const ch of raw.cars) {
      const color = ch.toUpperCase();
      if (!/^[A-Z]$/.test(color) || !palette?.[color]) {
        problems.push(`${label}: color "${ch}" is not in the palette.`);
        continue;
      }
      const id = cars.length;
      cars.push({ id, color, col: front.col, row: front.row, hidden: ch !== color, tunnel: tunnels.length });
      carIds.push(id);
    }
    tunnels.push({ col, row, dir, front, carIds });
  });

  for (const cell of tunnelCells) {
    if (!listed.has(`${cell.col},${cell.row}`)) {
      problems.push(`grid row ${cell.row} col ${cell.col} is a tunnel "${TUNNEL}" but is not listed in "tunnels".`);
    }
  }
  return tunnels;
}

// Rule 8: every color count (lot cars and tunnel cars together) is a multiple of MATCH_COUNT.
function checkColorCounts(cars, problems) {
  const counts = {};
  for (const car of cars) counts[car.color] = (counts[car.color] || 0) + 1;
  for (const [color, count] of Object.entries(counts)) {
    if (count % CONFIG.MATCH_COUNT !== 0) {
      problems.push(`color "${color}" has ${count} cars, must be a multiple of ${CONFIG.MATCH_COUNT}.`);
    }
  }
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
    const gateChar = grid[cell.row]?.[cell.col];
    if (gateChar === WALL || gateChar === TUNNEL) problems.push(`${label} is on a wall or tunnel.`);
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
  const result = { width: 0, height: 0, walls: [], tunnelCells: [], cars: [] };

  if (!Array.isArray(grid) || grid.length === 0 || !grid.every((line) => typeof line === 'string')) {
    problems.push('"grid" must be a non-empty array of strings (one string per row).');
    return result;
  }

  result.height = grid.length;
  result.width = grid[0].length;
  if (result.width === 0) problems.push('"grid" rows must not be empty.');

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
      if (ch === TUNNEL) {
        result.tunnelCells.push({ col, row });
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
      result.cars.push({ id: result.cars.length, color, col, row, hidden: ch !== color, tunnel: null });
    });
  });

  return result;
}
