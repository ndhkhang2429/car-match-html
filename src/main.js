// Boot and flow: load levels/index.json, switch screens, create Games, wire input.
import { CONFIG } from './config.js';
import { parseLevel } from './core/level.js';
import { Game } from './core/game.js';
import { Renderer } from './render/renderer.js';
import { UI } from './ui/ui.js';
import {
  isUnlocked, hasWon, saveWonLevel, loadHearts, saveHearts, loadGold, saveGold, loadBoosters, saveBoosters,
} from './ui/progress.js';
import { fullHearts, updateHearts, msUntilNextHeart, spendHeart, refundHeart } from './core/hearts.js';
import { solveGame } from './core/solver.js';
import {
  sfx, isMuted, setMuted, getVolume, setVolume, isSilent, unlockAudio,
} from './audio/sfx.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const ui = new UI(document.getElementById('ui'), {
  play: showLevelSelect,
  openLevel: startLevel,
  restart: requestRestart,
  menu: requestMenu,
  next: () => startLevel(current.index + 1),
  refillHearts,
  toggleMute,
  setVolume: changeVolume,
  openSound,
  useBooster,
}, soundState());

// The renderer tells us when a triple pops on screen; sound and buzz happen at that moment.
renderer.onMatchPop = () => {
  sfx.match();
  vibrate(CONFIG.VIBRATE.MATCH_MS);
};

let levelIndex = null; // contents of levels/index.json: { palette, levels }
let current = null; // level being played: { index, file, level }
let game = null; // the running Game, or null on menus
const parsedLevels = new Map(); // file -> parsed level (read-only, shared by every restart)
let lastReward = 0; // gold earned by the last win, shown on the win panel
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
  startAttempt();
}

// One attempt costs one heart, taken now and given back on a win. Always a brand-new Game built
// from the parsed level data: nothing from the old game survives.
function startAttempt() {
  screenChange++; // e.g. Replay pressed while Next was still loading: Replay wins
  if (!takeHeart()) {
    setGame(null);
    ui.showNoHearts();
    return;
  }
  setGame(new Game(current.level));
  ui.showHud(current.level.name);
  updateHud();
}

// Restart and Menu buttons. Leaving a level after the first move counts as a loss, so ask first.
function requestRestart() {
  confirmIfPlaying(() => {
    leaveAttempt();
    startAttempt();
  });
}

function requestMenu() {
  confirmIfPlaying(() => {
    leaveAttempt();
    showMenu();
  });
}

function confirmIfPlaying(leave) {
  const playing = game && game.state === 'playing' && !untouched();
  if (playing) ui.showConfirmLeave(leave);
  else leave();
}

// The level is open but no car has left the lot yet.
function untouched() {
  return game !== null && game.state === 'playing' && game.parkedCars().length === game.cars.length;
}

// Leaving before the first move is free: the heart taken at the start comes back.
function leaveAttempt() {
  if (untouched()) giveHeartBack();
}

// HUD counts and booster buttons both follow the game state.
function updateHud() {
  ui.updateHud(game.parkedCars().length, game.holder.length, game.holderSize);
  updateBoosterBar();
}

// Pointer Events cover mouse, touch and pen with one API.
function onPointerDown(event) {
  if (!game || game.state !== 'playing' || !event.isPrimary || event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  // A car in the waiting row (eject booster) goes back into the holder.
  const waitingIndex = renderer.waitingAt(x, y);
  if (waitingIndex !== null) {
    afterMove(game.tapWaiting(waitingIndex));
    return;
  }

  const cell = renderer.cellAt(x, y);
  if (!cell) return;
  // The game state is already updated; the renderer only plays the animation.
  const result = game.tap(cell.col, cell.row);
  if (result.type === 'blocked') {
    renderer.shake(result.carId);
    sfx.blocked();
  }
  if (result.type === 'moved') afterMove(result);
}

function afterMove(result) {
  sfx.tap();
  renderer.onCarMoved(result);
  afterAction(result.state);
}

// After anything that changes the game: HUD, and the end of the level when the rules say so.
function afterAction(state) {
  updateHud();
  // Give the heart back the moment the rules say "won", before any animation: closing the tab
  // during the final animation must not cost the heart.
  if (state === 'won') {
    giveHeartBack();
    lastReward = rewardWin();
  }
  if (state !== 'playing') showResultWhenIdle(game);
}

// ---------- Boosters (rules in src/core/game.js, rule 11) ----------

// A booster button. Uses a free one if the player has any, otherwise buys one with gold.
// Nothing is spent when the booster cannot act (e.g. no shuffle that can still be won).
function useBooster(kind) {
  if (!game || game.state !== 'playing') return;
  const owned = loadBoosters()[kind];
  const price = CONFIG.BOOSTERS.PRICES[kind];
  if (owned === 0 && loadGold() < price) return;
  if (!runBooster(kind)) return;
  if (owned > 0) saveBoosters({ ...loadBoosters(), [kind]: owned - 1 });
  else spendGold(price);
  afterAction(game.state);
}

// Returns true when the booster changed the game.
function runBooster(kind) {
  if (kind === 'undo') {
    const move = game.undo();
    if (!move) return false;
    renderer.onUndo(move); // the car drives back the way it came
    sfx.tap();
    return true;
  }
  if (kind === 'eject') {
    if (!game.eject()) return false;
    renderer.resync();
    sfx.tap();
    return true;
  }
  if (kind === 'magnet') {
    const result = game.magnet();
    if (!result) return false;
    renderer.onMagnet(result);
    sfx.tap();
    return true;
  }
  // shuffle: only keep a color order that the solver can still win from here
  const winnable = (g) => solveGame(g, { maxStates: CONFIG.BOOSTERS.SHUFFLE_SOLVER_STATES }).solvable === true;
  if (!game.canShuffle() || !game.shuffle(Math.random, winnable)) {
    ui.toast('No winnable shuffle found. Nothing was used.');
    return false;
  }
  renderer.resync();
  sfx.tap();
  return true;
}

// What each booster button shows: uses left or price, and whether it can be pressed now.
function updateBoosterBar() {
  if (!game) return;
  const owned = loadBoosters();
  const gold = loadGold();
  const usable = {
    undo: game.canUndo(),
    shuffle: game.canShuffle(),
    eject: game.canEject(),
    magnet: game.canMagnet(),
  };
  const info = {};
  for (const kind of CONFIG.BOOSTERS.KINDS) {
    const price = CONFIG.BOOSTERS.PRICES[kind];
    info[kind] = { count: owned[kind], price, usable: usable[kind], affordable: gold >= price };
  }
  ui.updateBoosters(info);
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
    sfx.win();
    ui.showWin(current.index + 1 < levelIndex.levels.length, lastReward);
  } else {
    sfx.lose();
    vibrate(CONFIG.VIBRATE.LOSE_PATTERN);
    offerAfterLoss(game);
  }
}

// ---------- Gold (rule 10) ----------

// First win of a level: +WIN_REWARD gold. Replays of a cleared level earn nothing.
// Runs the moment the rules say "won", like the heart refund. Returns the gold earned.
function rewardWin() {
  const reward = hasWon(current.file) ? 0 : CONFIG.GOLD.WIN_REWARD;
  saveWonLevel(current.file);
  if (reward > 0) setGold(loadGold() + reward);
  return reward;
}

function setGold(amount) {
  saveGold(amount);
  ui.setGold(amount);
  updateBoosterBar(); // a booster may become affordable, or stop being affordable
}

// Returns false (and spends nothing) when the player cannot afford it.
function spendGold(price) {
  if (loadGold() < price) return false;
  setGold(loadGold() - price);
  return true;
}

// A lost level: first "more slots?" (only for a full holder, once per try), then "keep your heart?".
function offerAfterLoss(lostGame) {
  if (lostGame.canAddHolderSlots()) {
    ui.showOfferSlots(loadGold(), () => buyExtraSlots(lostGame), () => offerKeepHeart(lostGame));
  } else {
    offerKeepHeart(lostGame);
  }
}

function buyExtraSlots(lostGame) {
  if (game !== lostGame || !spendGold(CONFIG.GOLD.EXTRA_SLOTS_PRICE)) return;
  game.addHolderSlots(CONFIG.GOLD.EXTRA_SLOTS);
  renderer.computeLayout(); // the holder now has more slots: parked cars slide to their new place
  ui.showHud(current.level.name);
  updateHud();
  // Still no car can move? Then it is lost again (noMoves), and only "keep your heart" is offered.
  if (game.state !== 'playing') showResultWhenIdle(game);
}

function offerKeepHeart(lostGame) {
  if (game !== lostGame) return;
  ui.showOfferKeepHeart(
    loadGold(),
    () => {
      if (!spendGold(CONFIG.GOLD.KEEP_HEART_PRICE)) return;
      giveHeartBack(); // the heart taken at the start of this try comes back
      ui.showLose(lostGame.loseReason, true);
    },
    () => ui.showLose(lostGame.loseReason, false),
  );
}

// ---------- Sound settings (audio in src/audio/sfx.js, controls in src/ui/ui.js) ----------

function soundState() {
  return { volume: getVolume(), muted: isMuted() };
}

// Speaker button next to a slider: silent -> sound on, sound on -> muted (the volume is kept).
// It goes by what the icon shows: at volume 0 the icon is 🔇, so one tap must bring sound back.
function toggleMute() {
  if (isSilent()) {
    setMuted(false);
    if (getVolume() === 0) setVolume(CONFIG.AUDIO.DEFAULT_VOLUME);
  } else {
    setMuted(true);
  }
  ui.setSound(soundState());
  unlockAudio();
}

// Slider moved. `preview` is true when the finger or mouse is released: play a short test sound.
function changeVolume(value, preview) {
  if (isMuted()) setMuted(false); // moving the slider means "I want sound", like on a phone
  setVolume(value);
  ui.setSound(soundState());
  unlockAudio();
  if (preview) sfx.tap();
}

// HUD speaker button: show the Sound panel over the level; Done goes back to playing.
function openSound() {
  ui.showSoundPanel(() => ui.hidePanel());
}

// ---------- Hearts (rules in src/core/hearts.js, storage in src/ui/progress.js) ----------

// Applies the refills earned since the last check, saves them and updates every hearts line.
// Runs once a second, so the "next in 12:34" countdown ticks on screen.
function refreshHearts() {
  const now = Date.now();
  const saved = loadHearts();
  const state = updateHearts(saved, now);
  if (state.hearts !== saved.hearts || state.regenStart !== saved.regenStart) saveHearts(state);
  ui.setHearts({ hearts: state.hearts, max: CONFIG.HEARTS.MAX, msLeft: msUntilNextHeart(state, now) });
}

// Returns false when no heart is left.
function takeHeart() {
  if (!CONFIG.HEARTS.ENABLED) return true;
  const next = spendHeart(loadHearts(), Date.now());
  if (next === null) return false;
  saveHearts(next);
  refreshHearts();
  return true;
}

function giveHeartBack() {
  if (!CONFIG.HEARTS.ENABLED) return;
  saveHearts(refundHeart(loadHearts(), Date.now()));
  refreshHearts();
}

// "Refill hearts" on the out-of-hearts panel, so a reviewer is never locked out for 30 minutes.
function refillHearts() {
  saveHearts(fullHearts());
  refreshHearts();
  showLevelSelect();
}

// Phone buzz where supported (not on iPhone Safari or desktops). Mute or volume 0 silences it too.
function vibrate(pattern) {
  if (!isSilent() && navigator.vibrate) navigator.vibrate(pattern);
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
refreshHearts();
ui.setGold(loadGold());
setInterval(refreshHearts, 1000); // one timer for the whole visit (hearts refill and countdown)
boot();
