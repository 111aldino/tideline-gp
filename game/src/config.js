// TIDELINE GP tuning in one place: the fixed 1280x720 logical playfield, the dusk tidal-flat
// palette, the three cars the player can pick, the rival colours, and the closed circuit's
// centreline control points. The renderer scales the playfield to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step in seconds: 60 updates a second whatever the display does. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const TOTAL_LAPS = 3;

/** Cars on the grid: the player plus three rivals. */
export const RACER_COUNT = 4;

/** Half the road width in logical pixels; beyond this from the centreline is tidal sand. */
export const ROAD_HALF_WIDTH = 56;

/** How far past the road edge the packed shoulder still counts as drivable before the wall. */
export const SHOULDER_WIDTH = 26;

/**
 * The circuit as control points for a closed Catmull-Rom spline, in driving order.
 * Long bottom straight (start/finish), fast right-hand sweeper up the east side, a tight
 * hairpin in the north-east, a flowing north straight, a left-side chicane, and a wide
 * bottom-left sweeper back onto the straight. Asymmetric on purpose: easy to remember,
 * hard to take flat-out everywhere.
 */
export const TRACK_CONTROL_POINTS = [
  [640, 604], [880, 604], [1020, 588], [1104, 498], [1114, 378],
  [1058, 268], [1094, 168], [1008, 104], [902, 124], [858, 198],
  [758, 208], [658, 168], [558, 204], [468, 158], [378, 180],
  [320, 258], [362, 330], [298, 402], [214, 430], [184, 520],
  [262, 590], [420, 610],
];

/** Dense centreline samples the spline is baked into at boot. */
export const TRACK_SAMPLES = 720;

/**
 * The three player cars. Speeds are logical pixels per second; `grip` is how fast sideways
 * slide is killed each second (lower = driftier), `turnRate` is radians per second at speed.
 */
export const PLAYER_CARS = [
  {
    id: 'dart', name: 'DART', blurb: 'Featherweight. Leaps off the line, slides everywhere.',
    body: '#ffd23f', trim: '#7a4a00', length: 34, width: 16, spoiler: 'low',
    // Tuned drifty but recoverable: low grip rewards handbrake slides in the chicane.
    topSpeed: 354, accel: 268, brake: 340, reverseTop: 90, grip: 3.0, turnRate: 3.1,
  },
  {
    id: 'bulwark', name: 'BULWARK', blurb: 'Heavy hauler. Slow to turn, fastest down the straight.',
    body: '#4fc3f7', trim: '#0d3b54', length: 42, width: 20, spoiler: 'wing',
    topSpeed: 392, accel: 208, brake: 318, reverseTop: 80, grip: 4.6, turnRate: 2.35,
  },
  {
    id: 'minnow', name: 'MINNOW', blurb: 'Balanced and planted. Forgiving in the chicane.',
    body: '#7be495', trim: '#14532d', length: 37, width: 18, spoiler: 'fin',
    topSpeed: 368, accel: 238, brake: 352, reverseTop: 86, grip: 5.6, turnRate: 2.72,
  },
];

/** Rival liveries and driving temperaments, matched to the three silhouettes in rotation. */
export const RIVAL_STYLES = [
  { name: 'RUE', body: '#ff6b9d', trim: '#5c1030', style: 'aggressive', laneOffset: -14 },
  { name: 'SOL', body: '#f5f0e6', trim: '#6b5d3f', style: 'smooth', laneOffset: 10 },
  { name: 'VEX', body: '#b388ff', trim: '#2d1657', style: 'reckless', laneOffset: 0 },
];

/** Dusk tidal-flat palette: wet sand, shallow water, dark asphalt, red-white kerbs. */
export const PALETTE = {
  water: '#1d5c63',
  waterLight: '#2a7f86',
  sand: '#6e5648',
  sandWet: '#57433c',
  sandDry: '#8a6f5c',
  asphalt: '#33373f',
  asphaltEdge: '#262a31',
  kerbRed: '#d64541',
  kerbWhite: '#f2ede4',
  centreLine: '#e8d9a0',
  startDark: '#14161a',
  startLight: '#f5f2ea',
  tireStack: '#1e2126',
  panel: 'rgba(18, 16, 28, 0.86)',
  panelEdge: '#e8d9a0',
  text: '#f7f3e8',
  muted: '#c9bda6',
  accent: '#ffd23f',
  good: '#7be495',
  warn: '#ff8a5c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'tideline-gp.best-total';

/** Physics constants shared by every car. */
export const PHYSICS = {
  drag: 0.55,
  rollingDrag: 14,
  offRoadDrag: 2.4,
  offRoadTopFactor: 0.42,
  handbrakeGrip: 0.55,
  handbrakeDrag: 1.1,
  scrapeSlow: 0.62,
  carBounce: 0.45,
  speedToKmh: 0.62,
};

/** Countdown length in seconds, lights shown one per second. */
export const COUNTDOWN_SECONDS = 3;
