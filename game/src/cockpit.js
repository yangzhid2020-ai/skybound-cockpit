// The SK-7 cockpit: full six-pack steam gauges, engine cluster, annunciator
// panel, radio stack, GPS moving map, throttle quadrant and yoke — all drawn
// as vector instruments with glass reflections and needle vibration.
import { clamp, lerp, DEG } from './random.js';
import { W, H, KT, FT, PLANE } from './config.js';
import { stallSpeed } from './physics.js';
import { RINGS, DROP_ZONE } from './world.js';

const PANEL_Y = 404;

export function drawCockpit(ctx, S, t) {
  const f = S.f;
  drawWindshieldFrame(ctx, S, t);
  // Glareshield + panel body.
  const g = ctx.createLinearGradient(0, PANEL_Y - 26, 0, H);
  g.addColorStop(0, '#3a4353'); g.addColorStop(0.12, '#2b323f');
  g.addColorStop(1, '#171c26');
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, PANEL_Y + 34);
  ctx.quadraticCurveTo(W * 0.5, PANEL_Y - 34, W, PANEL_Y + 34);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  // Leather glareshield lip highlight.
  ctx.beginPath();
  ctx.moveTo(0, PANEL_Y + 34);
  ctx.quadraticCurveTo(W * 0.5, PANEL_Y - 34, W, PANEL_Y + 34);
  ctx.strokeStyle = 'rgba(190,205,225,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  // Panel rivets.
  ctx.fillStyle = 'rgba(200,212,228,0.35)';
  for (let x = 26; x < W; x += 64) {
    ctx.beginPath(); ctx.arc(x, H - 14, 2.4, 0, 7); ctx.fill();
  }

  const vib = (f.rpm * 0.006 + f.buffet * 0.05) * Math.sin(t * 47);
  drawAnnunciators(ctx, S, t);
  // Six-pack.
  drawASI(ctx, 138, 528, 74, f, vib);
  drawAttitude(ctx, 322, 524, 90, f, t);
  drawAltimeter(ctx, 502, 528, 74, f, vib);
  drawTurnCoordinator(ctx, 138, 664, 48, f, vib);
  drawHeadingIndicator(ctx, 322, 664, 50, f, vib);
  drawVSI(ctx, 502, 664, 48, f, vib);
  // Engine cluster.
  drawRPM(ctx, 642, 520, 58, f, vib);
  drawFuel(ctx, 642, 648, 46, f, vib);
  drawOilGauge(ctx, 748, 520, 44, f, vib);
  drawTempGauge(ctx, 748, 648, 44, f, vib);
  drawFlapGear(ctx, S, 852, 520);
  drawRadioStack(ctx, S, 1024, 452);
  drawGPS(ctx, S, 1024, 588, 228, 118);
  drawThrottleQuadrant(ctx, S, 852, 606);
  drawYoke(ctx, S, t);
  drawPlacard(ctx);
  // Magnetic compass on the windshield centre post.
  drawCompassBall(ctx, f);
}

function drawWindshieldFrame(ctx, S, t) {
  // A-pillars and roof brow, with painted-metal shading.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : W;
    const grad = ctx.createLinearGradient(x0, 0, x0 - side * 150, 0);
    grad.addColorStop(0, '#141a24'); grad.addColorStop(0.75, '#2c3542');
    grad.addColorStop(1, 'rgba(44,53,66,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 - side * 118, 0);
    ctx.lineTo(x0 - side * 196, PANEL_Y + 60);
    ctx.lineTo(x0, PANEL_Y + 60);
    ctx.closePath(); ctx.fill();
    // Pillar edge highlight.
    ctx.strokeStyle = 'rgba(200,216,238,0.4)'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x0 - side * 118, 0);
    ctx.lineTo(x0 - side * 196, PANEL_Y + 60);
    ctx.stroke();
  }
  const brow = ctx.createLinearGradient(0, 0, 0, 64);
  brow.addColorStop(0, '#11161f'); brow.addColorStop(1, 'rgba(17,22,31,0)');
  ctx.fillStyle = brow;
  ctx.fillRect(0, 0, W, 64);
  // Centre post (slim) + sun visors.
  ctx.fillStyle = 'rgba(24,30,40,0.92)';
  ctx.fillRect(W / 2 - 5, 0, 10, 120);
  for (const vx of [300, 830]) {
    ctx.save();
    ctx.translate(vx, 6); ctx.rotate(vx < 640 ? 0.05 : -0.05);
    ctx.fillStyle = 'rgba(46,56,72,0.88)';
    roundRect(ctx, -105, 0, 210, 44, 9); ctx.fill();
    ctx.fillStyle = 'rgba(160,190,225,0.20)';
    roundRect(ctx, -105, 0, 210, 15, 8); ctx.fill();
    ctx.restore();
  }
  // Glass reflection sweep.
  const glass = ctx.createLinearGradient(180, 0, 760, PANEL_Y);
  glass.addColorStop(0, 'rgba(255,255,255,0)');
  glass.addColorStop(0.46, 'rgba(255,255,255,0.055)');
  glass.addColorStop(0.58, 'rgba(255,255,255,0.10)');
  glass.addColorStop(0.72, 'rgba(255,255,255,0)');
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, W, PANEL_Y + 30);
  // Storm wiper sweeping the left pane.
  if (S.mission.weather === 'storm') {
    const sweep = Math.sin(t * 2.6) * 0.85;
    ctx.save();
    ctx.translate(330, PANEL_Y + 26);
    ctx.rotate(-0.5 + sweep * 0.62);
    ctx.strokeStyle = 'rgba(16,20,28,0.9)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -300); ctx.stroke();
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(0, -300); ctx.lineTo(0, -392); ctx.stroke();
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shared gauge shell: bezel, face, screws, glass glint, label.
function gaugeShell(ctx, x, y, r, label) {
  const bezel = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.2, x, y, r * 1.14);
  bezel.addColorStop(0, '#4b5566'); bezel.addColorStop(0.8, '#232a36');
  bezel.addColorStop(1, '#0d1119');
  ctx.beginPath(); ctx.arc(x, y, r * 1.13, 0, 7);
  ctx.fillStyle = bezel; ctx.fill();
  ctx.strokeStyle = 'rgba(210,224,242,0.28)'; ctx.lineWidth = 1.6; ctx.stroke();
  const face = ctx.createRadialGradient(x, y - r * 0.25, r * 0.1, x, y, r);
  face.addColorStop(0, '#232b38'); face.addColorStop(1, '#0c1017');
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = face; ctx.fill();
  ctx.fillStyle = 'rgba(205,218,236,0.5)';
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 1.06, y + Math.sin(a) * r * 1.06, 2.2, 0, 7);
    ctx.fill();
  }
  if (label) {
    ctx.fillStyle = 'rgba(226,234,246,0.82)';
    ctx.font = `700 ${Math.max(9, r * 0.17)}px Arial`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.58);
  }
}
function glassGlint(ctx, x, y, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  const g = ctx.createLinearGradient(x - r, y - r, x + r * 0.4, y + r * 0.4);
  g.addColorStop(0, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.03)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
function needle(ctx, x, y, r, angle, col = '#f5f7fa', wdt = 3.4) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2.5;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, wdt * 0.85);
  ctx.lineTo(r * 0.86, 0);
  ctx.lineTo(-r * 0.2, -wdt * 0.85);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, 7);
  ctx.fillStyle = '#39424f'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.045, 0, 7);
  ctx.fillStyle = '#c7d2e0'; ctx.fill();
}
function ticks(ctx, x, y, r, from, to, step, fmt, majorEvery = 2) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let i = 0;
  for (let v = from; v <= to + 0.001; v += step, i++) {
    const a = gaugeAngle(v, from, to);
    const major = i % majorEvery === 0;
    const r1 = r * (major ? 0.8 : 0.88);
    ctx.strokeStyle = 'rgba(235,242,252,0.92)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.lineTo(x + Math.cos(a) * r * 0.96, y + Math.sin(a) * r * 0.96);
    ctx.stroke();
    if (major && fmt) {
      ctx.fillStyle = '#eef3fa';
      ctx.font = `800 ${r * 0.205}px Arial`;
      ctx.fillText(fmt(v), x + Math.cos(a) * r * 0.63, y + Math.sin(a) * r * 0.63);
    }
  }
}
// Standard gauge sweep: 135° (lower-left) clockwise 270° to 45°.
function gaugeAngle(v, from, to) {
  return (135 + 270 * clamp((v - from) / (to - from), 0, 1)) * DEG;
}
function arcBand(ctx, x, y, r, v1, v2, from, to, col, width = 6) {
  ctx.beginPath();
  ctx.arc(x, y, r, gaugeAngle(v1, from, to), gaugeAngle(v2, from, to));
  ctx.strokeStyle = col; ctx.lineWidth = width; ctx.stroke();
}

function drawASI(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'AIRSPEED · KT');
  const vsKt = stallSpeed(f) * KT;
  arcBand(ctx, x, y, r * 0.9, vsKt - 9, 108, 0, 180, 'rgba(240,244,248,0.85)', 5);
  arcBand(ctx, x, y, r * 0.9, vsKt, 132, 0, 180, '#35c759', 7);
  arcBand(ctx, x, y, r * 0.9, 132, PLANE.vne * KT, 0, 180, '#ffd60a', 7);
  arcBand(ctx, x, y, r * 0.9, PLANE.vne * KT, PLANE.vne * KT + 3, 0, 180, '#ff3b30', 9);
  ticks(ctx, x, y, r, 0, 180, 10, (v) => v % 20 === 0 && v > 0 ? String(v) : '', 1);
  needle(ctx, x, y, r, gaugeAngle(f.speed * KT, 0, 180) + vib);
  glassGlint(ctx, x, y, r);
}

function drawAttitude(ctx, x, y, r, f, t) {
  gaugeShell(ctx, x, y, r, '');
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-f.roll);
  const pitchPx = clamp(f.pitch / DEG, -34, 34) * (r / 34);
  ctx.translate(0, pitchPx);
  // Sky / ground halves with horizon glow.
  const sky = ctx.createLinearGradient(0, -r * 2.2, 0, 0);
  sky.addColorStop(0, '#1d5fa8'); sky.addColorStop(1, '#6fb3e8');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 2.2, -r * 2.2, r * 4.4, r * 2.2);
  const gnd = ctx.createLinearGradient(0, 0, 0, r * 2.2);
  gnd.addColorStop(0, '#8a5a33'); gnd.addColorStop(1, '#4c3018');
  ctx.fillStyle = gnd;
  ctx.fillRect(-r * 2.2, 0, r * 4.4, r * 2.2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 2.2, -1.6, r * 4.4, 3.2);
  // Pitch ladder.
  ctx.font = `700 ${r * 0.16}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const deg of [-30, -20, -10, 10, 20, 30]) {
    const ly = -deg * (r / 34);
    const len = Math.abs(deg) === 10 ? r * 0.34 : r * 0.52;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-len, ly); ctx.lineTo(len, ly); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillText(String(Math.abs(deg)), -len - r * 0.17, ly);
    ctx.fillText(String(Math.abs(deg)), len + r * 0.17, ly);
  }
  ctx.restore();
  // Bank scale + roll pointer (fixed to case, pointer moves with roll).
  ctx.save();
  ctx.translate(x, y);
  for (const deg of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = (-90 + deg) * DEG;
    const len = deg % 30 === 0 ? r * 0.13 : r * 0.08;
    ctx.strokeStyle = '#eef3fa'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - len), Math.sin(a) * (r - len));
    ctx.lineTo(Math.cos(a) * r * 0.985, Math.sin(a) * r * 0.985);
    ctx.stroke();
  }
  ctx.rotate(-f.roll);
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.99); ctx.lineTo(-8, -r * 0.83); ctx.lineTo(8, -r * 0.83);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Fixed miniature aircraft symbol.
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, 0); ctx.lineTo(-r * 0.2, 0); ctx.lineTo(-r * 0.2, r * 0.13);
  ctx.moveTo(r * 0.58, 0); ctx.lineTo(r * 0.2, 0); ctx.lineTo(r * 0.2, r * 0.13);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, 7);
  ctx.fillStyle = '#ffd60a'; ctx.fill();
  ctx.restore();
  // Slip/skid ball in its tube.
  const ballX = x + clamp(-f.yawRate * 26 - f.roll * 6, -26, 26);
  ctx.strokeStyle = 'rgba(230,238,250,0.7)'; ctx.lineWidth = 2;
  roundRect(ctx, x - 38, y + r * 0.72, 76, 15, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(ballX, y + r * 0.72 + 7.5, 6, 0, 7);
  ctx.fillStyle = '#10141c'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(226,234,246,0.85)';
  ctx.font = `700 ${r * 0.15}px Arial`; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r * 0.52);
  glassGlint(ctx, x, y, r);
}

function drawAltimeter(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'ALTITUDE · FT');
  ticks(ctx, x, y, r, 0, 1000, 100, (v) => String((v / 100) % 10), 1);
  const altFt = Math.max(0, f.y * FT);
  // 1000-ft thin needle, then 100-ft main needle, drum window.
  needle(ctx, x, y, r * 0.62, gaugeAngle((altFt % 10000) / 10000, 0, 1) -
         135 * DEG + vib, '#ffd60a', 2.4);
  needle(ctx, x, y, r, (-90 + (altFt % 1000) / 1000 * 360) * DEG + vib);
  ctx.fillStyle = '#0a0e14';
  roundRect(ctx, x + r * 0.3, y - 11, r * 0.62, 22, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(220,232,248,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#eef3fa';
  ctx.font = `800 ${r * 0.24}px "Courier New", monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(altFt)).padStart(5, '0'), x + r * 0.61, y + 1);
  // Kollsman window.
  ctx.fillStyle = '#0a0e14';
  roundRect(ctx, x - r * 0.72, y + r * 0.18, r * 0.52, 18, 4); ctx.fill();
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `700 ${r * 0.17}px "Courier New", monospace`;
  ctx.fillText('29.92', x - r * 0.46, y + r * 0.18 + 10);
  glassGlint(ctx, x, y, r);
}

function drawVSI(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'VERT SPEED');
  const fpm = clamp(f.vspeed * FT * 60, -2000, 2000);
  // Zero at 9 o'clock, up = climb.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let v = -2000; v <= 2000; v += 500) {
    const a = (180 - v / 2000 * 135) * DEG;
    ctx.strokeStyle = 'rgba(235,242,252,0.92)'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.96, y + Math.sin(a) * r * 0.96);
    ctx.stroke();
    ctx.fillStyle = '#eef3fa';
    ctx.font = `800 ${r * 0.3}px Arial`;
    ctx.fillText(String(Math.abs(v) / 1000 || 0),
                 x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58);
  }
  ctx.fillStyle = 'rgba(226,234,246,0.8)';
  ctx.font = `700 ${r * 0.2}px Arial`;
  ctx.fillText('×1000 FPM', x, y - r * 0.42);
  needle(ctx, x, y, r, (180 - fpm / 2000 * 135) * DEG + vib);
  glassGlint(ctx, x, y, r);
}

function drawTurnCoordinator(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'TURN COORD');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(clamp(-f.roll * 0.8, -0.7, 0.7) + vib);
  ctx.strokeStyle = '#f5f7fa'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, r * 0.18); ctx.lineTo(0, -r * 0.3); ctx.lineTo(r * 0.72, r * 0.18);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(0, r * 0.34); ctx.stroke();
  ctx.restore();
  // Standard-rate index marks.
  ctx.strokeStyle = 'rgba(235,242,252,0.9)'; ctx.lineWidth = 2.6;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * r * 0.66, y + r * 0.06);
    ctx.lineTo(x + s * r * 0.66, y + r * 0.3);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(226,234,246,0.85)';
  ctx.font = `800 ${r * 0.26}px Arial`; ctx.textAlign = 'center';
  ctx.fillText('L', x - r * 0.66, y - r * 0.28);
  ctx.fillText('R', x + r * 0.66, y - r * 0.28);
  glassGlint(ctx, x, y, r);
}

function drawHeadingIndicator(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, '');
  const hdgDeg = ((f.heading / DEG) % 360 + 360) % 360; // 0=E in world; convert below
  const compass = (hdgDeg + 90) % 360;                    // 0=N, 90=E
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-compass * DEG + vib);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 10) {
    const a = (d - 90) * DEG;
    const major = d % 30 === 0;
    ctx.strokeStyle = 'rgba(235,242,252,0.92)';
    ctx.lineWidth = major ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (major ? 0.76 : 0.86), Math.sin(a) * r * (major ? 0.76 : 0.86));
    ctx.lineTo(Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97);
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || String(d / 10);
      ctx.save();
      ctx.translate(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = label === 'N' ? '#ff6b5e' : '#eef3fa';
      ctx.font = `800 ${r * 0.3}px Arial`;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
  // Fixed lubber line + miniature plane.
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.99); ctx.lineTo(x - 6, y - r * 0.8); ctx.lineTo(x + 6, y - r * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f5f7fa'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.42, y + r * 0.1); ctx.lineTo(x + r * 0.42, y + r * 0.1);
  ctx.moveTo(x, y - r * 0.34); ctx.lineTo(x, y + r * 0.34);
  ctx.moveTo(x - r * 0.2, y + r * 0.34); ctx.lineTo(x + r * 0.2, y + r * 0.34);
  ctx.stroke();
  ctx.fillStyle = 'rgba(226,234,246,0.85)';
  ctx.font = `700 ${r * 0.2}px Arial`; ctx.textAlign = 'center';
  ctx.fillText('HEADING', x, y + r * 0.62);
  glassGlint(ctx, x, y, r);
}

function drawRPM(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'RPM ×100');
  arcBand(ctx, x, y, r * 0.9, 19, 25, 0, 30, '#35c759', 6);
  arcBand(ctx, x, y, r * 0.9, 27, 27.4, 0, 30, '#ff3b30', 8);
  ticks(ctx, x, y, r, 0, 30, 5, (v) => String(v), 1);
  needle(ctx, x, y, r, gaugeAngle(f.rpm * 27, 0, 30) + vib);
  glassGlint(ctx, x, y, r);
}
function drawFuel(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'FUEL');
  arcBand(ctx, x, y, r * 0.9, 0, 12, 0, 100, '#ff3b30', 7);
  ticks(ctx, x, y, r, 0, 100, 25,
        (v) => ({ 0: 'E', 50: '½', 100: 'F' }[v] || ''), 1);
  needle(ctx, x, y, r, gaugeAngle(f.fuel, 0, 100) + vib,
         f.fuel < 15 ? '#ff6b5e' : '#f5f7fa');
  glassGlint(ctx, x, y, r);
}
function drawOilGauge(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'OIL PSI');
  arcBand(ctx, x, y, r * 0.9, 55, 95, 0, 120, '#35c759', 6);
  ticks(ctx, x, y, r, 0, 120, 30, (v) => String(v), 1);
  const psi = f.fuel > 0 ? 28 + f.rpm * 58 - f.damage * 0.25 : 4;
  needle(ctx, x, y, r, gaugeAngle(clamp(psi, 0, 120), 0, 120) + vib);
  glassGlint(ctx, x, y, r);
}
function drawTempGauge(ctx, x, y, r, f, vib) {
  gaugeShell(ctx, x, y, r, 'CHT °F');
  arcBand(ctx, x, y, r * 0.9, 300, 420, 100, 500, '#35c759', 6);
  arcBand(ctx, x, y, r * 0.9, 450, 455, 100, 500, '#ff3b30', 8);
  ticks(ctx, x, y, r, 100, 500, 100, (v) => String(v), 1);
  const cht = 150 + f.rpm * 265 + (f.speed < 30 ? 36 : 0);
  needle(ctx, x, y, r, gaugeAngle(clamp(cht, 100, 500), 100, 500) + vib);
  glassGlint(ctx, x, y, r);
}

function drawAnnunciators(ctx, S, t) {
  const f = S.f;
  const lamps = [
    ['STALL', f.stalled, '#ff3b30'],
    ['GEAR', !f.onGround && f.gear < 0.9 && f.y < 130, '#ff9500'],
    ['LOW FUEL', f.fuel < 18, '#ff9500'],
    ['OVERSPEED', f.speed > PLANE.vne, '#ff3b30'],
    ['OIL PRESS', f.fuel <= 0 || f.damage > 60, '#ff3b30'],
    ['MASTER', f.damage > 25 || f.stalled, '#ffd60a'],
  ];
  const x0 = 402, y0 = PANEL_Y - 8, w = 84, h = 30;
  lamps.forEach(([label, on, col], i) => {
    const x = x0 + i * (w + 8);
    const flash = on && (label === 'STALL' || label === 'MASTER')
      ? (t * 3 % 1) < 0.72 : on;
    ctx.fillStyle = flash ? col : '#20262f';
    roundRect(ctx, x, y0, w, h, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(210,224,242,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (flash) { ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0; }
    ctx.fillStyle = flash ? '#14100a' : 'rgba(200,212,228,0.55)';
    ctx.font = '800 12.5px Arial';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y0 + h / 2 + 0.5);
  });
}

function drawFlapGear(ctx, S, x, y) {
  const f = S.f;
  // Flap position indicator.
  ctx.fillStyle = 'rgba(226,234,246,0.85)';
  ctx.font = '700 12px Arial'; ctx.textAlign = 'left';
  ctx.fillText('FLAPS', x, y - 52);
  for (let i = 0; i < 3; i++) {
    const bx = x + i * 44;
    ctx.fillStyle = f.flaps === i ? '#35c759' : '#20262f';
    roundRect(ctx, bx, y - 44, 38, 26, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(210,224,242,0.35)'; ctx.stroke();
    ctx.fillStyle = f.flaps === i ? '#0c1a10' : 'rgba(200,212,228,0.6)';
    ctx.font = '800 13px Arial'; ctx.textAlign = 'center';
    ctx.fillText(['0°', '15°', '35°'][i], bx + 19, y - 26);
  }
  // Gear lever + three greens.
  ctx.fillStyle = 'rgba(226,234,246,0.85)';
  ctx.font = '700 12px Arial'; ctx.textAlign = 'left';
  ctx.fillText('GEAR', x, y + 2);
  const leverY = y + 14 + (1 - f.gear) * 34;
  ctx.strokeStyle = '#8d99aa'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + 22, y + 10); ctx.lineTo(x + 22, y + 56); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 22, leverY + 6, 11, 0, 7);
  ctx.fillStyle = '#e8edf3'; ctx.fill();
  ctx.strokeStyle = '#39424f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#39424f';
  ctx.beginPath(); ctx.arc(x + 22, leverY + 6, 4.5, 0, 7); ctx.fill();
  ['N', 'L', 'R'].forEach((label, i) => {
    const lx = x + 62 + i * 36, ly = y + 30;
    const down = f.gear > 0.92, transit = f.gear > 0.05 && f.gear <= 0.92;
    ctx.beginPath(); ctx.arc(lx, ly, 12, 0, 7);
    ctx.fillStyle = down ? '#2ee66b' : transit ? '#ffb02e' : '#20262f';
    if (down || transit) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 13; }
    ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(210,224,242,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = down || transit ? '#0c1a10' : 'rgba(200,212,228,0.6)';
    ctx.font = '800 12px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx, ly + 0.5);
  });
  ctx.fillStyle = 'rgba(226,234,246,0.7)';
  ctx.font = '700 11px Arial'; ctx.textAlign = 'left';
  ctx.fillText(f.gear > 0.92 ? 'DOWN · LOCKED' : f.gear < 0.05 ? 'UP' : 'IN TRANSIT',
               x + 52, y + 58);
}

function drawRadioStack(ctx, S, x, y) {
  const rows = [
    ['COM1', '118.70', '121.50'],
    ['NAV1', '110.30', '109.10'],
    ['XPDR', '1200', S.mission.id === 'storm' ? '7700' : 'ALT'],
  ];
  rows.forEach(([label, active, standby], i) => {
    const ry = y + i * 42;
    ctx.fillStyle = '#10151f';
    roundRect(ctx, x, ry, 228, 36, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(140,165,200,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#8fb8dd';
    ctx.font = '800 12px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 10, ry + 19);
    ctx.fillStyle = '#5df08a';
    ctx.font = '800 21px "Courier New", monospace';
    ctx.fillText(active, x + 58, ry + 19);
    ctx.fillStyle = 'rgba(160,190,220,0.65)';
    ctx.font = '700 15px "Courier New", monospace';
    ctx.fillText(standby, x + 162, ry + 19);
  });
}

function drawGPS(ctx, S, x, y, w, h) {
  const f = S.f;
  ctx.fillStyle = '#0a141f';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(140,165,200,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.save();
  roundRect(ctx, x, y, w, h, 8); ctx.clip();
  // Stylised island chart: landmass blob, bay, runway, city.
  const toMap = (wx, wz) => [
    x + w / 2 + (wx - f.x) * 0.016,
    y + h / 2 + (wz - f.z) * 0.016,
  ];
  ctx.fillStyle = '#1d3a2a';
  ctx.beginPath();
  ctx.ellipse(...toMap(0, -300), w * 0.72, h * 0.95, 0.2, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#123a56';
  ctx.beginPath();
  ctx.ellipse(...toMap(-2350, 1700), 44, 30, 0, 0, 7);
  ctx.fill();
  const [rx1, ry1] = toMap(-720, 0), [rx2, ry2] = toMap(720, 0);
  ctx.strokeStyle = '#e8ecf0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx2, ry2); ctx.stroke();
  const [cxp, cyp] = toMap(1750, 1250);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(cxp - 9, cyp - 6, 18, 12);
  if (S.mission.id === 'rings') {
    RINGS.forEach((ring, i) => {
      const [px, py] = toMap(ring[0], ring[2]);
      ctx.beginPath(); ctx.arc(px, py, i === S.ringIndex ? 5 : 3, 0, 7);
      ctx.fillStyle = i < S.ringIndex ? '#2ee66b' :
                      i === S.ringIndex ? '#ffb02e' : '#6fc3ff';
      ctx.fill();
    });
  }
  if (S.mission.id === 'cargo') {
    const [px, py] = toMap(DROP_ZONE.x, DROP_ZONE.z);
    ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 3, 0, 7);
    ctx.fillStyle = '#ff7a1a'; ctx.fill();
  }
  // Own-ship triangle, heading up-rotated.
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(f.heading + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#8fb8dd';
  ctx.font = '800 11px Arial'; ctx.textAlign = 'left';
  ctx.fillText('GPS · AOZORA', x + 9, y + 15);
  ctx.fillStyle = '#5df08a';
  ctx.font = '700 11px "Courier New", monospace'; ctx.textAlign = 'right';
  ctx.fillText('GS ' + Math.round(f.speed * KT) + 'KT', x + w - 9, y + 15);
}

function drawThrottleQuadrant(ctx, S, x, y) {
  const f = S.f;
  ctx.fillStyle = '#141a24';
  roundRect(ctx, x - 14, y - 16, 176, 122, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,165,200,0.3)'; ctx.lineWidth = 1.2; ctx.stroke();
  const levers = [
    ['THR', f.throttle, '#2b2f36', '#f5f7fa'],
    ['PROP', 0.82, '#274b8f', '#dbeafe'],
    ['MIX', 0.9, '#b8322a', '#ffe1de'],
  ];
  levers.forEach(([label, val, col, cap], i) => {
    const lx = x + 18 + i * 52;
    ctx.strokeStyle = '#05080d'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lx, y + 78); ctx.lineTo(lx, y + 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(210,224,242,0.35)'; ctx.lineWidth = 1.6;
    for (let k = 0; k <= 4; k++) {
      ctx.beginPath();
      ctx.moveTo(lx - 9, y + 78 - k * 18.5);
      ctx.lineTo(lx + 9, y + 78 - k * 18.5);
      ctx.stroke();
    }
    const ly = y + 78 - val * 74;
    ctx.strokeStyle = '#8d99aa'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(lx, y + 84); ctx.lineTo(lx, ly); ctx.stroke();
    const knob = ctx.createRadialGradient(lx - 4, ly - 5, 2, lx, ly, 15);
    knob.addColorStop(0, cap); knob.addColorStop(1, col);
    ctx.beginPath(); ctx.arc(lx, ly, 13.5, 0, 7);
    ctx.fillStyle = knob; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = 'rgba(226,234,246,0.85)';
    ctx.font = '800 11px Arial'; ctx.textAlign = 'center';
    ctx.fillText(label, lx, y + 100);
  });
  ctx.fillStyle = '#5df08a';
  ctx.font = '800 14px "Courier New", monospace'; ctx.textAlign = 'left';
  ctx.fillText(Math.round(f.throttle * 100) + '%', x + 128, y + 14);
}

function drawYoke(ctx, S, t) {
  const f = S.f;
  const x = 322, y = 716 + clamp(-f.pitch, -0.4, 0.4) * 26;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(clamp(f.roll, -1, 1) * 0.85);
  // Column.
  ctx.fillStyle = '#232a36';
  ctx.fillRect(-13, 0, 26, 60);
  // Ram-horn yoke.
  ctx.strokeStyle = '#161c26'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-96, -34);
  ctx.quadraticCurveTo(-100, 8, -52, 12);
  ctx.lineTo(52, 12);
  ctx.quadraticCurveTo(100, 8, 96, -34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,216,238,0.28)'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-96, -40);
  ctx.quadraticCurveTo(-100, 2, -52, 6);
  ctx.lineTo(52, 6);
  ctx.quadraticCurveTo(100, 2, 96, -40);
  ctx.stroke();
  // Hub + push-to-talk button.
  ctx.beginPath(); ctx.arc(0, 10, 25, 0, 7);
  ctx.fillStyle = '#2c3542'; ctx.fill();
  ctx.strokeStyle = 'rgba(210,224,242,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 10, 9, 0, 7);
  ctx.fillStyle = '#e85447'; ctx.fill();
  ctx.fillStyle = 'rgba(226,234,246,0.8)';
  ctx.font = '800 10px Arial'; ctx.textAlign = 'center';
  ctx.fillText('SK-7', 0, 34);
  ctx.restore();
}

function drawPlacard(ctx) {
  ctx.fillStyle = '#1c232f';
  roundRect(ctx, 596, 442, 196, 30, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(210,224,242,0.3)'; ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SK-7 “KESTREL” · JA-SKY7', 694, 458);
}

function drawCompassBall(ctx, f) {
  const x = W / 2, y = 138, r = 27;
  ctx.fillStyle = '#141a24';
  roundRect(ctx, x - r - 7, y - r - 7, (r + 7) * 2, (r + 7) * 2, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(210,224,242,0.35)'; ctx.stroke();
  const compass = (((f.heading / DEG) + 90) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  const g = ctx.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, '#f4f6f8'); g.addColorStop(0.5, '#c8d2de'); g.addColorStop(1, '#7d8a99');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = '#141a24';
  ctx.font = '900 17px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = 0; i < 8; i++) {
    let rel = ((i * 45 - compass + 540) % 360) - 180;
    if (Math.abs(rel) > 62) continue;
    ctx.fillText(dirs[i], x + rel * 0.62, y + 1);
  }
  ctx.restore();
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(x, y - r - 1); ctx.lineTo(x - 5, y - r + 9); ctx.lineTo(x + 5, y - r + 9);
  ctx.closePath(); ctx.fill();
}
