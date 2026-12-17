// DOM screens over the canvas: main menu, level select, HUD, win/lose panels, level errors.
// The UI never touches game rules: main.js tells it what to show, and it reports button clicks.
import { CONFIG } from '../config.js';

const LOSE_REASONS = {
  holderFull: 'The parking row is full and no three cars match.',
  noMoves: 'No car can reach an exit.',
};

// Booster buttons at the bottom, in CONFIG.BOOSTERS.KINDS order.
const BOOSTER_LOOK = {
  undo: { icon: '↶', name: 'Undo last move' },
  shuffle: { icon: '⇄', name: 'Shuffle colors' },
  eject: { icon: '⏏', name: 'Push 2 cars out of the row' },
  magnet: { icon: '🧲', name: 'Magnet: complete a triple' },
};

export class UI {
  /**
   * @param root     element that holds every screen (#ui)
   * @param actions  { play, openLevel(index), restart, menu, next, refillHearts,
   *                   toggleMute, setVolume(value 0..1, preview), openSound, useBooster(kind) }
   *                 - called by the UI
   * @param sound    { volume, muted } to show at start
   */
  constructor(root, actions, sound) {
    this.actions = actions;
    this.sound = sound;
    this.heartsText = ''; // e.g. "♥ 4/5 · next in 12:34", set by setHearts()
    this.goldText = ''; // e.g. "● 50", set by setGold()
    this.wallets = []; // every wallet line on screen (hearts + gold), kept in sync
    this.volumeControls = []; // every volume control on screen, kept in sync the same way
    // One source of truth: the canvas layout keeps LAYOUT.HUD_HEIGHT free, and the CSS bar uses
    // the same number through the CSS variable --hud-height.
    root.style.setProperty('--hud-height', `${CONFIG.LAYOUT.HUD_HEIGHT}px`);
    root.style.setProperty('--booster-height', `${CONFIG.LAYOUT.BOOSTER_BAR_HEIGHT}px`);

    // Left: level name with the car counts under it. Right: icon buttons (labels hide on narrow screens).
    this.hudName = element('span', 'hud-name');
    this.hudStats = element('span', 'hud-stats');
    const info = element('div', 'hud-info');
    info.append(this.hudName, this.hudStats);
    // The HUD has no room for a slider: its speaker button opens the Sound panel instead.
    this.hudSpeaker = button('', () => actions.openSound(), 'speaker');
    updateSpeaker(this.hudSpeaker, this.sound, 'Sound settings');
    this.hud = element('div', 'hud');
    this.hud.append(
      info,
      this.hudSpeaker,
      iconButton('↻', 'Restart', () => actions.restart()),
      iconButton('☰', 'Menu', () => actions.menu()),
    );

    // Booster bar at the bottom: a round button per booster with a badge (uses left, or the price).
    this.boosterBar = element('div', 'booster-bar');
    this.boosterButtons = {};
    for (const kind of CONFIG.BOOSTERS.KINDS) {
      const node = button('', () => actions.useBooster(kind), 'booster');
      node.append(element('span', 'icon', BOOSTER_LOOK[kind].icon), element('span', 'badge', ''));
      this.boosterButtons[kind] = node;
      this.boosterBar.append(node);
    }

    this.toastNode = element('div', 'toast'); // short messages, e.g. "No shuffle found"
    this.toastNode.setAttribute('role', 'status');

    this.layer = element('div', 'panel-layer'); // dark backdrop + one centered panel
    root.append(this.hud, this.boosterBar, this.toastNode, this.layer);
    this.showPlayBars(false);
    this.layer.hidden = true;
    this.toastNode.hidden = true;
  }

  // HUD at the top and booster bar at the bottom are only shown while a level is open.
  showPlayBars(visible) {
    this.hud.hidden = !visible;
    this.boosterBar.hidden = !visible;
  }

  /**
   * @param info  kind -> { count, price, usable, affordable }
   *   count: uses owned; usable: the booster can act right now; affordable: enough gold to buy one
   */
  updateBoosters(info) {
    for (const kind of CONFIG.BOOSTERS.KINDS) {
      const { count, price, usable, affordable } = info[kind];
      const node = this.boosterButtons[kind];
      const owned = count > 0;
      node.querySelector('.badge').textContent = owned ? String(count) : `● ${price}`;
      node.classList.toggle('buy', !owned);
      node.disabled = !usable || (!owned && !affordable);
      const name = BOOSTER_LOOK[kind].name;
      node.setAttribute('aria-label', owned ? `${name} (${count} left)` : `${name} (buy for ${price} gold)`);
      node.title = node.getAttribute('aria-label');
    }
  }

  // A short message above the booster bar for a couple of seconds.
  toast(message) {
    this.toastNode.textContent = message;
    this.toastNode.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toastNode.hidden = true; }, CONFIG.UI.TOAST_MS);
  }

  // Title screen: big logo and Play. Hearts and gold are shown on the level select instead.
  showMenu() {
    this.showPlayBars(false);
    const footer = element('div', 'screen-footer');
    footer.append(this.volumeControl());
    this.showScreen(
      'menu',
      element('h1', 'logo', 'Car Match'),
      button('Play', () => this.actions.play(), 'turbo big'),
      footer,
    );
  }

  // Opened from the HUD speaker button during a level.
  showSoundPanel(onDone) {
    this.showPanel(element('h2', null, 'Sound'), this.volumeControl(), button('Done', onDone, 'primary'));
  }

  /** @param sound  { volume, muted } - updates every speaker icon and slider on screen */
  setSound(sound) {
    this.sound = sound;
    updateSpeaker(this.hudSpeaker, sound, 'Sound settings');
    for (const control of this.volumeControls) {
      updateSpeaker(control.speaker, sound);
      control.slider.value = String(Math.round(sound.volume * 100));
      control.percent.textContent = `${Math.round(sound.volume * 100)}%`;
    }
  }

  // [speaker] ----o------ 80%   The speaker mutes/unmutes; the slider sets the volume.
  volumeControl() {
    const speaker = button('', () => this.actions.toggleMute(), 'speaker');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = String(CONFIG.AUDIO.VOLUME_STEP * 100);
    slider.setAttribute('aria-label', 'Volume');
    // 'input' fires while dragging (live volume); 'change' fires on release (play a test sound).
    slider.addEventListener('input', () => this.actions.setVolume(Number(slider.value) / 100, false));
    slider.addEventListener('change', () => this.actions.setVolume(Number(slider.value) / 100, true));
    const percent = element('span', 'percent');

    const node = element('div', 'volume');
    node.append(speaker, slider, percent);
    this.volumeControls = this.volumeControls.filter((other) => other.node.isConnected);
    const control = { node, speaker, slider, percent };
    this.volumeControls.push(control);
    this.setSound(this.sound); // fill in the current values
    return node;
  }

  /** @param info  { hearts, max, msLeft }  msLeft = ms until the next heart, null when full */
  setHearts({ hearts, max, msLeft }) {
    this.heartsText = `♥ ${hearts}/${max}` + (msLeft === null ? '' : ` · next in ${formatTime(msLeft)}`);
    for (const wallet of this.wallets) wallet.hearts.textContent = this.heartsText;
  }

  setGold(gold) {
    this.goldText = `● ${gold}`;
    for (const wallet of this.wallets) wallet.gold.textContent = this.goldText;
  }

  // One line "♥ 4/5 · next in 12:34   ● 50" for menus and panels.
  walletBadge() {
    const hearts = element('span', 'hearts', this.heartsText);
    const gold = element('span', 'gold', this.goldText);
    const node = element('p', 'wallet');
    node.append(hearts, gold);
    this.wallets = this.wallets.filter((other) => other.node.isConnected);
    this.wallets.push({ node, hearts, gold });
    return node;
  }

  // Lost because the holder is full: pay for more slots and keep playing?
  showOfferSlots(gold, onBuy, onSkip) {
    const { EXTRA_SLOTS, EXTRA_SLOTS_PRICE } = CONFIG.GOLD;
    this.showOffer({
      title: 'Out of space!',
      text: `Add ${EXTRA_SLOTS} more slots to the row and keep playing. Offered once per try.`,
      buyLabel: `Add ${EXTRA_SLOTS} slots`, price: EXTRA_SLOTS_PRICE, gold, onBuy,
      skipLabel: 'No thanks', onSkip,
    });
  }

  // The level is lost: pay so the loss does not cost a heart?
  showOfferKeepHeart(gold, onBuy, onSkip) {
    this.showOffer({
      title: 'Keep your heart?',
      text: 'This try is over. Pay gold and you will not lose a heart for it.',
      buyLabel: 'Keep my heart', price: CONFIG.GOLD.KEEP_HEART_PRICE, gold, onBuy,
      skipLabel: 'No, lose 1 ♥', onSkip,
    });
  }

  // Shared layout of both offers. Not enough gold: the buy button stays visible but disabled.
  showOffer({ title, text, buyLabel, price, gold, onBuy, skipLabel, onSkip }) {
    const buy = button(`${buyLabel} (${price} ●)`, onBuy, 'primary');
    const children = [element('h2', null, title), element('p', null, text), this.walletBadge(), buy];
    if (gold < price) {
      buy.disabled = true;
      children.push(element('p', 'note', `You need ${price - gold} more gold.`));
    }
    children.push(button(skipLabel, onSkip));
    this.showPanel(...children);
  }

  // Tried to start a level with no heart left.
  showNoHearts() {
    this.showPlayBars(false);
    this.showPanel(
      element('h2', null, 'Out of hearts'),
      this.walletBadge(),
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

  /** @param isUnlocked  (index) => boolean */
  showLevelSelect(levelCount, isUnlocked) {
    this.showPlayBars(false);
    const grid = element('div', 'level-grid');
    for (let i = 0; i < levelCount; i++) {
      const open = isUnlocked(i);
      const levelButton = button(open ? String(i + 1) : '🔒', () => this.actions.openLevel(i), 'level');
      levelButton.disabled = !open;
      levelButton.setAttribute('aria-label', `Level ${i + 1}${open ? '' : ' (locked)'}`);
      grid.append(levelButton);
    }
    // Top bar: Back on the left, hearts and gold as chips on the right.
    const topBar = element('div', 'top-bar');
    topBar.append(button('‹ Back', () => this.actions.menu(), 'back'), this.walletBadge());
    this.showScreen('levels', topBar, element('h2', 'screen-title', 'Choose a level'), grid);
  }

  // Playing: HUD on, no panel.
  showHud(levelName) {
    this.hudName.textContent = levelName;
    this.showPlayBars(true);
    this.hidePanel();
  }

  // Cars still parked in the lot, and how full the holder ("row") is.
  updateHud(inLot, inHolder, holderSize) {
    this.hudStats.textContent = `In lot: ${inLot} · Row: ${inHolder}/${holderSize}`;
  }

  /** @param reward  gold earned now (0 when the level was already cleared before) */
  showWin(hasNext, reward) {
    this.showPanel(
      element('h2', null, 'Level cleared!'),
      element('p', reward > 0 ? 'reward' : 'note',
        reward > 0 ? `+${reward} ● for your first clear` : 'Already cleared before: no gold this time.'),
      this.walletBadge(),
      hasNext ? button('Next', () => this.actions.next(), 'primary') : element('p', null, 'You beat every level.'),
      button('Replay', () => this.actions.restart()),
      button('Menu', () => this.actions.menu()),
    );
  }

  /** @param heartKept  true when the player paid gold so this loss costs no heart */
  showLose(reason, heartKept) {
    this.showPanel(
      element('h2', null, 'Stuck!'),
      element('p', null, LOSE_REASONS[reason] ?? 'No moves left.'),
      element('p', 'note', heartKept ? 'Your heart is safe.' : 'This try cost 1 heart.'),
      this.walletBadge(),
      button('Retry', () => this.actions.restart(), 'primary'),
      button('Menu', () => this.actions.menu()),
    );
  }

  // Bad level data: show the validation message instead of crashing.
  showError(message, canGoBack) {
    this.showPlayBars(false);
    const children = [element('h2', null, 'Level data error'), element('pre', 'error-text', message)];
    if (canGoBack) children.push(button('Menu', () => this.actions.menu()));
    this.showPanel(...children);
  }

  // A card in the middle of the screen, over a dimmed game (win, lose, offers...).
  showPanel(...children) {
    const panel = element('div', 'panel');
    panel.append(...children);
    this.layer.replaceChildren(panel);
    this.layer.hidden = false;
  }

  // A full-screen page with its own background (main menu, level select).
  showScreen(name, ...children) {
    const screen = element('div', `screen ${name}`);
    screen.append(...children);
    this.layer.replaceChildren(screen);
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

// Speaker icon follows the level: 🔇 off, 🔈 low, 🔉 medium, 🔊 loud.
// `label` replaces the default screen-reader name (the HUD button opens a panel instead of muting).
function updateSpeaker(node, { volume, muted }, label) {
  const off = muted || volume === 0;
  node.textContent = off ? '🔇' : volume < 0.34 ? '🔈' : volume < 0.67 ? '🔉' : '🔊';
  node.setAttribute('aria-label', label ?? (off ? 'Sound off, tap to turn on' : 'Sound on, tap to mute'));
  node.title = label ?? (off ? 'Turn sound on' : 'Mute');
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
