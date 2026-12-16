// Sound effects synthesized with the Web Audio API: no audio files to load.
// Like AudioSource.PlayOneShot in Unity, but each sound is built from oscillators when played.
// The note recipes live in CONFIG.AUDIO.SOUNDS.
import { CONFIG } from '../config.js';

const { AUDIO } = CONFIG;
const SILENT = 0.0001; // exponential ramps cannot reach 0, so fade to "almost nothing"

let context = null; // one AudioContext for the whole page, created on the first gesture
let muted = readMuted();

function readMuted() {
  try {
    return localStorage.getItem(AUDIO.MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(AUDIO.MUTE_STORAGE_KEY, String(value));
  } catch {
    // Storage blocked: the setting lasts until the page is closed.
  }
}

// Browsers only start audio inside a user gesture, so main.js calls this from tap and click events.
// A sound played before that waits in the paused context and plays as soon as it resumes.
export function unlockAudio() {
  if (!muted) getContext();
}

function getContext() {
  if (!context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null; // no Web Audio: play nothing
    context = new AudioContextClass();
  }
  // 'suspended' = not started yet; 'interrupted' = iOS paused it (phone call, alarm).
  if (context.state !== 'running') context.resume();
  return context;
}

function play(name) {
  if (muted) return;
  const audio = getContext();
  if (!audio) return;
  for (const note of AUDIO.SOUNDS[name]) playNote(audio, audio.currentTime, note);
}

// One note: an oscillator (the tone) through a gain node (the volume envelope) to the speakers.
function playNote(audio, now, { freq, to = freq, at = 0, length, type = 'sine', volume = 1 }) {
  const start = now + at;
  const end = start + length;

  const oscillator = audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(freq, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, end);

  const gain = audio.createGain();
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.exponentialRampToValueAtTime(AUDIO.MASTER_VOLUME * volume, start + AUDIO.ATTACK);
  gain.gain.exponentialRampToValueAtTime(SILENT, end);

  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(end);
}

export const sfx = {
  tap: () => play('tap'),
  blocked: () => play('blocked'),
  match: () => play('match'),
  win: () => play('win'),
  lose: () => play('lose'),
};
