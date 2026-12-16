// All tunable constants live here. Other files import from this module
// instead of using magic numbers.

export const CONFIG = {
  // Game rules
  MATCH_COUNT: 3, // cars of one color that clear each other in the holder
  DEFAULT_HOLDER_SIZE: 7, // used when a level has no "holderSize"

  // Canvas
  BACKGROUND_COLOR: '#2b2b2b',
  MAX_PIXEL_RATIO: 3, // cap devicePixelRatio so huge phone screens stay fast

  // Layout, in CSS pixels. Top to bottom: holder, main road, lot (with a ring road around it).
  LAYOUT: {
    PADDING: 16, // empty space at the screen edges
    HUD_HEIGHT: 52, // space kept free at the top for the HUD bar (DOM, see styles.css)
    SECTION_GAP: 12, // space between the holder and the main road
    MAX_SLOT_SIZE: 56, // holder slot size on wide screens
    SLOT_GAP: 6,
    ROAD_WIDTH: 28, // main road and the ring road around the lot
    MAX_CELL_SIZE: 72, // lot cell size on big screens
    EXIT_BAND: 8, // fence around the lot; exit gates are road-colored gaps in it
  },

  COLORS: {
    LOT: '#3a3f47',
    CELL: '#454b55',
    WALL: '#1c1f24',
    FENCE: '#1c1f24',
    ROAD: '#55595f',
    ROAD_LINE: '#d8d8d8',
    SLOT: '#3a3f47',
    HIDDEN_CAR: '#7f8c8d',
    SYMBOL: 'rgba(0, 0, 0, 0.45)',
    HIDDEN_TEXT: '#ffffff',
  },

  // Car and tile shapes, as fractions of the cell (or slot) size.
  CAR: {
    INSET: 0.08, // gap between the car and its cell edge
    CORNER_RADIUS: 0.22,
    SYMBOL_SIZE: 0.5,
    TILE_INSET: 0.04, // gap between floor tiles
  },
  ROAD_DASH: [10, 8], // dashed center line: dash length, gap length

  // A tapped car drives: lot -> gate -> ring road -> main road -> holder slot.
  DRIVE: {
    SPEED: 14, // cells per second
  },

  HOLDER: {
    SLIDE_RATE: 14, // how fast cars slide to a new slot (higher = snappier)
    CLEAR_MS: 250, // matched cars shrink away in this time
  },

  UI: {
    END_PANEL_DELAY_MS: 350, // pause after the last animation before the win/lose panel
    PROGRESS_STORAGE_KEY: 'car-match-progress', // localStorage key for won levels
  },

  // Blocked car feedback
  SHAKE: {
    DURATION_MS: 250,
    AMPLITUDE: 0.08, // fraction of the cell size
    CYCLES: 4, // left-right wiggles during the shake
  },
};
