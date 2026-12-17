import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/level.js';
import { makeLevel, gate, TEST_PALETTE } from './helpers.js';

test('valid level: defaults, gate cells and car list', () => {
  const level = makeLevel(['AAa', 'B#B', '..B'], {
    exits: [gate('top', 1), gate('bottom', 0), gate('left', 2), gate('right', 1)],
  });
  assert.equal(level.holderSize, 7);
  assert.deepEqual(level.exits, [
    { side: 'top', index: 1, col: 1, row: 0 },
    { side: 'bottom', index: 0, col: 0, row: 2 },
    { side: 'left', index: 2, col: 0, row: 2 },
    { side: 'right', index: 1, col: 2, row: 1 },
  ]);
  assert.equal(level.width, 3);
  assert.equal(level.height, 3);
  assert.deepEqual(level.walls, [{ col: 1, row: 1 }]);
  assert.equal(level.cars.length, 6);
  assert.deepEqual(level.cars[2], { id: 2, color: 'A', col: 2, row: 0, hidden: true, tunnel: null });
});

test('invalid level: one error lists every problem', () => {
  const bad = {
    holderSize: 2,
    exits: [gate('up', 0), gate('top', 9), 'top'],
    grid: ['AAZ', 'AB', 'x1A'],
  };
  assert.throws(
    () => parseLevel(bad, TEST_PALETTE),
    (error) => {
      const expected = [
        /"name" must be a non-empty string/,
        /"holderSize" must be an integer >= 3/,
        /exit 0: unknown side "up"/,
        /exit 1: "index" must be an integer from 0 to 2/,
        /exit 2 must be an object/,
        /grid row 0 col 2: color "Z" is not in the palette/,
        /grid row 1 has 2 cells, expected 3/,
        /grid row 2 col 0: color "X" is not in the palette/,
        /grid row 2 col 1: unknown character "1"/,
        /color "A" has 4 cars, must be a multiple of 3/,
        /color "B" has 1 cars, must be a multiple of 3/,
      ];
      for (const pattern of expected) assert.match(error.message, pattern);
      return true;
    },
  );
});

test('invalid exits: missing, on a wall, listed twice', () => {
  assert.throws(() => parseLevel({ name: 'x', grid: ['AAA'] }, TEST_PALETTE), /"exits" must be a non-empty array/);
  assert.throws(
    () => makeLevel(['#AA', 'A..'], { exits: [gate('top', 0), gate('top', 1), gate('top', 1)] }),
    (error) => {
      assert.match(error.message, /exit 0 \(top 0\) is on a wall/);
      assert.match(error.message, /exit 2 \(top 1\) is listed twice/);
      return true;
    },
  );
});

test('invalid level: missing grid and no cars', () => {
  assert.throws(() => parseLevel({ name: 'x' }, TEST_PALETTE), /"grid" must be a non-empty array/);
  assert.throws(() => makeLevel(['..#']), /the level has no cars/);
  assert.throws(() => parseLevel(null, TEST_PALETTE), /expected a JSON object/);
});

test('shipped levels in levels/ are valid', () => {
  const readJson = (file) => JSON.parse(readFileSync(new URL(`../levels/${file}`, import.meta.url), 'utf8'));
  const index = readJson('index.json');
  assert.equal(Object.keys(index.palette).length, 8);
  for (const file of index.levels) {
    assert.doesNotThrow(() => parseLevel(readJson(file), index.palette), file);
  }
});
