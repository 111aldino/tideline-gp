// Boot and the one loop for TIDELINE GP: input every frame, the race advancing in
// fixed 1/60 s steps, the renderer painting what is there. Screens: title (pick a
// car), countdown (lights, cars locked), play, paused, results.
//
// ?seed=N fixes rival jitter and dust. ?shot=start|play|end&seed=N stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, COUNTDOWN_SECONDS, PLAYER_CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRaceWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import {
  ACTION_CONFIRM, ACTION_LEFT, ACTION_PAUSE, ACTION_PICK_1, ACTION_PICK_2, ACTION_PICK_3,
  ACTION_RESTART, ACTION_RIGHT, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createRaceWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBestTotal() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBestTotal(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off; the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let chosenIndex = 2;
  let bestTotal = readBestTotal();
  let countdownLeft = COUNTDOWN_SECONDS;
  let lastCountdownSecond = COUNTDOWN_SECONDS;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function beginCountdown() {
    world.reset(chosenIndex);
    countdownLeft = COUNTDOWN_SECONDS;
    lastCountdownSecond = COUNTDOWN_SECONDS;
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    announce(`Race starting. You picked the ${PLAYER_CARS[chosenIndex].name}. Watch the lights.`);
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    const player = world.state.cars[0];
    const total = player.finishTime || world.state.elapsed;
    if (bestTotal === 0 || total < bestTotal) {
      bestTotal = total;
      saveBestTotal(bestTotal);
    }
    audio.finishJingle();
    announce(`Finished position ${player.position} of 4. Total time ${total.toFixed(1)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (input.hasInteracted()) audio.ensureStarted();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_PICK_1) chosenIndex = 0;
      if (actions & ACTION_PICK_2) chosenIndex = 1;
      if (actions & ACTION_PICK_3) chosenIndex = 2;
      if (actions & ACTION_LEFT) chosenIndex = (chosenIndex + 2) % 3;
      if (actions & ACTION_RIGHT) chosenIndex = (chosenIndex + 1) % 3;
      if (click) {
        // Car cards sit at x 330..930, y 216..384 in logical space; canvas pixels map
        // through the same fit the renderer uses, approximated by canvas size here.
        const logicalX = (click.x / canvas.width) * 1280;
        const logicalY = (click.y / canvas.height) * 720;
        if (logicalY >= 216 && logicalY <= 384 && logicalX >= 330 && logicalX <= 930) {
          chosenIndex = Math.min(2, Math.floor((logicalX - 330) / 220));
          world.reset(chosenIndex);
          return;
        }
      }
      world.reset(chosenIndex);
      if (actions & ACTION_CONFIRM) beginCountdown();
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        beginCountdown();
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_RESTART) beginCountdown();
      else if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
      return;
    }
    if (screen === SCREEN_RESULTS && actions & ACTION_CONFIRM) beginCountdown();
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      const whole = Math.ceil(countdownLeft);
      if (whole !== lastCountdownSecond && whole >= 0) {
        lastCountdownSecond = whole;
        audio.blip(whole === 0);
      }
      world.step(STEP, { throttle: 0, brake: 0, steer: 0, handbrake: false }, true);
      if (countdownLeft <= 0) {
        screen = SCREEN_PLAY;
        announce('Go! Three laps. Brake early for the hairpin.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input.drivingControls(), false);
    if (events & EVENT_LAP) {
      const player = world.state.cars[0];
      announce(`Lap ${Math.min(player.lap, 3)} of 3. Position ${player.position} of 4.`);
    }
    if (events & EVENT_FINISH) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    const player = world.state.cars[0];
    const speedRatio = Math.min(1, Math.hypot(player.vx, player.vy) / player.spec.topSpeed);
    audio.updateEngine(speedRatio, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, { chosenIndex, bestTotal, countdownLeft });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  world.reset(chosenIndex);
  announce('TIDELINE GP. Pick a car with 1, 2 or 3, then press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
