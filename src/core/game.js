// Game rules: tap a car, move it to the holder, clear matches, win/lose, boosters.
// Pure: no DOM, no timing. Every action changes the state instantly and returns a result
// that describes what happened; the renderer animates that result later.
import { CONFIG } from '../config.js';
import { Board } from './board.js';

const MATCH = CONFIG.MATCH_COUNT;

export class Game {
  /** @param level  a normalized level from parseLevel() */
  constructor(level) {
    this.board = new Board(level);
    this.holderSize = level.holderSize;
    // Own copies, so playing never changes the parsed level (a restart can reuse it).
    // location: ('tunnel' ->) 'lot' -> 'holder' -> 'cleared', and 'holder' <-> 'waiting' (eject booster)
    this.cars = level.cars.map((car) => ({ ...car, location: car.tunnel == null ? 'lot' : 'tunnel' }));
    // Rule 12: each tunnel's cars still inside, in the order they come out.
    this.tunnels = (level.tunnels ?? []).map((tunnel) => ({ ...tunnel, queue: [...tunnel.carIds] }));
    this.holder = []; // cars in the holder, left to right
    this.waiting = []; // cars pushed out of the holder by the eject booster, left to right
    this.history = []; // snapshots taken before each car move, for the undo booster
    this.state = 'playing'; // 'playing' | 'won' | 'lost'
    this.loseReason = null; // null | 'holderFull' | 'noMoves'
    this.extraSlotsUsed = false; // addHolderSlots() works once per game
    this.spawnFromTunnels(); // a tunnel facing an empty cell sends its first car out at once
    this.revealHiddenCars(); // hidden cars that can already leave are shown from the start
  }

  /**
   * Player taps the cell (col,row). Returns an event:
   * { type: 'moved'|'blocked'|'empty'|'ignored', carId, path, slot, matched, revealed, spawned, state, loseReason }
   * spawned = ids of cars that just came out of a tunnel (into the cell the moved car left).
   */
  tap(col, row) {
    if (this.state !== 'playing') return this.makeEvent('ignored');

    const carId = this.board.carAt(col, row);
    if (carId === null) return this.makeEvent('empty'); // empty cell, wall or outside

    const path = this.board.findExitPath(col, row);
    if (path === null) return this.makeEvent('blocked', { carId });

    this.saveHistory({ carId, path });
    const car = this.cars[carId];
    this.board.removeCar(col, row);
    return this.parkInHolder(car, { path });
  }

  // Player taps a car in the waiting row: it goes back into the holder (no path needed).
  tapWaiting(index) {
    if (this.state !== 'playing') return this.makeEvent('ignored');
    const car = this.waiting[index];
    if (!car) return this.makeEvent('empty');

    this.saveHistory({ carId: car.id, fromWaiting: index });
    this.waiting.splice(index, 1);
    return this.parkInHolder(car, { fromWaiting: index });
  }

  // Shared end of a car move: into the holder, clear a triple, tunnel cars come out,
  // reveal hidden cars, win/lose.
  parkInHolder(car, fields) {
    car.location = 'holder';
    const slot = this.insertIntoHolder(car);
    this.history[this.history.length - 1].move.slot = slot; // undo drives back from this slot
    const matched = this.clearMatch(car.color);
    const spawned = this.spawnFromTunnels();
    const revealed = this.revealHiddenCars();
    this.updateState();
    return this.makeEvent('moved', { carId: car.id, slot, matched, spawned, revealed, ...fields });
  }

  // Rule 12: a tunnel whose front cell is empty sends its next car out into that cell.
  // Returns the ids of the cars that came out.
  spawnFromTunnels() {
    const spawned = [];
    for (const tunnel of this.tunnels) {
      if (tunnel.queue.length === 0 || !this.board.isEmpty(tunnel.front.col, tunnel.front.row)) continue;
      const car = this.cars[tunnel.queue.shift()];
      car.location = 'lot';
      this.board.placeCar(car.col, car.row, car.id);
      spawned.push(car.id);
    }
    return spawned;
  }

  // Rule 3: right after the last car of the same color, else at the end. Returns the slot index.
  insertIntoHolder(car) {
    let slot = this.holder.length;
    for (let i = this.holder.length - 1; i >= 0; i--) {
      if (this.holder[i].color === car.color) {
        slot = i + 1;
        break;
      }
    }
    this.holder.splice(slot, 0, car);
    return slot;
  }

  // Rule 4: MATCH_COUNT cars of one color clear. Returns { color, carIds } or null.
  clearMatch(color) {
    const sameColor = this.holder.filter((car) => car.color === color);
    if (sameColor.length < MATCH) return null;
    this.holder = this.holder.filter((car) => car.color !== color);
    for (const car of sameColor) car.location = 'cleared';
    return { color, carIds: sameColor.map((car) => car.id) };
  }

  // Rule 7: a hidden car is shown once it has a free route. Returns the ids shown now.
  revealHiddenCars() {
    const revealed = [];
    const movable = new Set(this.board.movableCarIds());
    for (const car of this.lotCars()) {
      if (car.hidden && movable.has(car.id)) {
        car.hidden = false;
        revealed.push(car.id);
      }
    }
    return revealed;
  }

  // Rules 5 and 6 (cars in the waiting row still count: they can always be tapped).
  // Tunnel cars count as cars still in the lot.
  updateState() {
    if (this.parkedCars().length === 0 && this.holder.length === 0 && this.waiting.length === 0) {
      this.state = 'won';
    } else if (this.holder.length >= this.holderSize) {
      this.lose('holderFull');
    } else if (this.board.movableCarIds().length === 0 && this.waiting.length === 0) {
      this.lose('noMoves');
    }
  }

  lose(reason) {
    this.state = 'lost';
    this.loseReason = reason;
  }

  // Rule 10: a game lost because the holder is full can continue once with `count` more slots.
  canAddHolderSlots() {
    return this.state === 'lost' && this.loseReason === 'holderFull' && !this.extraSlotsUsed;
  }

  // Grows the holder and resumes the game. Returns false (and changes nothing) when not allowed.
  // The state is checked again: if no car can move even now, the game is lost with 'noMoves'.
  addHolderSlots(count) {
    if (!this.canAddHolderSlots()) return false;
    this.extraSlotsUsed = true;
    this.holderSize += count;
    this.state = 'playing';
    this.loseReason = null;
    this.updateState();
    return true;
  }

  // ---------- Boosters (rule 11). Each returns false/null and changes nothing when not allowed. ----------

  // Undo: back to the moment before the last car move. Several undos in a row are allowed.
  // A hidden car that was revealed stays revealed: the player has already seen its color.
  // Returns the move that was undone, so the renderer can drive the car back the way it came:
  //   { carId, slot, path }         the car came from the lot along `path`
  //   { carId, slot, fromWaiting }  the car came from waiting-row place `fromWaiting`
  // or null when undo is not allowed.
  canUndo() {
    return this.state === 'playing' && this.history.length > 0;
  }

  undo() {
    if (!this.canUndo()) return null;
    const snap = this.history.pop();
    this.board.cells = snap.cells;
    snap.cars.forEach((saved, id) => {
      this.cars[id].location = saved.location;
    });
    this.holder = snap.holder.map((id) => this.cars[id]);
    this.waiting = snap.waiting.map((id) => this.cars[id]);
    this.tunnels.forEach((tunnel, i) => { tunnel.queue = [...snap.tunnels[i]]; });
    return snap.move;
  }

  // `move` describes the car move about to happen (see undo()).
  saveHistory(move) {
    this.history.push({
      move,
      cells: this.board.cells.map((row) => [...row]),
      cars: this.cars.map((car) => ({ location: car.location })),
      holder: this.holder.map((car) => car.id),
      waiting: this.waiting.map((car) => car.id),
      tunnels: this.tunnels.map((tunnel) => [...tunnel.queue]),
    });
  }

  // The other boosters change the board in ways a car-move undo cannot rewind, so they end
  // the undo history (undo can never give back something the player paid for).
  clearHistory() {
    this.history = [];
  }

  // Eject: the first `count` cars of the holder move to the waiting row.
  canEject() {
    return this.state === 'playing' && this.holder.length > 0;
  }

  eject(count = CONFIG.BOOSTERS.EJECT_COUNT) {
    if (!this.canEject()) return null;
    const ejected = this.holder.splice(0, count);
    for (const car of ejected) car.location = 'waiting';
    this.waiting.push(...ejected);
    this.clearHistory();
    return { carIds: ejected.map((car) => car.id) };
  }

  // Magnet: takes the color with the most cars in the holder (first one on a tie) and pulls the
  // missing cars of that color from the waiting row, then from the lot - even blocked or hidden
  // ones - then from inside the tunnels, so the triple completes and clears.
  canMagnet() {
    return this.state === 'playing' && this.holder.length > 0;
  }

  magnet() {
    if (!this.canMagnet()) return null;
    const color = this.mostCommonHolderColor();
    const need = MATCH - this.holder.filter((car) => car.color === color).length;
    const sources = [
      ...this.waiting.filter((car) => car.color === color),
      ...this.lotCars().filter((car) => car.color === color),
      ...this.cars.filter((car) => car.location === 'tunnel' && car.color === color),
    ].slice(0, need);

    // Where each car came from, so the renderer can fly it from there.
    const waitingBefore = this.waiting.length; // waiting-row positions below are counted in this row
    const pulled = sources.map((car) => ({ carId: car.id, from: this.whereIs(car) }));
    for (const car of sources) {
      if (car.location === 'waiting') {
        this.waiting.splice(this.waiting.indexOf(car), 1);
      } else if (car.location === 'tunnel') {
        const queue = this.tunnels[car.tunnel].queue;
        queue.splice(queue.indexOf(car.id), 1);
      } else {
        this.board.removeCar(car.col, car.row);
      }
      car.hidden = false;
      car.location = 'holder';
      this.insertIntoHolder(car);
    }
    const matched = this.clearMatch(color);
    const spawned = this.spawnFromTunnels();
    const revealed = this.revealHiddenCars();
    this.updateState();
    this.clearHistory();
    return { color, pulled, waitingBefore, matched, spawned, revealed, state: this.state, loseReason: this.loseReason };
  }

  // Where a car is, for the renderer: { waitingIndex } | { tunnel } | { col, row } (in the lot).
  whereIs(car) {
    if (car.location === 'waiting') return { waitingIndex: this.waiting.indexOf(car) };
    if (car.location === 'tunnel') return { tunnel: car.tunnel };
    return { col: car.col, row: car.row };
  }

  mostCommonHolderColor() {
    let best = null;
    let bestCount = 0;
    for (const car of this.holder) {
      const count = this.holder.filter((other) => other.color === car.color).length;
      if (count > bestCount) {
        best = car.color;
        bestCount = count;
      }
    }
    return best;
  }

  // Shuffle: the cars in the lot keep their places but swap colors. Only an order that can still
  // be won is kept: `isWinnable(game)` is asked after each try (main.js passes the solver, so this
  // file does not depend on it). `random` returns numbers in [0, 1), like Math.random.
  canShuffle() {
    return this.state === 'playing' && new Set(this.lotCars().map((car) => car.color)).size > 1;
  }

  shuffle(random, isWinnable, tries = CONFIG.BOOSTERS.SHUFFLE_TRIES) {
    if (!this.canShuffle()) return false;
    const lotCars = this.lotCars();
    const original = lotCars.map((car) => car.color);
    for (let attempt = 0; attempt < tries; attempt++) {
      const colors = [...original];
      for (let i = colors.length - 1; i > 0; i--) { // Fisher-Yates shuffle
        const j = Math.floor(random() * (i + 1));
        [colors[i], colors[j]] = [colors[j], colors[i]];
      }
      lotCars.forEach((car, i) => { car.color = colors[i]; });
      if (isWinnable(this)) {
        this.clearHistory();
        return true;
      }
    }
    lotCars.forEach((car, i) => { car.color = original[i]; }); // nothing worked: put colors back
    return false;
  }

  lotCars() {
    return this.cars.filter((car) => car.location === 'lot');
  }

  // Cars still to drive out: in the lot or still inside a tunnel.
  parkedCars() {
    return this.cars.filter((car) => car.location === 'lot' || car.location === 'tunnel');
  }

  // Every event has every field, so the renderer never has to check for missing ones.
  makeEvent(type, fields = {}) {
    return {
      type,
      carId: null,
      path: null,
      fromWaiting: null,
      slot: null,
      matched: null,
      revealed: [],
      spawned: [],
      ...fields,
      state: this.state,
      loseReason: this.loseReason,
    };
  }
}
