// Sound effects synthesized with the Web Audio API: no audio files to load.
// Like AudioSource.PlayOneShot in Unity, but each sound is built from oscillators when played.
// The note recipes live in CONFIG.AUDIO.SOUNDS.
//
// Every note goes through one master gain node before the speakers, like an Audio Mixer group:
//   oscillator -> note envelope -> master (player volume) -> speakers
// Changing the master gain changes the loudness of everything at once, even notes already playing.
import { CONFIG } from '../config.js';

const { AUDIO } = CONFIG;
const SILENT = 0.0001; // exponential ramps cannot reach 0, so fade to "almost nothing"

let context = null; // one AudioContext for the whole page, created on the first gesture
let master = null; // the master GainNode, created with the context
let muted = readStored(AUDIO.MUTE_STORAGE_KEY, false);
let volume = readStored(AUDIO.VOLUME_STORAGE_KEY, AUDIO.DEFAULT_VOLUME); // player setting, 0..1

function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return typeof value === typeof fallback && (typeof value !== 'number' || (value >= 0 && value <= 1))
      ? value
      : fallback;
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the setting lasts until the page is closed.
  }
}

export function isMuted() {
  return muted;
}

export function getVolume() {
  return volume;
}

// No sound at all: muted, or the slider at 0. Vibration follows the same switch.
export function isSilent() {
  return muted || volume === 0;
}

// Muting keeps the volume, so unmuting brings back the level the player chose.
export function setMuted(value) {
  muted = value;
  store(AUDIO.MUTE_STORAGE_KEY, value);
  applyVolume();
}

export function setVolume(value) {
  volume = Math.min(1, Math.max(0, value));
  store(AUDIO.VOLUME_STORAGE_KEY, volume);
  applyVolume();
}

// Ears hear loudness on a curve, so a linear slider feels "all loud" in its top half.
// Squaring the slider value makes each step sound like a similar change.
function masterGain() {
  return isSilent() ? 0 : volume * volume;
}

function applyVolume() {
  if (!master) return; // no sound played yet: the context will start with the right volume
  // Glide over VOLUME_FADE seconds instead of jumping, so dragging the slider never clicks.
  master.gain.setTargetAtTime(masterGain(), context.currentTime, AUDIO.VOLUME_FADE);
}

// Browsers only start audio inside a user gesture, so main.js calls this from tap and click events.
// A sound played before that waits in the paused context and plays as soon as it resumes.
export function unlockAudio() {
  if (!isSilent()) getContext();
}

function getContext() {
  if (!context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null; // no Web Audio: play nothing
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = masterGain();
    master.connect(context.destination);
  }
  // 'suspended' = not started yet; 'interrupted' = iOS paused it (phone call, alarm).
  if (context.state !== 'running') context.resume();
  return context;
}

function play(name) {
  if (isSilent()) return;
  const audio = getContext();
  if (!audio) return;
  for (const note of AUDIO.SOUNDS[name]) playNote(audio, audio.currentTime, note);
}

// One note: an oscillator (the tone) through a gain node (its volume envelope) to the master.
function playNote(audio, now, { freq, to = freq, at = 0, length, type = 'sine', volume: noteVolume = 1 }) {
  const start = now + at;
  const end = start + length;

  const oscillator = audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(freq, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, end);

  const envelope = audio.createGain();
  envelope.gain.setValueAtTime(SILENT, start);
  envelope.gain.exponentialRampToValueAtTime(AUDIO.MASTER_VOLUME * noteVolume, start + AUDIO.ATTACK);
  envelope.gain.exponentialRampToValueAtTime(SILENT, end);

  oscillator.connect(envelope).connect(master);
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
