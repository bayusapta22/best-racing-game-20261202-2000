// COASTAL APEX — random.js
// One job: a tiny seeded RNG (mulberry32) so every ?shot= scene is
// deterministic — the same seed always renders the same frame.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small helpers over a seeded rng.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
