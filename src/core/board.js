// Grid occupancy + exit path finding (BFS). Pure: no DOM, no timing.

export const WALL = 'wall';
export const TUNNEL = 'tunnel'; // blocks like a wall; cars come out of it (see Game.spawnFromTunnels)

// Neighbor order for the BFS: up, right, down, left.
const STEPS = [
  { dc: 0, dr: -1 },
  { dc: 1, dr: 0 },
  { dc: 0, dr: 1 },
  { dc: -1, dr: 0 },
];

// Direction a car drives when it leaves through a gate on this side.
const OUT_STEP = {
  top: { dc: 0, dr: -1 },
  right: { dc: 1, dr: 0 },
  bottom: { dc: 0, dr: 1 },
  left: { dc: -1, dr: 0 },
};

export class Board {
  constructor(level) {
    this.width = level.width;
    this.height = level.height;
    this.exits = level.exits; // [{ side, index, col, row }]
    // cells[row][col] = null (empty) | WALL | TUNNEL | car id (number)
    this.cells = Array.from({ length: this.height }, () => Array(this.width).fill(null));
    for (const wall of level.walls) this.cells[wall.row][wall.col] = WALL;
    for (const tunnel of level.tunnels ?? []) this.cells[tunnel.row][tunnel.col] = TUNNEL;
    // Tunnel cars are not on the board yet: they come out one by one.
    for (const car of level.cars) if (car.tunnel == null) this.cells[car.row][car.col] = car.id;
    // gate cell key -> exit (a corner cell keeps its first gate)
    this.gates = new Map();
    for (const exit of this.exits) {
      if (!this.gates.has(this.key(exit))) this.gates.set(this.key(exit), exit);
    }
  }

  isInside(col, row) {
    return col >= 0 && col < this.width && row >= 0 && row < this.height;
  }

  isEmpty(col, row) {
    return this.isInside(col, row) && this.cells[row][col] === null;
  }

  // Car id at a cell, or null (empty, wall or outside the grid).
  carAt(col, row) {
    if (!this.isInside(col, row)) return null;
    const value = this.cells[row][col];
    return typeof value === 'number' ? value : null;
  }

  removeCar(col, row) {
    this.cells[row][col] = null;
  }

  // Puts a car back (the solver uses this to undo a move).
  placeCar(col, row, id) {
    this.cells[row][col] = id;
  }

  /**
   * Ids of every car that can leave right now, smallest first.
   * Same answer as calling findExitPath for each car, but one flood fill for all of them:
   * spread from the empty gate cells through empty cells; a car can leave if it stands on a gate
   * or touches a reached cell.
   */
  movableCarIds() {
    const reached = new Set();
    const queue = [];
    for (const exit of this.exits) {
      const k = this.key(exit);
      if (this.isEmpty(exit.col, exit.row) && !reached.has(k)) {
        reached.add(k);
        queue.push({ col: exit.col, row: exit.row });
      }
    }

    const movable = new Set();
    for (const exit of this.exits) {
      const id = this.carAt(exit.col, exit.row);
      if (id !== null) movable.add(id);
    }

    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      for (const step of STEPS) {
        const col = cell.col + step.dc;
        const row = cell.row + step.dr;
        const id = this.carAt(col, row);
        if (id !== null) {
          movable.add(id);
        } else if (this.isEmpty(col, row) && !reached.has(this.key({ col, row }))) {
          reached.add(this.key({ col, row }));
          queue.push({ col, row });
        }
      }
    }
    return [...movable].sort((a, b) => a - b);
  }

  /**
   * Shortest route from (col,row) to an exit gate, through empty cells only.
   * A car on a gate cell leaves at once; a gate with another car on it is blocked.
   * Returns the cells to drive through: first = the start cell, then the route to the gate cell,
   * last = one cell OUTSIDE the grid past the gate (so the renderer knows the exit direction).
   * null = blocked.
   */
  findExitPath(col, row) {
    const start = { col, row };
    const cameFrom = new Map([[this.key(start), null]]); // visited set + "parent" links
    const queue = [start];

    // Read with an index instead of queue.shift(): same FIFO order, no array copying.
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];

      const gate = this.gates.get(this.key(cell));
      if (gate) {
        const out = OUT_STEP[gate.side];
        const outside = { col: cell.col + out.dc, row: cell.row + out.dr };
        return [...this.tracePath(cameFrom, cell), outside];
      }

      for (const step of STEPS) {
        const next = { col: cell.col + step.dc, row: cell.row + step.dr };
        if (this.isEmpty(next.col, next.row) && !cameFrom.has(this.key(next))) {
          cameFrom.set(this.key(next), cell);
          queue.push(next);
        }
      }
    }
    return null;
  }

  key(cell) {
    return cell.row * this.width + cell.col;
  }

  // Follows the parent links back to the start, then reverses: start -> end.
  tracePath(cameFrom, end) {
    const path = [];
    for (let cell = end; cell !== null; cell = cameFrom.get(this.key(cell))) path.push(cell);
    return path.reverse();
  }
}
