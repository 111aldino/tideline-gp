// Drawing only: race state in, pixels out. The whole circuit fits one 1280x720 frame,
// so the backdrop and road are baked once into an offscreen canvas and each frame just
// stamps that, the fading rubber, the four cars and the HUD. Panels never cover the
// whole track — screenshots must still read as a circuit with cars on it.
import { FIELD, FONT, PALETTE, PLAYER_CARS, ROAD_HALF_WIDTH, TOTAL_LAPS } from './config.js';
import { startFinishLine } from './track.js';
import { speedKmh } from './carPhysics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** Formats seconds as m:ss.t for lap times. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const t = Math.floor((seconds % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${t}`;
}

/** Draws the tidal-flat backdrop: shallow water outside, wet sand inside the loop. */
export function drawTidalFlatBackdrop(ctx, track) {
  ctx.fillStyle = PALETTE.water;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Shallow-water ripples, deterministic pattern.
  ctx.strokeStyle = PALETTE.waterLight;
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i += 1) {
    const x = (i * 173) % FIELD.width;
    const y = (i * 97) % FIELD.height;
    ctx.beginPath();
    ctx.arc(x, y, 14 + (i % 4) * 7, 0.2, 2.4);
    ctx.stroke();
  }
  // Wet-sand apron under and around the road: one fat stroke along the centreline.
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 64;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCenterline(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.sandWet;
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 30;
  traceCenterline(ctx, track);
  ctx.stroke();
  // Dry-sand speckle on the infield.
  ctx.fillStyle = PALETTE.sandDry;
  for (let i = 0; i < 90; i += 1) {
    const x = 240 + ((i * 131) % 800);
    const y = 240 + ((i * 71) % 260);
    ctx.fillRect(x, y, 5, 3);
  }
}

function traceCenterline(ctx, track) {
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** Draws kerbs, asphalt, dashed centre line and tyre stacks at the hairpin. */
export function drawTrackRoad(ctx, track) {
  // Kerbs: alternating red/white blocks along both edges.
  const pts = track.points;
  for (let i = 0; i < pts.length; i += 4) {
    const p = pts[i];
    const q = pts[(i + 4) % pts.length];
    ctx.fillStyle = Math.floor(i / 4) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    for (const side of [-1, 1]) {
      const off = ROAD_HALF_WIDTH + 5;
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * off * side - p.tx * 3, p.y + p.ny * off * side - p.ty * 3);
      ctx.lineTo(q.x + q.nx * off * side - q.tx * 3, q.y + q.ny * off * side - q.ty * 3);
      ctx.lineTo(q.x + q.nx * (off + 9) * side - q.tx * 3, q.y + q.ny * (off + 9) * side - q.ty * 3);
      ctx.lineTo(p.x + p.nx * (off + 9) * side - p.tx * 3, p.y + p.ny * (off + 9) * side - p.ty * 3);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Asphalt ribbon.
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 4;
  ctx.lineJoin = 'round';
  traceCenterline(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  traceCenterline(ctx, track);
  ctx.stroke();
  // Dashed pale-yellow centre line.
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 14]);
  traceCenterline(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
  // Tyre stacks guarding the hairpin (north-east, indices ~150-210).
  ctx.fillStyle = PALETTE.tireStack;
  for (let i = 150; i <= 214; i += 8) {
    const p = pts[i % pts.length];
    const ox = p.x + p.nx * (ROAD_HALF_WIDTH + 22);
    const oy = p.y + p.ny * (ROAD_HALF_WIDTH + 22);
    ctx.beginPath();
    ctx.arc(ox, oy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3038';
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.tireStack;
  }
}

/** Draws the chequered start/finish band and the little start flags. */
export function drawStartFinishLine(ctx, track) {
  const line = startFinishLine(track);
  const cols = 8;
  const rows = 2;
  const cellW = (ROAD_HALF_WIDTH * 2) / cols;
  const cellH = 9;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.startLight : PALETTE.startDark;
      const along = -ROAD_HALF_WIDTH + c * cellW;
      const across = -cellH + r * cellH;
      const x = line.cx + line.nx * along + line.tx * across;
      const y = line.cy + line.ny * along + line.ty * across;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(line.ty, line.tx));
      ctx.fillRect(-cellH / 2, -cellW / 2, cellH, cellW);
      ctx.restore();
    }
  }
  // Flags either side of the line.
  for (const side of [-1, 1]) {
    const fx = line.cx + line.nx * (ROAD_HALF_WIDTH + 18) * side;
    const fy = line.cy + line.ny * (ROAD_HALF_WIDTH + 18) * side;
    ctx.strokeStyle = '#d8d2c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx, fy - 30);
    ctx.stroke();
    ctx.fillStyle = side < 0 ? PALETTE.kerbRed : PALETTE.accent;
    ctx.beginPath();
    ctx.moveTo(fx, fy - 30);
    ctx.lineTo(fx + 16, fy - 24);
    ctx.lineTo(fx, fy - 18);
    ctx.closePath();
    ctx.fill();
  }
}

/** Draws one car from above: shadow, body in its silhouette, canopy, spoiler, wheels. */
export function drawCarBody(ctx, car) {
  const spec = car.spec;
  const L = spec.length;
  const W = spec.width;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L * 0.52, W * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#101216';
  for (const [wx, wy] of [[L * 0.3, -W * 0.52], [L * 0.3, W * 0.52], [-L * 0.32, -W * 0.52], [-L * 0.32, W * 0.52]]) {
    ctx.fillRect(wx - 4, wy - 2.5, 8, 5);
  }
  // Body silhouette differs per car: dart is pointy, bulwark blunt, minnow rounded.
  ctx.fillStyle = car.livery.body;
  ctx.beginPath();
  if (spec.id === 'dart') {
    ctx.moveTo(L * 0.55, 0);
    ctx.lineTo(L * 0.1, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.42);
    ctx.lineTo(-L * 0.5, W * 0.42);
    ctx.lineTo(L * 0.1, W * 0.5);
  } else if (spec.id === 'bulwark') {
    ctx.moveTo(L * 0.48, -W * 0.38);
    ctx.lineTo(L * 0.52, 0);
    ctx.lineTo(L * 0.48, W * 0.38);
    ctx.lineTo(-L * 0.52, W * 0.5);
    ctx.lineTo(-L * 0.52, -W * 0.5);
  } else {
    ctx.moveTo(L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.2, -W * 0.55, -L * 0.3, -W * 0.48);
    ctx.lineTo(-L * 0.5, 0);
    ctx.lineTo(-L * 0.3, W * 0.48);
    ctx.quadraticCurveTo(L * 0.2, W * 0.55, L * 0.5, 0);
  }
  ctx.closePath();
  ctx.fill();
  // Trim stripe and canopy.
  ctx.fillStyle = car.livery.trim;
  ctx.fillRect(-L * 0.5, -W * 0.16, L * 0.95, W * 0.32);
  ctx.fillStyle = '#1b2230';
  ctx.beginPath();
  ctx.ellipse(-L * 0.05, 0, L * 0.2, W * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spoiler by silhouette.
  ctx.fillStyle = car.livery.trim;
  if (spec.spoiler === 'wing') ctx.fillRect(-L * 0.56, -W * 0.55, 5, W * 1.1);
  else if (spec.spoiler === 'fin') ctx.fillRect(-L * 0.52, -2, L * 0.22, 4);
  else ctx.fillRect(-L * 0.54, -W * 0.4, 3.5, W * 0.8);
  // Player marker: a small chevron so the player always finds their car.
  if (car.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(L * 0.08, -W * 0.14);
    ctx.lineTo(L * 0.3, 0);
    ctx.lineTo(L * 0.08, W * 0.14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Scrape sparks.
  if (car.scraping) {
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(car.x + Math.sin(car.angle * 7 + i) * 14, car.y + Math.cos(car.angle * 5 + i) * 12, 3, 3);
    }
  }
}

/** Fading tyre marks, drift smoke and off-road dust: speed you can see in a still. */
export function drawTireMarksAndDust(ctx, state) {
  ctx.fillStyle = 'rgba(12,12,16,0.5)';
  for (const mark of state.tireMarks) {
    ctx.globalAlpha = mark.life * 0.55;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillRect(-7, -8, 14, 4);
    ctx.fillRect(-7, 4, 14, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const puff of state.dust) {
    ctx.globalAlpha = puff.life * 0.4;
    ctx.fillStyle = '#a98a6d';
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r * (2 - puff.life), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Drift smoke from sliding cars.
  for (const car of state.cars) {
    if (!car.drifting && Math.abs(car.slide) <= 55) continue;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath();
    ctx.arc(car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/** Race HUD: lap, position, speed, lap times, live order — clear of the road centre. */
export function drawHud(ctx, state) {
  const player = state.cars[0];
  const kmh = speedKmh(player);
  // Top-left: lap and position, big.
  panel(ctx, 14, 12, 252, 104);
  label(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 52, 34, PALETTE.text, 'left');
  label(ctx, `POS ${player.position}/4`, 30, 92, 30, PALETTE.accent, 'left');
  // Top-right: speed readout and bar.
  panel(ctx, FIELD.width - 266, 12, 252, 104);
  label(ctx, `${kmh}`, FIELD.width - 120, 58, 40, PALETTE.text, 'right');
  label(ctx, 'km/h', FIELD.width - 106, 58, 20, PALETTE.muted, 'left');
  ctx.fillStyle = '#3a3f4d';
  ctx.fillRect(FIELD.width - 246, 74, 212, 12);
  ctx.fillStyle = kmh > 200 ? PALETTE.warn : PALETTE.good;
  ctx.fillRect(FIELD.width - 246, 74, 212 * Math.min(1, kmh / 245), 12);
  label(ctx, `TIME ${formatTime(state.elapsed)}`, FIELD.width - 246, 108, 18, PALETTE.muted, 'left');
  // Bottom-left: lap times.
  panel(ctx, 14, FIELD.height - 96, 252, 84);
  label(ctx, `LAP TIME ${formatTime(player.lapTime)}`, 30, FIELD.height - 58, 19, PALETTE.text, 'left');
  label(ctx, `BEST ${formatTime(player.bestLap)}`, 30, FIELD.height - 30, 19, PALETTE.muted, 'left');
  // Bottom-right: live race order with colour dots.
  panel(ctx, FIELD.width - 266, FIELD.height - 132, 252, 120);
  label(ctx, 'RACE ORDER', FIELD.width - 246, FIELD.height - 100, 16, PALETTE.muted, 'left');
  state.order.forEach((carIndex, rank) => {
    const car = state.cars[carIndex];
    const y = FIELD.height - 76 + rank * 22;
    ctx.fillStyle = car.livery.body;
    ctx.beginPath();
    ctx.arc(FIELD.width - 236, y - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, `${rank + 1}. ${car.livery.name}${car.finished ? ' ✓' : ''}`, FIELD.width - 222, y, 18, car.isPlayer ? PALETTE.accent : PALETTE.text, 'left');
  });
  // Progress dots along the top centre: where each car is in the race.
  const barX = 470;
  const barW = 340;
  ctx.fillStyle = 'rgba(18,16,28,0.7)';
  ctx.fillRect(barX, 14, barW, 14);
  for (const car of state.cars) {
    const frac = Math.max(0, Math.min(1, car.progress / (state.track.count * TOTAL_LAPS)));
    ctx.fillStyle = car.livery.body;
    ctx.beginPath();
    ctx.arc(barX + frac * barW, 21, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Speed lines at high speed, subtle and at the frame edges.
  if (kmh > 190) {
    ctx.strokeStyle = 'rgba(247,243,232,0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i += 1) {
      const y = 60 + i * 110;
      ctx.beginPath();
      ctx.moveTo(6, y);
      ctx.lineTo(46, y);
      ctx.moveTo(FIELD.width - 46, y + 30);
      ctx.lineTo(FIELD.width - 6, y + 30);
      ctx.stroke();
    }
  }
}

/** Countdown lights: three reds then green, centred over the grid. */
export function drawCountdownLights(ctx, countdownLeft) {
  const lit = countdownLeft > 2 ? 1 : countdownLeft > 1 ? 2 : countdownLeft > 0 ? 3 : 0;
  const go = countdownLeft <= 0;
  panel(ctx, FIELD.width / 2 - 130, 120, 260, 92);
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = go ? '#3a3f4d' : i < lit ? '#ff5252' : '#3a3f4d';
    ctx.beginPath();
    ctx.arc(FIELD.width / 2 - 60 + i * 60, 158, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  label(ctx, go ? 'GO!' : 'GET READY…', FIELD.width / 2, 200, 24, go ? PALETTE.good : PALETTE.text, 'center');
}

/** Title panel: game name, car choice with stats, controls. Track stays visible around it. */
export function drawTitlePanel(ctx, chosenIndex, bestTotal) {
  panel(ctx, 290, 96, 700, 470);
  label(ctx, 'TIDELINE GP', FIELD.width / 2, 160, 56, PALETTE.accent, 'center');
  label(ctx, 'Three laps of the dusk tidal circuit. Brake early for the hairpin.', FIELD.width / 2, 192, 19, PALETTE.muted, 'center');
  PLAYER_CARS.forEach((spec, i) => {
    const x = 330 + i * 220;
    const chosen = i === chosenIndex;
    ctx.fillStyle = chosen ? 'rgba(255,210,63,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x, 216, 200, 168, 10);
    ctx.fill();
    ctx.strokeStyle = chosen ? PALETTE.accent : '#555b6e';
    ctx.lineWidth = chosen ? 3 : 1;
    ctx.stroke();
    label(ctx, `${i + 1}. ${spec.name}`, x + 100, 246, 24, PALETTE.text, 'center');
    // Mini car preview in its silhouette.
    drawCarBody(ctx, { x: x + 100, y: 282, angle: 0, spec, livery: { body: spec.body, trim: spec.trim }, isPlayer: false, scraping: false, slide: 0, drifting: false });
    label(ctx, spec.blurb, x + 100, 322, 13, PALETTE.muted, 'center');
    label(ctx, `Top ${Math.round(spec.topSpeed * 0.62)} km/h · Grip ${spec.grip.toFixed(1)}`, x + 100, 344, 13, PALETTE.text, 'center');
    label(ctx, `Accel ${spec.accel} · Turn ${spec.turnRate.toFixed(1)}`, x + 100, 362, 13, PALETTE.muted, 'center');
  });
  label(ctx, 'Pick: click a car, keys 1-2-3, or ← → then Enter', FIELD.width / 2, 420, 18, PALETTE.text, 'center');
  label(ctx, 'Drive: ↑/W gas · ↓/S brake · ←→/AD steer · Space handbrake drift', FIELD.width / 2, 450, 17, PALETTE.muted, 'center');
  label(ctx, 'P pause · R restart · Wet sand is slow — stay on the asphalt!', FIELD.width / 2, 476, 17, PALETTE.muted, 'center');
  if (bestTotal > 0) label(ctx, `Best total ${formatTime(bestTotal)}`, FIELD.width / 2, 508, 18, PALETTE.good, 'center');
  label(ctx, 'Press Enter or click START', FIELD.width / 2, 540, 24, PALETTE.accent, 'center');
}

/** Results panel: finishing order, the player's total and best lap, race-again prompt. */
export function drawResultsPanel(ctx, state) {
  const player = state.cars[0];
  panel(ctx, 340, 130, 600, 430);
  label(ctx, player.position === 1 ? 'YOU WIN!' : `FINISHED P${player.position}`, FIELD.width / 2, 196, 44, player.position === 1 ? PALETTE.accent : PALETTE.text, 'center');
  label(ctx, `Total ${formatTime(player.finishTime || state.elapsed)} · Best lap ${formatTime(player.bestLap)}`, FIELD.width / 2, 232, 20, PALETTE.muted, 'center');
  state.order.forEach((carIndex, rank) => {
    const car = state.cars[carIndex];
    const y = 282 + rank * 44;
    ctx.fillStyle = car.livery.body;
    ctx.beginPath();
    ctx.arc(420, y - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, `${rank + 1}. ${car.livery.name} (${car.spec.name})`, 444, y, 22, car.isPlayer ? PALETTE.accent : PALETTE.text, 'left');
    label(ctx, car.finished ? formatTime(car.finishTime) : '—', 850, y, 20, PALETTE.muted, 'right');
  });
  label(ctx, 'Enter or click to race again', FIELD.width / 2, 500, 22, PALETTE.accent, 'center');
}

/** Paused panel. */
export function drawPausedPanel(ctx) {
  panel(ctx, 440, 280, 400, 140);
  label(ctx, 'PAUSED', FIELD.width / 2, 340, 36, PALETTE.text, 'center');
  label(ctx, 'P or Enter to resume · R to restart', FIELD.width / 2, 382, 18, PALETTE.muted, 'center');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let staticLayer = null;
  let staticTrack = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  /** Bakes backdrop + road + start line once per track. */
  function ensureStaticLayer(track) {
    if (staticLayer && staticTrack === track) return;
    staticTrack = track;
    staticLayer = document.createElement('canvas');
    staticLayer.width = FIELD.width;
    staticLayer.height = FIELD.height;
    const sctx = staticLayer.getContext('2d');
    drawTidalFlatBackdrop(sctx, track);
    drawTrackRoad(sctx, track);
    drawStartFinishLine(sctx, track);
  }

  /**
   * Paints one frame. `extras` carries screen-specific bits: countdownLeft, chosenIndex,
   * bestTotal. The track and cars always show; panels sit on top.
   */
  function draw(state, screen, extras) {
    ensureStaticLayer(state.track);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#14101f';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(staticLayer, 0, 0);
    drawTireMarksAndDust(context, state);
    for (const car of state.cars) drawCarBody(context, car);
    if (screen === SCREEN_TITLE) {
      drawTitlePanel(context, extras.chosenIndex, extras.bestTotal);
    } else if (screen === SCREEN_COUNTDOWN) {
      drawHud(context, state);
      drawCountdownLights(context, extras.countdownLeft);
    } else if (screen === SCREEN_PLAY) {
      drawHud(context, state);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(context, state);
      drawPausedPanel(context);
    } else if (screen === SCREEN_RESULTS) {
      drawHud(context, state);
      drawResultsPanel(context, state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
