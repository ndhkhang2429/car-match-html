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

test('extra holder slots: a full holder can continue and still win', () => {
  const game = makeGame(['ABCABCABC'], { holderSize: 3 });
  for (const col of [0, 1, 2]) game.tap(col, 0);
  assert.equal(game.loseReason, 'holderFull');

  assert.equal(game.addHolderSlots(3), true);
  assert.equal(game.holderSize, 6);
  assert.equal(game.state, 'playing');
  assert.equal(game.loseReason, null);

  for (const col of [3, 6, 4, 7, 5]) assert.equal(game.tap(col, 0).state, 'playing');
  assert.equal(game.tap(8, 0).state, 'won');
});

test('extra holder slots: only once per game', () => {
  const game = makeGame(['ABCABCABC'], { holderSize: 3 });
  for (const col of [0, 1, 2]) game.tap(col, 0);
  assert.equal(game.addHolderSlots(3), true);
  for (const col of [3, 4, 5]) game.tap(col, 0); // ABC ABC: 6 cars, no triple -> full again
  assert.equal(game.loseReason, 'holderFull');
  assert.equal(game.canAddHolderSlots(), false);
  assert.equal(game.addHolderSlots(3), false);
  assert.equal(game.holderSize, 6);
});

test('extra holder slots: refused while playing or when stuck (noMoves)', () => {
  const playing = makeGame(['ABCABCABC'], { holderSize: 3 });
  assert.equal(playing.addHolderSlots(3), false);

  const stuck = makeGame(['A###', '#AA#', '#BBB']);
  stuck.tap(0, 0);
  assert.equal(stuck.loseReason, 'noMoves');
  assert.equal(stuck.addHolderSlots(3), false);
});

test('extra holder slots: still no car can move -> lost with noMoves', () => {
  // Row 0 fills the 3-slot holder; the cars behind the wall can never leave.
  const game = makeGame(['ABC', '###', 'ABC', 'ABC'], { holderSize: 3 });
  for (const col of [0, 1, 2]) game.tap(col, 0);
  assert.equal(game.loseReason, 'holderFull');
  assert.equal(game.addHolderSlots(3), true);
  assert.equal(game.state, 'lost');
  assert.equal(game.loseReason, 'noMoves');
});
