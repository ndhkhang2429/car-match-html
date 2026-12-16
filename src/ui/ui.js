// DOM screens over the canvas: main menu, level select, HUD, win/lose panels, level errors.
// The UI never touches game rules: main.js tells it what to show, and it reports button clicks.

const LOSE_REASONS = {
  holderFull: 'The parking row is full and no three cars match.',
  noMoves: 'No car can reach an exit.',
};

export class UI {
  /**
   * @param root     element that holds every screen (#ui)
   * @param actions  { play, openLevel(index), restart, menu, next } - called on button clicks
   */
  constructor(root, actions) {
    this.actions = actions;

    this.hudName = element('span', 'hud-name');
    this.hudCars = element('span', 'hud-cars');
    this.hud = element('div', 'hud');
    this.hud.append(
      this.hudName,
      this.hudCars,
      button('Restart', () => actions.restart()),
      button('Menu', () => actions.menu()),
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
      button('Play', () => this.actions.play(), 'primary'),
    );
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
    this.showPanel(element('h2', null, 'Choose a level'), grid, button('Back', () => this.actions.menu()));
  }

  // Playing: HUD on, no panel.
  showHud(levelName) {
    this.hudName.textContent = levelName;
    this.hud.hidden = false;
    this.hidePanel();
  }

  updateHud(carsLeft) {
    this.hudCars.textContent = `Cars left: ${carsLeft}`;
  }

  showWin(hasNext) {
    this.showPanel(
      element('h2', null, 'Level cleared!'),
      hasNext ? button('Next', () => this.actions.next(), 'primary') : element('p', null, 'You beat every level.'),
      button('Replay', () => this.actions.restart()),
      button('Menu', () => this.actions.menu()),
    );
  }

  showLose(reason) {
    this.showPanel(
      element('h2', null, 'Stuck!'),
      element('p', null, LOSE_REASONS[reason] ?? 'No moves left.'),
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

function button(label, onClick, className) {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
