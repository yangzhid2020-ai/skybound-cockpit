// Skybound Cockpit — shared constants, aircraft data and the three missions.
export const W = 1280, H = 720;
export const KT = 1.94384;          // m/s -> knots
export const FT = 3.28084;          // m -> feet
export const GRAV = 9.81;

export const PLANE = {
  name: 'SK-7 "Kestrel"',
  maxThrustAccel: 5.7,     // m/s^2 at full throttle, sea level
  dragK: 0.00082,          // parasite drag coefficient (accel = k v^2)
  inducedK: 0.55,          // induced drag grows with lift demand
  stallBase: 26,           // m/s clean stall speed (~51 kt)
  vne: 82,                 // m/s never-exceed (~159 kt)
  maxFuel: 100,            // percent
  fuelBurn: 0.055,         // percent per second at full throttle
  gearDrag: 0.55,          // extra drag accel at cruise when gear is down
  flapLift: [0, 3.2, 6.5], // stall-speed reduction per flap notch (m/s)
  flapDrag: [0, 0.35, 0.9],
};

export const AIRPORT = {
  name: 'Aozora Field · RWY 09/27',
  elev: 14,                // metres above sea level
  runwayHalfLen: 720,      // runway runs east-west along x, centre at origin
  runwayHalfWid: 29,
  thresholdX: -720,
};

export const MISSIONS = [
  {
    id: 'rings', num: 'MISSION 1', title: 'Ring Rush Circuit',
    sub: 'Thread 8 sky-rings over the coast, then land back at Aozora.',
    brief: 'Take off RWY 09, chase the glowing rings in order. ' +
      'Every ring banks time; a greased landing seals the grade.',
    weather: 'clear', start: 'runway', windDir: 300, windKt: 8,
    fuel: 100, par: 210,
  },
  {
    id: 'cargo', num: 'MISSION 2', title: 'Harbour Cargo Drop',
    sub: 'Drop the relief crate on the harbour target, then come home.',
    brief: 'Climb out, find the orange target raft in the bay and press B ' +
      'to release. Mind the crosswind — the crate drifts. Land to finish.',
    weather: 'breeze', start: 'runway', windDir: 210, windKt: 14,
    fuel: 82, par: 240,
  },
  {
    id: 'storm', num: 'MISSION 3', title: 'Storm Return',
    sub: 'You are airborne in a squall. Bring her home through the rain.',
    brief: 'Gusts, rain and a low ceiling. Fly the ILS-style needles to ' +
      'RWY 09, keep the speed up, and put her down gently. Fuel is tight.',
    weather: 'storm', start: 'air', windDir: 120, windKt: 24,
    fuel: 38, par: 200,
  },
];

export const CONTROLS = [
  ['W / S or ↑ / ↓', 'Pitch (climb / descend)'],
  ['A / D or ← / →', 'Roll — bank to turn'],
  ['Q / E', 'Rudder (yaw, crosswind correction)'],
  ['Shift / Ctrl, + / −, wheel', 'Throttle up / down'],
  ['F', 'Flaps cycle 0° → 15° → 35°'],
  ['G', 'Landing gear up / down'],
  ['C', 'Camera: cockpit ⇄ chase'],
  ['B', 'Drop cargo (Mission 2)'],
  ['Space', 'Wheel brakes (on ground)'],
  ['Mouse drag', 'Stick: drag to pitch & roll'],
  ['H / P / M / R', 'Help · Pause · Mute · Restart'],
];
