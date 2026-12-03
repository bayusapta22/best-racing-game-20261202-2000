// COASTAL APEX — render.js
// One job: all canvas drawing. Track, curbs, scenery, cars, skid marks,
// HUD (lap counter, speed readout, race time, position, minimap), title,
// pause and finish screens. No game logic lives here.

import { TRACK, RACE } from './config.js';
import { mulberry32 } from './random.js';

const TAU = Math.PI * 2;

// Decorations placed once, deterministically, along the circuit.
function buildDecor(track) {
  const rng = mulberry32(99);
  const palms = [];
  const tyres = [];
  for (let i = 0; i < track.count; i += 37) {
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (TRACK.halfWidth + 55 + rng() * 120);
    const p = track.pts[i];
    const a = track.tangent[i];
    const nx = Math.cos(a + Math.PI / 2);
    const ny = Math.sin(a + Math.PI / 2);
    const x = p.x + nx * lat;
    const y = p.y + ny * lat;
    if (x < 40 || y < 40 || x > 2360 || y > 1560) continue;
    if (x > TRACK.seaX - 30) continue; // keep the sea clear
    palms.push({ x, y, r: 9 + rng() * 5 });
  }
  // Tyre stacks guarding the outside of the hairpin.
  for (let k = -1; k <= 1; k++) {
    const i = (track.hairpinIdx + k * 14 + track.count) % track.count;
    const p = track.pts[i];
    const a = track.tangent[i];
    const nx = Math.cos(a + Math.PI / 2);
    const ny = Math.sin(a + Math.PI / 2);
    tyres.push({ x: p.x - nx * (TRACK.halfWidth + 26), y: p.y - ny * (TRACK.halfWidth + 26) });
  }
  return { palms, tyres };
}

let decorCache = null;
function decor(track) {
  if (!decorCache) decorCache = buildDecor(track);
  return decorCache;
}

function tracePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function drawPalm(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(3, 4, r + 4, r * 0.7 + 3, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + 0.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, Math.cos(a) * r * 1.5, Math.sin(a) * r * 1.5);
    ctx.stroke();
  }
  ctx.fillStyle = '#6d4c41';
  ctx.beginPath();
  ctx.arc(0, 0, 3.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 12, car.angle, 0, TAU);
  ctx.fill();
  ctx.rotate(car.angle);
  const L = 36;
  const W = 20;
  // Body.
  ctx.fillStyle = car.def.color;
  ctx.strokeStyle = car.def.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 6);
  ctx.fill();
  ctx.stroke();
  // Nose stripe.
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(L / 2 - 7, -W / 2 + 3, 4, W - 6);
  // Windshield + rear window.
  ctx.fillStyle = 'rgba(20,30,50,0.85)';
  ctx.beginPath();
  ctx.roundRect(2, -W / 2 + 3, 8, W - 6, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-12, -W / 2 + 3, 6, W - 6, 2);
  ctx.fill();
  // Number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.def.number), -1, 0);
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.beginPath();
  ctx.arc(L / 2 - 1, -6, 2, 0, TAU);
  ctx.arc(L / 2 - 1, 6, 2, 0, TAU);
  ctx.fill();
  // Player marker: small chevron above the car.
  if (isPlayer) {
    ctx.rotate(-car.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(-7, -34);
    ctx.lineTo(7, -34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStartLine(ctx, track) {
  const p = track.pts[0];
  const a = track.tangent[0];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  const w = TRACK.halfWidth;
  const sq = 11;
  const rows = 2;
  const cols = Math.floor((w * 2) / sq);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(-sq + r * sq, -w + c * sq, sq, sq);
    }
  }
  ctx.restore();
}

function drawTrack(ctx, track) {
  const pts = track.pts;
  // White edge underlay (reads as edge lines), then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f5f5f0';
  ctx.lineWidth = TRACK.halfWidth * 2 + 8;
  tracePath(ctx, pts);
  ctx.stroke();
  ctx.strokeStyle = '#3f444e';
  ctx.lineWidth = TRACK.halfWidth * 2;
  tracePath(ctx, pts);
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  tracePath(ctx, pts);
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs on the bends, on the outside edge.
  for (let i = 0; i < track.count; i += 3) {
    if (track.curve[i] < 0.055) continue;
    const p = pts[i];
    const a = track.tangent[i];
    const side = track.curve[(i + 3) % track.count] > track.curve[(i - 3 + track.count) % track.count] ? 1 : -1;
    const nx = Math.cos(a + Math.PI / 2) * side;
    const ny = Math.sin(a + Math.PI / 2) * side;
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? '#d23b2e' : '#f5f5f0';
    ctx.beginPath();
    ctx.arc(p.x + nx * (TRACK.halfWidth + 1), p.y + ny * (TRACK.halfWidth + 1), 5.5, 0, TAU);
    ctx.fill();
  }
  drawStartLine(ctx, track);
}

function drawWorld(ctx, world) {
  const track = world.track;
  // Grass, well past the world edge so the camera never shows void.
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(-2200, -2200, 6800, 6000);
  // Mow stripes for texture.
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 1600; y += 160) ctx.fillRect(0, y, 2400, 80);
  // Sea: east of the coast + the north-east bay the bridge crosses.
  const seaGrad = ctx.createLinearGradient(TRACK.seaX, 0, 2400, 0);
  seaGrad.addColorStop(0, '#2a9d8f');
  seaGrad.addColorStop(1, '#1d7a8c');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(TRACK.seaX, 0, 2400 - TRACK.seaX, 1600);
  ctx.fillStyle = '#2a9d8f';
  ctx.beginPath();
  ctx.arc(TRACK.bay.x, TRACK.bay.y, TRACK.bay.r, 0, TAU);
  ctx.fill();
  // Beach where sea meets land.
  ctx.fillStyle = '#e8d28a';
  ctx.fillRect(TRACK.seaX - 26, 0, 26, 1600);
  ctx.beginPath();
  ctx.arc(TRACK.bay.x, TRACK.bay.y, TRACK.bay.r + 14, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2a9d8f';
  ctx.beginPath();
  ctx.arc(TRACK.bay.x, TRACK.bay.y, TRACK.bay.r, 0, TAU);
  ctx.fill();
  // Wave lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 8; k++) {
    const y = 120 + k * 180;
    ctx.beginPath();
    ctx.moveTo(2160, y);
    ctx.quadraticCurveTo(2240, y + 14, 2320, y);
    ctx.stroke();
  }
  // Sand runoff outside the hairpin.
  ctx.fillStyle = '#e8d28a';
  ctx.beginPath();
  ctx.arc(TRACK.sand.x, TRACK.sand.y, TRACK.sand.r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,160,90,0.5)';
  ctx.beginPath();
  ctx.arc(TRACK.sand.x - 40, TRACK.sand.y + 30, 60, 0, TAU);
  ctx.fill();

  drawTrack(ctx, track);

  // Grandstand beside the start straight.
  ctx.save();
  ctx.translate(1050, 1395);
  ctx.fillStyle = '#37474f';
  ctx.fillRect(-150, -8, 300, 34);
  ctx.fillStyle = '#ff7043';
  for (let k = 0; k < 6; k++) ctx.fillRect(-140 + k * 50, -8, 25, 34);
  ctx.fillStyle = '#eceff1';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COASTAL APEX  •  MAIN GRANDSTAND', 0, 9);
  ctx.restore();

  // Scenery.
  const d = decor(track);
  for (const t of d.tyres) {
    ctx.fillStyle = '#22252b';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(t.x + (k - 1) * 13, t.y, 9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#454a55';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  for (const p of d.palms) drawPalm(ctx, p.x, p.y, p.r);

  // Skid marks.
  for (const s of world.skids) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = `rgba(15,15,20,${0.35 * s.life})`;
    ctx.fillRect(-9, -8, 18, 3);
    ctx.fillRect(-9, 5, 18, 3);
    ctx.restore();
  }

  // Cars: rivals first, player on top.
  for (let i = world.cars.length - 1; i >= 0; i--) {
    drawCar(ctx, world.cars[i], i === 0);
  }
}

// --- HUD -----------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,16,24,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMinimap(ctx, world, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const track = world.track;
  const pad = 12;
  const sx = (w - pad * 2) / 2400;
  const sy = (h - pad * 2) / 1600;
  const s = Math.min(sx, sy);
  const ox = x + (w - 2400 * s) / 2;
  const oy = y + (h - 1600 * s) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ox + track.pts[0].x * s, oy + track.pts[0].y * s);
  for (let i = 1; i < track.count; i++) ctx.lineTo(ox + track.pts[i].x * s, oy + track.pts[i].y * s);
  ctx.closePath();
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.def.color;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car.def.isPlayer ? 5 : 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('COASTAL CIRCUIT', x + 8, y + h - 6);
}

export function drawHUD(ctx, world, player, raceTime, opts) {
  const W = 1280;
  const H = 720;
  const pos = opts.position;
  const lap = player.finished ? RACE.laps : player.lap;
  // Lap counter, top-left.
  panel(ctx, 16, 14, 168, 64);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LAP', 30, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`${lap}/${RACE.laps}`, 30, 68);
  // Race time, top-centre.
  panel(ctx, W / 2 - 105, 14, 210, 64);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TIME', W / 2, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(fmtTime(raceTime), W / 2, 66);
  // Position, top-right.
  panel(ctx, W - 184, 14, 168, 64);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('POSITION', W - 30, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`P${pos}/4`, W - 30, 68);
  // Speed readout, bottom-right: arc gauge + big km/h.
  const kmh = Math.round(Math.abs(player.speed) * RACE.kmhPerUnit);
  panel(ctx, W - 234, H - 118, 218, 102);
  const cx = W - 125;
  const cy = H - 62;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, Math.PI * 0.9, Math.PI * 2.1);
  ctx.stroke();
  const ratio = Math.min(1, Math.abs(player.speed) / 440);
  ctx.strokeStyle = ratio > 0.85 ? '#ff5252' : '#ffb703';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, Math.PI * 0.9, Math.PI * 0.9 + ratio * Math.PI * 1.2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), cx, cy + 2);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('km/h', cx, cy + 20);
  ctx.textAlign = 'left';
  ctx.fillText(player.offTrack ? 'OFF TRACK' : player.drifting ? 'DRIFT!' : 'SPEED', W - 218, H - 96);
  // Minimap, bottom-left.
  drawMinimap(ctx, world, 16, H - 158, 232, 142);
  // Wrong way.
  if (player.wrongWay > RACE.wrongWaySeconds) {
    ctx.fillStyle = '#ff5252';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY!', W / 2, 170);
  }
  // Centre flashes.
  if (opts.flashText && opts.flashUntil > performance.now()) {
    ctx.fillStyle = 'rgba(255,183,3,0.95)';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.flashText, W / 2, 300);
  }
  // Speed vignette.
  if (ratio > 0.55) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(10,10,20,${(ratio - 0.55) * 0.55})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(8,12,20,${alpha})`;
  ctx.fillRect(0, 0, 1280, 720);
}

export function drawTitle(ctx, bestTime) {
  overlay(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillText('COASTAL APEX', 640, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('3 laps around the coastal circuit. Beat the pack.', 640, 300);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillStyle = '#cfd8dc';
  ctx.fillText('Arrows / WASD to drive   •   Space to drift   •   P to pause   •   R to restart', 640, 350);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('Press Enter or click to race', 640, 430);
  ctx.fillStyle = '#90a4ae';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText(`Best time: ${fmtTime(bestTime)}`, 640, 480);
  ctx.fillText('Faster on the asphalt, slower on the grass — don\'t kiss the barriers.', 640, 520);
}

export function drawPause(ctx) {
  overlay(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = '22px Arial, sans-serif';
  ctx.fillStyle = '#cfd8dc';
  ctx.fillText('P to resume   •   R to restart', 640, 380);
}

export function drawFinish(ctx, world, player, raceTime, bestLap, finalPos) {
  overlay(ctx, 0.6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText(finalPos === 1 ? '🏆 YOU WIN!' : 'FINISH!', 640, 220);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(`Position  P${finalPos}/4    •    Total time  ${fmtTime(raceTime)}`, 640, 290);
  ctx.font = '24px Arial, sans-serif';
  ctx.fillText(`Best lap  ${fmtTime(bestLap)}`, 640, 340);
  // Standings.
  ctx.font = '20px Arial, sans-serif';
  const order = [...world.cars].sort((a, b) => {
    const pa = a.finished ? a.finishTime : Infinity;
    const pb = b.finished ? b.finishTime : Infinity;
    return pa - pb;
  });
  order.forEach((car, i) => {
    ctx.fillStyle = car.def.isPlayer ? '#ffb703' : '#eceff1';
    ctx.fillText(`${i + 1}.  #${car.def.number} ${car.def.name}  —  ${car.finished ? fmtTime(car.finishTime) : 'racing'}`, 640, 390 + i * 32);
  });
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('Press R to race again', 640, 560);
}

export { fmtTime };
export { drawWorld };
