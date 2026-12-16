import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { Board } from '../src/core/board.js';
import { solve, minimumPeak, randomWinRate, greedyWinRate, mulberry32 } from '../src/core/solver.js';
import { makeLevel, gate } from './helpers.js';

// One column, one gate on top: the tap order is forced (A B C A B C A B C).
// The holder peaks at 6 cars (AABBCC) before the 7th car clears a triple, so it needs 7 slots.
const COLUMN = ['A', 'B', 'C', 'A', 'B', 'C', 'A', 'B', 'C'];

test('movableCarIds matches findExitPath for every car', () => {
  const level = makeLevel(['##A##', '#BCB#', '#c.A#', 'C.#..', 'A###B'], {
    exits: [gate('top', 2), gate('bottom', 0), gate('bottom', 4)],
  });
  const board = new Board(level);
  const bySearch = level.cars.filter((car) => board.findExitPath(car.col, car.row) !== null).map((car) => car.id);
  assert.deepEqual(board.movableCarIds(), bySearch);
});

test('solve finds a solution that really wins the game', () => {
  const level = makeLevel(['##A##', '#BCB#', '#c.A#', 'C.#..', 'A###B'], {
    exits: [gate('top', 2), gate('bottom', 0), gate('bottom', 4)],
  });
  const { solvable, solution } = solve(level);
  assert.equal(solvable, true);
  assert.equal(solution.length, level.cars.length);

  const game = new Game(level);
  for (const move of solution) assert.equal(game.tap(move.col, move.row).type, 'moved');
  assert.equal(game.state, 'won');
});

test('forced order: holder too small is unsolvable', () => {
  const level = makeLevel(COLUMN);
  assert.equal(solve(level, { capacity: 6 }).solvable, false);
  assert.equal(solve(level, { capacity: 7 }).solvable, true);
  assert.equal(minimumPeak(level), 7);
});

test('a level where cars get stuck is unsolvable', () => {
  assert.equal(solve(makeLevel(['A###', '#AA#', '#BBB'])).solvable, false);
});

test('search budget: returns null instead of a wrong answer', () => {
  const level = makeLevel(COLUMN);
  assert.equal(solve(level, { capacity: 6, maxStates: 3 }).solvable, null);
});

test('win rates: forced order is all or nothing', () => {
  const fits = makeLevel(COLUMN, { holderSize: 7 });
  const tooSmall = makeLevel(COLUMN, { holderSize: 6 });
  assert.equal(randomWinRate(fits, 20, 1), 1);
  assert.equal(greedyWinRate(fits, 20, 1), 1);
  assert.equal(randomWinRate(tooSmall, 20, 1), 0);
});

test('win rates are reproducible with the same seed', () => {
  const level = makeLevel(['ABCABCABC', 'BCABCABCA'], { holderSize: 4 });
  const first = [randomWinRate(level, 200, 7), greedyWinRate(level, 200, 7)];
  const second = [randomWinRate(level, 200, 7), greedyWinRate(level, 200, 7)];
  assert.deepEqual(first, second);
  for (const rate of first) assert.ok(rate >= 0 && rate <= 1);
});

test('mulberry32: same seed, same sequence', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});
