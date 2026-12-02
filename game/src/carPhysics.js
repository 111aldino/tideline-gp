// Arcade car physics: one car, one fixed step. Velocity is split into forward and
// sideways parts so grip, handbrake drift, off-road drag and wall scrapes each read
// clearly on screen. No drawing here; the renderer only shows what this file decided.
import { PHYSICS, ROAD_HALF_WIDTH, SHOULDER_WIDTH } from './config.js';
import { nearestTrackPoint } from './track.js';

/** Wraps an angle to [-PI, PI]. */
export function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Speed in logical pixels per second. */
export function carSpeed(car) {
  return Math.hypot(car.vx, car.vy);
}

/** Speedometer reading in km/h for the HUD. */
export function speedKmh(car) {
  return Math.round(carSpeed(car) * PHYSICS.speedToKmh);
}

/**
 * Steering: the nose turns faster with speed up to a point, then eases off so top speed
 * stays controllable. Steering while nearly stopped barely turns, like a real car.
 */
export function applySteering(car, steer, dt) {
  const speed = carSpeed(car);
  const authority = Math.min(1, speed / 90) * (1 - Math.min(0.45, Math.max(0, speed - 300) / 400));
  const reverseFlip = car.forwardSpeed < -4 ? -1 : 1;
  car.angle = wrapAngle(car.angle + steer * car.spec.turnRate * authority * reverseFlip * dt);
}

/**
 * Handbrake drift: kills most sideways grip so the tail steps out, scrubs speed, and
 * flags the car as drifting so the renderer lays smoke and rubber.
 */
export function applyHandbrakeDrift(car, controls, dt) {
  car.drifting = controls.handbrake && carSpeed(car) > 70;
  if (car.drifting) {
    const scrub = Math.exp(-PHYSICS.handbrakeDrag * dt);
    car.vx *= scrub;
    car.vy *= scrub;
  }
}

/** Off-road drag: wet tidal sand grabs the tyres and caps speed hard. */
export function applyOffRoadDrag(car, onRoad, onShoulder, dt) {
  if (onRoad) return;
  const grip = onShoulder ? PHYSICS.offRoadDrag * 0.45 : PHYSICS.offRoadDrag;
  const damp = Math.exp(-grip * dt);
  car.vx *= damp;
  car.vy *= damp;
  car.offRoad = true;
}

/**
 * Track-edge scrape: past the shoulder the tidal wall pushes the car back and bleeds
 * speed, with a scrape flag for sparks. Returns true when a scrape happened.
 */
export function resolveTrackEdgeCollision(car, track, near) {
  const limit = ROAD_HALF_WIDTH + SHOULDER_WIDTH;
  if (near.distance <= limit) return false;
  const p = near.point;
  const push = limit / near.distance;
  car.x = p.x + (car.x - p.x) * push;
  car.y = p.y + (car.y - p.y) * push;
  car.vx *= PHYSICS.scrapeSlow;
  car.vy *= PHYSICS.scrapeSlow;
  car.scraping = true;
  return true;
}

/**
 * Advances one car by dt under `controls` {throttle, brake, steer, handbrake}.
 * `speedFactor` is the rubber-band / difficulty multiplier on the car's top speed.
 */
export function updateCarMotion(car, controls, track, dt, speedFactor) {
  car.scraping = false;
  car.offRoad = false;
  applySteering(car, controls.steer, dt);
  applyHandbrakeDrift(car, controls, dt);

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateral = car.vx * rx + car.vy * ry;
  car.forwardSpeed = forward;

  // Engine, brake and reverse along the nose.
  const top = car.spec.topSpeed * speedFactor;
  if (controls.throttle > 0) {
    forward += car.spec.accel * controls.throttle * dt * Math.max(0, 1 - forward / (top * 1.12));
  }
  if (controls.brake > 0) {
    if (forward > 6) forward -= car.spec.brake * controls.brake * dt;
    else forward = Math.max(-car.spec.reverseTop, forward - car.spec.accel * 0.55 * controls.brake * dt);
  }
  // Rolling drag and air drag.
  forward -= forward * PHYSICS.drag * dt;
  if (!controls.throttle && !controls.brake) {
    const roll = PHYSICS.rollingDrag * dt;
    forward = Math.abs(forward) <= roll ? 0 : forward - Math.sign(forward) * roll;
  }
  if (forward > top) forward = top + (forward - top) * Math.exp(-2.2 * dt);

  // Grip: sideways slide decays at the car's grip rate (handbrake loosens it).
  const gripRate = car.drifting ? PHYSICS.handbrakeGrip : car.spec.grip;
  lateral *= Math.exp(-gripRate * dt);

  car.vx = fx * forward + rx * lateral;
  car.vy = fy * forward + ry * lateral;
  car.slide = lateral;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where are we on the circuit now? One nearest-point query feeds off-road and walls.
  const near = nearestTrackPoint(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const onRoad = near.distance <= ROAD_HALF_WIDTH;
  const onShoulder = near.distance <= ROAD_HALF_WIDTH + SHOULDER_WIDTH;
  applyOffRoadDrag(car, onRoad, onShoulder, dt);
  if (car.offRoad) {
    // Sand also caps speed outright, so cutting the hairpin never pays.
    const cap = car.spec.topSpeed * PHYSICS.offRoadTopFactor;
    const sp = carSpeed(car);
    if (sp > cap) {
      car.vx *= cap / sp;
      car.vy *= cap / sp;
    }
  }
  resolveTrackEdgeCollision(car, track, near);
  car.near = near;
}
