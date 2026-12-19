// HUD, title / result screens and Sora, the anime pilot who talks you
// through every mission on the radio.
import { clamp, lerp, DEG } from './random.js';
import { W, H, KT, FT, MISSIONS, CONTROLS } from './config.js';
import { drawStar } from './render.js';

export function compassDeg(f) {
  return (((f.heading / DEG) + 90) % 360 + 360) % 360;
}
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(10,18,30,${alpha})`;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,245,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawHUD(ctx, S, t) {
  const f = S.f;
  drawMissionCard(ctx, S, t);
  drawDataChips(ctx, S);
  if (S.camMode === 'chase') drawHeadingRibbon(ctx, S);
  if (S.camMode === 'chase') {
    drawTape(ctx, 86, H / 2, f.speed * KT, 'KT', 10, 40, '#6fc3ff');
    drawTape(ctx, W - 86, H / 2, f.y * FT, 'FT', 100, 500, '#ffd98a');
    drawPitchLadder(ctx, S);
  }
  drawObjectiveMarker(ctx, S, t);
  drawRadio(ctx, S, t);
  drawWarnings(ctx, S, t);
  if (S.message && t < S.message.until) {
    ctx.font = '900 34px Arial'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10;
    ctx.fillStyle = S.message.col || '#ffffff';
    ctx.fillText(S.message.text, W / 2, 168);
    ctx.shadowBlur = 0;
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(6,12,22,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = '900 52px Arial'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2 - 10);
    ctx.font = '700 20px Arial'; ctx.fillStyle = '#bcd6f2';
    ctx.fillText('P resume · R restart · Esc menu', W / 2, H / 2 + 34);
  }
  if (S.showHelp) drawHelp(ctx);
}

function drawMissionCard(ctx, S, t) {
  const m = S.mission, f = S.f;
  panel(ctx, 18, 18, 322, 126);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffb02e';
  ctx.font = '900 13px Arial';
  ctx.fillText(m.num + ' · ' + m.title.toUpperCase(), 34, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 19px Arial';
  ctx.fillText(S.objectiveText || '', 34, 68);
  ctx.fillStyle = '#bcd6f2';
  ctx.font = '600 14.5px Arial';
  ctx.fillText(S.objectiveSub || '', 34, 90);
  // Timer + score row.
  const mm = String(Math.floor(S.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(S.elapsed % 60)).padStart(2, '0');
  ctx.fillStyle = '#5df08a';
  ctx.font = '800 17px "Courier New", monospace';
  ctx.fillText('⏱ ' + mm + ':' + ss, 34, 118);
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('★ ' + S.score, 150, 118);
  // Fuel / damage mini bars.
  bar(ctx, 250, 102, 76, 9, f.fuel / 100, f.fuel < 18 ? '#ff6b5e' : '#5df08a', 'FUEL');
  bar(ctx, 250, 120, 76, 9, 1 - f.damage / 100,
      f.damage > 55 ? '#ff6b5e' : '#6fc3ff', 'HULL');
}
function bar(ctx, x, y, w, h, frac, col, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = col;
  if (frac > 0.01) { roundRect(ctx, x, y, w * clamp(frac, 0, 1), h, 4); ctx.fill(); }
  ctx.fillStyle = 'rgba(220,236,252,0.85)';
  ctx.font = '800 9.5px Arial'; ctx.textAlign = 'right';
  ctx.fillText(label, x - 5, y + h - 0.5);
}

function drawDataChips(ctx, S) {
  const f = S.f;
  const chips = [
    ['ALT', Math.round(f.y * FT).toLocaleString('en-US') + ' FT'],
    ['IAS', Math.round(f.speed * KT) + ' KT'],
    ['HDG', String(Math.round(compassDeg(f))).padStart(3, '0') + '°'],
    ['V/S', (f.vspeed >= 0 ? '+' : '') + Math.round(f.vspeed * FT * 60) + ' FPM'],
    ['WIND', S.mission.windDir + '°/' + S.mission.windKt + 'KT'],
  ];
  let x = W - 18;
  ctx.textBaseline = 'middle';
  for (let i = chips.length - 1; i >= 0; i--) {
    const [label, val] = chips[i];
    ctx.font = '800 17px "Courier New", monospace';
    const w = ctx.measureText(val).width + 62;
    x -= w + 8;
    panel(ctx, x, 18, w, 40, 0.55);
    ctx.fillStyle = '#8fb8dd'; ctx.font = '900 11px Arial'; ctx.textAlign = 'left';
    ctx.fillText(label, x + 10, 39);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 17px "Courier New", monospace';
    ctx.fillText(val, x + 46, 39);
  }
}

function drawHeadingRibbon(ctx, S) {
  const cx = W / 2, y = 88, w = 380;
  panel(ctx, cx - w / 2, y - 14, w, 40, 0.5);
  const hdg = compassDeg(S.f);
  ctx.save();
  roundRect(ctx, cx - w / 2, y - 14, w, 40, 12); ctx.clip();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (hdg - Math.round(hdg / 5) * 5)) * 3.1;
    const major = deg % 30 === 0;
    ctx.strokeStyle = 'rgba(235,244,255,0.9)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x, y + (major ? 2 : 7));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10);
      ctx.fillStyle = label === 'N' ? '#ff8a7a' : '#eef3fa';
      ctx.font = '900 15px Arial';
      ctx.fillText(label, x, y - 4);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(cx, y + 16); ctx.lineTo(cx - 7, y + 26); ctx.lineTo(cx + 7, y + 26);
  ctx.closePath(); ctx.fill();
}

function drawTape(ctx, x, cy, value, unit, step, labelStep, col) {
  const h = 300, w = 74;
  panel(ctx, x - w / 2, cy - h / 2, w, h, 0.5);
  ctx.save();
  roundRect(ctx, x - w / 2, cy - h / 2, w, h, 12); ctx.clip();
  const pxPer = unit === 'KT' ? 3.4 : 0.34;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const base = Math.round(value / step) * step;
  for (let v = base - labelStep * 3; v <= base + labelStep * 3; v += step) {
    if (v < 0) continue;
    const y = cy - (v - value) * pxPer;
    if (y < cy - h / 2 + 8 || y > cy + h / 2 - 8) continue;
    const major = v % labelStep === 0;
    ctx.strokeStyle = 'rgba(235,244,255,0.85)';
    ctx.lineWidth = major ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + (unit === 'KT' ? 14 : -14), y);
    ctx.lineTo(x + (unit === 'KT' ? 30 : -30), y);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#eef3fa';
      ctx.font = '800 14px Arial';
      ctx.fillText(String(v), x + (unit === 'KT' ? -12 : 12), y);
    }
  }
  ctx.restore();
  // Current value box.
  ctx.fillStyle = '#0a1420';
  roundRect(ctx, x - 40, cy - 17, 80, 34, 7); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px "Courier New", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.round(value)), x, cy + 1);
  ctx.fillStyle = col;
  ctx.font = '900 11px Arial';
  ctx.fillText(unit, x, cy - h / 2 - 12);
}

function drawPitchLadder(ctx, S) {
  const f = S.f;
  ctx.save();
  ctx.translate(W / 2, H / 2 - 26);
  ctx.rotate(-f.roll);
  const pitchPx = clamp(f.pitch / DEG, -30, 30) * 4.4;
  ctx.translate(0, pitchPx);
  ctx.strokeStyle = 'rgba(140,255,170,0.85)';
  ctx.fillStyle = 'rgba(140,255,170,0.95)';
  ctx.lineWidth = 2.2;
  ctx.font = '800 13px Arial'; ctx.textAlign = 'center';
  for (const deg of [-20, -10, 10, 20]) {
    const y = -deg * 4.4;
    ctx.beginPath();
    ctx.moveTo(-86, y); ctx.lineTo(-34, y);
    ctx.moveTo(34, y); ctx.lineTo(86, y);
    ctx.stroke();
    ctx.fillText(String(Math.abs(deg)), -104, y + 4);
    ctx.fillText(String(Math.abs(deg)), 104, y + 4);
  }
  ctx.beginPath(); ctx.moveTo(-130, 0); ctx.lineTo(-52, 0);
  ctx.moveTo(52, 0); ctx.lineTo(130, 0); ctx.stroke();
  ctx.restore();
  // Flight-path marker (velocity vector).
  const fpmY = H / 2 - 26 - clamp(Math.atan2(f.vspeed, Math.max(f.speed, 10)) / DEG, -24, 24) * 4.4;
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(W / 2, fpmY, 11, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, fpmY); ctx.lineTo(W / 2 - 11, fpmY);
  ctx.moveTo(W / 2 + 11, fpmY); ctx.lineTo(W / 2 + 26, fpmY);
  ctx.moveTo(W / 2, fpmY - 11); ctx.lineTo(W / 2, fpmY - 20);
  ctx.stroke();
}

function drawObjectiveMarker(ctx, S, t) {
  const o = S.objective;
  if (!o || !S.cam) return;
  const f = S.f;
  const dist = Math.hypot(o.x - f.x, o.z - f.z);
  const p = S.cam.project(o.x, o.y, o.z);
  const maxY = S.camMode === 'cockpit' ? 386 : H - 90;
  const onScreen = p && p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < maxY;
  let mx, my;
  if (onScreen) { mx = p.x; my = p.y; }
  else {
    // Edge-clamped direction arrow.
    const bearing = Math.atan2(o.z - f.z, o.x - f.x);
    let rel = bearing - f.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    mx = clamp(W / 2 + Math.sin(rel) * 520, 80, W - 80);
    my = clamp(H / 2 - 40 - Math.cos(rel) * 60 + (p ? 0 : 120), 120, maxY - 40);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(clamp(rel, -1.4, 1.4));
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(15, 8); ctx.lineTo(0, 0); ctx.lineTo(-15, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    my += 34;
  }
  if (onScreen) {
    const pulse = 1 + Math.sin(t * 5) * 0.14;
    ctx.save();
    ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3;
    ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 12;
    const s = 17 * pulse;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
    my += 30;
  }
  ctx.font = '900 15px Arial'; ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 6;
  ctx.fillStyle = '#ffe2ae';
  const distTxt = dist > 950 ? (dist / 1000).toFixed(1) + ' KM'
                             : Math.round(dist) + ' M';
  ctx.fillText(o.label + ' · ' + distTxt, mx, my);
  ctx.shadowBlur = 0;
}

function drawRadio(ctx, S, t) {
  if (!S.radio || t > S.radio.until) return;
  const w = 560;
  const x = S.camMode === 'cockpit' ? 18 : W / 2 - w / 2;
  const y = S.camMode === 'cockpit' ? 156 : H - 96;
  panel(ctx, x, y, w, 78, 0.72);
  drawPilot(ctx, x + 46, y + 42, 0.62, S.radio.mood || 'smile');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb02e';
  ctx.font = '900 13px Arial';
  ctx.fillText('SORA · AOZORA TOWER 118.70', x + 92, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17.5px Arial';
  wrapText(ctx, '“' + S.radio.text + '”', x + 92, y + 50, w - 116, 21);
}
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); line = ''; yy += lh;
    }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
}

function drawWarnings(ctx, S, t) {
  const f = S.f;
  const warns = [];
  if (f.stalled) warns.push(['STALL', '#ff3b30']);
  // Pre-stall margin: buffet starts before the break (aoa ~14), so warn
  // while there is still time to lower the nose instead of after it drops.
  else if (!f.onGround && f.aoa > 13.5) warns.push(['STALL NEAR', '#ffb02e']);
  if (!f.onGround && f.gear < 0.9 && f.y < 120 && f.vspeed < -1) {
    warns.push(['GEAR', '#ffb02e']);
  }
  if (!f.onGround && f.y < 90 && f.vspeed < -7) warns.push(['PULL UP', '#ff3b30']);
  if (f.speed > 82) warns.push(['OVERSPEED', '#ff3b30']);
  if (f.fuel <= 0 && !f.onGround) warns.push(['ENGINE OUT', '#ff3b30']);
  // Crosswind component on final: pilots correct drift early, so show the
  // sideways push (and which side it comes from) while low and descending.
  if (!f.onGround && f.y < 160 && f.vspeed < -0.5) {
    const cross = -Math.sin(f.heading) * f.windX + Math.cos(f.heading) * f.windZ;
    if (Math.abs(cross) > 3.6) {
      warns.push(['XWIND ' + (cross > 0 ? '◀ ' : '▶ ') +
        Math.round(Math.abs(cross) * KT) + 'KT', '#7fd4ff']);
    }
  }
  warns.forEach(([label, col], i) => {
    if ((t * 2.6 + i * 0.3) % 1 > 0.78) return; // blink
    const y = 196 + i * 52;
    ctx.fillStyle = 'rgba(30,6,6,0.72)';
    roundRect(ctx, W / 2 - 118, y - 24, 236, 44, 9); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = '900 27px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚠ ' + label, W / 2, y + 1);
  });
}

export function drawHelp(ctx) {
  panel(ctx, W / 2 - 330, 92, 660, 520, 0.88);
  ctx.fillStyle = '#ffb02e';
  ctx.font = '900 26px Arial'; ctx.textAlign = 'center';
  ctx.fillText('SK-7 KESTREL — PILOT HANDBOOK', W / 2, 138);
  ctx.textAlign = 'left';
  CONTROLS.forEach(([key, desc], i) => {
    const y = 182 + i * 34;
    ctx.fillStyle = '#5df08a';
    ctx.font = '800 16.5px "Courier New", monospace';
    ctx.fillText(key, W / 2 - 296, y);
    ctx.fillStyle = '#e8f1fc';
    ctx.font = '600 16.5px Arial';
    ctx.fillText(desc, W / 2 + 6, y);
  });
  ctx.fillStyle = '#bcd6f2';
  ctx.font = '600 15px Arial'; ctx.textAlign = 'center';
  ctx.fillText('Rotate at 62 kt · Approach 65 kt, flaps 35°, gear down · H to close',
               W / 2, 578);
}

// --- Sora, the pilot --------------------------------------------------------
export function drawPilot(ctx, x, y, s, mood = 'smile') {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  // Flight jacket + scarf.
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath();
  ctx.moveTo(-44, 78); ctx.quadraticCurveTo(-46, 34, -22, 26);
  ctx.lineTo(22, 26); ctx.quadraticCurveTo(46, 34, 44, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(-13, 28); ctx.lineTo(13, 28); ctx.lineTo(0, 58);
  ctx.closePath(); ctx.fill();
  drawStar(ctx, -26, 56, 9, '#ffd60a');
  // Scarf tails.
  ctx.fillStyle = '#e85447';
  ctx.beginPath();
  ctx.moveTo(14, 30); ctx.quadraticCurveTo(52, 44, 58, 76);
  ctx.quadraticCurveTo(40, 80, 24, 52); ctx.closePath(); ctx.fill();
  // Neck + face.
  ctx.fillStyle = '#ffd9bd';
  ctx.fillRect(-9, 12, 18, 20);
  ctx.beginPath(); ctx.ellipse(0, -14, 34, 38, 0, 0, 7);
  ctx.fillStyle = '#ffe3c8'; ctx.fill();
  // Hair: teal bob with ahoge.
  ctx.fillStyle = '#1f7a8c';
  ctx.beginPath();
  ctx.ellipse(0, -30, 39, 34, 0, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(40, 6, 30, 22);
  ctx.quadraticCurveTo(34, -16, 20, -34);
  ctx.quadraticCurveTo(8, -22, -2, -36);
  ctx.quadraticCurveTo(-14, -22, -24, -34);
  ctx.quadraticCurveTo(-36, -14, -30, 22);
  ctx.quadraticCurveTo(-40, 4, -39, -30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1f7a8c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2, -62); ctx.quadraticCurveTo(16, -82, 30, -74);
  ctx.stroke();
  // Goggles pushed up on the forehead.
  ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-36, -44); ctx.lineTo(36, -44); ctx.stroke();
  for (const gx of [-17, 17]) {
    ctx.beginPath(); ctx.arc(gx, -44, 14, 0, 7);
    ctx.fillStyle = 'rgba(140,210,245,0.9)'; ctx.fill();
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(gx - 4, -49, 4.4, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
  }
  // Eyes / brows / mouth by mood.
  ctx.strokeStyle = '#26303c'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  for (const ex of [-15, 15]) {
    if (mood === 'worried') {
      ctx.beginPath(); ctx.arc(ex, -10, 5.4, 0, 7);
      ctx.fillStyle = '#26303c'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - 8, -24); ctx.lineTo(ex + 8, -19); ctx.stroke();
    } else if (mood === 'cheer') {
      ctx.beginPath(); ctx.arc(ex, -8, 7, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(ex, -10, 4.6, 7, 0, 0, 7);
      ctx.fillStyle = '#26303c'; ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 1.6, -13, 1.8, 0, 7);
      ctx.fillStyle = '#fff'; ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,140,150,0.55)';
  ctx.beginPath(); ctx.ellipse(-24, 4, 8, 4.6, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(24, 4, 8, 4.6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b85c4a'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  if (mood === 'cheer') ctx.arc(0, 8, 9, 0.12 * Math.PI, 0.88 * Math.PI);
  else if (mood === 'worried') ctx.arc(0, 22, 7, 1.15 * Math.PI, 1.85 * Math.PI);
  else ctx.arc(0, 6, 8, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // Headset mic.
  ctx.strokeStyle = '#26303c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -16, 38, -0.25, 1.15); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(34, 8); ctx.quadraticCurveTo(30, 22, 16, 20); ctx.stroke();
  ctx.fillStyle = '#26303c';
  ctx.beginPath(); ctx.ellipse(13, 20, 6, 4, 0.4, 0, 7); ctx.fill();
  ctx.restore();
}

// --- Screens ----------------------------------------------------------------
export function drawTitle(ctx, S, t) {
  // Soft darkening over the live scenic backdrop.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(8,16,30,0.34)');
  g.addColorStop(0.6, 'rgba(8,16,30,0.10)');
  g.addColorStop(1, 'rgba(8,16,30,0.52)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  drawPilot(ctx, 168, 300 + Math.sin(t * 1.6) * 5, 1.85, 'cheer');
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 21px Arial';
  ctx.fillText('《苍穹座舱》 · AOZORA FLIGHT CLUB', 330, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 86px Arial';
  ctx.fillText('SKYBOUND', 326, 188);
  ctx.fillStyle = '#ffb02e';
  ctx.fillText('COCKPIT', 326, 272);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dcebfb';
  ctx.font = '700 20px Arial';
  ctx.fillText('A real little flight sim: steam gauges, stall buffet, crosswinds —', 330, 314);
  ctx.fillText('and Sora on the radio to talk you home.', 330, 342);

  // Mission cards.
  S.buttons = [];
  MISSIONS.forEach((m, i) => {
    const x = 330 + i * 296, y = 414, w = 280, h = 188;
    const selected = S.selectedMission === i;
    const hover = S.mouse.x > x && S.mouse.x < x + w &&
                  S.mouse.y > y && S.mouse.y < y + h;
    ctx.fillStyle = selected ? 'rgba(255,176,46,0.92)' :
                    hover ? 'rgba(16,32,54,0.88)' : 'rgba(10,20,36,0.78)';
    roundRect(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = selected ? '#fff3d6' : 'rgba(150,200,245,0.5)';
    ctx.lineWidth = selected ? 3 : 1.6; ctx.stroke();
    const ink = selected ? '#2a1c05' : '#ffffff';
    const sub = selected ? '#5a4210' : '#bcd6f2';
    ctx.fillStyle = selected ? '#8a5a00' : '#ffb02e';
    ctx.font = '900 13px Arial'; ctx.textAlign = 'left';
    ctx.fillText(m.num + ' · ' + m.weather.toUpperCase(), x + 20, y + 34);
    ctx.fillStyle = ink;
    ctx.font = '900 24px Arial';
    wrapText(ctx, m.title, x + 20, y + 66, w - 40, 28);
    ctx.fillStyle = sub;
    ctx.font = '600 15.5px Arial';
    wrapText(ctx, m.sub, x + 20, y + 110, w - 40, 21);
    const best = S.best[m.id];
    ctx.font = '800 14px Arial';
    ctx.fillStyle = selected ? '#8a5a00' : '#5df08a';
    ctx.fillText(best ? 'BEST GRADE ' + best : 'NOT FLOWN YET', x + 20, y + h - 18);
    S.buttons.push({ x, y, w, h, action: 'mission:' + i });
  });

  // Fly button.
  const bx = 330, by = 612, bw = 280, bh = 62;
  const pulse = 1 + Math.sin(t * 3.4) * 0.02;
  ctx.save();
  ctx.translate(bx + bw / 2, by + bh / 2); ctx.scale(pulse, pulse);
  const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
  bg.addColorStop(0, '#ffb02e'); bg.addColorStop(1, '#f07f13');
  ctx.fillStyle = bg;
  roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 16); ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#2a1c05';
  ctx.font = '900 27px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✈  TAKE OFF', 0, 2);
  ctx.restore();
  S.buttons.push({ x: bx, y: by, w: bw, h: bh, action: 'fly' });

  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(220,236,252,0.92)';
  ctx.font = '600 15.5px Arial';
  ctx.fillText('W/S pitch · A/D roll · Shift/Ctrl throttle · F flaps · G gear · C camera · H handbook',
               646, 640);
  ctx.fillText('Click a mission, then TAKE OFF — or press 1 / 2 / 3 and Enter.', 646, 666);
}

export function drawResult(ctx, S, t) {
  ctx.fillStyle = 'rgba(6,12,22,0.58)';
  ctx.fillRect(0, 0, W, H);
  const r = S.result;
  const w = 640, h = 540, x = W / 2 - w / 2, y = 84;
  panel(ctx, x, y, w, h, 0.92);
  drawPilot(ctx, x + 92, y + 118, 1.05, r.crashed ? 'worried' : 'cheer');
  ctx.textAlign = 'left';
  ctx.fillStyle = r.crashed ? '#ff8a7a' : '#5df08a';
  ctx.font = '900 20px Arial';
  ctx.fillText(S.mission.num + ' · ' + S.mission.title.toUpperCase(), x + 176, y + 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Arial';
  ctx.fillText(r.headline, x + 176, y + 110);
  ctx.fillStyle = '#bcd6f2';
  ctx.font = '600 17px Arial';
  wrapText(ctx, r.sub, x + 176, y + 142, w - 210, 23);
  // Grade stamp.
  ctx.save();
  ctx.translate(x + w - 96, y + 92);
  ctx.rotate(-0.16);
  ctx.strokeStyle = r.gradeCol; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 54, 0, 7); ctx.stroke();
  ctx.fillStyle = r.gradeCol;
  ctx.font = '900 58px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(r.grade, 0, 3);
  ctx.restore();
  // Stat rows.
  ctx.textBaseline = 'alphabetic';
  r.rows.forEach(([label, val], i) => {
    const ry = y + 216 + i * 40;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, x + 36, ry - 26, w - 72, 34, 8); ctx.fill();
    ctx.fillStyle = '#bcd6f2';
    ctx.font = '700 16.5px Arial'; ctx.textAlign = 'left';
    ctx.fillText(label, x + 54, ry - 3);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px "Courier New", monospace'; ctx.textAlign = 'right';
    ctx.fillText(val, x + w - 54, ry - 3);
  });
  S.buttons = [];
  const buttons = [['↻  FLY AGAIN', 'retry'], ['☰  MISSIONS', 'menu']];
  buttons.forEach(([label, action], i) => {
    const bx = x + 36 + i * (w / 2 - 24), by = y + h - 84, bw = w / 2 - 60, bh = 56;
    ctx.fillStyle = i === 0 ? '#ffb02e' : 'rgba(30,48,74,0.95)';
    roundRect(ctx, bx, by, bw, bh, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = i === 0 ? '#2a1c05' : '#ffffff';
    ctx.font = '900 21px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 1);
    S.buttons.push({ x: bx, y: by, w: bw, h: bh, action });
  });
  ctx.textBaseline = 'alphabetic';
}
