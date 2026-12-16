// Player data saved in localStorage (like PlayerPrefs in Unity): won levels and hearts.
// Won levels are stored by file name, so reordering levels/index.json keeps progress per level.
import { CONFIG } from '../config.js';
import { sanitizeHearts } from '../core/hearts.js';

const KEY = CONFIG.UI.PROGRESS_STORAGE_KEY;
const HEARTS_KEY = CONFIG.HEARTS.STORAGE_KEY;

// Kept in memory too, so progress still works for this visit if storage is blocked (private mode).
let wonLevels = readWonLevels();

function readWonLevels() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveWonLevel(file) {
  if (wonLevels.includes(file)) return;
  wonLevels = [...wonLevels, file];
  try {
    localStorage.setItem(KEY, JSON.stringify(wonLevels));
  } catch {
    // Storage blocked or full: progress lasts until the page is closed.
  }
}

export function hasWon(file) {
  return wonLevels.includes(file);
}

// Level 1 is always open; any other level opens once the one before it is won.
export function isUnlocked(levelFiles, index) {
  return index === 0 || wonLevels.includes(levelFiles[index - 1]);
}

// Hearts state { hearts, regenStart } (see src/core/hearts.js). Same memory fallback as above.
let savedHearts = readHearts();

function readHearts() {
  try {
    return sanitizeHearts(JSON.parse(localStorage.getItem(HEARTS_KEY)));
  } catch {
    return sanitizeHearts(null);
  }
}

export function loadHearts() {
  return savedHearts;
}

export function saveHearts(state) {
  savedHearts = state;
  try {
    localStorage.setItem(HEARTS_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: hearts last until the page is closed.
  }
}

// Gold: a whole number >= 0. A new player (or unreadable data) starts with CONFIG.GOLD.START.
let savedGold = readGold();

function readGold() {
  try {
    const value = JSON.parse(localStorage.getItem(CONFIG.GOLD.STORAGE_KEY));
    return Number.isInteger(value) && value >= 0 ? value : CONFIG.GOLD.START;
  } catch {
    return CONFIG.GOLD.START;
  }
}

export function loadGold() {
  return savedGold;
}

export function saveGold(amount) {
  savedGold = amount;
  try {
    localStorage.setItem(CONFIG.GOLD.STORAGE_KEY, JSON.stringify(amount));
  } catch {
    // Storage blocked: gold lasts until the page is closed.
  }
}
