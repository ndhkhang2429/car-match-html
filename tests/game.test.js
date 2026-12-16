import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/core/game.js';
import { makeGame, makeLevel, holderColors, gate } from './helpers.js';

test('tapping a blocked car: nothing changes', () => {
  const game = makeGame(['AAA', 'BBB', 'CCC'], { exits: [gate('top', 1)] });
  const event = game.tap(1, 1);
  assert.equal(event.type, 'blocked');
  assert.equal(event.carId, 4);
  assert.equal(event.path, null);
  assert.equal(game.holder.length, 0);
  assert.equal(game.board.carAt(1, 1), 4);
});

test('tapping an empty cell or a wall', () => {
  const game = makeGame(['A#.', 'AA.']);
  assert.equal(game.tap(2, 0).type, 'empty');
  assert.equal(game.tap(1, 0).type, 'empty');
  assert.equal(game.tap(9, 9).type, 'empty');
});

test('moved car: path, slot and board update', () => {
  const game = makeGame(['ABABAB']);
  const event = game.tap(0, 0);
  assert.equal(event.type, 'moved');
  assert.equal(event.carId, 0);
  assert.equal(event.slot, 0);
  assert.equal(event.path.length, 2);
  assert.equal(game.board.carAt(0, 0), null);
  assert.equal(event.state, 'playing');
});

test('same color is inserted right after its group', () => {
  const game = makeGame(['ABABAB']);
  game.tap(0, 0); // A
  game.tap(1, 0); // B
  const event = game.tap(2, 0); // A goes next to the first A, before B
  assert.equal(event.slot, 1);
  assert.equal(holderColors(game), 'AAB');
});

test('three of a color are cleared', () => {
  const game = makeGame(['ABABAB']);
  game.tap(0, 0);
  game.tap(1, 0);
  game.tap(2, 0);
  const event = game.tap(4, 0);
  assert.deepEqual(event.matched, { color: 'A', carIds: [0, 2, 4] });
  assert.equal(holderColors(game), 'B');
  assert.equal(game.cars[4].location, 'cleared');
});

test('win: lot and holder both empty', () => {
  const game = makeGame(['ABABAB']);
  for (const col of [0, 1, 2, 4, 3]) assert.equal(game.tap(col, 0).state, 'playing');
  const last = game.tap(5, 0);
  assert.equal(last.state, 'won');
  assert.equal(last.loseReason, null);
  assert.equal(game.tap(0, 0).type, 'ignored');
});

test('lose: holder full with no match', () => {
  const game = makeGame(['ABCABCABC'], { holderSize: 3 });
  game.tap(0, 0);
  game.tap(1, 0);
  const event = game.tap(2, 0);
  assert.equal(event.type, 'moved');
  assert.equal(event.state, 'lost');
  assert.equal(event.loseReason, 'holderFull');
  assert.equal(game.tap(3, 0).type, 'ignored');
});

test('lose: no car can move', () => {
  const game = makeGame(['A###', '#AA#', '#BBB']);
  const event = game.tap(0, 0);
  assert.equal(event.type, 'moved');
  assert.equal(event.state, 'lost');
  assert.equal(event.loseReason, 'noMoves');
});

test('hidden car is revealed when its route opens', () => {
  const game = makeGame(['AAB', 'aBB']);
  const hidden = game.cars[3];
  assert.equal(hidden.hidden, true);
  const event = game.tap(0, 0);
  assert.deepEqual(event.revealed, [3]);
  assert.equal(hidden.hidden, false);
});

test('hidden car that can already leave is shown from the start', () => {
  const game = makeGame(['aAA']);
  assert.equal(game.cars[0].hidden, false);
});

test('playing does not change the parsed level (restart reuses it)', () => {
  const level = makeLevel(['aAA', 'BBB']);
  const game = new Game(level);
  game.tap(0, 0);
  assert.equal(level.cars[0].hidden, true);
  assert.equal(level.cars[0].location, undefined);
  const restarted = new Game(level);
  assert.equal(restarted.board.carAt(0, 0), 0);
  assert.equal(restarted.holder.length, 0);
});
