// Level analysis: is it solvable, how big must the holder be, how often do simple players win.
// Pure: no DOM, no timing. Used by tools/check-levels.mjs and the tests.
import { CONFIG } from '../config.js';
import { Board } from './board.js';
import { Game } from './game.js';

const MATCH = CONFIG.MATCH_COUNT;
const DEFAULT_MAX_STATES = 2_000_000; // search budget, so a huge level cannot hang the tool

/**
 * Depth-first search for a winning order of taps.
 *
 * Key idea: the holder never needs to be stored. Triples clear at once, so the holder holds
 * (cars of each color that left) mod 3 - it depends only on WHICH cars have left.
 * So a state = the set of cars still parked, and a state that failed once fails every time:
 * it goes into the `failed` memo and is never searched again.
 *
 * @returns {{ solvable: boolean|null, solution: {carId, col, row}[]|null, states: number }}
 *   solvable = null when the search budget ran out before an answer.
 */
export function solve(level, { capacity = level.holderSize, maxStates = DEFAULT_MAX_STATES } = {}) {
  const cars = level.cars;
  const board = new Board(level);
  const colors = [...new Set(cars.map((car) => car.color))];
  const colorOf = cars.map((car) => colors.indexOf(car.color));
  const inHolder = colors.map(() => 0); // cars of each color in the holder (always < MATCH)
  const parked = cars.map(() => true);
  const failed = new Set();
  const moves = []; // car ids in tap order (the current branch)
  let holderSize = 0;
  let states = 0;
  let outOfBudget = false;

  const completesTriple = (id) => (inHolder[colorOf[id]] === MATCH - 1 ? 1 : 0);

  function search(carsLeft) {
    if (carsLeft === 0) return true;
    const key = parked.map((isParked) => (isParked ? '1' : '0')).join('');
    if (failed.has(key)) return false;
    if (++states > maxStates) {
      outOfBudget = true;
      return false;
    }

    // Try moves that finish a triple first: they free holder space, so wins are found sooner.
    const candidates = board.movableCarIds().sort((a, b) => completesTriple(b) - completesTriple(a));
    for (const id of candidates) {
      const color = colorOf[id];
      const before = { count: inHolder[color], size: holderSize };
      const after = (before.count + 1) % MATCH;
      const newSize = holderSize - before.count + after;
      if (newSize >= capacity) continue; // holder full with no match: this move loses

      const car = cars[id];
      board.removeCar(car.col, car.row);
      parked[id] = false;
      inHolder[color] = after;
      holderSize = newSize;
      moves.push(id);

      if (search(carsLeft - 1)) return true;

      // Undo the move, like popping a stack frame.
      moves.pop();
      holderSize = before.size;
      inHolder[color] = before.count;
      parked[id] = true;
      board.placeCar(car.col, car.row, id);
      if (outOfBudget) return false;
    }

    failed.add(key);
    return false;
  }

  const found = search(cars.length);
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
