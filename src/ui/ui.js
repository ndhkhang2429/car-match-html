// DOM screens over the canvas: main menu, level select, HUD, win/lose panels, level errors.
// The UI never touches game rules: main.js tells it what to show, and it reports button clicks.
import { CONFIG } from '../config.js';

const LOSE_REASONS = {
  holderFull: 'The parking row is full and no three cars match.',
  noMoves: 'No car can reach an exit.',
};

export class UI {
  /**
   * @param root     element that holds every screen (#ui)
   * @param actions  { play, openLevel(index), restart, menu, next, toggleMute, refillHearts }
   *                 - called on button clicks
   * @param muted    sound state to show on the mute buttons at start
   */
  constructor(root, actions, muted) {
    this.actions = actions;
    this.muted = muted;
    this.heartsText = ''; // e.g. "♥ 4/5 · next in 12:34", set by setHearts()
    this.heartBadges = []; // every hearts line on screen, kept in sync like the mute buttons
    // One source of truth: the canvas layout keeps LAYOUT.HUD_HEIGHT free, and the CSS bar uses
    // the same number through the CSS variable --hud-height.
    root.style.setProperty('--hud-height', `${CONFIG.LAYOUT.HUD_HEIGHT}px`);
    this.muteButtons = []; // every mute button made so far (HUD + menus), kept in sync

    // Left: level name with the car counts under it. Right: icon buttons (labels hide on narrow screens).
    this.hudName = element('span', 'hud-name');
    this.hudStats = element('span', 'hud-stats');
    const info = element('div', 'hud-info');
    info.append(this.hudName, this.hudStats);
    this.hudMute = this.muteButton(); // stays in the HUD even while the HUD is hidden
    this.hud = element('div', 'hud');
    this.hud.append(
      info,
      this.hudMute,
      iconButton('↻', 'Restart', () => actions.restart()),
      iconButton('☰', 'Menu', () => actions.menu()),
    );

    this.layer = element('div', 'panel-layer'); // dark backdrop + one centered panel
    root.append(this.hud, this.layer);
    this.hud.hidden = true;
    this.layer.hidden = true;
  }

  showMenu() {
    this.hud.hidden = true;
    this.showPanel(
      element('h1', 'title', 'Car Match'),
      this.heartsBadge(),
      button('Play', () => this.actions.play(), 'primary'),
      this.muteButton(),
    );
  }

  /** @param info  { hearts, max, msLeft }  msLeft = ms until the next heart, null when full */
  setHearts({ hearts, max, msLeft }) {
    this.heartsText = `♥ ${hearts}/${max}` + (msLeft === null ? '' : ` · next in ${formatTime(msLeft)}`);
    for (const node of this.heartBadges) node.textContent = this.heartsText;
  }

  heartsBadge() {
    const node = element('p', 'hearts', this.heartsText);
    this.heartBadges = this.heartBadges.filter((other) => other.isConnected);
    this.heartBadges.push(node);
    return node;
  }

  // Tried to start a level with no heart left.
  showNoHearts() {
    this.hud.hidden = true;
    this.showPanel(
      element('h2', null, 'Out of hearts'),
      this.heartsBadge(),
      element('p', null, `One heart comes back every ${CONFIG.HEARTS.REGEN_MS / 60000} minutes.`),
      button('Refill hearts (for testing)', () => this.actions.refillHearts()),
      button('Menu', () => this.actions.menu()),
    );
  }

  // Restart or Menu in the middle of a level: leaving counts as a loss.
  showConfirmLeave(onLeave) {
    this.showPanel(
      element('h2', null, 'Leave this level?'),
      element('p', null, 'You will lose 1 heart, the same as losing.'),
      button('Keep playing', () => this.hidePanel(), 'primary'),
      button('Leave (−1 ♥)', onLeave),
    );
  }

  setMuted(muted) {
    this.muted = muted;
    for (const node of this.muteButtons) updateMuteButton(node, muted);
  }

  muteButton() {
    const node = button('', () => this.actions.toggleMute(), 'mute');
    updateMuteButton(node, this.muted);
    // Forget the buttons of menus that were closed (keep the HUD one), so the list stays tiny:
    // a closed menu's button is no longer in the page (isConnected = false).
    this.muteButtons = this.muteButtons.filter((other) => other.isConnected || other === this.hudMute);
    this.muteButtons.push(node);
    return node;
  }

  /** @param isUnlocked  (index) => boolean */
  showLevelSelect(levelCount, isUnlocked) {
    this.hud.hidden = true;
    const grid = element('div', 'level-grid');
    for (let i = 0; i < levelCount; i++) {
      const open = isUnlocked(i);
      const levelButton = button(open ? String(i + 1) : '🔒', () => this.actions.openLevel(i), 'level');
      levelButton.disabled = !open;
      levelButton.setAttribute('aria-label', `Level ${i + 1}${open ? '' : ' (locked)'}`);
      grid.append(levelButton);
    }
    this.showPanel(
      element('h2', null, 'Choose a level'),
      this.heartsBadge(),
      grid,
      button('Back', () => this.actions.menu()),
    );
  }

  // Playing: HUD on, no panel.
  showHud(levelName) {
    this.hudName.textContent = levelName;
    this.hud.hidden = false;
    this.hidePanel();
  }

  // Cars still parked in the lot, and how full the holder ("row") is.
  updateHud(inLot, inHolder, holderSize) {
    this.hudStats.textContent = `In lot: ${inLot} · Row: ${inHolder}/${holderSize}`;
  }

  showWin(hasNext) {
    this.showPanel(
      element('h2', null, 'Level cleared!'),
      this.heartsBadge(),
      hasNext ? button('Next', () => this.actions.next(), 'primary') : element('p', null, 'You beat every level.'),
      button('Replay', () => this.actions.restart()),
      button('Menu', () => this.actions.menu()),
    );
  }

  showLose(reason) {
    this.showPanel(
      element('h2', null, 'Stuck!'),
      element('p', null, LOSE_REASONS[reason] ?? 'No moves left.'),
      this.heartsBadge(),
      button('Retry', () => this.actions.restart(), 'primary'),
      button('Menu', () => this.actions.menu()),
    );
  }

  // Bad level data: show the validation message instead of crashing.
  showError(message, canGoBack) {
    this.hud.hidden = true;
    const children = [element('h2', null, 'Level data error'), element('pre', 'error-text', message)];
    if (canGoBack) children.push(button('Menu', () => this.actions.menu()));
    this.showPanel(...children);
  }

  showPanel(...children) {
    const panel = element('div', 'panel');
    panel.append(...children);
    this.layer.replaceChildren(panel);
    this.layer.hidden = false;
  }

  hidePanel() {
    this.layer.replaceChildren();
    this.layer.hidden = true;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// 754000 ms -> "12:34"
function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function updateMuteButton(node, muted) {
  node.textContent = muted ? '🔇' : '🔊';
  node.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  node.title = muted ? 'Turn sound on' : 'Turn sound off';
}

// A button with an icon and a text label; styles.css hides the label on narrow screens,
// and aria-label keeps the name for screen readers either way.
function iconButton(icon, label, onClick) {
  const node = button('', onClick, 'icon-button');
  node.append(element('span', 'icon', icon), element('span', 'label', label));
  node.setAttribute('aria-label', label);
  return node;
}

function button(label, onClick, className) {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', (event) => {
    // A mouse or finger click (detail = click count > 0) drops the focus, so a later Space/Enter
    // does not press this button again (e.g. restart by accident). Keyboard presses (detail = 0)
    // keep the focus, so keyboard players can still move between buttons with Tab.
    if (event.detail > 0) node.blur();
    onClick();
  });
  return node;
}
