// Validate + solve every level in levels/index.json and print a difficulty table.
// Usage: npm run check            (exit code 1 if any level is invalid or cannot be won)
//        npm run check -- --solution   (also print one winning tap order per level)
import { readFile } from 'node:fs/promises';
import { parseLevel } from '../src/core/level.js';
import { solve, minimumPeak, randomWinRate, greedyWinRate } from '../src/core/solver.js';

const LEVELS_DIR = new URL('../levels/', import.meta.url);
const RUNS = 1000; // simulated games per player type
const SEED = 1; // fixed seed: the table is the same on every run

const showSolution = process.argv.includes('--solution');

async function readJson(file) {
  const text = await readFile(new URL(file, LEVELS_DIR), 'utf8');
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`not valid JSON (${error.message})`);
  }
}

function percent(rate) {
  return `${Math.round(rate * 100)}%`;
}

function analyse(level) {
  const result = solve(level);
  const solvable = result.solvable === null ? 'unknown' : result.solvable ? 'yes' : 'NO';
  return {
    row: {
      grid: `${level.width}x${level.height}`,
      cars: level.cars.length,
      colors: new Set(level.cars.map((car) => car.color)).size,
      walls: level.walls.length,
      hidden: level.cars.filter((car) => car.hidden).length,
      'tunnel cars': level.cars.filter((car) => car.tunnel !== null).length,
      holder: level.holderSize,
      solvable,
      'min holder': minimumPeak(level) ?? '?',
      'random win': percent(randomWinRate(level, RUNS, SEED)),
      'greedy win': percent(greedyWinRate(level, RUNS, SEED)),
    },
    ok: result.solvable === true,
    solution: result.solution,
  };
}

// Plain fixed-width table: every column as wide as its longest value.
function printTable(rows) {
  const columns = Object.keys(rows[0]);
  const widths = columns.map((column) => Math.max(column.length, ...rows.map((row) => String(row[column]).length)));
  const line = (values) => values.map((value, i) => String(value).padEnd(widths[i])).join('  ');
  console.log(line(columns));
  console.log(line(widths.map((width) => '-'.repeat(width))));
  for (const row of rows) console.log(line(columns.map((column) => row[column])));
}

async function main() {
  const index = await readJson('index.json');
  const rows = [];
  const problems = [];

  for (const [i, file] of index.levels.entries()) {
    const base = { '#': i + 1, file };
    let level;
    try {
      level = parseLevel(await readJson(file), index.palette);
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      rows.push({ ...base, name: 'INVALID' });
      continue;
    }

    const { row, ok, solution } = analyse(level);
    rows.push({ ...base, name: level.name, ...row });
    if (!ok) problems.push(`${file}: cannot be won (solvable: ${row.solvable}).`);
    if (showSolution && solution) {
      const taps = solution.map((move) => `${level.cars[move.carId].color}(${move.col},${move.row})`);
      console.log(`${file} solution: ${taps.join(' ')}`);
    }
  }

  // Invalid rows lack the analysis columns: fill them so the table lines up.
  const columns = Object.keys(rows.find((row) => row.grid) ?? rows[0]);
  printTable(rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? '-']))));

  if (problems.length > 0) {
    console.log(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${index.levels.length} level(s) are valid and solvable.`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
