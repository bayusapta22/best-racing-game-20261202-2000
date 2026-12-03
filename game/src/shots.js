// COASTAL APEX — shots.js
// One job: deterministic screenshot scenes behind ?shot=start|play|battle|
// finish&seed=N. Each plays the real rules forward from a fresh seeded world
// for a fixed number of steps with an autopilot driving the racing line, so
// every frame is what real play looks like and the same seed always gives
// the same frame.

import { RACE } from './config.js';
import { resetWorld, stepWorld, playerCar, positionOf } from './world.js';

const DT = 1 / 60;

function simulateUntil(world, maxSeconds, stopWhen) {
  const maxSteps = Math.floor(maxSeconds * 60);
  for (let step = 0; step < maxSteps; step++) {
    stepWorld(world, DT, null); // null = autopilot drives the player too
    if (stopWhen(world)) return true;
  }
  return false;
}

function nearHairpin(world, car) {
  const track = world.track;
  const d = Math.abs(car.nearest - track.hairpinIdx);
  const wrapped = Math.min(d, track.count - d);
  return wrapped < 45;
}

function anyRivalNear(world, car, dist) {
  for (const other of world.cars) {
    if (other === car) continue;
    if (Math.hypot(other.x - car.x, other.y - car.y) < dist) return true;
  }
  return false;
}

// Runs one scene and returns what the renderer needs: which screen to draw
// and where the camera sits. The world is left exactly at the scene's frame.
export function runShot(world, scene, seed) {
  resetWorld(world, seed);
  world.started = true;
  const player = playerCar(world);

  if (scene === 'start') {
    return {
      screen: 'title',
      cam: { x: 1200, y: 800, scale: 0.42 },
      flashText: null,
      position: 4,
    };
  }

  if (scene === 'play') {
    // Mid-race, lap 2, just past the line on the main straight — the cover:
    // track, car, lap counter, speed, finish line all in one frame.
    simulateUntil(world, RACE.laps * 90, () => player.lap >= 2 && player.s < 600);
    return {
      screen: 'race',
      cam: { x: player.x, y: player.y, scale: 0.65 },
      flashText: 'LAP 2',
      flashUntil: performance.now() + 60000,
      position: positionOf(world, player),
    };
  }

  if (scene === 'battle') {
    // Hairpin, player side-by-side with a rival, skid marks, speed high.
    // (raceTime guard: the grid sits close to the line, never the hairpin;
    // !finished guard: after the line the cars keep circulating, and a
    // post-race bunch-up would show a time no 3-lap race can have.)
    // The player at full skill pulls ~500 units clear by the first hairpin,
    // so for this scene the autopilot drives the player at pack skill
    // (0.94) and the field stays bunched through the hairpin.
    const drivePack = (w) => {
      const p = playerCar(w);
      p.def = { ...p.def, skill: 0.94 };
      return p;
    };
    let p = drivePack(world);
    let ok = simulateUntil(world, 75, () => world.raceTime > 10 && !p.finished && nearHairpin(world, p) && anyRivalNear(world, p, 220) && p.speed > 120);
    if (!ok) {
      resetWorld(world, seed);
      p = drivePack(world);
      simulateUntil(world, 75, () => world.raceTime > 10 && !p.finished && nearHairpin(world, p) && anyRivalNear(world, p, 300));
    }
    return {
      screen: 'race',
      cam: { x: p.x, y: p.y, scale: 0.8 },
      flashText: null,
      position: positionOf(world, p),
    };
  }

  // 'finish' (and any unknown scene): run the whole race until the player
  // crosses the checkered line on lap 3.
  simulateUntil(world, RACE.laps * 120, () => player.finished);
  return {
    screen: 'finish',
    cam: { x: player.x, y: player.y, scale: 0.8 },
    flashText: null,
    position: positionOf(world, player),
    raceTime: player.finishTime,
  };
}
