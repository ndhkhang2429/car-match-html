import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/core/board.js';
import { makeLevel, gate } from './helpers.js';

test('blocked car: surrounded on all sides has no path', () => {
  const board = new Board(makeLevel(['AAA', 'BBB', 'CCC'], { exits: [gate('top', 1)] }));
  assert.equal(board.findExitPath(1, 1), null);
});

test('car standing on a gate leaves in one step', () => {
  const board = new Board(makeLevel(['AAA', 'BBB', 'CCC'], { exits: [gate('top', 1)] }));
  assert.deepEqual(board.findExitPath(1, 0), [
    { col: 1, row: 0 },
    { col: 1, row: -1 },
  ]);
});

test('car on the edge but not on a gate cannot leave', () => {
  // (0,1) is on the left edge, but the only gate is top 1.
  const board = new Board(makeLevel(['A.A', 'BBB', 'A..'], { exits: [gate('top', 1)] }));
  assert.equal(board.findExitPath(0, 1), null);
  // (0,0) reaches the gate through the empty cell (1,0).
  assert.deepEqual(board.findExitPath(0, 0), [
    { col: 0, row: 0 },
    { col: 1, row: 0 },
    { col: 1, row: -1 },
  ]);
});

test('gate blocked by another car, open once that car leaves', () => {
  const board = new Board(makeLevel(['#A#', 'A.A', 'BBB'], { exits: [gate('top', 1)] }));
  assert.equal(board.findExitPath(1, 2), null);
  board.removeCar(1, 0);
  assert.deepEqual(board.findExitPath(1, 2), [
    { col: 1, row: 2 },
    { col: 1, row: 1 },
    { col: 1, row: 0 },
    { col: 1, row: -1 },
  ]);
});

test('path goes around a wall to the gate', () => {
  const board = new Board(makeLevel(['.##', '..A', 'AA#'], { exits: [gate('top', 0)] }));
  assert.deepEqual(board.findExitPath(2, 1), [
    { col: 2, row: 1 },
    { col: 1, row: 1 },
    { col: 0, row: 1 },
    { col: 0, row: 0 },
    { col: 0, row: -1 },
  ]);
});

test('side gates drive out sideways', () => {
  const board = new Board(makeLevel(['A.B', 'ABB', 'A..'], { exits: [gate('left', 0), gate('right', 2)] }));
  assert.deepEqual(board.findExitPath(0, 0), [
    { col: 0, row: 0 },
    { col: -1, row: 0 },
  ]);
  assert.deepEqual(board.findExitPath(1, 1), [
    { col: 1, row: 1 },
    { col: 1, row: 2 },
    { col: 2, row: 2 },
    { col: 3, row: 2 },
  ]);
});
