// Screenshot staging behind ?shot=start|play|end&seed=N. Each scene plays the real
// rules forward with the player's car on autopilot (the same AI the rivals use, in its
// smooth style, braking for the hairpin), so the frame is what a real race looks like
// and the same seed always gives the same frame. No fake posing: cars earn their places.
import { STEP, TOTAL_LAPS } from './config.js';
import { computeAiControls } from './aiDriver.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

/** Autopilot controls for the player's car: smooth style, centre lane. */
function autopilotControls(world) {
  const player = world.state.cars[0];
  const ghost = { ...player, style: 'smooth', laneOffset: 0 };
  return computeAiControls(world.state.track, ghost, world.state.elapsed);
}

/** Steps the race with the autopilot until `done(state)` or the step budget runs out. */
function runUntil(world, maxSteps, done) {
  for (let i = 0; i < maxSteps; i += 1) {
    world.step(STEP, autopilotControls(world), false);
    if (done(world.state)) return true;
  }
  return done(world.state);
}

/**
 * Sets `world` to the named scene and returns the screen to draw over it.
 * start: fresh grid behind the title panel. play: lap 2 with the field bunched near
 * the hairpin/chicane. end: the player has finished all three laps.
 */
export function stageShot(name, world) {
  world.reset(2);
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, chosenIndex: 2, bestTotal: 0, countdownLeft: 0 };
  }
  if (name === 'play') {
    // Race until the player is on lap 2 and approaching the hairpin (indices ~140-230),
    // where the field naturally bunches under braking.
    runUntil(world, 60 * 90, (state) => {
      const player = state.cars[0];
      return player.lap >= 2 && player.trackIndex >= 150 && player.trackIndex <= 225;
    });
    return { screen: SCREEN_PLAY, chosenIndex: 2, bestTotal: 0, countdownLeft: 0 };
  }
  // end: run the full race out; the autopilot finishes, rivals finish around it.
  runUntil(world, 60 * 240, (state) => state.cars[0].finished && state.cars.every((c) => c.finished));
  if (!world.state.cars[0].finished) {
    // Safety net for a slow seed: keep going until the player crosses the line.
    runUntil(world, 60 * 240, (state) => state.cars[0].finished);
  }
  world.computeRacePositions();
  return { screen: SCREEN_RESULTS, chosenIndex: 2, bestTotal: 0, countdownLeft: 0 };
}

export { TOTAL_LAPS };
