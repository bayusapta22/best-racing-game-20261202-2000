// COASTAL APEX — config.js
// One job: every tunable number of the game lives here. Track spline points,
// cars, physics and race constants. Nothing else in the game hard-codes them.

export const WORLD = { w: 2400, h: 1600 };

// Closed coastal circuit, clockwise. Start/finish straight along the bottom,
// sea along the east straight, a bridge over the water at the north-east,
// S-curves across the north, a tight hairpin on the west side.
export const TRACK_POINTS = [
  [480, 1240],
  [1050, 1270],
  [1650, 1250],
  [2050, 1080],
  [2180, 760],
  [2120, 460],
  [1750, 320],
  [1350, 300],
  [1050, 420],
  [800, 300],
  [480, 330],
  [320, 560],
  [225, 770],
  [350, 980],
  [380, 1180],
];

export const TRACK = {
  halfWidth: 55,
  samples: 900,
  // Sand patch outside the hairpin (world coords, radius).
  sand: { x: 430, y: 790, r: 150 },
  // Sea: everything east of this x, plus the north-east bay the bridge crosses.
  seaX: 2080,
  bay: { x: 1980, y: 430, r: 260 },
};

// The four cars. Player first; rivals follow with their own skill.
export const CARS = [
  { name: 'YOU', number: 7, color: '#ffc93c', dark: '#c78d00', skill: 1.0, isPlayer: true },
  { name: 'MARINA', number: 12, color: '#e74c3c', dark: '#9c2b1e', skill: 0.965 },
  { name: 'REEF', number: 23, color: '#3498db', dark: '#1d5f94', skill: 0.945 },
  { name: 'CORAL', number: 41, color: '#9b59b6', dark: '#5e3373', skill: 0.925 },
];

export const PHYSICS = {
  accel: 300, // units/s^2 on asphalt
  brake: 520,
  reverseAccel: 200,
  maxSpeed: 440, // units/s, player at skill 1.0
  maxReverse: 130,
  drag: 0.35, // 1/s proportional drag
  grassDrag: 1.6, // extra drag off the asphalt
  grassMax: 165, // hard cap on grass/sand
  // Steering: radians/s at full lock, low speed -> high speed.
  steerLow: 2.6,
  steerHigh: 1.15,
  steerSpeedRef: 440,
  driftTurn: 1.55, // steering multiplier while drifting
  driftDrag: 0.9, // extra drag while drifting
  grip: 8.0, // how fast velocity aligns with heading (higher = less slide)
  driftGrip: 2.6,
  carRadius: 17,
  barrierPush: 0.55, // speed kept after kissing a barrier
};

export const RACE = {
  laps: 3,
  // Grid slots: distance behind the start line + lateral offset per car.
  grid: [
    { back: 46, lat: -26 },
    { back: 78, lat: 26 },
    { back: 110, lat: -26 },
    { back: 142, lat: 26 },
  ],
  // km/h shown per unit/s of speed.
  kmhPerUnit: 0.55,
  wrongWaySeconds: 1.5,
};

export const SHOTS = {
  // Max simulated seconds per shot scene before giving up and rendering anyway.
  maxSeconds: 240,
};
