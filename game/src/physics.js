// Flight model: lift curve with stall break, induced + parasite drag,
// flap/gear drag, crosswind drift, ground effect, gusts and damage effects.
// Units: metres, seconds, radians. Heading 0 = east (+x), +z = south.
import { clamp, wrapAngle, DEG } from './random.js';
import { PLANE, GRAV, AIRPORT } from './config.js';
import { groundHeight, isRunway, terrainHeight } from './world.js';

export function newFlight(mission) {
  const f = {
    x: -560, y: AIRPORT.elev + 2.1, z: 0,
    heading: 0, pitch: 0, roll: 0, yawRate: 0,
    speed: 0, vspeed: 0, throttle: 0, rpm: 0.12,
    flaps: 0, gear: 1, gearMoving: 0, brakes: false,
    fuel: mission.fuel, damage: 0, onGround: true,
    stalled: false, aoa: 0, gLoad: 1, buffet: 0,
    windX: 0, windZ: 0, gust: 0, trim: 0,
    touchdown: null, crashed: false, crashReason: '',
    airTime: 0, maxAlt: 0, dist: 0,
  };
  if (mission.start === 'air') {
    // Storm return: 6 km west of the field, inbound, gear up, flaps clean.
    f.x = -5200; f.y = 520; f.z = 1500;
    f.heading = Math.atan2(-1500, 5200);
    f.speed = 52; f.throttle = 0.62; f.gear = 0; f.onGround = false;
    f.pitch = 0.01;
  }
  return f;
}

export function stallSpeed(f) {
  return PLANE.stallBase - PLANE.flapLift[f.flaps];
}

export function stepFlight(f, input, mission, t, dt) {
  if (f.crashed) { f.speed = Math.max(0, f.speed - 18 * dt); return; }
  const windRad = (mission.windDir - 90) * DEG; // wind FROM direction
  const windMs = mission.windKt * 0.514;
  const gustAmp = mission.weather === 'storm' ? 7.5 :
                  mission.weather === 'breeze' ? 2.6 : 1.1;
  f.gust = Math.sin(t * 0.9) * 0.55 + Math.sin(t * 2.37 + 1.3) * 0.3 +
           Math.sin(t * 5.1) * 0.15;
  const gustMs = f.gust * gustAmp;
  f.windX = -Math.cos(windRad) * (windMs + gustMs);
  f.windZ = -Math.sin(windRad) * (windMs + gustMs);

  // --- controls ---------------------------------------------------------
  const authority = clamp(f.speed / 34, 0.12, 1) * (f.damage > 55 ? 0.72 : 1);
  const pitchIn = input.pitch + f.trim;
  f.pitch += pitchIn * 0.46 * authority * dt;
  f.pitch = clamp(f.pitch, -0.58, 0.5);
  if (f.onGround) f.pitch = clamp(f.pitch, -0.02, 0.16);
  const rollTarget = input.roll * 1.05;
  f.roll += clamp(rollTarget - f.roll, -2.3 * dt, 2.3 * dt) *
            (0.35 + authority * 0.65);
  if (f.onGround) f.roll *= Math.max(0, 1 - 6 * dt);

  // Coordinated turn: bank angle drives heading rate, rudder adds yaw.
  const turnRate = f.onGround
    ? input.yaw * 0.35 * clamp(f.speed / 12, 0, 1)
    : (GRAV * Math.tan(clamp(f.roll, -1.1, 1.1)) / Math.max(f.speed, 18)) +
      input.yaw * 0.16 * authority;
  f.heading = wrapAngle(f.heading + turnRate * dt);
  f.yawRate = turnRate;

  // --- engine / fuel ------------------------------------------------------
  const engineHealth = f.fuel > 0 ? 1 - f.damage / 260 : 0;
  f.rpm += ((0.12 + f.throttle * 0.88) * (f.fuel > 0 ? 1 : 0.25) - f.rpm) *
           Math.min(1, dt * 2.4);
  if (f.fuel > 0) {
    f.fuel = Math.max(0, f.fuel -
      PLANE.fuelBurn * (0.25 + f.throttle * f.throttle) * dt);
  }

  // --- aerodynamics -------------------------------------------------------
  const v = f.speed;
  const vs = stallSpeed(f);
  // Angle of attack proxy: nose attitude vs flight path, plus load factor.
  const pathAngle = Math.atan2(f.vspeed, Math.max(v, 8));
  f.aoa = (f.pitch - pathAngle) / DEG + Math.max(0, f.gLoad - 1) * 3.2;
  const wasStalled = f.stalled;
  f.stalled = !f.onGround && (v < vs || f.aoa > 17.5);
  f.buffet += ((f.stalled ? 1 : 0) - f.buffet) * Math.min(1, dt * 5);
  if (f.stalled && !wasStalled) f.stallCount = (f.stallCount || 0) + 1;

  const liftRatio = clamp((v / vs) * (v / vs), 0, 1.6);
  let lift = GRAV * Math.min(liftRatio, 1) *
             Math.cos(clamp(f.roll, -1.2, 1.2));
  if (f.aoa > 14) lift *= Math.max(0.4, 1 - (f.aoa - 14) * 0.09); // stall break
  // Ground effect: extra lift within a wingspan of the surface.
  const agl = f.y - groundHeight(f.x, f.z);
  if (!f.onGround && agl < 16 && agl > 0) lift *= 1 + (1 - agl / 16) * 0.14;

  const thrust = PLANE.maxThrustAccel * f.throttle * engineHealth;
  const parasite = PLANE.dragK * v * v;
  const induced = PLANE.inducedK * GRAV * GRAV / Math.max(v * v, 220) *
                  (f.stalled ? 2.1 : 1);
  const configDrag = (PLANE.flapDrag[f.flaps] + PLANE.gearDrag * f.gear) *
                     clamp(v / 48, 0, 1.4);
  const gravityAlongPath = -GRAV * Math.sin(pathAngle);
  let accel = thrust - parasite - induced - configDrag + gravityAlongPath;
  if (f.onGround) {
    accel -= 0.55;                                   // rolling resistance
    if (f.brakes) accel -= 3.4;
    if (Math.abs(f.z) > AIRPORT.runwayHalfWid && !isRunway(f.x, f.z)) {
      accel -= 1.6;                                  // soft grass
    }
  }
  f.speed = clamp(v + accel * dt, 0, 118);
  f.gLoad = f.onGround ? 1 : clamp(Math.min(liftRatio, 1) /
    Math.max(0.42, Math.cos(clamp(f.roll, -1.15, 1.15))), 0, 3.4);

  // Vertical: pitched flight path minus the sink polar. Power offsets
  // sink; below flying speed the wing cannot hold the path at all.
  const climbFromPitch = Math.sin(f.pitch) * f.speed * clamp(liftRatio, 0, 1);
  const sinkPolar = clamp((vs / Math.max(v, 9)) ** 2 * 3.4, 0.55, 8) *
                    (1 - f.throttle * 0.55);
  const liftDeficit = (Math.min(liftRatio, 1) - 1) * 7;
  let targetVs = f.onGround ? 0 : climbFromPitch - sinkPolar + liftDeficit;
  if (f.stalled) targetVs = Math.min(targetVs, -6.5 - (vs - v) * 0.35);
  f.vspeed += (targetVs - f.vspeed) * Math.min(1, dt * (f.onGround ? 9 : 1.7));
  if (f.stalled) f.pitch = Math.max(-0.42, f.pitch - 0.34 * dt); // nose drop

  // --- integrate position (air velocity + wind drift) ---------------------
  const vx = Math.cos(f.heading) * f.speed + f.windX;
  const vz = Math.sin(f.heading) * f.speed + f.windZ;
  f.x += vx * dt; f.z += vz * dt; f.y += f.vspeed * dt;
  f.dist += Math.hypot(vx, vz) * dt;
  if (!f.onGround) f.airTime += dt;
  f.maxAlt = Math.max(f.maxAlt, f.y);

  // --- ground contact -----------------------------------------------------
  const ground = groundHeight(f.x, f.z);
  const gearHeight = 2.1 * f.gear + 0.7;
  if (f.y <= ground + gearHeight) {
    const sink = -f.vspeed;
    const onRwy = isRunway(f.x, f.z);
    const water = terrainHeight(f.x, f.z) < 0.5 && !onRwy;
    if (!f.onGround) {
      f.touchdown = {
        sink, speed: f.speed, center: Math.abs(f.z), onRwy,
        x: f.x, headingErr: Math.abs(wrapAngle(f.heading)) ,
        gear: f.gear > 0.85, roll: Math.abs(f.roll),
      };
      if (water) return crash(f, 'Ditched in the bay');
      if (f.gear < 0.5) return crash(f, 'Belly landing — gear was up');
      if (sink > 7.5) return crash(f, 'Hard impact — sink rate too high');
      if (Math.abs(f.roll) > 0.42) return crash(f, 'Wingtip strike on touchdown');
      if (sink > 4.2) f.damage = Math.min(100, f.damage + (sink - 4.2) * 16);
      if (!onRwy && f.speed > 34) f.damage = Math.min(100, f.damage + 22);
      f.justLanded = true;
    }
    f.y = ground + gearHeight;
    f.vspeed = 0;
    f.onGround = true;
    if (f.pitch < 0) f.pitch *= Math.max(0, 1 - 4 * dt);
    // Rotate / lift off again once flying speed and nose-up attitude meet.
    if (f.speed > vs * 1.04 && f.pitch > 0.055) {
      f.onGround = false;
      f.vspeed = 1.6;
    }
  } else if (f.y > ground + gearHeight + 0.6) {
    f.onGround = false;
  }
  if (f.damage >= 100 && !f.crashed) crash(f, 'Airframe damage critical');
}

function crash(f, reason) {
  f.crashed = true;
  f.crashReason = reason;
  f.damage = 100;
  f.vspeed = 0;
  f.y = Math.max(f.y, groundHeight(f.x, f.z) + 1.2);
}

// Landing grade from the recorded touchdown (0..100) with a label.
export function landingScore(f) {
  const td = f.touchdown;
  if (!td) return null;
  if (f.crashed) return { score: 0, label: 'CRASHED', parts: [] };
  const parts = [];
  const sinkPts = clamp(40 - Math.max(0, td.sink - 0.7) * 9, 0, 40);
  parts.push(['Touchdown softness', Math.round(sinkPts), 40,
    td.sink.toFixed(1) + ' m/s sink']);
  const centerPts = td.onRwy ? clamp(30 - td.center * 1.5, 0, 30) : 4;
  parts.push(['Centreline', Math.round(centerPts), 30,
    td.onRwy ? td.center.toFixed(0) + ' m off centre' : 'off runway']);
  const speedKt = td.speed * 1.944;
  const speedPts = clamp(30 - Math.abs(speedKt - 62) * 0.75, 0, 30);
  parts.push(['Approach speed', Math.round(speedPts), 30,
    speedKt.toFixed(0) + ' kt at touchdown']);
  const score = Math.round(sinkPts + centerPts + speedPts);
  const label = score >= 88 ? 'GREASED IT' : score >= 72 ? 'SMOOTH' :
                score >= 52 ? 'FIRM' : score >= 32 ? 'ROUGH' : 'ARRIVAL, BARELY';
  return { score, label, parts };
}
