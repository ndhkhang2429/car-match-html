// All tunable constants live here. Other files import from this module
// instead of using magic numbers.

export const CONFIG = {
  // Game rules
  MATCH_COUNT: 3, // cars of one color that clear each other in the holder
  DEFAULT_HOLDER_SIZE: 7, // used when a level has no "holderSize"

  // Canvas
  BACKGROUND_COLOR: '#111827', // dark navy, same as the menu screens
  BACKGROUND_GLOW: 'rgba(245, 158, 11, 0.14)', // soft orange light at the top of the screen
  BACKGROUND_GRID: 'rgba(255, 255, 255, 0.04)', // faint garage-floor grid lines
  BACKGROUND_GRID_SIZE: 32,
  MAX_PIXEL_RATIO: 3, // cap devicePixelRatio so huge phone screens stay fast

  // Layout, in CSS pixels. Top to bottom: holder, main road, lot (with a ring road around it).
  LAYOUT: {
    PADDING: 16, // empty space at the screen edges
    HUD_HEIGHT: 52, // HUD bar height; ui.js passes it to styles.css as --hud-height
    BOOSTER_BAR_HEIGHT: 76, // booster buttons at the bottom; ui.js passes it as --booster-height
    WAITING_SCALE: 0.75, // waiting-row cars (above the holder) are this fraction of a holder slot
    SECTION_GAP: 12, // space between the holder and the main road
    MAX_SLOT_SIZE: 56, // holder slot size on wide screens
    SLOT_GAP: 6,
    ROAD_WIDTH: 28, // main road and the ring road around the lot
    MAX_CELL_SIZE: 72, // lot cell size on big screens
    EXIT_BAND: 8, // fence around the lot; exit gates are road-colored gaps in it
  },

  COLORS: {
    LOT: '#1e293b',
    CELL: '#4b5a70', // floor tiles alternate between CELL and CELL_ALT (checkerboard)
    CELL_ALT: '#435166',
    WALL: '#0f172a',
    WALL_EDGE: '#2a3547', // lighter top edge so walls look raised
    FENCE: '#0f172a',
    FENCE_LINE: '#facc15', // yellow line along the fence
    ROAD: '#374151',
    ROAD_EDGE: '#4b5563', // curb on both sides of the roads
    ROAD_LINE: '#facc15',
    SLOT: '#1e293b',
    SLOT_LINE: 'rgba(248, 250, 252, 0.35)', // painted parking-bay outline
    HIDDEN_CAR: '#64748b',
    SYMBOL: 'rgba(0, 0, 0, 0.45)',
    HIDDEN_TEXT: '#ffffff',
    CAR_SHADOW: 'rgba(0, 0, 0, 0.4)',
    CAR_OUTLINE: 'rgba(0, 0, 0, 0.35)',
    CAR_GLASS: 'rgba(219, 234, 254, 0.75)', // windshield
    CAR_SHINE: 'rgba(255, 255, 255, 0.25)', // highlight on the roof
    TUNNEL_ROOF: '#d4a373',
    TUNNEL: '#b5835a', // brown: must not look like any car color
    TUNNEL_MOUTH: '#2b1d12',
    TUNNEL_TEXT: '#ffffff',
  },

  // Car and tile shapes, as fractions of the cell (or slot) size.
  CAR: {
    INSET: 0.08, // gap between the car and its cell edge
    CORNER_RADIUS: 0.22,
    SYMBOL_SIZE: 0.5,
    TILE_INSET: 0.04, // gap between floor tiles
    SHADOW_DROP: 0.07, // shadow under the car, moved down by this fraction
    OUTLINE: 0.05, // outline width
    GLASS_TOP: 0.12, // windshield: top edge, height, side margin
    GLASS_HEIGHT: 0.2,
    GLASS_SIDE: 0.18,
    SYMBOL_Y: 0.6, // symbol center, measured from the top of the car (below the windshield)
    WALL_EDGE: 0.12, // raised top edge of a wall block
  },
  // Tunnels (rule 12), as fractions of the cell size.
  TUNNEL: {
    MOUTH: 0.3, // depth of the dark opening on the side the cars come out
    NUMBER_SIZE: 0.42,
    SPAWN_MS: 220, // a car sliding out of its tunnel
  },
  ROAD_DASH: [10, 8], // dashed center line: dash length, gap length
  ROAD_LINE_WIDTH: 2,
  ROAD_EDGE_WIDTH: 3,
  SLOT_LINE_WIDTH: 2,
  FENCE_LINE_WIDTH: 2,

  // Solver search budget (states), so a huge level cannot hang npm run check.
  SOLVER_MAX_STATES: 2_000_000,

  // A tapped car drives: lot -> gate -> ring road -> main road -> holder slot.
  // Ease-out: the car starts at twice this speed and slows down into its slot.
  DRIVE: {
    SPEED: 12, // average speed, cells per second
  },

  HOLDER: {
    SLIDE_RATE: 14, // how fast cars slide to a new slot (higher = snappier)
    POP_MS: 300, // matched cars grow a little, then shrink away, in this time
    POP_SCALE: 1.25, // biggest size during the pop
    POP_PEAK: 0.3, // fraction of POP_MS spent growing
  },

  // Small burst of colored squares from every matched car.
  PARTICLES: {
    PER_CAR: 10,
    SPEED_MIN: 80, // CSS pixels per second
    SPEED_MAX: 220,
    GRAVITY: 500, // CSS pixels per second squared
    LIFE_MS: 550,
    SIZE: 6,
  },

  AUDIO: {
    MASTER_VOLUME: 0.25, // loudness of a note at 100% player volume
    DEFAULT_VOLUME: 0.8, // player volume slider (0..1) for a new player
    VOLUME_STEP: 0.05, // slider steps of 5%
    VOLUME_FADE: 0.03, // seconds to glide to a new volume (no clicks while dragging)
    ATTACK: 0.01, // seconds to fade a note in (avoids clicks)
    MUTE_STORAGE_KEY: 'car-match-muted',
    VOLUME_STORAGE_KEY: 'car-match-volume',
    // Each sound is a list of notes: freq (Hz), optional slide `to` (Hz), start `at` and `length`
    // (seconds), oscillator `type`, relative `volume`.
    SOUNDS: {
      tap: [{ freq: 520, to: 780, length: 0.08, type: 'triangle' }],
      blocked: [{ freq: 150, to: 110, length: 0.16, type: 'square', volume: 0.5 }],
      match: [
        { freq: 660, length: 0.1, type: 'triangle' },
        { freq: 880, at: 0.07, length: 0.12, type: 'triangle' },
        { freq: 1320, at: 0.14, length: 0.2, type: 'triangle' },
      ],
      win: [
        { freq: 523, length: 0.2, type: 'triangle' },
        { freq: 659, at: 0.12, length: 0.2, type: 'triangle' },
        { freq: 784, at: 0.24, length: 0.2, type: 'triangle' },
        { freq: 1047, at: 0.36, length: 0.45, type: 'triangle' },
      ],
      lose: [
        { freq: 392, to: 330, length: 0.25, type: 'sawtooth', volume: 0.45 },
        { freq: 330, to: 196, at: 0.25, length: 0.5, type: 'sawtooth', volume: 0.45 },
      ],
    },
  },

  VIBRATE: {
    MATCH_MS: 30,
    LOSE_PATTERN: [80, 60, 120], // vibrate, pause, vibrate (ms)
  },

  // Lives. A heart is taken when a level starts and given back on a win, so losing - or leaving
  // a level after the first move (Restart, Menu, closing the tab) - costs one heart.
  HEARTS: {
    ENABLED: true, // false = unlimited play while developing
    MAX: 5,
    REGEN_MS: 30 * 60 * 1000, // one heart back every 30 minutes, also while the game is closed
    STORAGE_KEY: 'car-match-hearts', // localStorage key
  },

  // Gold: earned once per level (first win only), spent when a level is lost.
  GOLD: {
    START: 50, // a new player can try both offers on the first loss
    WIN_REWARD: 20, // first win of each level; replays earn nothing
    EXTRA_SLOTS: 3, // holder slots added by the "keep playing" offer (once per attempt)
    EXTRA_SLOTS_PRICE: 30,
    KEEP_HEART_PRICE: 20, // pay instead of losing the heart
    STORAGE_KEY: 'car-match-gold', // localStorage key
  },

  // Boosters (rule 11). A new player gets FREE of each; then one use costs PRICES[kind] gold.
  BOOSTERS: {
    KINDS: ['undo', 'shuffle', 'eject', 'magnet'], // order of the buttons
    FREE: 2,
    PRICES: { undo: 20, shuffle: 30, eject: 40, magnet: 50 },
    EJECT_COUNT: 2, // cars moved from the holder to the waiting row
    SHUFFLE_TRIES: 20, // random color orders tried before giving up
    SHUFFLE_SOLVER_STATES: 100_000, // search budget per try (keeps the tap responsive)
    STORAGE_KEY: 'car-match-boosters', // localStorage key
  },

  UI: {
    END_PANEL_DELAY_MS: 350, // pause after the last animation before the win/lose panel
    TOAST_MS: 2500, // how long a short message stays on screen
    PROGRESS_STORAGE_KEY: 'car-match-progress', // localStorage key for won levels
  },

  // Blocked car feedback
  SHAKE: {
    DURATION_MS: 250,
    AMPLITUDE: 0.08, // fraction of the cell size
    CYCLES: 4, // left-right wiggles during the shake
  },
};
