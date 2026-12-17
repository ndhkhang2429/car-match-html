import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, solveGame, mulberry32 } from '../src/core/solver.js';
import { makeGame, makeLevel, holderColors } from './helpers.js';

const colorsOf = (cars) => cars.map((car) => car.color).join('');

// ---------- Undo ----------

test('undo: puts the last car back in the lot and says how it got out', () => {
  const game = makeGame(['ABABAB']);
  game.tap(0, 0);
  // The renderer drives the car back along this path, from this holder slot.
  assert.deepEqual(game.undo(), { carId: 0, path: [{ col: 0, row: 0 }, { col: 0, row: -1 }], slot: 0 });
  assert.equal(game.holder.length, 0);
  assert.equal(game.board.carAt(0, 0), 0);
  assert.equal(game.cars[0].location, 'lot');
  assert.equal(game.canUndo(), false);
});

test('undo: brings a cleared triple back, several undos in a row', () => {
  const game = makeGame(['ABABAB']);
  game.tap(0, 0);
  game.tap(2, 0);
  game.tap(4, 0); // AAA clears
  assert.equal(game.holder.length, 0);
  assert.equal(game.undo().carId, 4);
  assert.equal(holderColors(game), 'AA');
  assert.equal(game.cars[4].location, 'lot');
  assert.equal(game.undo().carId, 2);
  assert.equal(holderColors(game), 'A');
});

test('undo: a revealed hidden car stays revealed', () => {
  const game = makeGame(['AAB', 'aBB']);
  game.tap(0, 0);
  assert.equal(game.cars[3].hidden, false);
  game.undo();
  assert.equal(game.cars[3].hidden, false);
  assert.equal(game.board.carAt(0, 0), 0);
});

test('undo: not after the game is over', () => {
  const game = makeGame(['AAA']);
  for (const col of [0, 1, 2]) game.tap(col, 0);
  assert.equal(game.state, 'won');
  assert.equal(game.undo(), null);
});

test('undo: a car taken from the waiting row goes back to its place there', () => {
  const game = makeGame(['ABCABCABC']);
  game.tap(0, 0);
  game.tap(1, 0);
  game.eject(); // waiting: A B
  game.tapWaiting(1); // B into the holder
  assert.deepEqual(game.undo(), { carId: 1, fromWaiting: 1, slot: 0 });
  assert.equal(colorsOf(game.waiting), 'AB');
  assert.equal(game.holder.length, 0);
});

// ---------- Eject and the waiting row ----------

test('eject: the first cars of the holder go to the waiting row; tapping one brings it back', () => {
  const game = makeGame(['ABCABCABC']);
  game.tap(0, 0);
  game.tap(1, 0);
  assert.deepEqual(game.eject(), { carIds: [0, 1] });
  assert.equal(game.holder.length, 0);
  assert.equal(colorsOf(game.waiting), 'AB');
  assert.equal(game.canUndo(), false, 'a booster ends the undo history');

  const event = game.tapWaiting(1);
  assert.equal(event.type, 'moved');
  assert.equal(event.fromWaiting, 1);
  assert.equal(holderColors(game), 'B');
  assert.equal(colorsOf(game.waiting), 'A');
});

test('eject: not with an empty holder', () => {
  assert.equal(makeGame(['ABCABCABC']).eject(), null);
});

test('waiting row: no win and no "stuck" loss while cars wait', () => {
  const game = makeGame(['AAA']);
  game.tap(0, 0);
  game.eject(); // A waits
  game.tap(1, 0);
  game.tap(2, 0); // lot empty, holder AA, one A waiting
  assert.equal(game.state, 'playing');
  const last = game.tapWaiting(0);
  assert.deepEqual(last.matched, { color: 'A', carIds: [1, 2, 0] });
  assert.equal(last.state, 'won');
});

// ---------- Magnet ----------

test('magnet: pulls the missing cars of the color, even a blocked one, and clears the triple', () => {
  const game = makeGame(['AB', 'AB', 'AB']); // two queues; (0,2) is behind (0,1)
  game.tap(0, 0);
  assert.equal(game.board.findExitPath(0, 2), null, 'the last A is blocked');
  const result = game.magnet();
  assert.equal(result.color, 'A');
  assert.deepEqual(result.pulled.map((p) => p.from), [{ col: 0, row: 1 }, { col: 0, row: 2 }]);
  assert.deepEqual(result.matched, { color: 'A', carIds: [0, 2, 4] });
  assert.equal(game.holder.length, 0);
  assert.equal(game.board.carAt(0, 2), null);
  assert.equal(result.state, 'playing');
});

test('magnet: picks the color with the most cars in the holder', () => {
  const game = makeGame(['ABBABCCAC']);
  for (const col of [0, 1, 2]) game.tap(col, 0); // holder A B B
  const result = game.magnet();
  assert.equal(result.color, 'B');
  assert.equal(holderColors(game), 'A');
});

test('magnet: takes cars from the waiting row first', () => {
  const game = makeGame(['ABCABCABC']);
  game.tap(0, 0); // A
  game.eject(); // A waits
  game.tap(3, 0); // A in the holder
  const result = game.magnet();
  assert.deepEqual(result.pulled[0], { carId: 0, from: { waitingIndex: 0 } });
  assert.equal(game.waiting.length, 0);
  assert.equal(game.holder.length, 0);
});

test('magnet: not with an empty holder', () => {
  assert.equal(makeGame(['ABCABCABC']).magnet(), null);
});

// ---------- Shuffle ----------

test('shuffle: same places, same colors overall, only a winnable order is kept', () => {
  const game = makeGame(['ABCABCABC', 'CABCABCAB']);
  game.tap(0, 0);
  const placesBefore = game.lotCars().map((car) => `${car.col},${car.row}`);
  const countBefore = colorsOf(game.lotCars()).split('').sort().join('');
  let asked = 0;
  const ok = game.shuffle(mulberry32(1), (g) => {
    asked++;
    return solveGame(g).solvable === true;
  });
  assert.equal(ok, true);
  assert.ok(asked >= 1);
  assert.deepEqual(game.lotCars().map((car) => `${car.col},${car.row}`), placesBefore);
  assert.equal(colorsOf(game.lotCars()).split('').sort().join(''), countBefore);
  assert.equal(solveGame(game).solvable, true);
});

test('shuffle: when no order can be won, nothing changes', () => {
  const game = makeGame(['ABCABCABC']);
  const before = colorsOf(game.lotCars());
  assert.equal(game.shuffle(mulberry32(1), () => false, 5), false);
  assert.equal(colorsOf(game.lotCars()), before);
});

test('shuffle: needs at least two colors in the lot', () => {
  assert.equal(makeGame(['AAA']).canShuffle(), false);
});

// ---------- Solver from a game in progress ----------

test('solveGame: takes the cars already in the holder into account', () => {
  const level = makeLevel(['ABCABCABC'], { holderSize: 3 });
  assert.equal(solve(level).solvable, true); // A A A first, and so on
  const game = makeGame(['ABCABCABC'], { holderSize: 3 });
  game.tap(0, 0);
  game.tap(1, 0); // holder A B: any next car makes 3 different cars or a non-clearing third
  assert.equal(solveGame(game).solvable, false);
});

test('solveGame: cars in the waiting row can be used', () => {
  const game = makeGame(['AAA']);
  game.tap(0, 0);
  game.eject();
  const result = solveGame(game);
  assert.equal(result.solvable, true);
  assert.equal(result.solution.length, 3); // two from the lot + the waiting one
});
