// Pseudo-3D renderer on Canvas 2D: projected terrain mesh (two LOD rings),
// sea, runway with markings, city, forest, clouds, rings and weather.
// Camera basis from heading/pitch/roll; painter-sorted quads and props.
import { clamp, lerp, makeRng, DEG } from './random.js';
import { W, H, AIRPORT } from './config.js';
import { terrainHeight, terrainColor, RINGS, DROP_ZONE } from './world.js';

export const PALETTES = {
  clear: { // golden hour
    skyTop: '#2e5f9e', skyMid: '#7fb2dd', horizon: '#f7c98a',
    fog: [247, 201, 138], sun: [-0.62, 0.30, 0.42], sunCol: '#fff3c4',
    sea: [38, 110, 150], cloud: [255, 244, 230], cloudShade: [214, 190, 196],
    light: 1.0, ambient: 0.42,
  },
  breeze: { // bright midday
    skyTop: '#2b6fc4', skyMid: '#79b8ec', horizon: '#d9eef7',
    fog: [205, 230, 242], sun: [0.25, 0.85, 0.35], sunCol: '#fffbe8',
    sea: [30, 122, 168], cloud: [255, 255, 255], cloudShade: [196, 214, 232],
    light: 1.05, ambient: 0.5,
  },
  storm: { // squall dusk
    skyTop: '#232c3d', skyMid: '#46536b', horizon: '#8d97a3',
    fog: [125, 135, 148], sun: [-0.4, 0.22, 0.3], sunCol: '#cfd6dd',
    sea: [34, 62, 82], cloud: [104, 112, 128], cloudShade: [62, 70, 88],
    light: 0.78, ambient: 0.44,
  },
};

export function makeCamera(f, mode) {
  let cam;
  if (mode === 'chase') {
    const back = 31, up = 11.5;
    cam = {
      x: f.x - Math.cos(f.heading) * back,
      y: f.y + up,
      z: f.z - Math.sin(f.heading) * back,
      heading: f.heading, pitch: f.pitch * 0.55 - 0.088, roll: f.roll * 0.62,
    };
  } else {
    cam = { x: f.x, y: f.y + 1.15, z: f.z,
            heading: f.heading, pitch: f.pitch, roll: f.roll };
  }
  const ch = Math.cos(cam.heading), sh = Math.sin(cam.heading);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const fwd = [cp * ch, sp, cp * sh];
  const right0 = [-sh, 0, ch];
  const up0 = cross(right0, fwd);
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  const right = right0.map((v, i) => v * cr - up0[i] * sr);
  const up = up0.map((v, i) => v * cr + right0[i] * sr);
  const focal = 640;
  return {
    ...cam, fwd, right, up, focal,
    project(x, y, z) {
      const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
      if (cz < 2.5) return null;
      const cx = dx * right[0] + dy * right[1] + dz * right[2];
      const cy = dx * up[0] + dy * up[1] + dz * up[2];
      return { x: W / 2 + cx / cz * focal, y: H / 2 - cy / cz * focal, d: cz };
    },
  };
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0]];
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function rgb(c) { return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; }
function fogged(col, pal, dist, fogDist) {
  const t = clamp(dist / fogDist, 0, 1);
  const k = t * t * 0.92;
  return [lerp(col[0], pal.fog[0], k), lerp(col[1], pal.fog[1], k),
          lerp(col[2], pal.fog[2], k)];
}

export function renderScene(ctx, S) {
  const { f, world, mission, t, camMode } = S;
  const pal = PALETTES[mission.weather];
  const cam = makeCamera(f, camMode);
  S.cam = cam;
  const fogDist = mission.weather === 'storm' ? 6800 : 11500;

  drawSky(ctx, cam, pal, mission, t);
  drawTerrain(ctx, cam, pal, fogDist, t, mission);
  drawRunway(ctx, cam, pal, fogDist, t);
  drawProps(ctx, S, cam, pal, fogDist, t);
  drawRings(ctx, S, cam, t);
  if (mission.id === 'cargo') drawDropZone(ctx, S, cam, t);
  if (S.cargo && S.cargo.state !== 'aboard') drawCargo(ctx, S, cam);
  if (camMode === 'chase') drawPlaneChase(ctx, S, t);
  if (mission.weather === 'storm') drawRain(ctx, t, f, camMode);
  // Lightning flash (deterministic schedule from scene time).
  if (mission.weather === 'storm') {
    const phase = (t * 0.11) % 1;
    if (phase < 0.012 || (phase > 0.03 && phase < 0.04)) {
      ctx.fillStyle = 'rgba(220,232,255,0.34)';
      ctx.fillRect(0, 0, W, H);
      S.lightning = true;
    }
  }
  // Vignette for depth.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,10,22,0.30)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function drawSky(ctx, cam, pal, mission, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.52, pal.skyMid);
  g.addColorStop(0.78, pal.horizon);
  g.addColorStop(1, pal.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun disc + halo, projected along the sun direction.
  const sp = cam.project(cam.x + pal.sun[0] * 9000, cam.y + pal.sun[1] * 9000,
                         cam.z + pal.sun[2] * 9000);
  if (sp && mission.weather !== 'storm') {
    const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 260);
    halo.addColorStop(0, 'rgba(255,240,190,0.85)');
    halo.addColorStop(0.25, 'rgba(255,214,140,0.38)');
    halo.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sp.x - 260, sp.y - 260, 520, 520);
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 30, 0, 7);
    ctx.fillStyle = pal.sunCol; ctx.fill();
  }
  // Distant mountain silhouette ring.
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 72; i++) {
    const a = cam.heading - 1.15 + (i / 72) * 2.3;
    const rx = cam.x + Math.cos(a) * 8200, rz = cam.z + Math.sin(a) * 8200;
    const h = Math.max(terrainHeight(rx, rz), 0);
    const p = cam.project(rx, h, rz);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  const base = cam.project(cam.x + Math.cos(cam.heading) * 8200, -60,
                           cam.z + Math.sin(cam.heading) * 8200);
  if (started && base) {
    ctx.lineTo(W + 80, base.y + 160); ctx.lineTo(-80, base.y + 160);
    ctx.closePath();
    ctx.fillStyle = mission.weather === 'storm'
      ? 'rgba(70,82,102,0.75)' : 'rgba(96,124,158,0.55)';
    ctx.fill();
  }
}

const gridCache = new Map();
function heightGrid(n, spacing, ox, oz) {
  const key = spacing + ':' + ox + ':' + oz;
  let heights = gridCache.get(key);
  if (!heights) {
    if (gridCache.size > 14) gridCache.clear();
    heights = new Float32Array((n + 1) * (n + 1));
    const half = n / 2;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        heights[j * (n + 1) + i] =
          terrainHeight(ox + (i - half) * spacing, oz + (j - half) * spacing);
      }
    }
    gridCache.set(key, heights);
  }
  return heights;
}
function drawTerrain(ctx, cam, pal, fogDist, t, mission) {
  const layers = [
    { n: 26, spacing: 520 },
    { n: 40, spacing: 122 },
  ];
  for (const { n, spacing } of layers) {
    const ox = Math.round(cam.x / spacing) * spacing;
    const oz = Math.round(cam.z / spacing) * spacing;
    const half = n / 2;
    const heights = heightGrid(n, spacing, ox, oz);
    const grid = [];
    for (let j = 0; j <= n; j++) {
      grid[j] = [];
      for (let i = 0; i <= n; i++) {
        const x = ox + (i - half) * spacing;
        const z = oz + (j - half) * spacing;
        const h = heights[j * (n + 1) + i];
        grid[j][i] = { x, z, h, p: cam.project(x, Math.max(h, 0), z) };
      }
    }
    const quads = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = grid[j][i], b = grid[j][i + 1];
        const c = grid[j + 1][i + 1], d = grid[j + 1][i];
        if (!a.p || !b.p || !c.p || !d.p) continue;
        const dist = (a.p.d + c.p.d) / 2;
        if (dist > fogDist * 1.25) continue;
        // Skip quads entirely off-screen.
        const minX = Math.min(a.p.x, b.p.x, c.p.x, d.p.x);
        const maxX = Math.max(a.p.x, b.p.x, c.p.x, d.p.x);
        const minY = Math.min(a.p.y, b.p.y, c.p.y, d.p.y);
        const maxY = Math.max(a.p.y, b.p.y, c.p.y, d.p.y);
        if (maxX < -60 || minX > W + 60 || maxY < -60 || minY > H + 60) continue;
        quads.push({ a, b, c, d, dist });
      }
    }
    quads.sort((p, q) => q.dist - p.dist);
    const sun = pal.sun;
    for (const q of quads) {
      const hAvg = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
      let col;
      if (hAvg < 0.4) {
        // Sea with moving sun-glitter stripes.
        const glit = Math.sin(q.a.x * 0.05 + q.a.z * 0.037 + t * 1.7) *
                     Math.sin(q.a.z * 0.021 - t * 1.1);
        const lift = glit > 0.86 ? 46 : glit > 0.6 ? 16 : 0;
        col = [pal.sea[0] + lift, pal.sea[1] + lift, pal.sea[2] + lift * 0.8];
      } else {
        const base = terrainColor(hAvg, 0, q.a.x, q.a.z);
        // Slope shading from the quad normal dotted with the sun.
        const ux = q.b.x - q.a.x, uy = q.b.h - q.a.h, uz = q.b.z - q.a.z;
        const vx = q.d.x - q.a.x, vy = q.d.h - q.a.h, vz = q.d.z - q.a.z;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const shade = pal.ambient + pal.light *
          Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
        col = [base[0] * 255 * shade, base[1] * 255 * shade, base[2] * 255 * shade];
      }
      poly(ctx, [q.a.p, q.b.p, q.c.p, q.d.p],
           rgb(fogged(col, pal, q.dist, fogDist)));
    }
  }
}

function groundQuad(ctx, cam, x1, z1, x2, z2, y, fill) {
  const pts = [cam.project(x1, y, z1), cam.project(x2, y, z1),
               cam.project(x2, y, z2), cam.project(x1, y, z2)];
  if (pts.some((p) => !p)) return false;
  poly(ctx, pts, fill);
  return true;
}

function drawRunway(ctx, cam, pal, fogDist, t) {
  const y = AIRPORT.elev + 0.25;
  const hl = AIRPORT.runwayHalfLen, hw = AIRPORT.runwayHalfWid;
  // Apron + taxiway south of the strip.
  groundQuad(ctx, cam, -260, hw + 14, 340, hw + 150, y - 0.1, '#8b9299');
  groundQuad(ctx, cam, -40, hw, 40, hw + 60, y - 0.05, '#7d848c');
  groundQuad(ctx, cam, -hl - 26, -hw - 7, hl + 26, hw + 7, y - 0.04, '#b9bfc6');
  // Asphalt in segments so fog/perspective read correctly.
  for (let x = -hl; x < hl; x += 120) {
    const mid = cam.project(x + 60, y, 0);
    if (!mid) continue;
    const c = fogged([36, 40, 47], pal, mid.d, fogDist);
    groundQuad(ctx, cam, x, -hw, x + 120, hw, y, rgb(c));
  }
  // Edge lines, centreline dashes, threshold piano keys, touchdown zone.
  groundQuad(ctx, cam, -hl, -hw + 1.2, hl, -hw + 2.4, y + 0.06, '#e8ecf0');
  groundQuad(ctx, cam, -hl, hw - 2.4, hl, hw - 1.2, y + 0.06, '#e8ecf0');
  for (let x = -hl + 90; x < hl - 60; x += 60) {
    groundQuad(ctx, cam, x, -0.8, x + 32, 0.8, y + 0.07, '#f4f6f8');
  }
  for (const endX of [-hl, hl]) {
    const dir = endX < 0 ? 1 : -1;
    for (let i = 0; i < 8; i++) {
      const z = -hw + 3 + i * ((hw * 2 - 6) / 8);
      groundQuad(ctx, cam, endX, z, endX + dir * 34, z + 3.4, y + 0.07, '#f4f6f8');
    }
    for (let i = 0; i < 3; i++) {
      const tx = endX + dir * (150 + i * 55);
      groundQuad(ctx, cam, tx, -9, tx + dir * 26, -5.4, y + 0.07, '#f4f6f8');
      groundQuad(ctx, cam, tx, 5.4, tx + dir * 26, 9, y + 0.07, '#f4f6f8');
    }
  }
  // Runway numbers, projected and rotated to lie on the asphalt.
  for (const [num, nx, rot] of [['09', -hl + 78, 0], ['27', hl - 78, Math.PI]]) {
    const p = cam.project(nx, y + 0.1, 0);
    if (!p || p.d > 2600) continue;
    const s = clamp(3400 / p.d, 6, 74);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-cam.roll + rot + (cam.heading > Math.PI / 2 || cam.heading < -Math.PI / 2 ? Math.PI : 0));
    ctx.scale(1, 0.62);
    ctx.font = `900 ${s}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(244,246,248,0.92)';
    ctx.fillText(num, 0, 0);
    ctx.restore();
  }
  // PAPI lights beside the 09 threshold + approach strobes.
  for (let i = 0; i < 4; i++) {
    const p = cam.project(-hl + 300, y + 1, -hw - 8 - i * 4);
    if (!p) continue;
    const glide = (cam.y - y) / Math.max(1, -hl + 300 - cam.x);
    const red = glide < 0.045 + i * 0.008;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(90 / p.d, 1.4, 5), 0, 7);
    ctx.fillStyle = red ? '#ff3b30' : '#ffffff';
    ctx.shadowColor = red ? '#ff3b30' : '#ffffff'; ctx.shadowBlur = 9;
    ctx.fill(); ctx.shadowBlur = 0;
  }
  for (let i = 1; i <= 5; i++) {
    const p = cam.project(-hl - i * 60, y + 0.6, 0);
    if (!p) continue;
    const on = ((t * 1.6 - i * 0.16) % 1 + 1) % 1 < 0.14;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(70 / p.d, 1.2, 4), 0, 7);
    ctx.fillStyle = on ? '#ffffff' : 'rgba(255,220,150,0.75)';
    ctx.fill();
  }
}

function drawProps(ctx, S, cam, pal, fogDist, t) {
  const { world, mission } = S;
  const items = [];
  const push = (x, y, z, draw) => {
    const p = cam.project(x, y, z);
    if (p && p.d < fogDist * 1.05) items.push({ p, draw });
  };
  // Clouds first (they sit above everything else in depth order anyway).
  for (const c of world.clouds) {
    const drift = mission.weather === 'storm' ? t * 26 : t * 5;
    const cx = c.x + drift % 4000;
    push(cx, c.y, c.z, (p) => drawCloud(ctx, p, c, pal, cam));
  }
  for (const b of world.buildings) {
    push(b.x, 26, b.z, (p) => drawBuilding(ctx, cam, b, pal, t, mission));
  }
  for (const tr of world.trees) {
    push(tr.x, tr.h, tr.z, (p) => {
      if (p.d > 2600) return;
      const s = clamp(tr.s * 620 / p.d, 1.5, 90);
      const tone = 0.75 + tr.tone * 0.5;
      ctx.fillStyle = rgb(fogged([34 * tone, 92 * tone, 44 * tone], pal, p.d, fogDist));
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s);
      ctx.lineTo(p.x - s * 0.34, p.y);
      ctx.lineTo(p.x + s * 0.34, p.y);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.22);
      ctx.lineTo(p.x - s * 0.24, p.y - s * 0.42);
      ctx.lineTo(p.x + s * 0.24, p.y - s * 0.42);
      ctx.closePath(); ctx.fill();
    });
  }
  for (const boat of world.boats) {
    push(boat.x, 0, boat.z, (p) => {
      if (p.d > 4200) return;
      const s = clamp(boat.s * 620 / p.d, 2, 70);
      ctx.fillStyle = boat.tone > 0.5 ? '#e8e2d4' : '#b8433a';
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y);
      ctx.lineTo(p.x + s * 0.7, p.y + s * 0.22); ctx.lineTo(p.x - s * 0.7, p.y + s * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f6f8';
      ctx.fillRect(p.x - s * 0.28, p.y - s * 0.34, s * 0.56, s * 0.34);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(p.x - s * 1.5, p.y + s * 0.3);
      ctx.lineTo(p.x + s * 1.5, p.y + s * 0.3); ctx.stroke();
    });
  }
  // Airport buildings: tower, hangars, terminal, windsock, beacon.
  push(120, AIRPORT.elev, 210, () => drawTower(ctx, cam, pal, t));
  push(-180, AIRPORT.elev, 190, () => drawHangar(ctx, cam, -180, 190, '#c94f43'));
  push(320, AIRPORT.elev, 200, () => drawHangar(ctx, cam, 320, 200, '#3f7fbf'));
  push(-420, AIRPORT.elev, -150, () => drawHangar(ctx, cam, -420, -150, '#e0a83c'));
  push(-640, AIRPORT.elev, -70, (p) => {
    const s = clamp(620 * 9 / p.d, 2, 60);
    ctx.strokeStyle = '#dfe5ea'; ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s); ctx.stroke();
    const wob = Math.sin(t * 3.1) * 0.16;
    const dir = mission.windDir * DEG;
    const dx = Math.cos(dir + wob) * s * 0.85, dy = s * 0.1;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f4f6f8' : '#ff7a1a';
      const x1 = p.x + dx * i / 4, x2 = p.x + dx * (i + 1) / 4;
      const r1 = s * 0.13 * (1 - i * 0.16), r2 = s * 0.13 * (1 - (i + 1) * 0.16);
      ctx.beginPath();
      ctx.moveTo(x1, p.y - s - r1); ctx.lineTo(x2, p.y - s + dy * (i + 1) / 4 - r2);
      ctx.lineTo(x2, p.y - s + dy * (i + 1) / 4 + r2); ctx.lineTo(x1, p.y - s + r1);
      ctx.closePath(); ctx.fill();
    }
  });
  // Runway edge lamps glow at dusk / storm.
  if (mission.weather !== 'breeze') {
    for (const lamp of world.lamps) {
      push(lamp.x, AIRPORT.elev + 0.8, lamp.z, (p) => {
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(60 / p.d, 1, 3.6), 0, 7);
        ctx.fillStyle = '#ffd98a';
        ctx.shadowColor = '#ffbe55'; ctx.shadowBlur = 8;
        ctx.fill(); ctx.shadowBlur = 0;
      });
    }
  }
  // Lighthouse on the western point.
  push(-3050, 40, 900, (p) => {
    if (p.d > 6500) return;
    const s = clamp(620 * 46 / p.d, 3, 150);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f2ede2' : '#c23b31';
      const w1 = s * (0.16 - i * 0.012);
      ctx.fillRect(p.x - w1, p.y - s * (i + 1) / 5, w1 * 2, s / 5 + 1);
    }
    const beam = (t * 0.5) % (Math.PI * 2);
    ctx.save();
    ctx.translate(p.x, p.y - s);
    ctx.rotate(Math.sin(beam) * 0.5);
    const bg = ctx.createLinearGradient(0, 0, s * 3.2, 0);
    bg.addColorStop(0, 'rgba(255,240,180,0.5)');
    bg.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * 3.2, -s * 0.16);
    ctx.lineTo(s * 3.2, s * 0.16); ctx.closePath(); ctx.fill();
    ctx.restore();
  });
  items.sort((a, b) => b.p.d - a.p.d);
  for (const it of items) it.draw(it.p);
}

function drawCloud(ctx, p, c, pal, cam) {
  const s = c.s * 620 / p.d;
  if (s < 6 || p.x < -s * 2 || p.x > W + s * 2) return;
  const rng = makeRng(c.seed * 1000 | 0);
  for (let i = 0; i < c.puffs; i++) {
    const ox = (rng() - 0.5) * s * 1.5;
    const oy = (rng() - 0.5) * s * 0.34;
    const r = s * (0.24 + rng() * 0.3);
    ctx.beginPath();
    ctx.ellipse(p.x + ox, p.y + oy + r * 0.22, r, r * 0.52, 0, 0, 7);
    ctx.fillStyle = `rgba(${pal.cloudShade[0]},${pal.cloudShade[1]},${pal.cloudShade[2]},0.88)`;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x + ox - r * 0.12, p.y + oy - r * 0.16, r * 0.92, r * 0.5, 0, 0, 7);
    ctx.fillStyle = `rgba(${pal.cloud[0]},${pal.cloud[1]},${pal.cloud[2]},0.95)`;
    ctx.fill();
  }
}

function boxFaces(ctx, cam, x, z, w, d, baseY, h, cols) {
  const c = [
    [x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
    [x + w / 2, z + d / 2], [x - w / 2, z + d / 2],
  ];
  const bot = c.map(([px, pz]) => cam.project(px, baseY, pz));
  const top = c.map(([px, pz]) => cam.project(px, baseY + h, pz));
  if (bot.some((p) => !p) || top.some((p) => !p)) return null;
  // Draw the two side faces facing the camera, then the roof.
  const order = [0, 1, 2, 3].sort((a, b) => bot[b].d - bot[a].d);
  for (let k = 0; k < 2; k++) {
    const i = order[k], j = (i + 1) % 4;
    poly(ctx, [bot[i], bot[j], top[j], top[i]], cols[k]);
  }
  poly(ctx, top, cols[2]);
  return { bot, top };
}

function drawBuilding(ctx, cam, b, pal, t, mission) {
  const hues = [[232, 220, 198], [205, 216, 230], [238, 205, 188],
                [198, 226, 214], [226, 210, 232]];
  const base = hues[Math.floor(b.hue * hues.length) % hues.length];
  const shade = (k) => rgb([base[0] * k * pal.light + 30 * (1 - pal.light),
                             base[1] * k * pal.light + 34 * (1 - pal.light),
                             base[2] * k * pal.light + 44 * (1 - pal.light)]);
  const faces = boxFaces(ctx, cam, b.x, b.z, b.w, b.d, 24, b.h,
                         [shade(0.62), shade(0.82), shade(0.5)]);
  if (!faces) return;
  // Lit windows on the nearest face when light is low.
  if (mission.weather !== 'breeze') {
    const p = cam.project(b.x, 24 + b.h * 0.6, b.z);
    if (p && p.d < 3200) {
      const rng = makeRng((b.x * 7 + b.z) | 0);
      const s = clamp(620 / p.d, 0.4, 3.2);
      ctx.fillStyle = 'rgba(255,214,130,0.9)';
      for (let i = 0; i < 14; i++) {
        if (rng() > b.lit) continue;
        const wx = p.x + (rng() - 0.5) * b.w * s * 0.8;
        const wy = p.y + (rng() - 0.5) * b.h * s * 0.8;
        ctx.fillRect(wx, wy, Math.max(1, s * 1.6), Math.max(1, s * 2.2));
      }
    }
  }
}

function drawTower(ctx, cam, pal, t) {
  const faces = boxFaces(ctx, cam, 120, 210, 16, 16, AIRPORT.elev, 42,
                         ['#9aa7b4', '#c3cedb', '#5d6b7a']);
  if (!faces) return;
  boxFaces(ctx, cam, 120, 210, 24, 24, AIRPORT.elev + 42, 9,
           ['#274b63', '#35627f', '#1c3648']);
  const p = cam.project(120, AIRPORT.elev + 56, 210);
  if (p) {
    const blink = (t % 1.6) < 0.18;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(80 / p.d, 1.4, 5), 0, 7);
    ctx.fillStyle = blink ? '#7CFC9A' : 'rgba(124,252,154,0.25)';
    ctx.shadowColor = '#7CFC9A'; ctx.shadowBlur = blink ? 14 : 0;
    ctx.fill(); ctx.shadowBlur = 0;
  }
}
function drawHangar(ctx, cam, x, z, col) {
  const faces = boxFaces(ctx, cam, x, z, 90, 56, AIRPORT.elev, 20,
                         [col, col, '#6b7684']);
  if (!faces) return;
  const p = cam.project(x, AIRPORT.elev + 12, z - 29);
  if (p && p.d < 2400) {
    const s = clamp(620 * 34 / p.d, 4, 90);
    ctx.fillStyle = 'rgba(240,244,248,0.9)';
    ctx.fillRect(p.x - s, p.y - s * 0.34, s * 2, s * 0.68);
    ctx.strokeStyle = 'rgba(70,80,95,0.7)';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x + i * s / 3.4, p.y - s * 0.34);
      ctx.lineTo(p.x + i * s / 3.4, p.y + s * 0.34);
      ctx.stroke();
    }
  }
}

function drawRings(ctx, S, cam, t) {
  if (S.mission.id !== 'rings') return;
  RINGS.forEach((ring, i) => {
    const [x, y, z] = ring;
    const next = RINGS[(i + 1) % RINGS.length];
    const axis = Math.atan2(next[2] - z, next[0] - x);
    const isNext = i === S.ringIndex;
    const done = i < S.ringIndex;
    const R = 46;
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const a = k / 28 * Math.PI * 2;
      // Ring plane perpendicular to the course direction.
      const px = x + Math.cos(a) * R * -Math.sin(axis);
      const pz = z + Math.cos(a) * R * Math.cos(axis);
      const py = y + Math.sin(a) * R;
      const p = cam.project(px, py, pz);
      if (!p) return;
      pts.push(p);
    }
    const centre = cam.project(x, y, z);
    if (!centre) return;
    const pulse = isNext ? 1 + Math.sin(t * 5) * 0.16 : 1;
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.lineWidth = clamp(2600 / centre.d, 1.6, 13) * pulse;
    ctx.strokeStyle = done ? 'rgba(120,230,160,0.35)' :
                      isNext ? '#ffb02e' : 'rgba(120,200,255,0.75)';
    ctx.shadowColor = isNext ? '#ffb02e' : 'transparent';
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Chevron markers around the active ring.
    if (isNext && centre.d < 3200) {
      ctx.fillStyle = '#fff3d6';
      ctx.font = `900 ${clamp(9000 / centre.d, 11, 30)}px Arial`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), centre.x, centre.y - clamp(34000 / centre.d, 26, 86));
    }
  });
}

function drawDropZone(ctx, S, cam, t) {
  const { x, z, r } = DROP_ZONE;
  for (const [rr, col] of [[r, '#ff7a1a'], [r * 0.66, '#ffffff'], [r * 0.34, '#ff7a1a']]) {
    const pts = [];
    for (let k = 0; k <= 30; k++) {
      const a = k / 30 * Math.PI * 2;
      const p = cam.project(x + Math.cos(a) * rr, 1.2, z + Math.sin(a) * rr);
      if (!p) return;
      pts.push(p);
    }
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = col + 'cc';
    ctx.fill();
  }
  // Light pillar so the raft is findable from altitude.
  const base = cam.project(x, 0, z), top = cam.project(x, 340, z);
  if (base && top) {
    const g = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
    g.addColorStop(0, 'rgba(255,150,40,0.42)');
    g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = clamp(9000 / base.d, 2, 26);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y);
    ctx.stroke();
  }
}

function drawCargo(ctx, S, cam) {
  const c = S.cargo;
  const p = cam.project(c.x, c.y, c.z);
  if (!p) return;
  const s = clamp(620 * 7 / p.d, 3, 60);
  if (c.state === 'falling') {
    ctx.beginPath();
    ctx.arc(p.x, p.y - s * 1.5, s * 1.25, Math.PI, 0);
    ctx.fillStyle = '#ff7a1a'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    for (const dx of [-1.15, -0.4, 0.4, 1.15]) {
      ctx.beginPath();
      ctx.moveTo(p.x + dx * s, p.y - s * 1.5);
      ctx.lineTo(p.x, p.y - s * 0.3);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#b07a3f';
  ctx.fillRect(p.x - s * 0.55, p.y - s * 0.55, s * 1.1, s * 1.1);
  ctx.strokeStyle = '#7c5527'; ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.strokeRect(p.x - s * 0.55, p.y - s * 0.55, s * 1.1, s * 1.1);
  ctx.beginPath();
  ctx.moveTo(p.x - s * 0.55, p.y); ctx.lineTo(p.x + s * 0.55, p.y);
  ctx.moveTo(p.x, p.y - s * 0.55); ctx.lineTo(p.x, p.y + s * 0.55);
  ctx.stroke();
}

// Chase view: the SK-7 Kestrel from behind-above, anime livery, live surfaces.
function drawPlaneChase(ctx, S, t) {
  const f = S.f;
  const cx = W / 2, cy = H * 0.60 + Math.sin(t * 2.2) * 2.5;
  const bank = -f.roll * 0.85;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  const squash = 1 - Math.abs(f.pitch) * 0.35;
  ctx.scale(0.84, 0.84 * squash);
  // Wingtip vortices at high G / in the wet.
  if (f.gLoad > 1.7 || S.mission.weather === 'storm') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 238, 6);
      ctx.quadraticCurveTo(side * 300, 34, side * 380, 96);
      ctx.stroke();
    }
  }
  // Main wing (low-wing monoplane) with ailerons + flaps.
  const wingGrad = ctx.createLinearGradient(-250, 0, 250, 0);
  wingGrad.addColorStop(0, '#d8433a'); wingGrad.addColorStop(0.5, '#f4f1e8');
  wingGrad.addColorStop(1, '#d8433a');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-252, -6); ctx.lineTo(-58, 16); ctx.lineTo(58, 16); ctx.lineTo(252, -6);
  ctx.lineTo(246, 16); ctx.lineTo(60, 34); ctx.lineTo(-60, 34); ctx.lineTo(-246, 16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,70,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Flap / aileron hinge lines + deflection.
  ctx.strokeStyle = 'rgba(40,50,70,0.5)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 66, 30); ctx.lineTo(side * 150, 22); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 156, 21); ctx.lineTo(side * 240, 12); ctx.stroke();
    if (f.flaps > 0) {
      ctx.fillStyle = '#c9c2b2';
      ctx.beginPath();
      ctx.moveTo(side * 66, 31); ctx.lineTo(side * 150, 23);
      ctx.lineTo(side * 150, 23 + f.flaps * 7); ctx.lineTo(side * 66, 31 + f.flaps * 7);
      ctx.closePath(); ctx.fill();
    }
  }
  // Star roundels on the wings.
  for (const side of [-1, 1]) {
    drawStar(ctx, side * 196, 4, 17, '#274b8f');
  }
  // Tailplane + fin with rudder.
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(-96, 66); ctx.lineTo(-16, 74); ctx.lineTo(16, 74); ctx.lineTo(96, 66);
  ctx.lineTo(92, 80); ctx.lineTo(-92, 80); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,70,0.35)'; ctx.stroke();
  const finGrad = ctx.createLinearGradient(0, -64, 0, 78);
  finGrad.addColorStop(0, '#e85447'); finGrad.addColorStop(1, '#b8322a');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-7, 78); ctx.lineTo(-5, -30); ctx.quadraticCurveTo(0, -62, 9, -58);
  ctx.lineTo(13, 78); ctx.closePath(); ctx.fill();
  drawStar(ctx, 3, -26, 11, '#ffffff');
  // Fuselage.
  const fusGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  fusGrad.addColorStop(0, '#cfd6dd'); fusGrad.addColorStop(0.42, '#ffffff');
  fusGrad.addColorStop(0.58, '#f4f1e8'); fusGrad.addColorStop(1, '#b9c2cc');
  ctx.fillStyle = fusGrad;
  ctx.beginPath();
  ctx.ellipse(0, 18, 44, 74, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,70,0.3)'; ctx.stroke();
  // Cheatline stripe.
  ctx.fillStyle = '#e85447';
  ctx.beginPath(); ctx.ellipse(0, 40, 43, 9, 0, 0, 7); ctx.fill();
  // Bubble canopy with pilot silhouette.
  const canGrad = ctx.createLinearGradient(-30, -52, 30, 6);
  canGrad.addColorStop(0, 'rgba(150,210,245,0.95)');
  canGrad.addColorStop(0.5, 'rgba(70,130,190,0.92)');
  canGrad.addColorStop(1, 'rgba(40,80,130,0.95)');
  ctx.fillStyle = canGrad;
  ctx.beginPath(); ctx.ellipse(0, -18, 30, 42, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(30,40,60,0.85)';
  ctx.beginPath(); ctx.arc(0, -26, 13, 0, 7); ctx.fill();      // helmet
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(0, -30, 13, Math.PI, 0); ctx.fill(); // helmet top
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-11, -36, 7, 17, 0.5, 0, 7); ctx.fill();
  // Propeller blur disc ahead of the nose.
  ctx.beginPath(); ctx.ellipse(0, -66, 88, 13, 0, 0, 7);
  ctx.fillStyle = `rgba(40,46,58,${0.10 + f.rpm * 0.16})`; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -66, 88, 13, 0, 0, 7);
  ctx.strokeStyle = `rgba(255,255,255,${0.12 + f.rpm * 0.2})`; ctx.stroke();
  // Landing gear.
  if (f.gear > 0.04) {
    ctx.strokeStyle = '#3c4654'; ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      const gx = side * 62, gy = 34 + f.gear * 44;
      ctx.beginPath(); ctx.moveTo(side * 40, 34); ctx.lineTo(gx, gy); ctx.stroke();
      ctx.fillStyle = '#22282f';
      ctx.beginPath(); ctx.ellipse(gx, gy + 8, 10, 14, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8cfd8';
      ctx.beginPath(); ctx.arc(gx, gy + 8, 4.5, 0, 7); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, -30 + f.gear * 34); ctx.stroke();
    ctx.fillStyle = '#22282f';
    ctx.beginPath(); ctx.ellipse(0, -24 + f.gear * 34, 7, 10, 0, 0, 7); ctx.fill();
  }
  // Nav lights + strobe.
  const strobe = (t % 1.1) < 0.07;
  for (const [x, col] of [[-252, '#ff3b30'], [252, '#2ee66b']]) {
    ctx.beginPath(); ctx.arc(x, 2, strobe ? 7 : 4.5, 0, 7);
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = strobe ? 22 : 9;
    ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.restore();
}

export function drawStar(ctx, x, y, r, col) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
}

function drawRain(ctx, t, f, camMode) {
  const rng = makeRng(4242);
  ctx.strokeStyle = 'rgba(190,214,238,0.5)';
  ctx.lineWidth = 1.4;
  const speed = 900 + f.speed * 9;
  ctx.beginPath();
  for (let i = 0; i < 210; i++) {
    const x0 = rng() * W, y0 = rng() * H;
    const y = (y0 + t * speed) % (H + 60) - 30;
    const slant = -14 - f.speed * 0.35;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + slant * 0.06, y + 22 + f.speed * 0.22);
  }
  ctx.stroke();
  if (camMode === 'cockpit') {
    // Droplets crawling on the windshield.
    for (let i = 0; i < 90; i++) {
      const x = rng() * W;
      const y = (rng() * H + t * (30 + rng() * 70)) % H;
      const r = 1 + rng() * 3.2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = 'rgba(200,226,248,0.4)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
  }
}
