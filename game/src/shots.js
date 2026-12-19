// Deterministic screenshot poses: ?shot=cover|title|landing|storm&seed=7
// Each pose freezes the simulation at a composed moment of real gameplay.
import { MISSIONS } from './config.js';
import { newFlight } from './physics.js';

export function applyShot(S, name) {
  S.shotMode = true;
  S.paused = false;
  S.showHelp = false;
  if (name === 'title') {
    S.screen = 'title';
    S.selectedMission = 0;
    S.mission = MISSIONS[0];
    S.f = newFlight(S.mission);
    Object.assign(S.f, {
      x: -1150, y: 300, z: 980, heading: 0.52, pitch: 0.03, roll: -0.34,
      speed: 56, throttle: 0.8, gear: 0, onGround: false, fuel: 92,
    });
    S.camMode = 'chase';
    S.t = 42;
    return;
  }
  if (name === 'landing') {
    startPose(S, 0);
    Object.assign(S.f, {
      x: -1260, y: 86, z: 14, heading: 0.004, pitch: -0.03, roll: 0.04,
      speed: 34, vspeed: -2.6, throttle: 0.3, gear: 1, flaps: 2,
      onGround: false, fuel: 61,
    });
    S.ringIndex = 8;
    S.phase = 'land';
    S.elapsed = 196;
    S.score = 8000;
    S.camMode = 'chase';
    S.t = 196;
    S.radio = { text: 'On glidepath, Kestrel. PAPI two red, two white — ' +
      'flare at the numbers and she is yours.', until: 1e9, mood: 'smile' };
    return;
  }
  if (name === 'storm') {
    startPose(S, 2);
    Object.assign(S.f, {
      x: -1780, y: 216, z: 335, heading: -0.186, pitch: 0.015, roll: -0.21,
      speed: 47, vspeed: -1.8, throttle: 0.58, gear: 1, flaps: 1,
      onGround: false, fuel: 23, damage: 12,
    });
    S.phase = 'land';
    S.elapsed = 128;
    S.score = 0;
    S.camMode = 'cockpit';
    S.t = 30;
    S.radio = { text: 'Gusts to thirty-four knots, Kestrel. Keep the speed ' +
      'up, ride the needles, I have the runway lights at full.', until: 1e9,
      mood: 'worried' };
    return;
  }
  // cover (default): cockpit, first ring ahead, coast and city beyond,
  // every gauge alive in golden light.
  startPose(S, 0);
  Object.assign(S.f, {
    x: 1130, y: 180, z: -185, heading: -0.565, pitch: -0.008, roll: -0.13,
    speed: 58, vspeed: 3.4, throttle: 0.79, gear: 0, flaps: 0,
    onGround: false, fuel: 86,
  });
  S.ringIndex = 0;
  S.phase = 'rings';
  S.elapsed = 74;
  S.score = 0;
  S.camMode = 'cockpit';
  S.t = 74;
  S.radio = { text: 'Ring one dead ahead, Kestrel. Thread it clean and the ' +
    'coast is ours. Wind three-zero-zero at eight.', until: 1e9, mood: 'smile' };
}

function startPose(S, missionIndex) {
  S.screen = 'fly';
  S.selectedMission = missionIndex;
  S.mission = MISSIONS[missionIndex];
  S.f = newFlight(S.mission);
  S.gearTarget = S.f.gear;
  S.ringIndex = 0;
  S.cargo = { state: 'aboard', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  S.elapsed = 0;
  S.score = 0;
  S.result = null;
}
