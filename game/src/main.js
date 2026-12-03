// COASTAL APEX — main.js
// One job: boot, the game loop, and the screen state machine
// (title / race / pause / finish), wiring input, world, render, audio and
// the ?shot= / ?test= modes together. No rules, no drawing live here.

import { createWorld, resetWorld, stepWorld, playerCar, positionOf, bestLapOf } from './world.js';
import { drawWorld, drawHUD, drawTitle, drawPause, drawFinish } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { runShot } from './shots.js';

const W = 1280;
const H = 720;
const DT = 1 / 60;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput();
const audio = createAudio();
const params = new URLSearchParams(location.search);
const seedParam = parseInt(params.get('seed') || '7', 10) || 7;

let world = createWorld(seedParam);
let screen = 'title';
let cam = { x: 1200, y: 800, scale: 0.42 };
let flashText = null;
let flashUntil = 0;
let finishRaceTime = 0;
let finalPos = 4;
let shotState = null;
let bestTime = null;

try {
  const saved = window.localStorage.getItem('coastal-apex-best');
  if (saved !== null) bestTime = parseFloat(saved);
} catch {
  bestTime = null;
}

function saveBest(t) {
  if (bestTime === null || t < bestTime) {
    bestTime = t;
    try {
      window.localStorage.setItem('coastal-apex-best', String(t));
    } catch {
      /* storage unavailable; best time stays in memory */
    }
  }
}

function setFlash(text, ms = 1400) {
  flashText = text;
  flashUntil = performance.now() + ms;
}

function startRace() {
  resetWorld(world, (Math.random() * 1e9) | 0);
  screen = 'race';
  world.started = true;
  audio.unlock();
  setFlash('GO!', 1100);
}

function drainEvents() {
  for (const ev of world.events) {
    if (ev.type === 'lap') {
      audio.lap();
      if (ev.car.def.isPlayer) setFlash(ev.car.lap === 3 ? 'FINAL LAP' : `LAP ${ev.car.lap}`);
    } else if (ev.type === 'bump') {
      audio.bump();
    } else if (ev.type === 'finish') {
      if (ev.car.def.isPlayer) {
        audio.finish();
        finishRaceTime = ev.car.finishTime;
        finalPos = positionOf(world, ev.car);
        saveBest(finishRaceTime);
        screen = 'finish';
      }
    }
  }
  world.events.length = 0;
}

function clampCam() {
  // Keep the view inside the world (with a little overscroll); when the
  // view is wider than the world, centre on it instead.
  const hw = W / (2 * cam.scale);
  const hh = H / (2 * cam.scale);
  cam.x = hw >= 1200 ? 1200 : Math.max(hw - 120, Math.min(2400 - hw + 120, cam.x));
  cam.y = hh >= 800 ? 800 : Math.max(hh - 120, Math.min(1600 - hh + 120, cam.y));
}

function updateCamera(dt) {
  const player = playerCar(world);
  let tx;
  let ty;
  let ts;
  if (screen === 'title' && !shotState) {
    tx = 1200;
    ty = 800;
    ts = 0.42;
  } else {
    tx = player.x;
    ty = player.y;
    ts = 0.8;
  }
  if (shotState) {
    cam.x = shotState.cam.x;
    cam.y = shotState.cam.y;
    cam.scale = shotState.cam.scale;
    clampCam();
    return;
  }
  const k = Math.min(1, 4 * dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.scale += (ts - cam.scale) * k;
  clampCam();
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#10141c';
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(cam.scale, 0, 0, cam.scale, W / 2 - cam.x * cam.scale, H / 2 - cam.y * cam.scale);
  drawWorld(ctx, world);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const player = playerCar(world);
  if (screen === 'title') {
    drawTitle(ctx, bestTime);
  } else if (screen === 'pause') {
    drawHUD(ctx, world, player, world.raceTime, { position: positionOf(world, player), flashText, flashUntil });
    drawPause(ctx);
  } else if (screen === 'finish') {
    drawHUD(ctx, world, player, finishRaceTime, { position: finalPos, flashText: null, flashUntil: 0 });
    drawFinish(ctx, world, player, finishRaceTime, bestLapOf(player), finalPos);
  } else {
    drawHUD(ctx, world, player, world.raceTime, { position: positionOf(world, player), flashText, flashUntil });
  }
}

function handleKeys() {
  if (input.readPressed('Enter') || input.clicked) {
    input.clicked = false;
    if (screen === 'title') {
      startRace();
      return;
    }
  }
  input.clicked = false;
  if (input.readPressed('p') || input.readPressed('P')) {
    if (screen === 'race') {
      screen = 'pause';
      audio.stopEngine();
    } else if (screen === 'pause') {
      screen = 'race';
    }
  }
  if (input.readPressed('r') || input.readPressed('R')) {
    if (screen !== 'title') startRace();
  }
  if (input.readPressed('m') || input.readPressed('M')) {
    audio.toggleMute();
  }
  input.consumeAllPressed();
}

let acc = 0;
let last = performance.now();

function frame(now) {
  const frameDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleKeys();
  if (screen === 'race' && !shotState) {
    acc += frameDt;
    let n = 0;
    while (acc >= DT && n < 5) {
      const ctrl = {
        steer: input.steer,
        throttle: input.throttle,
        brake: input.brake,
        drift: input.drift,
      };
      stepWorld(world, DT, ctrl);
      drainEvents();
      acc -= DT;
      n++;
    }
    const player = playerCar(world);
    audio.update(Math.min(1, Math.abs(player.speed) / 440), player.drifting);
  }
  updateCamera(frameDt);
  render();
  requestAnimationFrame(frame);
}

// --- ?shot= mode: render one deterministic scene, frozen -----------------
const shot = params.get('shot');
if (shot) {
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  shotState = runShot(world, shot, seed);
  screen = shotState.screen;
  if (shotState.flashText) {
    flashText = shotState.flashText;
    flashUntil = shotState.flashUntil || performance.now() + 60000;
  }
  if (shotState.raceTime !== undefined) {
    finishRaceTime = shotState.raceTime;
    finalPos = shotState.position;
  }
  cam = { ...shotState.cam };
  updateCamera(0);
  render();
  requestAnimationFrame(frame);
} else if (params.get('test') === '1') {
  // --- ?test=1: headless self-test, results into the DOM -----------------
  runSelfTest();
  requestAnimationFrame(frame);
} else {
  requestAnimationFrame(frame);
}

function runSelfTest() {
  const errors = [];
  window.addEventListener('error', (e) => errors.push(String(e.message || e.error)));
  const out = { lapsSeen: [], finished: false, position: 0, raceTime: 0, errors, failedRequests: [], networkRequests: 0 };
  try {
    const testWorld = createWorld(1);
    testWorld.started = true;
    let steps = 0;
    let lastLap = 1;
    while (steps < 60 * 60 * 4) {
      stepWorld(testWorld, DT, null);
      const p = playerCar(testWorld);
      if (p.lap !== lastLap) {
        out.lapsSeen.push(p.lap);
        lastLap = p.lap;
      }
      if (p.finished) break;
      steps++;
    }
    const p = playerCar(testWorld);
    out.finished = p.finished;
    out.position = positionOf(testWorld, p);
    out.raceTime = p.finishTime;
    out.lapTimes = p.lapTimes;
    out.aiFinished = testWorld.cars.slice(1).map((c) => c.finished);
    out.steps = steps;
  } catch (e) {
    out.exception = String(e && e.message ? e.message : e);
  }
  for (const r of performance.getEntriesByType('resource')) {
    // Same-origin module loads are the game itself; only anything leaving
    // this host would be a network request.
    if (/^https?:\/\//.test(r.name) && !r.name.startsWith(location.origin)) {
      out.networkRequests++;
      out.failedRequests.push(r.name);
    }
  }
  out.errors = errors;
  const el = document.getElementById('test-output');
  if (el) el.textContent = JSON.stringify(out);
  document.title = `TEST ${JSON.stringify(out)}`;
  window.__testResult = out;
}
