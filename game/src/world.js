// The race itself: four cars on the grid, countdown handled by the caller, three laps,
// live positions, lap times, car-to-car nudges, and the finish. Pure simulation — the
// renderer reads `state`, the input layer feeds the player's controls, and the AI
// drivers feed the rivals. Nothing here knows about screens or sound.
import { PLAYER_CARS, RACER_COUNT, RIVAL_STYLES, TOTAL_LAPS } from './config.js';
import { buildCenterline, progressStep, startGridPositions } from './track.js';
import { updateCarMotion } from './carPhysics.js';
import { computeAiControls, rubberBandFactor } from './aiDriver.js';
import { randomRange } from './random.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_POSITION = 4;

/** One racer: physics body plus race bookkeeping (progress, laps, times). */
function createRacer(spec, livery, isPlayer, style, laneOffset, seedPhase) {
  return {
    spec, livery, isPlayer, style, laneOffset, seedPhase,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    forwardSpeed: 0, slide: 0, lateral: 0,
    trackIndex: 0, progress: 0, lap: 1,
    lapTime: 0, bestLap: Infinity, lastLap: 0, totalTime: 0,
    finished: false, finishTime: 0, position: 1,
    drifting: false, offRoad: false, scraping: false, near: null,
  };
}

export function createRaceWorld(random) {
  const track = buildCenterline();
  const grid = startGridPositions(track);
  const cars = [];
  let playerCarIndex = 2; // MINNOW by default; the title screen can change it.

  const state = {
    track, cars, grid,
    elapsed: 0, running: false, finished: false,
    playerPosition: 1, order: [], finishOrder: [],
    tireMarks: [], dust: [],
  };

  /** Builds the four racers for the chosen player car; rivals take the other silhouettes. */
  function buildField(chosenIndex) {
    playerCarIndex = chosenIndex;
    cars.length = 0;
    const playerSpec = PLAYER_CARS[chosenIndex];
    cars.push(createRacer(playerSpec, { name: 'YOU', body: playerSpec.body, trim: playerSpec.trim }, true, 'smooth', 0, 0));
    let rivalSlot = 0;
    for (let i = 0; i < PLAYER_CARS.length; i += 1) {
      if (i === chosenIndex) continue;
      const style = RIVAL_STYLES[rivalSlot];
      rivalSlot += 1;
      cars.push(createRacer(PLAYER_CARS[i], style, false, style.style, style.laneOffset, randomRange(random, 0, 6.28)));
    }
    // The fourth rival reuses the player's silhouette in a rival livery, so the grid
    // always shows four distinct paint schemes.
    const extra = RIVAL_STYLES[2];
    cars.push(createRacer(playerSpec, extra, false, extra.style, extra.laneOffset, randomRange(random, 0, 6.28)));
    state.order = cars.map((_, i) => i);
  }

  /** Places every car on its grid slot, zeroed and facing down the straight. */
  function reset(chosenIndex) {
    buildField(chosenIndex === undefined ? playerCarIndex : chosenIndex);
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const slot = grid[i];
      car.x = slot.x; car.y = slot.y; car.angle = slot.angle;
      car.vx = 0; car.vy = 0; car.forwardSpeed = 0; car.slide = 0;
      car.trackIndex = slot.index;
      // Progress starts negative: the grid sits behind the line, so lap 1 begins at GO.
      car.progress = progressStep(0, slot.index, track.count);
      car.lap = 1; car.lapTime = 0; car.bestLap = Infinity; car.lastLap = 0; car.totalTime = 0;
      car.finished = false; car.finishTime = 0; car.position = i + 1;
      car.drifting = false; car.offRoad = false; car.scraping = false;
    }
    state.elapsed = 0;
    state.running = false;
    state.finished = false;
    state.playerPosition = 1;
    state.finishOrder = [];
    state.tireMarks.length = 0;
    state.dust.length = 0;
    computeRacePositions();
  }

  /** Sorts cars by unwrapped progress (finishers first, by finish time) and stamps positions. */
  function computeRacePositions() {
    const order = cars.map((_, i) => i).sort((a, b) => {
      const ca = cars[a];
      const cb = cars[b];
      if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
      if (ca.finished) return -1;
      if (cb.finished) return 1;
      return cb.progress - ca.progress;
    });
    state.order = order;
    for (let rank = 0; rank < order.length; rank += 1) cars[order[rank]].position = rank + 1;
    state.playerPosition = cars[0].position;
    return order;
  }

  /** Lap counting from unwrapped progress: crossing the line banks the lap time. */
  function updateLapCounting(car, dt, events) {
    car.lapTime += dt;
    car.totalTime += dt;
    const lapNow = Math.floor(car.progress / track.count) + 1;
    if (lapNow > car.lap && !car.finished) {
      car.lastLap = car.lapTime;
      if (car.lapTime < car.bestLap) car.bestLap = car.lapTime;
      car.lapTime = 0;
      car.lap = lapNow;
      if (car.isPlayer) events.value |= EVENT_LAP;
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = state.elapsed;
        state.finishOrder.push(cars.indexOf(car));
        if (car.isPlayer) events.value |= EVENT_FINISH;
      }
    }
  }

  /** Soft car-to-car contact: overlapping cars push apart and trade a little speed. */
  function resolveCarCarCollisions() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = (a.spec.length + b.spec.length) * 0.34;
        if (dist === 0 || dist >= minDist) continue;
        const push = (minDist - dist) / dist;
        a.x -= dx * push * 0.5;
        a.y -= dy * push * 0.5;
        b.x += dx * push * 0.5;
        b.y += dy * push * 0.5;
        const damp = 0.92;
        a.vx *= damp; a.vy *= damp;
        b.vx *= damp; b.vy *= damp;
      }
    }
  }

  /** Records fading rubber and dust so speed and slides stay readable in a still frame. */
  function recordTrails(car) {
    const speed = Math.hypot(car.vx, car.vy);
    if ((car.drifting || Math.abs(car.slide) > 55) && speed > 60) {
      state.tireMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      if (state.tireMarks.length > 700) state.tireMarks.splice(0, 60);
    }
    if (car.offRoad && speed > 40) {
      state.dust.push({ x: car.x + randomRange(random, -6, 6), y: car.y + randomRange(random, -6, 6), life: 1, r: randomRange(random, 4, 9) });
      if (state.dust.length > 220) state.dust.splice(0, 40);
    }
  }

  /**
   * One fixed step. `playerControls` drives car 0; rivals think for themselves.
   * When `locked` is set (countdown), cars hold still on the grid.
   */
  function step(dt, playerControls, locked) {
    const events = { value: 0 };
    if (!locked) {
      state.elapsed += dt;
      state.running = true;
    }
    const playerProgress = cars[0].progress;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (locked) continue;
      if (car.finished) {
        // Finishers coast to a stop past the line.
        updateCarMotion(car, { throttle: 0, brake: 0.4, steer: 0, handbrake: false }, track, dt, 1);
        continue;
      }
      let controls;
      let factor = 1;
      if (car.isPlayer) {
        controls = playerControls;
      } else {
        controls = computeAiControls(track, car, state.elapsed);
        factor = rubberBandFactor(playerProgress - car.progress);
      }
      const beforeIndex = car.trackIndex;
      updateCarMotion(car, controls, track, dt, factor);
      car.progress += progressStep(beforeIndex, car.trackIndex, track.count);
      updateLapCounting(car, dt, events);
      recordTrails(car);
    }
    if (!locked) {
      resolveCarCarCollisions();
      const before = state.playerPosition;
      computeRacePositions();
      if (state.playerPosition !== before) events.value |= EVENT_POSITION;
      for (const mark of state.tireMarks) mark.life -= dt * 0.22;
      state.tireMarks = state.tireMarks.filter((m) => m.life > 0);
      for (const puff of state.dust) puff.life -= dt * 1.4;
      state.dust = state.dust.filter((d) => d.life > 0);
      if (cars.every((c) => c.finished)) state.finished = true;
    }
    return events.value;
  }

  buildField(playerCarIndex);
  reset(playerCarIndex);
  return { state, reset, step, computeRacePositions, setPlayerCar: (i) => reset(i) };
}

export { TOTAL_LAPS, RACER_COUNT };
