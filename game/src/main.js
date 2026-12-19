// Skybound Cockpit — game state, mission logic and the main loop.
import { W, H, MISSIONS, KT, FT } from './config.js';
import { clamp } from './random.js';
import { buildWorld, RINGS, DROP_ZONE, groundHeight } from './world.js';
import { newFlight, stepFlight, landingScore } from './physics.js';
import { renderScene } from './render.js';
import { drawCockpit } from './cockpit.js';
import { drawHUD, drawTitle, drawResult } from './hud.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;

const S = {
  screen: 'title',
  selectedMission: 0,
  mission: MISSIONS[0],
  world: buildWorld(seed),
  f: null,
  camMode: 'cockpit',
  t: 0,
  elapsed: 0,
  score: 0,
  ringIndex: 0,
  phase: 'rings',
  cargo: { state: 'aboard', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },
  objective: null,
  objectiveText: '',
  objectiveSub: '',
  radio: null,
  message: null,
  paused: false,
  showHelp: false,
  buttons: [],
  mouse: { x: 0, y: 0 },
  best: loadBest(),
  result: null,
  gearTarget: 1,
  shotMode: false,
  endTimer: -1,
  flags: {},
};
const input = new Input(canvas);
const audio = new AudioEngine();
S.f = newFlight(S.mission);
// Scenic title backdrop: airborne over the bay at golden hour.
Object.assign(S.f, {
  x: -1150, y: 300, z: 980, heading: 0.52, pitch: 0.03, roll: -0.3,
  speed: 56, throttle: 0.8, gear: 0, onGround: false, fuel: 92,
});
S.camMode = 'chase';

if (params.get('shot')) applyShot(S, params.get('shot'));
updateObjective();
window.__skybound = S;
S.startMission = (i) => startMission(i);

function loadBest() {
  try { return JSON.parse(localStorage.getItem('skybound-best') || '{}'); }
  catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem('skybound-best', JSON.stringify(S.best)); }
  catch { /* private mode */ }
}

function say(text, mood = 'smile', secs = 6.5) {
  S.radio = { text, mood, until: S.t + secs };
  audio.radio();
}
function flash(text, col = '#ffffff', secs = 2.2) {
  S.message = { text, col, until: S.t + secs };
}

function startMission(i) {
  S.selectedMission = i;
  S.mission = MISSIONS[i];
  S.f = newFlight(S.mission);
  S.gearTarget = S.f.gear;
  S.screen = 'fly';
  S.camMode = 'cockpit';
  S.elapsed = 0;
  S.score = 0;
  S.ringIndex = 0;
  S.phase = S.mission.id === 'rings' ? 'rings' :
            S.mission.id === 'cargo' ? 'drop' : 'land';
  S.cargo = { state: 'aboard', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  S.result = null;
  S.paused = false;
  S.showHelp = false;
  S.endTimer = -1;
  S.flags = {};
  audio.ensure();
  if (S.mission.id === 'rings') {
    say('Kestrel, cleared for take-off runway zero-nine. Throttle up, ' +
        'rotate at sixty-two knots, then chase the orange ring.');
  } else if (S.mission.id === 'cargo') {
    say('Relief crate is strapped in. The harbour raft is south-west — ' +
        'press B to drop, and watch the crosswind drift.');
  } else {
    say('Kestrel, tower. Squall line is overhead, wind one-two-zero at ' +
        'two-four gusting. Runway zero-nine, bring her home.', 'worried');
  }
  updateObjective();
}

function updateObjective() {
  const m = S.mission;
  if (S.screen === 'title') { S.objective = null; return; }
  if (S.phase === 'rings') {
    const [x, y, z] = RINGS[S.ringIndex];
    S.objective = { x, y, z, label: 'RING ' + (S.ringIndex + 1) + '/8' };
    S.objectiveText = 'Thread ring ' + (S.ringIndex + 1) + ' of 8';
    S.objectiveSub = 'Fly through the orange ring centre';
  } else if (S.phase === 'drop') {
    S.objective = { x: DROP_ZONE.x, y: 30, z: DROP_ZONE.z, label: 'DROP ZONE' };
    S.objectiveText = S.cargo.state === 'aboard'
      ? 'Drop the crate on the raft' : 'Crate away — watch it drift';
    S.objectiveSub = 'Press B overhead · lead the crosswind';
  } else {
    S.objective = { x: -420, y: 40, z: 0, label: 'RWY 09' };
    S.objectiveText = 'Land on runway 09';
    S.objectiveSub = 'Gear down (G) · flaps (F) · 65 kt final';
  }
  if (m.id === 'storm' && S.phase === 'land') {
    S.objectiveSub = 'ILS needles · gear down · mind the gusts';
  }
}

function handleActions() {
  for (const a of input.drainActions()) {
    audio.ensure();
    if (a === '__click') {
      const c = input.mouse.clicked;
      if (c) {
        for (const b of S.buttons) {
          if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
            activate(b.action);
            break;
          }
        }
      }
      continue;
    }
    if (S.screen === 'title') {
      if (a === '1' || a === '2' || a === '3') {
        S.selectedMission = Number(a) - 1;
        audio.blip(880, 0.08, 'triangle', 0.14);
      } else if (a === 'enter' || a === ' ') {
        startMission(S.selectedMission);
      } else if (a === 'h') S.showHelp = !S.showHelp;
      continue;
    }
    if (S.screen === 'result') {
      if (a === 'r' || a === 'enter') startMission(S.selectedMission);
      else if (a === 'escape') toTitle();
      continue;
    }
    // Flying.
    const f = S.f;
    if (a === 'f') {
      f.flaps = (f.flaps + 1) % 3;
      audio.gearClunk();
      flash('FLAPS ' + [0, 15, 35][f.flaps] + '°', '#bcd6f2', 1.1);
    } else if (a === 'g') {
      if (!f.onGround) {
        S.gearTarget = S.gearTarget > 0.5 ? 0 : 1;
        audio.gearClunk();
        flash(S.gearTarget ? 'GEAR DOWN' : 'GEAR UP', '#bcd6f2', 1.1);
      }
    } else if (a === 'c') {
      S.camMode = S.camMode === 'cockpit' ? 'chase' : 'cockpit';
    } else if (a === 'b') {
      dropCargo();
    } else if (a === 'h') S.showHelp = !S.showHelp;
    else if (a === 'p') S.paused = !S.paused;
    else if (a === 'm') {
      audio.muted = !audio.muted;
      flash(audio.muted ? 'SOUND OFF' : 'SOUND ON', '#bcd6f2', 1.1);
    } else if (a === 'r') startMission(S.selectedMission);
    else if (a === 'escape') toTitle();
  }
}
function activate(action) {
  if (action.startsWith('mission:')) {
    S.selectedMission = Number(action.split(':')[1]);
    audio.ensure();
    audio.blip(880, 0.08, 'triangle', 0.14);
  } else if (action === 'fly') startMission(S.selectedMission);
  else if (action === 'retry') startMission(S.selectedMission);
  else if (action === 'menu') toTitle();
}
function toTitle() {
  S.screen = 'title';
  S.mission = MISSIONS[S.selectedMission];
  S.f = newFlight(S.mission);
  Object.assign(S.f, {
    x: -1150, y: 300, z: 980, heading: 0.52, pitch: 0.03, roll: -0.3,
    speed: 56, throttle: 0.8, gear: 0, onGround: false, fuel: 92,
  });
  S.camMode = 'chase';
  S.paused = false;
  updateObjective();
}

function dropCargo() {
  const f = S.f;
  if (S.mission.id !== 'cargo' || S.cargo.state !== 'aboard' || f.onGround) return;
  S.cargo = {
    state: 'falling', x: f.x, y: f.y - 3, z: f.z,
    vx: Math.cos(f.heading) * f.speed, vy: f.vspeed, vz: Math.sin(f.heading) * f.speed,
  };
  audio.blip(520, 0.16, 'triangle', 0.2);
  say('Crate away! Parachute is open — now bring the Kestrel home.', 'cheer');
  updateObjective();
}

function stepCargo(dt) {
  const c = S.cargo;
  if (c.state !== 'falling') return;
  const f = S.f;
  // Parachute: horizontal velocity bleeds to wind drift, sink settles ~6 m/s.
  c.vx += (f.windX - c.vx) * Math.min(1, dt * 0.55);
  c.vz += (f.windZ - c.vz) * Math.min(1, dt * 0.55);
  c.vy += (-6.2 - c.vy) * Math.min(1, dt * 1.4);
  c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  if (c.y <= 1.5) {
    c.y = 1.5;
    c.state = 'landed';
    const dist = Math.hypot(c.x - DROP_ZONE.x, c.z - DROP_ZONE.z);
    S.cargoDist = dist;
    const pts = Math.round(clamp(3000 - dist * 11, 0, 3000));
    S.score += pts;
    if (dist < 45) {
      flash('BULLSEYE DROP +' + pts, '#5df08a', 3);
      say('Bullseye! The harbour crew is cheering, Kestrel. ' +
          'Now land her back at Aozora.', 'cheer');
    } else if (dist < DROP_ZONE.r) {
      flash('CRATE ON TARGET +' + pts, '#5df08a', 3);
      say('Crate is on the raft. Lovely work — come on home.', 'cheer');
    } else {
      flash('CRATE ' + Math.round(dist) + ' M OFF +' + pts, '#ffb02e', 3);
      say('Crate splashed ' + Math.round(dist) + ' metres off. ' +
          'The boat crew will fish it out. Land when ready.', 'worried');
    }
    S.phase = 'land';
    updateObjective();
  }
}

function stepMission(dt) {
  const f = S.f;
  S.elapsed += dt;
  // Gear transit.
  const gearRate = 0.55 * dt;
  f.gear += clamp(S.gearTarget - f.gear, -gearRate, gearRate);

  if (S.phase === 'rings') {
    const [x, y, z] = RINGS[S.ringIndex];
    const d = Math.hypot(f.x - x, f.y - y, f.z - z);
    if (d < 55 && !f.onGround) {
      S.ringIndex++;
      S.score += 1000;
      audio.ringChime(S.ringIndex - 1);
      flash('RING ' + S.ringIndex + '/8  +1000', '#ffb02e', 1.8);
      if (S.ringIndex >= RINGS.length) {
        S.phase = 'land';
        say('All eight rings! Beautiful flying. Runway zero-nine is yours — ' +
            'gear down, flaps down, sixty-five knots.', 'cheer');
      } else if (S.ringIndex === 4) {
        say('Halfway round the circuit. Watch your fuel and keep her smooth.');
      }
      updateObjective();
    }
  }
  stepCargo(dt);

  // Radio triggers.
  const fl = S.flags;
  if (!fl.airborne && !f.onGround && f.y > 60) {
    fl.airborne = true;
    if (S.mission.id !== 'storm') {
      say('Positive climb, gear up when ready. The island is yours, Kestrel.');
    }
  }
  if (f.stalled && S.t - (fl.stallSay || -99) > 9) {
    fl.stallSay = S.t;
    say('Stall! Nose down, power up — let her fly again!', 'worried', 4);
  }
  if (f.fuel < 18 && f.fuel > 0 && !fl.lowFuel) {
    fl.lowFuel = true;
    say('Fuel is getting low, Kestrel. Shortest way home, please.', 'worried');
  }
  if (f.fuel <= 0 && !fl.engineOut) {
    fl.engineOut = true;
    say('Engine is out! Glide her in — best glide about seventy knots, ' +
        'pick a field if you cannot make the runway.', 'worried', 8);
  }
  const distRwy = Math.hypot(f.x + 420, f.z);
  if (S.phase === 'land' && !fl.final && distRwy < 2600 && f.y < 330 &&
      !f.onGround) {
    fl.final = true;
    say(S.mission.id === 'storm'
      ? 'You are on final. PAPI lights ahead, gusts easing near the ground. ' +
        'Flare gently and let her settle.'
      : 'On final for zero-nine. Two red, two white on the PAPI — ' +
        'flare at the numbers.');
  }
  if (f.justLanded) {
    f.justLanded = false;
    audio.thud(f.touchdown && f.touchdown.sink > 3.4);
    if (!f.crashed && S.phase === 'land') {
      say('Touchdown! Roll her out and brake to a stop.', 'cheer', 4.5);
    }
  }
  if (f.stalled && S.t - (fl.horn || 0) > 0.42) {
    fl.horn = S.t;
    audio.stallHorn();
  }
  if (S.lightning) { S.lightning = false; audio.thunder(); }

  // End conditions.
  if (f.crashed && S.endTimer < 0) {
    S.endTimer = 1.7;
    audio.thud(true);
    say('Kestrel, tower — we see you. Rescue boat and fire crew are rolling. ' +
        'Stay with the aircraft.', 'worried', 8);
  }
  const stopped = f.onGround && f.speed < 5.5 && f.airTime > 18;
  if (!f.crashed && stopped && S.phase === 'land' && S.endTimer < 0) {
    S.endTimer = 0.9;
  }
  if (!f.crashed && stopped && S.phase !== 'land' && f.fuel <= 0 && S.endTimer < 0) {
    S.endTimer = 0.9; // stranded: mission incomplete
  }
  if (S.endTimer > 0) {
    S.endTimer -= dt;
    if (S.endTimer <= 0) finishMission();
  }
}

function finishMission() {
  const f = S.f, m = S.mission;
  const land = landingScore(f);
  const timeBonus = f.crashed ? 0 :
    Math.max(0, Math.round((m.par - S.elapsed) * 9));
  const fuelBonus = f.crashed ? 0 : Math.round(f.fuel * 6);
  const landPts = land ? land.score * 22 : 0;
  const damagePenalty = Math.round(f.damage * 14);
  S.score = Math.max(0, S.score + landPts + timeBonus + fuelBonus - damagePenalty);
  const maxScore = m.id === 'rings' ? 8000 + 2200 + 900 :
                   m.id === 'cargo' ? 3000 + 2200 + 900 : 2200 + 1100;
  const pct = S.score / maxScore;
  const grade = f.crashed ? 'F' : pct > 0.82 ? 'S' : pct > 0.66 ? 'A' :
                pct > 0.5 ? 'B' : pct > 0.34 ? 'C' : 'D';
  const gradeCol = { S: '#ffd60a', A: '#5df08a', B: '#6fc3ff',
                     C: '#ffb02e', D: '#ff9500', F: '#ff3b30' }[grade];
  const mm = String(Math.floor(S.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(S.elapsed % 60)).padStart(2, '0');
  const rows = [
    ['Flight time', mm + ':' + ss + '  (par ' + Math.floor(m.par / 60) + ':' +
      String(m.par % 60).padStart(2, '0') + ')'],
    ['Landing', land ? land.label + ' · ' + land.score + '/100' : '—'],
    ...(land && land.parts.length
      ? land.parts.map(([label, pts, max, note]) =>
          ['  ' + label, pts + '/' + max + ' · ' + note])
      : []),
    ['Fuel remaining', Math.round(f.fuel) + '%'],
    ['Hull damage', Math.round(f.damage) + '%'],
    ['Bonuses (time+fuel)', '+' + (timeBonus + fuelBonus)],
    ['FINAL SCORE', String(S.score)],
  ];
  if (m.id === 'cargo' && S.cargoDist !== undefined) {
    rows.splice(1, 0, ['Drop accuracy', Math.round(S.cargoDist) + ' m from centre']);
  }
  if (m.id === 'rings') {
    rows.splice(1, 0, ['Rings threaded', S.ringIndex + ' / 8']);
  }
  S.result = {
    crashed: f.crashed,
    headline: f.crashed ? 'Aircraft down' :
              grade === 'S' ? 'Textbook flight!' :
              grade === 'A' ? 'Beautifully flown' : 'Mission complete',
    sub: f.crashed ? f.crashReason + '. Sora is already ordering parts — ' +
                     'shake it off and fly it again.'
                   : 'Sora logs the flight, stamps your logbook and puts the ' +
                     'kettle on. The island approves.',
    grade, gradeCol, rows: rows.slice(0, 8),
  };
  const prev = S.best[m.id];
  const order = 'FDCBAS';
  if (!prev || order.indexOf(grade) > order.indexOf(prev)) {
    S.best[m.id] = grade;
    saveBest();
  }
  S.screen = 'result';
  if (!f.crashed) audio.fanfare();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.066, (now - last) / 1000);
  last = now;
  S.mouse.x = input.mouse.x;
  S.mouse.y = input.mouse.y;
  handleActions();

  if (S.shotMode) {
    dt = 0; // frozen pose; render the same composed frame
  } else if (S.screen === 'title') {
    S.t += dt;
    // Gentle scenic orbit for the backdrop.
    S.f.heading += dt * 0.045;
    S.f.x += Math.cos(S.f.heading) * S.f.speed * dt;
    S.f.z += Math.sin(S.f.heading) * S.f.speed * dt;
    S.f.y = 300 + Math.sin(S.t * 0.4) * 16;
    S.f.roll = -0.3 + Math.sin(S.t * 0.7) * 0.06;
  } else if (S.screen === 'fly' && !S.paused) {
    S.t += dt;
    const axes = input.axes();
    S.f.throttle = clamp(S.f.throttle + axes.throttle * 0.55 * dt +
                         input.wheel, 0, 1);
    input.wheel = 0;
    S.f.brakes = axes.brakes;
    const sub = 2;
    for (let i = 0; i < sub; i++) {
      stepFlight(S.f, axes, S.mission, S.t, dt / sub);
    }
    stepMission(dt);
  } else {
    S.t += dt * 0.25;
  }

  // --- render ---
  ctx.clearRect(0, 0, W, H);
  renderScene(ctx, S);
  if (S.screen === 'title') {
    drawTitle(ctx, S, S.t);
    if (S.showHelp) drawHUD(ctx, { ...S, screen: 'fly', objective: null }, S.t);
  } else {
    if (S.camMode === 'cockpit') drawCockpit(ctx, S, S.t);
    drawHUD(ctx, S, S.t);
    if (S.screen === 'result') drawResult(ctx, S, S.t);
  }
  audio.update(S.f, S.mission.weather, S.screen === 'fly' && !S.paused);
}
requestAnimationFrame(frame);
