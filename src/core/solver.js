// Level analysis: is it solvable, how big must the holder be, how often do simple players win.
// Pure: no DOM, no timing. Used by tools/check-levels.mjs and the tests.
import { CONFIG } from '../config.js';
import { Board } from './board.js';
import { Game } from './game.js';

const MATCH = CONFIG.MATCH_COUNT;

/**
 * Depth-first search for a winning order of taps.
 *
 * Key idea: the holder never needs to be stored. Triples clear at once, so the holder holds
 * (cars of each color that left) mod 3 - it depends only on WHICH cars have left.
 * So a state = the set of cars still parked, and a state that failed once fails every time:
 * it goes into the `failed` memo and is never searched again.
 * Tunnels do not break this: their cars come out in a fixed order, always into the same cell,
 * so the set of cars still parked also tells which tunnel car stands in front of each tunnel.
 *
 * @returns {{ solvable: boolean|null, solution: {carId, col, row}[]|null, states: number }}
 *   solvable = null when the search budget ran out before an answer.
 */
export function solve(level, { capacity = level.holderSize, maxStates = CONFIG.SOLVER_MAX_STATES } = {}) {
  return search({
    board: new Board(level),
    cars: level.cars,
    left: level.cars.map(() => true), // every car still has to be tapped
    waiting: new Set(), // no waiting row at the start of a level
    holderColors: [],
    tunnels: (level.tunnels ?? []).map((tunnel) => ({ front: tunnel.front, queue: tunnel.carIds })),
    capacity,
    maxStates,
  });
}

/**
 * The same search from a game in the middle of play (used by the shuffle booster):
 * cars still in the lot or in the waiting row are left to tap, and the holder already holds some.
 */
export function solveGame(game, { maxStates = CONFIG.SOLVER_MAX_STATES } = {}) {
  const board = new Board({ width: game.board.width, height: game.board.height, exits: game.board.exits, walls: [], cars: [] });
  board.cells = game.board.cells.map((row) => [...row]); // a copy: the search moves cars around
  return search({
    board,
    cars: game.cars,
    left: game.cars.map((car) => ['lot', 'waiting', 'tunnel'].includes(car.location)),
    waiting: new Set(game.waiting.map((car) => car.id)), // tappable at any time, not on the board
    holderColors: game.holder.map((car) => car.color),
    tunnels: game.tunnels.map((tunnel) => ({ front: tunnel.front, queue: tunnel.queue })), // cars still inside
    capacity: game.holderSize,
    maxStates,
  });
}

function search({ board, cars, left, waiting, holderColors, tunnels, capacity, maxStates }) {
  const colors = [...new Set(cars.map((car) => car.color))];
  const colorOf = cars.map((car) => colors.indexOf(car.color));
  const inHolder = colors.map((color) => holderColors.filter((c) => c === color).length); // < MATCH each
  const failed = new Set();
  const moves = []; // car ids in tap order (the current branch)
  let holderSize = holderColors.length;
  let states = 0;
  let outOfBudget = false;

  const completesTriple = (id) => (inHolder[colorOf[id]] === MATCH - 1 ? 1 : 0);

  // Tunnels: front cell -> tunnel index, and how many of each tunnel's queue are already out.
  const tunnelAt = new Map(tunnels.map((tunnel, t) => [board.key(tunnel.front), t]));
  const spawned = tunnels.map(() => 0);
  // When the front cell of a tunnel is empty, its next car comes out. Returns the tunnel index or -1.
  const spawnAt = (cell) => {
    const t = tunnelAt.get(board.key(cell));
    if (t === undefined || spawned[t] >= tunnels[t].queue.length || !board.isEmpty(cell.col, cell.row)) return -1;
    const id = tunnels[t].queue[spawned[t]++];
    board.placeCar(cell.col, cell.row, id);
    return t;
  };
  const unspawn = (t) => {
    const { front } = tunnels[t];
    board.removeCar(front.col, front.row);
    spawned[t]--;
  };
  for (const tunnel of tunnels) spawnAt(tunnel.front); // like the Game does at the start

  function step(carsLeft) {
    if (carsLeft === 0) return true;
    const key = left.map((isLeft) => (isLeft ? '1' : '0')).join('');
    if (failed.has(key)) return false;
    if (++states > maxStates) {
      outOfBudget = true;
      return false;
    }

    // Cars that can leave the lot, plus every car still in the waiting row.
    // Try moves that finish a triple first: they free holder space, so wins are found sooner.
    const candidates = [...board.movableCarIds(), ...[...waiting].filter((id) => left[id])]
      .sort((a, b) => completesTriple(b) - completesTriple(a));
    for (const id of candidates) {
      const color = colorOf[id];
      const before = { count: inHolder[color], size: holderSize };
      const after = (before.count + 1) % MATCH;
      const newSize = holderSize - before.count + after;
      if (newSize >= capacity) continue; // holder full with no match: this move loses

      const car = cars[id];
      const onBoard = !waiting.has(id);
      let spawnedFrom = -1;
      if (onBoard) {
        board.removeCar(car.col, car.row);
        spawnedFrom = spawnAt(car); // a tunnel car may come out into the freed cell
      }
      left[id] = false;
      inHolder[color] = after;
      holderSize = newSize;
      moves.push(id);

      if (step(carsLeft - 1)) return true;

      // Undo the move, like popping a stack frame.
      moves.pop();
      holderSize = before.size;
      inHolder[color] = before.count;
      left[id] = true;
      if (spawnedFrom !== -1) unspawn(spawnedFrom);
      if (onBoard) board.placeCar(car.col, car.row, id);
      if (outOfBudget) return false;
    }

    failed.add(key);
    return false;
  }

  const found = step(left.filter(Boolean).length);
  return {
    solvable: outOfBudget ? null : found,
    solution: found ? moves.map((id) => ({ carId: id, col: cars[id].col, row: cars[id].row })) : null,
    states,
  };
}

/**
 * Smallest holder size that still allows a win (a measure of how much planning a level needs).
 * null if the search budget ran out, or no size up to "one slot per car" works.
 */
export function minimumPeak(level, options = {}) {
  for (let capacity = MATCH; capacity <= level.cars.length + 1; capacity++) {
    const { solvable } = solve(level, { ...options, capacity });
    if (solvable === null) return null;
    if (solvable) return capacity;
  }
  return null;
}

// A player who taps any car that can move, at random.
export function randomWinRate(level, runs, seed) {
  return winRate(level, runs, seed, (game, ids, random) => pick(ids, random));
}

// A player who finishes a triple whenever possible, otherwise taps a random car.
export function greedyWinRate(level, runs, seed) {
  return winRate(level, runs, seed, (game, ids, random) => {
    const finishing = ids.filter((id) => holderCount(game, game.cars[id].color) === MATCH - 1);
    return pick(finishing.length > 0 ? finishing : ids, random);
  });
}

// Plays `runs` real games with the given policy; returns the fraction won (0..1).
function winRate(level, runs, seed, choose) {
  const random = mulberry32(seed);
  let wins = 0;
  for (let run = 0; run < runs; run++) {
    const game = new Game(level);
    while (game.state === 'playing') {
      const ids = game.board.movableCarIds();
      if (ids.length === 0) break;
      const car = game.cars[choose(game, ids, random)];
      game.tap(car.col, car.row);
    }
    if (game.state === 'won') wins++;
  }
  return wins / runs;
}

function holderCount(game, color) {
  return game.holder.filter((car) => car.color === color).length;
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

/**
 * Small seeded random number generator (mulberry32): same seed -> same numbers on every run,
 * like new System.Random(seed) in C#. Math.random() cannot be seeded.
 */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
