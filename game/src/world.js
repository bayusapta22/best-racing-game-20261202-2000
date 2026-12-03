// COASTAL APEX — world.js
// One job: the race itself. Track spline + distance along it, car physics,
// the AI racing line, lap counting, finish detection, collisions, positions,
// race timer and best lap. No drawing, no input, no sound.

import { TRACK_POINTS, TRACK, CARS, PHYSICS, RACE } from './config.js';
import { mulberry32, range } from './random.js';

const TAU = Math.PI * 2;

function normAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// --- track ---------------------------------------------------------------

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrack() {
  const n = TRACK_POINTS.length;
  const per = Math.floor(TRACK.samples / n);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      pts.push(catmullRom({ x: p0[0], y: p0[1] }, { x: p1[0], y: p1[1] }, { x: p2[0], y: p2[1] }, { x: p3[0], y: p3[1] }, k / per));
    }
  }
  const m = pts.length;
  const cum = new Array(m + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const a = pts[i - 1];
    const b = pts[i % m];
    cum[i] = cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = cum[m];
  // Tangent angle + curvature per sample.
  const tangent = new Array(m);
  const curve = new Array(m).fill(0);
  for (let i = 0; i < m; i++) {
    const a = pts[(i - 1 + m) % m];
    const b = pts[(i + 1) % m];
    tangent[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < m; i++) {
    curve[i] = Math.abs(normAngle(tangent[(i + 6) % m] - tangent[(i - 6 + m) % m]));
  }
  // Hairpin = the bend the sand runoff sits outside of: the sample nearest
  // the sand patch centre. (The sharpest-curvature bend is the tight
  // start-straight corner, not the hairpin, so curvature is the wrong test.)
  let hairpinIdx = 0;
  let best = Infinity;
  for (let i = 0; i < m; i++) {
    const d = (pts[i].x - TRACK.sand.x) * (pts[i].x - TRACK.sand.x) + (pts[i].y - TRACK.sand.y) * (pts[i].y - TRACK.sand.y);
    if (d < best) {
      best = d;
      hairpinIdx = i;
    }
  }
  return { pts, cum, length, tangent, curve, hairpinIdx, count: m };
}

function nearestIndex(track, x, y, hint) {
  const m = track.count;
  const window = 60;
  let bestI = hint;
  let bestD = Infinity;
  const check = (i) => {
    const p = track.pts[((i % m) + m) % m];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      bestI = ((i % m) + m) % m;
    }
  };
  if (hint < 0) {
    for (let i = 0; i < m; i++) check(i);
  } else {
    for (let k = -window; k <= window; k++) check(hint + k);
    // If the best is at the window edge the car may have jumped; rescan wide.
    if (Math.abs(((bestI - hint + m * 3) % m) - m) > window - 4 && bestD > 60 * 60) {
      for (let i = 0; i < m; i++) check(i);
    }
  }
  return { index: bestI, dist: Math.sqrt(bestD) };
}

// --- cars ----------------------------------------------------------------

function makeCar(def, track, slot) {
  const grid = RACE.grid[slot];
  const s = track.length - grid.back;
  // Find the sample at distance s.
  let idx = 0;
  for (let i = 0; i < track.count; i++) {
    if (track.cum[i] <= s && track.cum[i + 1] > s) {
      idx = i;
      break;
    }
  }
  const p = track.pts[idx];
  const a = track.tangent[idx];
  const nx = Math.cos(a + Math.PI / 2);
  const ny = Math.sin(a + Math.PI / 2);
  return {
    def,
    x: p.x + nx * grid.lat,
    y: p.y + ny * grid.lat,
    angle: a,
    speed: 0,
    vx: 0,
    vy: 0,
    lap: 1,
    s,
    prevS: s,
    nearest: idx,
    offTrack: false,
    drifting: false,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    // Crossings of the start line so far. The cars grid up just BEHIND the
    // line, so crossing #1 is the race start, not the end of lap 1.
    crossings: 0,
    wrongWay: 0,
    // AI state.
    latOffset: slot % 2 === 0 ? -22 : 22,
    mistakeUntil: 0,
    mistakeOffset: 0,
    nextMistake: 6,
  };
}

// --- race ----------------------------------------------------------------

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const track = buildTrack();
  const world = {
    rng,
    track,
    cars: CARS.map((def, i) => makeCar(def, track, i)),
    raceTime: 0,
    events: [],
    skids: [],
    started: false,
  };
  return world;
}

export function resetWorld(world, seed = 1) {
  world.rng = mulberry32(seed);
  world.cars = CARS.map((def, i) => makeCar(def, world.track, i));
  world.raceTime = 0;
  world.events = [];
  world.skids = [];
  world.started = false;
}

// Total progress used for positions: finished cars rank by finish time.
function progressOf(world, car) {
  if (car.finished) return RACE.laps * world.track.length + (100000 - car.finishTime);
  return (car.lap - 1) * world.track.length + car.s;
}

export function positionOf(world, car) {
  let pos = 1;
  for (const other of world.cars) {
    if (other === car) continue;
    if (progressOf(world, other) > progressOf(world, car)) pos++;
  }
  return pos;
}

function aiDrive(world, car, dt) {
  const track = world.track;
  const m = track.count;
  const look = Math.round(18 + car.speed * 0.12);
  const ahead = (car.nearest + look) % m;
  const far = (car.nearest + look + 46) % m;
  // Slow for bends ahead.
  const bend = Math.abs(normAngle(track.tangent[far] - track.tangent[ahead]));
  let targetSpeed = PHYSICS.maxSpeed * car.def.skill * (1 - Math.min(0.55, bend * 1.4));
  // Occasional mistake: run wide for a moment (only AI rivals, only mid-race).
  if (!car.def.isPlayer && world.raceTime > car.nextMistake) {
    car.nextMistake = world.raceTime + range(world.rng, 9, 18);
    car.mistakeUntil = world.raceTime + range(world.rng, 1.0, 1.8);
    car.mistakeOffset = world.rng() < 0.5 ? -46 : 46;
  }
  const lat = world.raceTime < car.mistakeUntil ? car.mistakeOffset : car.latOffset;
  const tp = track.pts[ahead];
  const ta = track.tangent[ahead];
  const tx = tp.x + Math.cos(ta + Math.PI / 2) * lat;
  const ty = tp.y + Math.sin(ta + Math.PI / 2) * lat;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = normAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  return {
    steer,
    throttle: car.speed < targetSpeed,
    brake: car.speed > targetSpeed * 1.08,
    drift: false,
  };
}

function stepCar(world, car, ctrl, dt) {
  const track = world.track;
  const onGrass = car.offTrack;
  const maxSpeed = PHYSICS.maxSpeed * car.def.skill * (onGrass ? 0.42 : 1);
  let accel = 0;
  if (ctrl.throttle) accel = PHYSICS.accel * (onGrass ? 0.5 : 1);
  if (ctrl.brake) accel = car.speed > 0 ? -PHYSICS.brake : PHYSICS.reverseAccel;
  if (!ctrl.throttle && !ctrl.brake) accel = -PHYSICS.drag * car.speed * 0.6;
  car.speed += accel * dt;
  car.speed -= car.speed * PHYSICS.drag * dt * (onGrass ? 2.2 : 1);
  if (car.drifting) car.speed -= car.speed * PHYSICS.driftDrag * dt;
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (car.speed < -PHYSICS.maxReverse) car.speed = -PHYSICS.maxReverse;
  if (Math.abs(car.speed) < 4 && !ctrl.throttle && !ctrl.brake) car.speed = 0;

  const speedAbs = Math.abs(car.speed);
  const steerRate = PHYSICS.steerLow + (PHYSICS.steerHigh - PHYSICS.steerLow) * Math.min(1, speedAbs / PHYSICS.steerSpeedRef);
  const dir = car.speed >= 0 ? 1 : -1;
  car.drifting = ctrl.drift && speedAbs > 120;
  const turn = steerRate * (car.drifting ? PHYSICS.driftTurn : 1) * ctrl.steer * dir;
  car.angle += turn * dt;

  // Velocity chases heading * speed; low grip while drifting = slide.
  const grip = car.drifting ? PHYSICS.driftGrip : PHYSICS.grip;
  const dvx = Math.cos(car.angle) * car.speed;
  const dvy = Math.sin(car.angle) * car.speed;
  const k = Math.min(1, grip * dt);
  car.vx += (dvx - car.vx) * k;
  car.vy += (dvy - car.vy) * k;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position: nearest sample, off-track, barriers.
  const near = nearestIndex(track, car.x, car.y, car.nearest);
  car.nearest = near.index;
  const p = track.pts[near.index];
  const a = track.tangent[near.index];
  const nx = Math.cos(a + Math.PI / 2);
  const ny = Math.sin(a + Math.PI / 2);
  const lat = (car.x - p.x) * nx + (car.y - p.y) * ny;
  car.offTrack = Math.abs(lat) > TRACK.halfWidth;
  if (Math.abs(lat) > TRACK.halfWidth + 42) {
    // Barrier: clamp back to the wall, kill the outward velocity, scrub speed.
    const cl = Math.sign(lat) * (TRACK.halfWidth + 42);
    car.x = p.x + nx * cl;
    car.y = p.y + ny * cl;
    const outward = car.vx * nx * Math.sign(lat) + car.vy * ny * Math.sign(lat);
    if (outward > 0) {
      car.vx -= nx * Math.sign(lat) * outward;
      car.vy -= ny * Math.sign(lat) * outward;
    }
    car.speed *= PHYSICS.barrierPush;
    if (car.def.isPlayer) world.events.push({ type: 'barrier' });
  }

  // Lap counting across the start line (sample 0).
  car.prevS = car.s;
  car.s = track.cum[car.nearest];
  const L = track.length;
  if (car.prevS > L * 0.8 && car.s < L * 0.2 && !car.finished) {
    car.crossings++;
    if (car.crossings === 1) {
      // Race start: the grid sits just behind the line.
      car.lapStart = world.raceTime;
    } else if (car.lap >= RACE.laps) {
      car.finished = true;
      car.finishTime = world.raceTime;
      car.lapTimes.push(world.raceTime - car.lapStart);
      world.events.push({ type: 'finish', car });
    } else {
      car.lapTimes.push(world.raceTime - car.lapStart);
      car.lapStart = world.raceTime;
      car.lap++;
      world.events.push({ type: 'lap', car });
    }
  } else if (car.prevS < L * 0.2 && car.s > L * 0.8 && !car.finished && car.lap > 1) {
    car.lap--;
    car.lapStart = world.raceTime;
  }

  // Wrong-way detection (player only): progress falling while moving.
  if (car.def.isPlayer && !car.finished) {
    let ds = car.s - car.prevS;
    if (ds < -L / 2) ds += L;
    if (ds > L / 2) ds -= L;
    if (ds < -0.5 && speedAbs > 30) car.wrongWay += dt;
    else car.wrongWay = 0;
  }

  // Skid marks while drifting at speed.
  if (car.drifting && speedAbs > 150) {
    world.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
    if (world.skids.length > 420) world.skids.splice(0, world.skids.length - 420);
  }
}

function collide(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PHYSICS.carRadius * 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        a.speed *= 0.94;
        b.speed *= 0.94;
        if (a.def.isPlayer || b.def.isPlayer) world.events.push({ type: 'bump' });
      }
    }
  }
}

// Advance the race one fixed step. playerCtrl is null in shot/autopilot mode,
// in which case the player is driven by the same AI (skill 1.0, no mistakes).
export function stepWorld(world, dt, playerCtrl) {
  world.raceTime += dt;
  for (const car of world.cars) {
    const ctrl = car.def.isPlayer
      ? playerCtrl ?? aiDrive(world, car, dt)
      : aiDrive(world, car, dt);
    stepCar(world, car, ctrl, dt);
  }
  collide(world);
  for (const s of world.skids) s.life -= dt * 0.12;
  world.skids = world.skids.filter((s) => s.life > 0);
}

export function playerCar(world) {
  return world.cars[0];
}

export function bestLapOf(car) {
  if (car.lapTimes.length === 0) return null;
  return Math.min(...car.lapTimes);
}

export function raceOver(world) {
  return world.cars.every((c) => c.finished);
}
