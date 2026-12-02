// A tiny seeded random source (mulberry32) so ?seed=N always deals the same race:
// same rival jitter, same dust pattern, same screenshot. No Math.random anywhere else.

/**
 * Returns a function giving floats in [0, 1) from a 32-bit seed.
 * Same seed, same sequence, on every machine.
 */
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max) from the seeded source. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** A whole number in [min, max] inclusive from the seeded source. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
