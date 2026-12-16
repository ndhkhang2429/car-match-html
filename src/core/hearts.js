// Hearts (lives): pure functions on a small saved state. No storage, no clock:
// the caller passes `now` (ms since 1970, Date.now()), so tests can use any time they like.
//
// Saved state: { hearts, regenStart }
//   hearts      0..MAX
//   regenStart  when the current 30-minute refill period began, or null when hearts are full.
// Nothing ticks while the game is closed: on every read, updateHearts() works out how many
// whole periods have passed since regenStart and adds that many hearts.
import { CONFIG } from '../config.js';

const { MAX, REGEN_MS } = CONFIG.HEARTS;

export function fullHearts() {
  return { hearts: MAX, regenStart: null };
}

// Turns whatever came out of storage into a valid state (bad or missing data = full hearts).
export function sanitizeHearts(saved) {
  if (!saved || !Number.isInteger(saved.hearts) || saved.hearts < 0) return fullHearts();
  if (saved.hearts >= MAX) return fullHearts();
  if (!Number.isFinite(saved.regenStart)) return { hearts: saved.hearts, regenStart: null };
  return { hearts: saved.hearts, regenStart: saved.regenStart };
}

// Adds the hearts earned since regenStart. Returns a new state; the input is not changed.
export function updateHearts(saved, now) {
  const state = sanitizeHearts(saved);
  if (state.hearts >= MAX) return fullHearts();
  const regenStart = state.regenStart ?? now; // below max but no timer: start one now
  const periods = Math.floor((now - regenStart) / REGEN_MS); // negative if the clock went back
  if (periods <= 0) return { hearts: state.hearts, regenStart };
  const hearts = state.hearts + periods;
  if (hearts >= MAX) return fullHearts();
  // Keep the unfinished part of the current period: 65 minutes = 2 hearts + 5 minutes counted.
  return { hearts, regenStart: regenStart + periods * REGEN_MS };
}

// Milliseconds until the next heart, or null when hearts are full.
export function msUntilNextHeart(saved, now) {
  const state = updateHearts(saved, now);
  if (state.hearts >= MAX) return null;
  return state.regenStart + REGEN_MS - now;
}

// Takes one heart to start a level. Returns the new state, or null when there is no heart left.
export function spendHeart(saved, now) {
  const state = updateHearts(saved, now);
  if (state.hearts <= 0) return null;
  // Spending from full starts the refill timer now; otherwise the running timer keeps going.
  return { hearts: state.hearts - 1, regenStart: state.regenStart ?? now };
}

// Gives one heart back (the level was won, or left before the first move).
export function refundHeart(saved, now) {
  const state = updateHearts(saved, now);
  if (state.hearts + 1 >= MAX) return fullHearts();
  return { hearts: state.hearts + 1, regenStart: state.regenStart };
}
