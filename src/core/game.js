// Game rules: tap a car, move it to the holder, clear matches, win/lose.
// Pure: no DOM, no timing. tap() changes the state instantly and returns an event
// that describes what happened; the renderer animates that event later.
import { CONFIG } from '../config.js';
import { Board } from './board.js';

export class Game {
  /** @param level  a normalized level from parseLevel() */
  constructor(level) {
    this.board = new Board(level);
    this.holderSize = level.holderSize;
    // Own copies, so playing never changes the parsed level (a restart can reuse it).
    // location: 'lot' -> 'holder' -> 'cleared'
    this.cars = level.cars.map((car) => ({ ...car, location: 'lot' }));
    this.holder = []; // cars in the holder, left to right
    this.state = 'playing'; // 'playing' | 'won' | 'lost'
    this.loseReason = null; // null | 'holderFull' | 'noMoves'
    this.extraSlotsUsed = false; // addHolderSlots() works once per game
    this.revealHiddenCars(); // hidden cars that can already leave are shown from the start
  }

  /**
   * Player taps the cell (col,row). Returns an event:
   * { type: 'moved'|'blocked'|'empty'|'ignored', carId, path, slot, matched, revealed, state, loseReason }
   */
  tap(col, row) {
    if (this.state !== 'playing') return this.makeEvent('ignored');

    const carId = this.board.carAt(col, row);
    if (carId === null) return this.makeEvent('empty'); // empty cell, wall or outside

    const path = this.board.findExitPath(col, row);
    if (path === null) return this.makeEvent('blocked', { carId });

    const car = this.cars[carId];
    this.board.removeCar(col, row);
    car.location = 'holder';
    const slot = this.insertIntoHolder(car);
    const matched = this.clearMatch(car.color);
    const revealed = this.revealHiddenCars();
    this.updateState();
    return this.makeEvent('moved', { carId, path, slot, matched, revealed });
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
    if (sameColor.length < CONFIG.MATCH_COUNT) return null;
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

  // Rules 5 and 6.
  updateState() {
    const lotCars = this.lotCars();
    if (lotCars.length === 0 && this.holder.length === 0) {
      this.state = 'won';
    } else if (this.holder.length >= this.holderSize) {
      this.lose('holderFull');
    } else if (this.board.movableCarIds().length === 0) {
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

  lotCars() {
    return this.cars.filter((car) => car.location === 'lot');
  }

  // Every event has every field, so the renderer never has to check for missing ones.
  makeEvent(type, fields = {}) {
    return {
      type,
      carId: null,
      path: null,
      slot: null,
      matched: null,
      revealed: [],
      ...fields,
      state: this.state,
      loseReason: this.loseReason,
    };
  }
}
