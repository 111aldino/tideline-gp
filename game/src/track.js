// Circuit geometry: bakes the control points into a dense closed centreline, then answers
// every spatial question the race asks — nearest point on the road, whether a car is on
// asphalt, how far around the lap it is, and where the start grid sits. Pure maths, no
// drawing and no browser, so physics, AI and lap counting all share one truth.
import { ROAD_HALF_WIDTH, SHOULDER_WIDTH, TRACK_CONTROL_POINTS, TRACK_SAMPLES } from './config.js';

/** One point on a closed Catmull-Rom spline through four neighbouring control points. */
function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Bakes the dense centreline: TRACK_SAMPLES points, each with position, unit tangent,
 * unit normal and the curvature ahead (used by the AI to brake early for the hairpin).
 * Index 0 sits on the start/finish line; indices grow in driving direction.
 */
export function buildCenterline() {
  const pts = TRACK_CONTROL_POINTS;
  const n = pts.length;
  const line = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const u = (i / TRACK_SAMPLES) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = pts[(seg - 1 + n) % n];
    const p1 = pts[seg];
    const p2 = pts[(seg + 1) % n];
    const p3 = pts[(seg + 2) % n];
    const [x, y] = catmullRomPoint(p0, p1, p2, p3, t);
    line.push({ x, y, tx: 1, ty: 0, nx: 0, ny: 1, curve: 0 });
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const a = line[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const b = line[(i + 1) % TRACK_SAMPLES];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    line[i].tx = dx / len;
    line[i].ty = dy / len;
    line[i].nx = -line[i].ty;
    line[i].ny = line[i].tx;
  }
  // Curvature: how sharply the tangent turns over the next stretch, 0 (straight) to ~1 (hairpin).
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const here = line[i];
    const ahead = line[(i + 18) % TRACK_SAMPLES];
    const dot = here.tx * ahead.tx + here.ty * ahead.ty;
    here.curve = Math.min(1, Math.max(0, 1 - dot));
  }
  // Total length, for progress readouts.
  let length = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const a = line[i];
    const b = line[(i + 1) % TRACK_SAMPLES];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { points: line, length, count: TRACK_SAMPLES };
}

/**
 * The nearest centreline sample to (x, y), searching outward from a hint index so a moving
 * car costs a small window scan, not a full lap scan. Returns index, the point, and the
 * signed lateral offset (positive = left of travel direction).
 */
export function nearestTrackPoint(track, x, y, hintIndex) {
  const count = track.count;
  let best = hintIndex;
  let bestDist = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const idx = ((hintIndex + k) % count + count) % count;
    const p = track.points[idx];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = idx;
    }
  }
  // If the window missed (teleport, first frame), fall back to a full scan once.
  if (bestDist > 240 * 240) {
    for (let idx = 0; idx < count; idx += 1) {
      const p = track.points[idx];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    }
  }
  const point = track.points[best];
  const lateral = (x - point.x) * point.nx + (y - point.y) * point.ny;
  return { index: best, point, lateral, distance: Math.sqrt(bestDist) };
}

/** True when the point is on asphalt (within the road half-width of the centreline). */
export function isOnRoad(track, x, y, hintIndex) {
  return nearestTrackPoint(track, x, y, hintIndex).distance <= ROAD_HALF_WIDTH;
}

/** True when the point is on the packed shoulder just past the kerb. */
export function isOnShoulder(track, x, y, hintIndex) {
  return nearestTrackPoint(track, x, y, hintIndex).distance <= ROAD_HALF_WIDTH + SHOULDER_WIDTH;
}

/**
 * Unwrapped lap progress in samples: given the previous wrapped index and the new one,
 * returns the signed step that keeps progress continuous across the start line.
 * Shortcuts cannot gain progress because the nearest point must still be travelled to.
 */
export function progressStep(previousIndex, nextIndex, count) {
  let delta = nextIndex - previousIndex;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  return delta;
}

/**
 * The four grid slots behind the start line: two rows of two, staggered, facing along
 * the tangent. Slot 0 is pole position (front-left).
 */
export function startGridPositions(track) {
  const slots = [];
  const rows = [26, 62];
  const lanes = [-24, 24];
  for (let row = 0; row < 2; row += 1) {
    for (let lane = 0; lane < 2; lane += 1) {
      const back = rows[row];
      const idx = ((track.count - Math.round(back / 4.6)) % track.count + track.count) % track.count;
      const p = track.points[idx];
      slots.push({
        x: p.x + p.nx * lanes[lane],
        y: p.y + p.ny * lanes[lane],
        angle: Math.atan2(p.ty, p.tx),
        index: idx,
      });
    }
  }
  return slots;
}

/** A point `ahead` samples in front of `index`, pushed sideways by `laneOffset`. */
export function lookaheadPoint(track, index, ahead, laneOffset) {
  const idx = ((index + ahead) % track.count + track.count) % track.count;
  const p = track.points[idx];
  return { x: p.x + p.nx * laneOffset, y: p.y + p.ny * laneOffset, index: idx, curve: p.curve };
}

/** The start/finish line segment across the road at index 0, for drawing and lap flashes. */
export function startFinishLine(track) {
  const p = track.points[0];
  return {
    x1: p.x - p.nx * ROAD_HALF_WIDTH, y1: p.y - p.ny * ROAD_HALF_WIDTH,
    x2: p.x + p.nx * ROAD_HALF_WIDTH, y2: p.y + p.ny * ROAD_HALF_WIDTH,
    cx: p.x, cy: p.y, tx: p.tx, ty: p.ty, nx: p.nx, ny: p.ny,
  };
}
