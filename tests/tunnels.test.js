import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, makeLevel, holderColors, TEST_PALETTE } from './helpers.js';
import { parseLevel } from '../src/core/level.js';
import { solve, solveGame } from '../src/core/solver.js';

const tunnel = (col, row, dir, cars) => ({ col, row, dir, cars });

test('tunnel: a tunnel facing an empty cell sends its first car out at the start', () => {
  const game = makeGame(['.', '@'], { tunnels: [tunnel(0, 1, 'up', 'AAABBB')] });
  assert.equal(game.board.carAt(0, 0), 0); // car 0 = first tunnel car, now in front of the tunnel
  assert.equal(game.cars[0].location, 'lot');
  assert.deepEqual(game.tunnels[0].queue, [1, 2, 3, 4, 5]);
});

test('tunnel: the next car comes out when the front cell is freed', () => {
  const game = makeGame(['A.', '@.'], { tunnels: [tunnel(0, 1, 'up', 'AA')] });
  assert.deepEqual(game.tunnels[0].queue, [1, 2]); // front cell taken by a lot car: nothing out yet

  const first = game.tap(0, 0);
  assert.equal(first.type, 'moved');
  assert.deepEqual(first.spawned, [1]);
  assert.equal(game.board.carAt(0, 0), 1);

  assert.deepEqual(game.tap(0, 0).spawned, [2]);
  const last = game.tap(0, 0);
  assert.deepEqual(last.spawned, []);
  assert.equal(last.state, 'won');
});

test('tunnel: blocks like a wall, also once it is empty; cars inside are not "movable"', () => {
  const game = makeGame(['#.', 'A@'], { tunnels: [tunnel(1, 1, 'up', 'AA')] });
  assert.equal(game.tap(0, 1).type, 'blocked');
  game.tap(1, 0);
  game.tap(1, 0); // tunnel now empty
  assert.equal(game.tunnels[0].queue.length, 0);
  assert.equal(game.state, 'lost');
  assert.equal(game.loseReason, 'noMoves');
});

test('tunnel: no win while cars are still inside a tunnel', () => {
  const game = makeGame(['.', '@'], { tunnels: [tunnel(0, 1, 'up', 'AAA')] });
  game.tap(0, 0);
  game.tap(0, 0);
  assert.equal(game.state, 'playing');
  game.tap(0, 0);
  assert.equal(game.state, 'won');
});

test('tunnel: undo sends the car that came out back into the tunnel', () => {
  const game = makeGame(['.', '@'], { tunnels: [tunnel(0, 1, 'up', 'AAABBB')] });
  game.tap(0, 0); // car 0 to the holder, car 1 comes out
  assert.equal(game.board.carAt(0, 0), 1);

  game.undo();
  assert.equal(game.board.carAt(0, 0), 0);
  assert.equal(game.cars[1].location, 'tunnel');
  assert.deepEqual(game.tunnels[0].queue, [1, 2, 3, 4, 5]);
  assert.equal(holderColors(game), '');
});

test('tunnel: a hidden tunnel car comes out as "?" and shows once it can leave', () => {
  const game = makeGame(['A..', '@..', '...'], {
    exits: [{ side: 'top', index: 2 }],
    tunnels: [tunnel(0, 1, 'up', 'aA')],
  });
  // front (0,0) holds lot car A: tapping it lets the hidden tunnel car out
  const event = game.tap(0, 0);
  assert.deepEqual(event.spawned, [1]);
  assert.equal(game.cars[1].hidden, false); // (0,0) -> (1,0) -> (2,0) gate: it can leave, so shown
});

test('magnet: pulls missing cars from inside a tunnel too', () => {
  const game = makeGame(['A.', '@.'], { tunnels: [tunnel(0, 1, 'up', 'AA')] });
  game.tap(0, 0); // A in the holder, tunnel car 1 comes out
  const result = game.magnet();
  assert.deepEqual(result.pulled.map((p) => p.from), [{ col: 0, row: 0 }, { tunnel: 0 }]);
  assert.equal(game.tunnels[0].queue.length, 0);
  assert.equal(result.state, 'won');
});

test('solver: tunnel cars come out in order', () => {
  // Tunnel order A, A, B, A: the third A only comes out after the tunnel's B, so the lot B cars
  // must wait - a holder of 3 (at most 2 cars waiting) is too small, 4 is enough.
  const level = makeLevel(['.B', '@B'], {
    exits: [{ side: 'top', index: 0 }, { side: 'top', index: 1 }],
    tunnels: [tunnel(0, 1, 'up', 'AABA')],
  });
  assert.equal(level.cars.length, 6);
  assert.equal(solve(level, { capacity: 4 }).solvable, true);
  assert.equal(solve(level, { capacity: 3 }).solvable, false);

  const sealed = makeLevel(['#.', 'A@'], { tunnels: [tunnel(1, 1, 'up', 'AA')] });
  assert.equal(solve(sealed).solvable, false);
});

test('solver: solveGame continues from a game with cars still in a tunnel', () => {
  const game = makeGame(['.', '@'], { tunnels: [tunnel(0, 1, 'up', 'ABCABCABC')] });
  game.tap(0, 0);
  const result = solveGame(game);
  assert.equal(result.solvable, true);
  assert.equal(result.solution.length, 8);
});

test('invalid tunnels: one error lists every problem', () => {
  const bad = {
    name: 'bad',
    exits: [{ side: 'top', index: 1 }],
    grid: ['@.@', '..@', '#@@'],
    tunnels: [
      tunnel(0, 0, 'up', 'AAA'), // opens outside the grid
      tunnel(2, 0, 'down', 'AAA'), // opens onto another tunnel
      tunnel(1, 2, 'sideways', 'A'), // bad dir
      tunnel(1, 1, 'up', 'A'), // not an "@" cell
      tunnel(2, 1, 'left', ''), // no cars
    ],
  };
  assert.throws(
    () => parseLevel(bad, TEST_PALETTE),
    (error) => {
      const expected = [
        /tunnel 0 opens to outside the grid/,
        /tunnel 1 opens onto a wall or tunnel/,
        /tunnel 2: unknown dir "sideways"/,
        /tunnel 3: grid row 1 col 1 must be "@"/,
        /tunnel 4: "cars" must be a non-empty string/,
        /grid row 2 col 2 is a tunnel "@" but is not listed/,
      ];
      for (const pattern of expected) assert.match(error.message, pattern);
      return true;
    },
  );
});

test('invalid tunnels: tunnel cars count toward the multiple-of-3 rule', () => {
  assert.throws(
    () => makeLevel(['A.', '@.'], { tunnels: [tunnel(0, 1, 'up', 'A')] }),
    /color "A" has 2 cars/,
  );
});
