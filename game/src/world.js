// The island of Aozora: analytic terrain, airport, city, harbour and props.
// Everything is generated from a seed — no assets, no network.
import { makeRng, clamp, lerp, smoothstep } from './random.js';
import { AIRPORT } from './config.js';

// Mountain / hill blobs: [x, z, radius, height]
const BLOBS = [
  [-2600, -2400, 2100, 430], [-900, -3300, 1700, 360], [1400, -2900, 1900, 470],
  [3300, -1800, 1500, 300], [-3400, 600, 1600, 280], [3600, 900, 1700, 330],
  [-1900, 2600, 1500, 210], [600, 3300, 1800, 260], [2600, 2700, 1400, 190],
  [-4200, -900, 1500, 240], [4600, -300, 1600, 260], [0, -4600, 2200, 380],
  [-1500, 900, 900, 60], [2100, 300, 800, 48], [900, 1500, 700, 40],
];

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0016 + Math.sin(z * 0.0011) * 2.1) *
         Math.cos(z * 0.0013 + Math.sin(x * 0.0009) * 1.7);
}

export function terrainHeight(x, z) {
  let h = -14; // sea floor
  for (const [bx, bz, r, bh] of BLOBS) {
    const dx = x - bx, dz = z - bz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h += bh * Math.exp(-d2 * 1.35);
  }
  // Island shelf so the coast reads as one landmass around the field.
  const dc = Math.hypot(x * 0.82, z);
  h += 46 * Math.exp(-(dc * dc) / (3400 * 3400));
  h += ridgeNoise(x, z) * clamp(h, 0, 60) * 0.55;
  h += Math.sin(x * 0.011) * Math.cos(z * 0.013) * 2.2;
  // Flatten the airport plateau and the city bench.
  const ap = smoothstep(1500, 620, Math.hypot(x * 0.55, z * 1.5));
  h = lerp(h, AIRPORT.elev, ap);
  const city = smoothstep(900, 380, Math.hypot(x - 1750, z - 1250));
  h = lerp(h, 26, city * 0.92);
  const harbour = smoothstep(800, 320, Math.hypot(x + 2350, z - 1550));
  h = lerp(h, -6, harbour * 0.85); // dredged bay for the cargo raft
  return h;
}

export function isRunway(x, z) {
  return Math.abs(x) <= AIRPORT.runwayHalfLen + 30 &&
         Math.abs(z) <= AIRPORT.runwayHalfWid + 6;
}
export function groundHeight(x, z) {
  if (isRunway(x, z)) return AIRPORT.elev;
  return Math.max(terrainHeight(x, z), 0);
}

// Ring course for Mission 1: [x, alt, z] — a coastal circuit back to the field.
export const RINGS = [
  [1500, 190, -420], [2650, 260, -1250], [2150, 330, -2350],
  [700, 300, -2750], [-850, 340, -2300], [-2050, 280, -1200],
  [-2350, 220, 250], [-1500, 170, 900],
];
export const DROP_ZONE = { x: -2350, z: 1550, r: 130 };

export function buildWorld(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const world = { seed, trees: [], buildings: [], clouds: [], boats: [], lamps: [] };

  // Pine forest on the slopes (kept clear of runway / city / bay).
  for (let i = 0; i < 2600 && world.trees.length < 900; i++) {
    const x = (rng() - 0.5) * 9000, z = (rng() - 0.5) * 9000;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 300) continue;
    if (Math.abs(z) < 190 && Math.abs(x) < 1150) continue;
    if (Math.hypot(x - 1750, z - 1250) < 520) continue;
    world.trees.push({ x, z, h, s: 9 + rng() * 13, tone: rng() });
  }
  // Port city: pastel blocks on the south-east bench, lit windows at dusk.
  for (let i = 0; i < 150; i++) {
    const gx = Math.floor(rng() * 9) - 4, gz = Math.floor(rng() * 7) - 3;
    const x = 1750 + gx * 105 + (rng() - 0.5) * 36;
    const z = 1250 + gz * 105 + (rng() - 0.5) * 36;
    const tall = Math.max(0, 1 - Math.hypot(gx, gz) / 4.4);
    world.buildings.push({
      x, z, w: 34 + rng() * 30, d: 34 + rng() * 30,
      h: 22 + tall * tall * 120 + rng() * 26,
      hue: rng(), lit: 0.35 + rng() * 0.6,
    });
  }
  // Cumulus field.
  for (let i = 0; i < 64; i++) {
    world.clouds.push({
      x: (rng() - 0.5) * 15000, z: (rng() - 0.5) * 15000,
      y: 700 + rng() * 560, s: 170 + rng() * 330, puffs: 5 + (rng() * 5 | 0),
      seed: rng() * 100,
    });
  }
  // Fishing boats and a ferry in the bay / channel.
  for (let i = 0; i < 14; i++) {
    world.boats.push({
      x: -2600 + (rng() - 0.5) * 2600, z: 1900 + (rng() - 0.5) * 1800,
      heading: rng() * Math.PI * 2, s: 16 + rng() * 22, tone: rng(),
    });
  }
  // Apron lamps + taxiway edge lights around the field.
  for (let x = -700; x <= 700; x += 100) {
    world.lamps.push({ x, z: -AIRPORT.runwayHalfWid - 7 });
    world.lamps.push({ x, z: AIRPORT.runwayHalfWid + 7 });
  }
  return world;
}

// Biome colour for a terrain vertex, before fog / lighting.
export function terrainColor(h, slope, x, z) {
  if (h < 1.2) return [0.93, 0.84, 0.62];                       // sand
  if (h < 26) {                                                 // patchwork fields
    const cell = Math.abs(Math.floor(x / 260) * 7 + Math.floor(z / 260) * 13) % 5;
    return [[0.42, 0.64, 0.32], [0.58, 0.73, 0.35], [0.36, 0.58, 0.3],
            [0.66, 0.74, 0.4], [0.48, 0.68, 0.36]][cell];
  }
  if (h < 150) return [0.27, 0.5, 0.3];                         // forest green
  if (h < 300) return [0.42, 0.46, 0.4];                        // scrub / rock
  if (h < 420) return [0.55, 0.52, 0.5];                        // bare rock
  return [0.94, 0.96, 0.99];                                    // snow caps
}
