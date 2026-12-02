// Rival drivers: each follows the centreline with its own lane offset, looks ahead to
// steer, and brakes for curvature before the hairpin bites. Temperament changes how
// late they brake and how much they wander; rubber-banding is applied by the world as
// a gentle top-speed factor, never as teleporting or invisible boosts.
import { lookaheadPoint } from './track.js';
import { wrapAngle } from './carPhysics.js';

/** Finds the waypoint a driver aims at: further ahead the faster the car goes. */
export function findLookaheadWaypoint(track, car) {
  const speed = Math.hypot(car.vx, car.vy);
  const ahead = Math.round(14 + speed * 0.075);
  return lookaheadPoint(track, car.trackIndex, ahead, car.laneOffset);
}

/**
 * Corner braking: scans curvature a little further ahead and returns a target speed.
 * Aggressive drivers brake later, smooth drivers earlier, reckless drivers latest of all
 * (and pay for it on the sand now and then).
 */
export function aiBrakingForCorner(track, car) {
  let worst = 0;
  for (let k = 8; k <= 52; k += 6) {
    const idx = (car.trackIndex + k) % track.count;
    worst = Math.max(worst, track.points[idx].curve);
  }
  const bravery = car.style === 'reckless' ? 0.82 : car.style === 'aggressive' ? 0.9 : 1.0;
  const cornerSpeed = car.spec.topSpeed * (1 - worst * 0.62 * bravery);
  return Math.max(120, cornerSpeed);
}

/**
 * One step of driving controls for a rival (or for the screenshot autopilot, which
 * drives the player's car with the smooth style). Returns fresh controls each call;
 * callers copy the numbers, nothing is retained.
 */
export function computeAiControls(track, car, time) {
  const target = findLookaheadWaypoint(track, car);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const speed = Math.hypot(car.vx, car.vy);
  const cornerSpeed = aiBrakingForCorner(track, car);
  let throttle = 1;
  let brake = 0;
  if (speed > cornerSpeed + 12) {
    throttle = 0;
    brake = Math.min(1, (speed - cornerSpeed) / 90);
  } else if (speed > cornerSpeed - 18) {
    throttle = 0.35;
  }
  // A sharp direction change at speed also earns a dab of brake.
  if (Math.abs(diff) > 0.85 && speed > 170) {
    throttle = 0;
    brake = Math.max(brake, 0.6);
  }
  // Reckless drivers occasionally hold the throttle a beat too long into a bend.
  const handbrake = car.style === 'reckless' && Math.abs(diff) > 0.55 && speed > 220 && Math.sin(time * 0.7 + car.seedPhase) > 0.55;
  return { throttle, brake, steer, handbrake };
}

/** Gentle rubber-band factor: trailing rivals gain a little, runaway leaders ease off. */
export function rubberBandFactor(gapSamples) {
  const clamped = Math.max(-260, Math.min(260, gapSamples));
  return 1 + clamped * 0.00042;
}
