// Draws the game on a canvas and animates its events. Reads the Game state, never changes rules.
import { CONFIG } from '../config.js';
import { WALL } from '../core/board.js';
import { TUNNEL_DIRS } from '../core/level.js';

const { LAYOUT, COLORS, CAR, SHAKE, DRIVE, HOLDER, PARTICLES, TUNNEL } = CONFIG;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = null;
    this.palette = null;
    this.viewWidth = 0; // canvas size in CSS pixels
    this.viewHeight = 0;
    this.layout = null; // positions and sizes, see computeLayout()
    this.shakes = new Map(); // car id -> shake start time (ms)
    this.spawns = new Map(); // car id -> time (ms) it started sliding out of its tunnel
    // What the holder SHOWS. It lags behind game.holder while cars drive and matches clear.
    // Entry: { car, x, flight, flightPos, clearsOnArrival, clearStart }
    this.holderView = [];
    this.particles = []; // { x, y, vx, vy, color, born }
    // Cars driving back after an undo: { car, points, start, duration, startSize, endSize, pos }.
    // The game already has them back in the lot (or waiting row); they are drawn here until they arrive.
    this.returning = [];
    this.lastFrame = 0;
    this.running = false; // is the frame loop on? (see start/stop)
    this.loopId = 0;
    // Called when a matched triple pops (main.js plays the sound). The renderer stays silent.
    this.onMatchPop = null;
  }

  // game = null clears the canvas (menus) and stops the frame loop until a game is set again.
  setGame(game, palette) {
    this.game = game;
    this.palette = palette;
    this.shakes.clear();
    this.spawns.clear(); // cars already out at the start of a level just stand there
    this.holderView = [];
    this.particles = [];
    this.returning = [];
    this.computeLayout();
    if (game) {
      this.start();
    } else {
      this.stop();
      this.draw(performance.now()); // one frame: just the background
    }
  }

  // Match the backing store to real screen pixels (sharp on high-DPI), keep drawing in CSS pixels.
  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO);
    this.viewWidth = this.canvas.clientWidth;
    this.viewHeight = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.viewWidth * ratio);
    this.canvas.height = Math.round(this.viewHeight * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.computeLayout();
    if (!this.running) this.draw(performance.now()); // resizing clears the canvas: repaint once
  }

  // Draw every frame while a game is on screen, like Update() in Unity.
  // requestAnimationFrame calls loop once per screen refresh. Safe to call twice.
  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = 0; // no huge first deltaTime after a pause
    // Each loop gets a number. stop() then start() in the same frame would otherwise leave the old
    // loop's already-requested frame alive next to the new loop: two loops drawing every frame.
    const loopId = ++this.loopId;
    const loop = (now) => {
      if (loopId !== this.loopId) return; // stopped or replaced: let this loop end
      this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // Menus have nothing moving, so stop drawing (saves battery on phones).
  stop() {
    this.running = false;
    this.loopId++;
  }

  shake(carId) {
    this.shakes.set(carId, performance.now());
  }

  // A 'moved' event from game.tap() or game.tapWaiting(): start the trip to the holder.
  // From the lot the car drives along its path; from the waiting row it flies straight down.
  onCarMoved(event) {
    const car = this.game.cars[event.carId];
    const flight = event.fromWaiting === null
      ? { cells: event.path }
      : { from: this.waitingCenter(event.fromWaiting, this.game.waiting.length + 1) };
    this.addTrip(car, flight, event.matched ? event.matched.carIds : null);
    this.onSpawned(event.spawned);
  }

  // Cars that just came out of a tunnel slide from the tunnel into the cell in front of it.
  onSpawned(carIds) {
    const now = performance.now();
    for (const id of carIds) this.spawns.set(id, now);
  }

  // A magnet result: every pulled car flies straight from where it was to its holder slot.
  // The triple pops once all of them have parked (the last trip carries the match).
  onMagnet(result) {
    const { cell, lotX, lotY } = this.layout;
    result.pulled.forEach((pulled, i) => {
      const car = this.game.cars[pulled.carId];
      let from;
      if (pulled.from.waitingIndex !== undefined) {
        from = this.waitingCenter(pulled.from.waitingIndex, result.waitingBefore);
      } else {
        const place = pulled.from.tunnel !== undefined ? this.game.tunnels[pulled.from.tunnel] : pulled.from;
        from = { x: lotX + (place.col + 0.5) * cell, y: lotY + (place.row + 0.5) * cell, size: cell };
      }
      const isLast = i === result.pulled.length - 1;
      this.addTrip(car, { from }, isLast && result.matched ? result.matched.carIds : null);
    });
    this.onSpawned(result.spawned);
  }

  addTrip(car, flight, clearsOnArrival) {
    this.holderView.splice(this.insertIndex(car.color), 0, {
      car,
      x: null, // left edge in the holder, set on arrival
      flight: { ...flight, start: performance.now() },
      flightPos: null, // { x, y, size } while moving
      clearsOnArrival,
      clearStart: null,
    });
  }

  /**
   * Undo: the car drives back the way it came - the same route as its trip out, backwards:
   * holder slot -> main road -> ring road -> gate -> its own cell (or straight up to the waiting row).
   * @param move  what game.undo() returned: { carId, slot, path } or { carId, slot, fromWaiting }
   */
  onUndo(move) {
    const { slot, holderY, cell } = this.layout;
    // Start where the player sees the car now: still driving, parked, or (already cleared) its slot.
    const entry = this.holderView.find((e) => e.car.id === move.carId);
    let start;
    if (entry?.flightPos) start = { ...entry.flightPos };
    else if (entry && entry.x !== null) start = { x: entry.x + slot / 2, y: holderY + slot / 2, size: slot };
    else start = { x: this.slotX(Math.min(move.slot, this.game.holderSize - 1)) + slot / 2, y: holderY + slot / 2, size: slot };

    this.resync(); // the holder as the game has it now (the undone car is no longer in it)

    let points;
    let endSize;
    if (move.path) {
      // The trip out, reversed; its first point (the slot) is replaced by where the car is now.
      const tripOut = this.drivePoints(move.path, move.slot);
      points = [start, ...tripOut.reverse().slice(1)];
      endSize = cell;
    } else {
      const end = this.waitingCenter(move.fromWaiting, this.game.waiting.length);
      points = [start, end];
      endSize = end.size;
    }
    this.returning.push({
      car: this.game.cars[move.carId], points, start: performance.now(), duration: null,
      startSize: start.size, endSize, pos: null,
    });
  }

  // Moves the undone cars along their way back; a car is dropped from the list when it arrives.
  updateReturning(now) {
    const { cell } = this.layout;
    for (const trip of this.returning) {
      const length = polylineLength(trip.points);
      trip.duration ??= Math.max(length, 1) / (DRIVE.SPEED * cell);
      const t = Math.min(1, (now - trip.start) / 1000 / trip.duration);
      const { x, y } = pointAlong(trip.points, length * easeOutQuad(t));
      trip.pos = { x, y, size: trip.startSize + (trip.endSize - trip.startSize) * t, done: t >= 1 };
    }
    this.returning = this.returning.filter((trip) => !trip.pos.done);
  }

  isReturning(car) {
    return this.returning.some((trip) => trip.car === car);
  }

  // After undo, eject or shuffle the holder is rebuilt from the game at once (no trips).
  // Cars that were already parked keep their x, so they slide to their new slot.
  resync() {
    const before = new Map(this.holderView.filter((e) => !e.flight && e.clearStart === null).map((e) => [e.car.id, e.x]));
    this.holderView = this.game.holder.map((car) => ({
      car, x: before.get(car.id) ?? null, flight: null, flightPos: null, clearsOnArrival: null, clearStart: null,
    }));
    this.holderView.forEach((entry, index) => { entry.x ??= this.parkedX(index); });
  }

  // Center of waiting-row place `index` when the row holds `count` cars, with the car size there.
  waitingCenter(index, count) {
    const size = this.layout.slot * LAYOUT.WAITING_SCALE;
    return { x: this.waitingX(index, count) + size / 2, y: this.layout.waitingY + size / 2, size };
  }

  // Left edge of waiting-row place `index`: the row is centered above the holder.
  waitingX(index, count) {
    const size = this.layout.slot * LAYOUT.WAITING_SCALE;
    const rowWidth = count * size + (count - 1) * LAYOUT.SLOT_GAP;
    return (this.viewWidth - rowWidth) / 2 + index * (size + LAYOUT.SLOT_GAP);
  }

  // Screen point -> index of the waiting car there, or null.
  waitingAt(x, y) {
    if (!this.layout || !this.game) return null;
    const size = this.layout.slot * LAYOUT.WAITING_SCALE;
    if (y < this.layout.waitingY || y > this.layout.waitingY + size) return null;
    const count = this.game.waiting.length;
    for (let i = 0; i < count; i++) {
      const left = this.waitingX(i, count);
      if (x >= left && x <= left + size) return i;
    }
    return null;
  }

  // True while any car is driving, a match is still popping or particles are flying.
  isBusy() {
    return this.particles.length > 0 || this.returning.length > 0 || this.spawns.size > 0 || this.holderView.some(
      (entry) => entry.flight || entry.clearsOnArrival || entry.clearStart !== null,
    );
  }

  // Same rule as the Game: right after the last car of this color, else at the end.
  insertIndex(color) {
    for (let i = this.holderView.length - 1; i >= 0; i--) {
      const entry = this.holderView[i];
      if (entry.car.color === color && entry.clearStart === null) return i + 1;
    }
    return this.holderView.length;
  }

  // Screen point (CSS pixels) -> { col, row } of the lot, or null when outside the lot.
  cellAt(x, y) {
    if (!this.layout || !this.game) return null;
    const { lotX, lotY, cell } = this.layout;
    const col = Math.floor((x - lotX) / cell);
    const row = Math.floor((y - lotY) / cell);
    return this.game.board.isInside(col, row) ? { col, row } : null;
  }

  // Stack waiting row, holder, main road and lot vertically between the HUD (top) and the booster
  // bar (bottom); size the cells to fit both width and height.
  computeLayout() {
    if (!this.game || this.viewWidth === 0) return;
    const { width: cols, height: rows } = this.game.board;
    const slotCount = this.game.holderSize;
    const availableWidth = this.viewWidth - 2 * LAYOUT.PADDING;

    const slot = Math.min(
      LAYOUT.MAX_SLOT_SIZE,
      (availableWidth - (slotCount - 1) * LAYOUT.SLOT_GAP) / slotCount,
    );
    const holderWidth = slotCount * slot + (slotCount - 1) * LAYOUT.SLOT_GAP;

    // Around the lot on every side: the fence, then the ring road (its top part is the main road).
    const ring = LAYOUT.EXIT_BAND + LAYOUT.ROAD_WIDTH;
    const waitingSize = slot * LAYOUT.WAITING_SCALE; // kept free even when empty: no jumps
    const fixedHeight = waitingSize + LAYOUT.SECTION_GAP + slot + LAYOUT.SECTION_GAP + 2 * ring;
    // The HUD bar covers the top and the booster bar the bottom.
    const areaHeight = this.viewHeight - LAYOUT.HUD_HEIGHT - LAYOUT.BOOSTER_BAR_HEIGHT;
    const cell = Math.floor(Math.max(1, Math.min(
      LAYOUT.MAX_CELL_SIZE,
      (availableWidth - 2 * ring) / cols,
      (areaHeight - 2 * LAYOUT.PADDING - fixedHeight) / rows,
    )));

    // Center the whole stack vertically below the HUD.
    const totalHeight = fixedHeight + rows * cell;
    const top = LAYOUT.HUD_HEIGHT + Math.max(LAYOUT.PADDING, (areaHeight - totalHeight) / 2);
    const holderY = top + waitingSize + LAYOUT.SECTION_GAP;
    const lotX = (this.viewWidth - cols * cell) / 2;
    const lotY = holderY + slot + LAYOUT.SECTION_GAP + ring;
    const toRoadCenter = LAYOUT.EXIT_BAND + LAYOUT.ROAD_WIDTH / 2;

    this.layout = {
      slot,
      waitingY: top,
      holderX: (this.viewWidth - holderWidth) / 2,
      holderY,
      cell,
      lotX,
      lotY,
      // Center lines of the ring road. road.top is also the main road.
      road: {
        top: lotY - toRoadCenter,
        bottom: lotY + rows * cell + toRoadCenter,
        left: lotX - toRoadCenter,
        right: lotX + cols * cell + toRoadCenter,
      },
    };
  }

  draw(now) {
    const dt = this.lastFrame ? (now - this.lastFrame) / 1000 : 0; // seconds, like Time.deltaTime
    this.lastFrame = now;

    this.drawBackground();
    if (!this.game || !this.layout) return;

    this.updateHolderView(now, dt);
    this.updateParticles(now, dt);
    this.updateReturning(now);
    this.drawRoads();
    this.drawLot(now);
    this.drawHolder(now);
    this.drawWaiting();
    this.drawDrivingCars();
    this.drawParticles(now);
  }

  // ---------- Holder animation ----------

  updateHolderView(now, dt) {
    const { slot, cell } = this.layout;

    this.holderView.forEach((entry, index) => {
      if (!entry.flight) return;
      const { from } = entry.flight;
      // A trip from a point (waiting row, magnet) is a straight line into the slot.
      const points = from
        ? [from, { x: this.parkedX(index) + slot / 2, y: this.layout.holderY + slot / 2 }]
        : this.drivePoints(entry.flight.cells, index);
      const length = polylineLength(points);
      // Fix the drive time on the first frame; the slot may shift a little later, that is fine.
      entry.flight.duration ??= Math.max(length, 1) / (DRIVE.SPEED * cell);
      const t = Math.min(1, (now - entry.flight.start) / 1000 / entry.flight.duration);
      const { x, y } = pointAlong(points, length * easeOutQuad(t));
      const startSize = from ? from.size : cell;
      entry.flightPos = { x, y, size: startSize + (slot - startSize) * t };
      if (t >= 1) {
        entry.flight = null;
        entry.flightPos = null;
        entry.x = this.parkedX(index);
      }
    });
    this.startReadyClears(now);

    // Matched cars finish popping, then leave the view; the rest slide left.
    this.holderView = this.holderView.filter(
      (entry) => entry.clearStart === null || now - entry.clearStart < HOLDER.POP_MS,
    );

    // Slide every parked car toward its slot (smooth, frame-rate independent).
    const blend = 1 - Math.exp(-HOLDER.SLIDE_RATE * dt);
    this.holderView.forEach((entry, index) => {
      if (entry.flight) return;
      entry.x += (this.parkedX(index) - entry.x) * blend;
    });
  }

  // A match starts shrinking only when all of its cars have parked (the last one may not be
  // the one that made the match, if it had a longer drive).
  startReadyClears(now) {
    for (const entry of this.holderView) {
      if (!entry.clearsOnArrival) continue;
      const group = this.holderView.filter((other) => entry.clearsOnArrival.includes(other.car.id));
      if (group.some((other) => other.flight)) continue;
      for (const other of group) {
        other.clearStart = now;
        this.burst(other, now);
      }
      entry.clearsOnArrival = null;
      if (this.onMatchPop) this.onMatchPop(entry.car.color);
    }
  }

  // ---------- Particles ----------

  // Colored squares fly out of a matched car in every direction, then fall.
  burst(entry, now) {
    const { slot, holderY } = this.layout;
    const color = this.palette[entry.car.color].fill;
    for (let i = 0; i < PARTICLES.PER_CAR; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = PARTICLES.SPEED_MIN + Math.random() * (PARTICLES.SPEED_MAX - PARTICLES.SPEED_MIN);
      this.particles.push({
        x: entry.x + slot / 2,
        y: holderY + slot / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        born: now,
      });
    }
  }

  // Simple physics step, like a Rigidbody2D with gravity: velocity -> position.
  updateParticles(now, dt) {
    this.particles = this.particles.filter((p) => now - p.born < PARTICLES.LIFE_MS);
    for (const p of this.particles) {
      p.vy += PARTICLES.GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  drawParticles(now) {
    const ctx = this.ctx;
    const half = PARTICLES.SIZE / 2;
    for (const p of this.particles) {
      ctx.globalAlpha = 1 - (now - p.born) / PARTICLES.LIFE_MS; // fade out
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - half, p.y - half, PARTICLES.SIZE, PARTICLES.SIZE);
    }
    ctx.globalAlpha = 1;
  }

  // Left edge of holder slot `index` (the empty slot backgrounds).
  slotX(index) {
    return this.layout.holderX + index * (this.layout.slot + LAYOUT.SLOT_GAP);
  }

  /**
   * Left edge where the car at holderView[index] parks. Usually its slot. For a moment the view can
   * hold more cars than slots (a match still waiting to pop while new cars arrive); then the cars are
   * squeezed closer together so the row never runs past the last slot, and spread out again after.
   */
  parkedX(index) {
    const slots = this.game.holderSize;
    const cars = this.holderView.length;
    if (cars <= slots) return this.slotX(index);
    const lastSlotX = this.slotX(slots - 1);
    return this.layout.holderX + index * ((lastSlotX - this.layout.holderX) / (cars - 1));
  }

  /**
   * Screen points of the whole drive: cell centers inside the lot up to the gate,
   * then along the ring road to the main road, then up into the holder slot.
   * Rebuilt every frame from the layout, so a window resize mid-drive still works.
   */
  drivePoints(cells, slotIndex) {
    const { cell, lotX, lotY, slot, holderY, road } = this.layout;
    const points = cells.slice(0, -1).map((c) => ({
      x: lotX + (c.col + 0.5) * cell,
      y: lotY + (c.row + 0.5) * cell,
    }));

    // The last path cell is outside the grid: compare it with the gate cell to get the direction.
    const gate = points[points.length - 1];
    const outside = cells[cells.length - 1];
    const gateCell = cells[cells.length - 2];
    if (outside.row < gateCell.row) {
      points.push({ x: gate.x, y: road.top });
    } else if (outside.row > gateCell.row) {
      const sideX = gate.x < (road.left + road.right) / 2 ? road.left : road.right;
      points.push({ x: gate.x, y: road.bottom }, { x: sideX, y: road.bottom }, { x: sideX, y: road.top });
    } else {
      const sideX = outside.col < gateCell.col ? road.left : road.right;
      points.push({ x: sideX, y: gate.y }, { x: sideX, y: road.top });
    }

    const slotCenterX = this.parkedX(slotIndex) + slot / 2;
    points.push({ x: slotCenterX, y: road.top }, { x: slotCenterX, y: holderY + slot / 2 });
    return points;
  }

  // ---------- Drawing ----------

  // Dark navy floor with a faint grid and an orange glow at the top, like the menu screens.
  drawBackground() {
    const ctx = this.ctx;
    const width = this.viewWidth;
    const height = this.viewHeight;
    ctx.fillStyle = CONFIG.BACKGROUND_COLOR;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(width / 2, 0, 0, width / 2, 0, Math.max(width, height) * 0.7);
    glow.addColorStop(0, CONFIG.BACKGROUND_GLOW);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const step = CONFIG.BACKGROUND_GRID_SIZE;
    ctx.fillStyle = CONFIG.BACKGROUND_GRID;
    for (let x = 0; x < width; x += step) ctx.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += step) ctx.fillRect(0, y, width, 1);
  }

  drawRoads() {
    const ctx = this.ctx;
    const { road } = this.layout;
    const half = LAYOUT.ROAD_WIDTH / 2;

    // Curb first (a little wider), then the road on top: the curb shows as a light edge.
    const curb = CONFIG.ROAD_EDGE_WIDTH;
    for (const [color, grow] of [[COLORS.ROAD_EDGE, curb], [COLORS.ROAD, 0]]) {
      const w = LAYOUT.ROAD_WIDTH + 2 * grow;
      const h = half + grow;
      ctx.fillStyle = color;
      ctx.fillRect(0, road.top - h, this.viewWidth, w); // main road
      ctx.fillRect(road.left - h, road.top, w, road.bottom - road.top + h);
      ctx.fillRect(road.right - h, road.top, w, road.bottom - road.top + h);
      ctx.fillRect(road.left - h, road.bottom - h, road.right - road.left + w, w);
    }

    ctx.strokeStyle = COLORS.ROAD_LINE;
    ctx.lineWidth = CONFIG.ROAD_LINE_WIDTH;
    ctx.setLineDash(CONFIG.ROAD_DASH);
    ctx.beginPath();
    ctx.moveTo(0, road.top);
    ctx.lineTo(this.viewWidth, road.top);
    ctx.moveTo(road.left, road.top);
    ctx.lineTo(road.left, road.bottom);
    ctx.lineTo(road.right, road.bottom);
    ctx.lineTo(road.right, road.top);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawLot(now) {
    const ctx = this.ctx;
    const board = this.game.board;
    const { cell, lotX, lotY } = this.layout;
    const lotWidth = board.width * cell;
    const lotHeight = board.height * cell;
    const band = LAYOUT.EXIT_BAND;

    // Closed fence around the lot, with a road-colored gap at every exit gate.
    ctx.fillStyle = COLORS.FENCE;
    ctx.fillRect(lotX - band, lotY - band, lotWidth + 2 * band, lotHeight + 2 * band);

    // Yellow line along the inside of the fence (broken at the gates, which are drawn over it).
    ctx.strokeStyle = COLORS.FENCE_LINE;
    ctx.lineWidth = CONFIG.FENCE_LINE_WIDTH;
    ctx.strokeRect(lotX - band / 2, lotY - band / 2, lotWidth + band, lotHeight + band);
    ctx.fillStyle = COLORS.ROAD;
    for (const exit of board.exits) {
      const x = lotX + exit.col * cell;
      const y = lotY + exit.row * cell;
      if (exit.side === 'top') ctx.fillRect(x, lotY - band, cell, band);
      if (exit.side === 'bottom') ctx.fillRect(x, lotY + lotHeight, cell, band);
      if (exit.side === 'left') ctx.fillRect(lotX - band, y, band, cell);
      if (exit.side === 'right') ctx.fillRect(lotX + lotWidth, y, band, cell);
    }

    ctx.fillStyle = COLORS.LOT;
    ctx.fillRect(lotX, lotY, lotWidth, lotHeight);

    const tileInset = cell * CAR.TILE_INSET;
    const tile = cell - 2 * tileInset;
    for (let row = 0; row < board.height; row++) {
      for (let col = 0; col < board.width; col++) {
        const x = lotX + col * cell + tileInset;
        const y = lotY + row * cell + tileInset;
        if (board.cells[row][col] === WALL) {
          // Raised block: a light top edge, then the dark block over most of it.
          this.fillRoundRect(x, y, tile, tile, tile * 0.15, COLORS.WALL_EDGE);
          this.fillRoundRect(x, y + tile * CAR.WALL_EDGE, tile, tile * (1 - CAR.WALL_EDGE), tile * 0.15, COLORS.WALL);
        } else {
          this.fillRoundRect(x, y, tile, tile, tile * 0.12, (row + col) % 2 === 0 ? COLORS.CELL : COLORS.CELL_ALT);
        }
      }
    }

    for (const tunnel of this.game.tunnels) this.drawTunnel(tunnel);
    // A car pulled away (magnet) or sent back into its tunnel (undo) mid-slide stops sliding.
    for (const id of this.spawns.keys()) if (this.game.cars[id].location !== 'lot') this.spawns.delete(id);

    for (const car of this.game.lotCars()) {
      if (this.isReturning(car)) continue; // still on its way back (undo): drawn by drawDrivingCars()
      const slide = this.spawnOffset(car, now); // 0 once the car is fully out of its tunnel
      const x = lotX + (car.col - slide.dc) * cell + this.shakeOffset(car.id, now);
      const y = lotY + (car.row - slide.dr) * cell;
      this.drawCar(car, x, y, cell);
    }
  }

  // A tunnel: a block with a dark opening on the side it faces and the number of cars inside.
  drawTunnel(tunnel) {
    const { cell, lotX, lotY } = this.layout;
    const inset = cell * CAR.INSET;
    const x = lotX + tunnel.col * cell + inset;
    const y = lotY + tunnel.row * cell + inset;
    const size = cell - 2 * inset;
    this.fillRoundRect(x, y + size * CAR.SHADOW_DROP, size, size, size * CAR.CORNER_RADIUS, COLORS.CAR_SHADOW);
    this.fillRoundRect(x, y, size, size, size * CAR.CORNER_RADIUS, COLORS.TUNNEL_ROOF);
    this.fillRoundRect(x, y + size * CAR.WALL_EDGE, size, size * (1 - CAR.WALL_EDGE), size * CAR.CORNER_RADIUS, COLORS.TUNNEL);

    // Opening: a dark strip along the side that faces tunnel.dir.
    const depth = size * TUNNEL.MOUTH;
    const side = size * CAR.INSET;
    const mouth = {
      up: [x + side, y, size - 2 * side, depth],
      down: [x + side, y + size - depth, size - 2 * side, depth],
      left: [x, y + side, depth, size - 2 * side],
      right: [x + size - depth, y + side, depth, size - 2 * side],
    }[tunnel.dir];
    this.fillRoundRect(...mouth, depth / 2, COLORS.TUNNEL_MOUTH);

    // Number of cars still inside, shifted away from the opening.
    const step = TUNNEL_DIRS[tunnel.dir];
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.TUNNEL_TEXT;
    ctx.font = `bold ${Math.round(size * TUNNEL.NUMBER_SIZE)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(tunnel.queue.length), x + size / 2 - step.dc * depth / 2, y + size / 2 - step.dr * depth / 2);
  }

  // How far (in cells, toward the tunnel) a car that is still sliding out is drawn from its cell.
  spawnOffset(car, now) {
    const start = this.spawns.get(car.id);
    if (start === undefined) return { dc: 0, dr: 0 };
    const progress = (now - start) / TUNNEL.SPAWN_MS;
    if (progress >= 1) {
      this.spawns.delete(car.id);
      return { dc: 0, dr: 0 };
    }
    const step = TUNNEL_DIRS[this.game.tunnels[car.tunnel].dir];
    const left = 1 - easeOutQuad(progress);
    return { dc: step.dc * left, dr: step.dr * left };
  }

  drawHolder(now) {
    const { slot, holderY } = this.layout;
    const ctx = this.ctx;
    ctx.strokeStyle = COLORS.SLOT_LINE;
    ctx.lineWidth = CONFIG.SLOT_LINE_WIDTH;
    for (let i = 0; i < this.game.holderSize; i++) {
      // A parking bay: dark floor with a painted outline.
      const x = this.slotX(i);
      this.fillRoundRect(x, holderY, slot, slot, slot * CAR.CORNER_RADIUS, COLORS.SLOT);
      ctx.beginPath();
      ctx.roundRect(x + 1, holderY + 1, slot - 2, slot - 2, slot * CAR.CORNER_RADIUS);
      ctx.stroke();
    }
    for (const entry of this.holderView) {
      if (entry.flight) continue; // drawn by drawDrivingCars()
      const scale = entry.clearStart === null ? 1 : popScale((now - entry.clearStart) / HOLDER.POP_MS);
      const size = slot * scale;
      this.drawCar(entry.car, entry.x + (slot - size) / 2, holderY + (slot - size) / 2, size);
    }
  }

  // Cars pushed out by the eject booster, in a row above the holder. Tap one to send it back.
  drawWaiting() {
    const count = this.game.waiting.length;
    const size = this.layout.slot * LAYOUT.WAITING_SCALE;
    this.game.waiting.forEach((car, i) => {
      if (!this.isReturning(car)) this.drawCar(car, this.waitingX(i, count), this.layout.waitingY, size);
    });
  }

  // Driving cars are drawn last so they pass over the lot, roads and holder.
  drawDrivingCars() {
    for (const trip of this.returning) {
      if (!trip.pos) continue;
      const { x, y, size } = trip.pos;
      this.drawCar(trip.car, x - size / 2, y - size / 2, size);
    }
    for (const entry of this.holderView) {
      if (!entry.flightPos) continue;
      const { x, y, size } = entry.flightPos;
      this.drawCar(entry.car, x - size / 2, y - size / 2, size);
    }
  }

  // Horizontal wiggle that fades out over SHAKE.DURATION_MS. 0 when the car is not shaking.
  shakeOffset(carId, now) {
    const start = this.shakes.get(carId);
    if (start === undefined) return 0;
    const progress = (now - start) / SHAKE.DURATION_MS;
    if (progress >= 1) {
      this.shakes.delete(carId);
      return 0;
    }
    const wave = Math.sin(progress * SHAKE.CYCLES * 2 * Math.PI);
    return wave * SHAKE.AMPLITUDE * this.layout.cell * (1 - progress);
  }

  // A car seen from above, filling the square (x, y, size) minus a small inset:
  // shadow, outlined body, windshield, roof shine, then the color symbol. Hidden cars are gray with "?".
  drawCar(car, x, y, size) {
    if (size <= 0) return;
    const inset = size * CAR.INSET;
    const s = size - 2 * inset; // car size
    const left = x + inset;
    const top = y + inset;
    const radius = s * CAR.CORNER_RADIUS;
    const entry = this.palette[car.color];
    const fill = car.hidden ? COLORS.HIDDEN_CAR : entry.fill;
    const ctx = this.ctx;

    this.fillRoundRect(left, top + s * CAR.SHADOW_DROP, s, s, radius, COLORS.CAR_SHADOW);
    this.fillRoundRect(left, top, s, s, radius, fill);
    ctx.strokeStyle = COLORS.CAR_OUTLINE;
    ctx.lineWidth = s * CAR.OUTLINE;
    ctx.beginPath();
    ctx.roundRect(left + ctx.lineWidth / 2, top + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth, radius);
    ctx.stroke();

    const side = s * CAR.GLASS_SIDE;
    this.fillRoundRect(left + side, top + s * CAR.GLASS_TOP, s - 2 * side, s * CAR.GLASS_HEIGHT, s * 0.06, COLORS.CAR_GLASS);
    this.fillRoundRect(left + side, top + s * (CAR.GLASS_TOP + CAR.GLASS_HEIGHT + 0.06), s - 2 * side, s * 0.08, s * 0.04, COLORS.CAR_SHINE);

    ctx.fillStyle = car.hidden ? COLORS.HIDDEN_TEXT : COLORS.SYMBOL;
    ctx.font = `bold ${Math.round(s * CAR.SYMBOL_SIZE * 0.85)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.hidden ? '?' : entry.symbol, left + s / 2, top + s * CAR.SYMBOL_Y + s * 0.05);
  }

  fillRoundRect(x, y, width, height, radius, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  }
}

/**
 * Point at `distance` along a polyline. progress: 0 at the first point, 1 at (or past) the last.
 * Like moving a transform along waypoints with Vector3.MoveTowards.
 */
export function pointAlong(points, distance) {
  const total = polylineLength(points);
  if (total === 0 || distance >= total) {
    const last = points[points.length - 1];
    return { x: last.x, y: last.y, progress: 1 };
  }

  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = segmentLength(a, b);
    if (left <= length) {
      const t = length === 0 ? 0 : left / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, progress: distance / total };
    }
    left -= length;
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y, progress: 1 };
}

function segmentLength(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += segmentLength(points[i - 1], points[i]);
  return total;
}

// Fast start, gentle stop (t from 0 to 1). Same curve as DOTween's Ease.OutQuad.
export function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t);
}

// Size during a pop (p from 0 to 1): grow to POP_SCALE, then shrink to nothing.
function popScale(p) {
  if (p >= 1) return 0;
  if (p < HOLDER.POP_PEAK) return 1 + (HOLDER.POP_SCALE - 1) * (p / HOLDER.POP_PEAK);
  return HOLDER.POP_SCALE * (1 - (p - HOLDER.POP_PEAK) / (1 - HOLDER.POP_PEAK));
}
