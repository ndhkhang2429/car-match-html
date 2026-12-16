import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import {
  fullHearts, sanitizeHearts, updateHearts, msUntilNextHeart, spendHeart, refundHeart,
} from '../src/core/hearts.js';

const { MAX, REGEN_MS } = CONFIG.HEARTS;
const MINUTE = 60 * 1000;
const T0 = 1_000_000_000_000; // any fixed "now"

test('full hearts: no timer, nothing to wait for', () => {
  assert.deepEqual(fullHearts(), { hearts: MAX, regenStart: null });
  assert.equal(msUntilNextHeart(fullHearts(), T0), null);
});

test('spending from full starts the refill timer', () => {
  assert.deepEqual(spendHeart(fullHearts(), T0), { hearts: MAX - 1, regenStart: T0 });
});

test('one heart comes back after exactly one refill period', () => {
  const spent = spendHeart(fullHearts(), T0);
  assert.equal(updateHearts(spent, T0 + REGEN_MS - 1).hearts, MAX - 1);
  assert.deepEqual(updateHearts(spent, T0 + REGEN_MS), fullHearts());
});

test('time left until the next heart', () => {
  const spent = spendHeart(fullHearts(), T0);
  assert.equal(msUntilNextHeart(spent, T0 + 10 * MINUTE), REGEN_MS - 10 * MINUTE);
});

test('several periods: hearts added, the unfinished part of a period is kept', () => {
  const saved = { hearts: 1, regenStart: T0 };
  const later = updateHearts(saved, T0 + 2 * REGEN_MS + 5 * MINUTE);
  assert.deepEqual(later, { hearts: 3, regenStart: T0 + 2 * REGEN_MS });
  assert.equal(msUntilNextHeart(saved, T0 + 2 * REGEN_MS + 5 * MINUTE), REGEN_MS - 5 * MINUTE);
});

test('never more than MAX, however long the game was closed', () => {
  assert.deepEqual(updateHearts({ hearts: 0, regenStart: T0 }, T0 + 100 * REGEN_MS), fullHearts());
});

test('the running timer keeps going when another heart is spent', () => {
  const first = spendHeart(fullHearts(), T0);
  const second = spendHeart(first, T0 + 10 * MINUTE);
  assert.deepEqual(second, { hearts: MAX - 2, regenStart: T0 });
});

test('no heart left: spendHeart refuses', () => {
  assert.equal(spendHeart({ hearts: 0, regenStart: T0 }, T0 + MINUTE), null);
});

test('refund: back to full clears the timer, below full keeps it', () => {
  assert.deepEqual(refundHeart(spendHeart(fullHearts(), T0), T0 + MINUTE), fullHearts());
  assert.deepEqual(refundHeart({ hearts: 2, regenStart: T0 }, T0 + MINUTE), { hearts: 3, regenStart: T0 });
});

test('clock moved backwards: nothing gained, nothing broken', () => {
  assert.deepEqual(updateHearts({ hearts: 2, regenStart: T0 }, T0 - REGEN_MS), { hearts: 2, regenStart: T0 });
});

test('bad saved data becomes full hearts', () => {
  for (const bad of [null, undefined, {}, { hearts: -1 }, { hearts: 'x' }, { hearts: 2.5 }]) {
    assert.deepEqual(sanitizeHearts(bad), fullHearts());
  }
  assert.deepEqual(sanitizeHearts({ hearts: 2, regenStart: 'soon' }), { hearts: 2, regenStart: null });
});
