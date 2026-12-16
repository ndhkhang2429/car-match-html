// Boot and flow: load levels/index.json, switch screens, create Games, wire input.
import { CONFIG } from './config.js';
import { parseLevel } from './core/level.js';
import { Game } from './core/game.js';
import { Renderer } from './render/renderer.js';
import { UI } from './ui/ui.js';
import { isUnlocked, saveWonLevel } from './ui/progress.js';
import { sfx, isMuted, setMuted, unlockAudio } from './audio/sfx.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const ui = new UI(document.getElementById('ui'), {
  play: showLevelSelect,
  openLevel: startLevel,
  restart: restartLevel,
  menu: showMenu,
  next: () => startLevel(current.index + 1),
  toggleMute,
}, isMuted());

// The renderer tells us when a triple pops on screen; sound and buzz happen at that moment.
renderer.onMatchPop = () => {
  sfx.match();
  vibrate(CONFIG.VIBRATE.MATCH_MS);
};

let levelIndex = null; // contents of levels/index.json: { palette, levels }
let current = null; // level being played: { index, file, level }
let game = null; // the running Game, or null on menus
const parsedLevels = new Map(); // file -> parsed level (read-only, shared by every restart)
// Goes up by one on every screen change. A level load remembers the number it started with;
// if the number changed while the file was downloading, the player has moved on: drop the result.
let screenChange = 0;

// fetch() is async (like a UnityWebRequest coroutine); await waits without freezing the page.
async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status}).`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${path} is not valid JSON.`);
  }
}

async function loadLevel(file) {
  if (!parsedLevels.has(file)) {
    const path = `levels/${file}`;
    const json = await loadJson(path);
    try {
      parsedLevels.set(file, parseLevel(json, levelIndex.palette));
    } catch (error) {
      throw new Error(`${path}: ${error.message}`);
    }
  }
  return parsedLevels.get(file);
}

function setGame(newGame) {
  game = newGame;
  renderer.setGame(newGame, levelIndex?.palette);
}

function showMenu() {
  screenChange++;
  setGame(null);
  ui.showMenu();
}

function showLevelSelect() {
  screenChange++;
  setGame(null);
  ui.showLevelSelect(levelIndex.levels.length, (i) => isUnlocked(levelIndex.levels, i));
}

async function startLevel(index) {
  const ticket = ++screenChange;
  const file = levelIndex.levels[index];
  let level;
  try {
    level = await loadLevel(file);
  } catch (error) {
    if (ticket !== screenChange) return; // player went elsewhere: no error panel over that screen
    setGame(null);
    ui.showError(error.message, true);
    return;
  }
  if (ticket !== screenChange) return; // player pressed Menu or picked another level meanwhile
  current = { index, file, level };
  restartLevel();
}

// Always a brand-new Game built from the parsed level data: nothing from the old game survives.
function restartLevel() {
  screenChange++; // e.g. Replay pressed while Next was still loading: Replay wins
  setGame(new Game(current.level));
  ui.showHud(current.level.name);
  updateHud();
}

function updateHud() {
  ui.updateHud(game.lotCars().length, game.holder.length, game.holderSize);
}

// Pointer Events cover mouse, touch and pen with one API.
function onPointerDown(event) {
  if (!game || game.state !== 'playing' || !event.isPrimary || event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const cell = renderer.cellAt(event.clientX - rect.left, event.clientY - rect.top);
  if (!cell) return;

  // The game state is already updated; the renderer only plays the animation.
  const result = game.tap(cell.col, cell.row);
  if (result.type === 'blocked') {
    renderer.shake(result.carId);
    sfx.blocked();
  }
  if (result.type !== 'moved') return;
  sfx.tap();
  renderer.onCarMoved(result);
  updateHud();
  if (result.state !== 'playing') showResultWhenIdle(game);
}

// The rules decide win/lose at once; the panel waits until the cars stop moving.
function showResultWhenIdle(finishedGame) {
  const check = () => {
    if (game !== finishedGame) return; // player restarted or left meanwhile
    if (renderer.isBusy()) {
      requestAnimationFrame(check);
      return;
    }
    setTimeout(() => {
      if (game === finishedGame) showResult();
    }, CONFIG.UI.END_PANEL_DELAY_MS);
  };
  check();
}

function showResult() {
  if (game.state === 'won') {
    saveWonLevel(current.file);
    sfx.win();
    ui.showWin(current.index + 1 < levelIndex.levels.length);
  } else {
    sfx.lose();
    vibrate(CONFIG.VIBRATE.LOSE_PATTERN);
    ui.showLose(game.loseReason);
  }
}

function toggleMute() {
  setMuted(!isMuted());
  ui.setMuted(isMuted());
  unlockAudio();
}

// Phone buzz where supported (not on iPhone Safari or desktops). Mute silences it too.
function vibrate(pattern) {
  if (!isMuted() && navigator.vibrate) navigator.vibrate(pattern);
}

async function boot() {
  try {
    levelIndex = await loadJson('levels/index.json');
    const { palette, levels } = levelIndex ?? {};
    if (!palette || typeof palette !== 'object' || !Array.isArray(levels) || levels.length === 0) {
      throw new Error('levels/index.json needs a "palette" object and a non-empty "levels" array.');
    }
  } catch (error) {
    ui.showError(error.message, false);
    return;
  }
  showMenu();
}

window.addEventListener('resize', () => renderer.resize());
// Browsers start audio only inside a "user activation" event. A finger's pointerdown does NOT
// count (pointerup, touchend, click and keydown do), so listen to all of them. They stay on
// for the whole visit: iPhones pause audio after a call or alarm, and the next tap resumes it.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(type, unlockAudio);
}
canvas.addEventListener('pointerdown', onPointerDown);
renderer.resize(); // the frame loop starts when a level starts (renderer.setGame)
boot();
