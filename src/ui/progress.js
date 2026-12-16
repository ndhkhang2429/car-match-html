// Which levels the player has won, saved in localStorage (like PlayerPrefs in Unity).
// Stored by level file name, so reordering levels/index.json keeps progress per level.
import { CONFIG } from '../config.js';

const KEY = CONFIG.UI.PROGRESS_STORAGE_KEY;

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

// Level 1 is always open; any other level opens once the one before it is won.
export function isUnlocked(levelFiles, index) {
  return index === 0 || wonLevels.includes(levelFiles[index - 1]);
}
