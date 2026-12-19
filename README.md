# Skybound Cockpit — 《苍穹座舱》

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) [![rank](https://make.fun/badge/best-flight-game-20261219-1200/yangzhid2020-ai/skybound-cockpit/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) [![reward](https://make.fun/badge/best-flight-game-20261219-1200/yangzhid2020-ai/skybound-cockpit/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A little flight simulator with a real cockpit. You fly the SK-7 "Kestrel"
around the island of Aozora — patchwork fields, a port city, pine ridges,
snow caps and a dredged harbour bay — while Sora, your anime tower
controller, talks you through every mission on the radio. Everything is
drawn and synthesized in code: no image or audio assets, no network
requests, pure static files.

## The cockpit

The panel is modelled on a real steam-gauge single: airspeed indicator
with colour arcs, attitude indicator with pitch ladder, bank scale and
slip ball, altimeter with drum readout and Kollsman window, turn
coordinator, heading indicator, vertical-speed indicator, tachometer,
fuel / oil-pressure / cylinder-head-temperature gauges, a six-lamp
annunciator panel (STALL · GEAR · LOW FUEL · OVERSPEED · OIL PRESS ·
MASTER), flap and gear indicators with three greens, a radio stack, a GPS
moving map, a throttle/prop/mixture quadrant and a ram-horn yoke that
moves with your inputs. Needles vibrate with the engine and shake in the
stall buffet; glass glints sweep every dial. The chase camera adds speed
and altitude tapes, a heading ribbon, a pitch ladder and a flight-path
marker.

## Flight model

Lift follows a real curve: stall speed drops with flap, the wing breaks
with buffet, nose-drop and a horn past the critical angle of attack.
Parasite and induced drag, flap and gear drag, ground effect in the
flare, crosswind drift, gusting wind that strengthens in the squall,
fuel burn that can leave you gliding, and hull damage from firm arrivals
all feed the same model. Landings are graded on touchdown sink rate,
centreline and approach speed; belly landings, wingtip strikes and
ditching end the flight with a rescue call.

## Missions

1. **Ring Rush Circuit** — take off from RWY 09 at golden hour, thread
   eight sky-rings around the coast in order, then land back at Aozora.
2. **Harbour Cargo Drop** — carry a relief crate to the orange raft in
   the bay, release it with **B**, lead the crosswind as the parachute
   drifts, then come home. Accuracy is scored to the metre.
3. **Storm Return** — you start airborne in a rain squall with tight
   fuel: gusts, lightning, a sweeping wiper and droplets on the
   windshield. Ride the needles to RWY 09 and put her down gently.

Every mission ends with a graded debrief (S/A/B/C/D) covering time,
landing quality, fuel and damage. Best grades are kept in `localStorage`.

## Controls

| Input | Action |
| --- | --- |
| `W`/`S` or `↑`/`↓` | Pitch (climb / descend) |
| `A`/`D` or `←`/`→` | Roll — bank to turn |
| `Q`/`E` | Rudder (crosswind correction) |
| `Shift`/`Ctrl`, `+`/`−`, mouse wheel | Throttle |
| `F` | Flaps 0° → 15° → 35° |
| `G` | Landing gear |
| `C` | Camera: cockpit ⇄ chase |
| `B` | Drop cargo (Mission 2) |
| `Space` | Wheel brakes |
| Mouse drag | Stick: drag to pitch and roll |
| `H` / `P` / `M` / `R` | Handbook · Pause · Mute · Restart |

Rotate at 62 kt, approach at 65 kt with full flap. Sound is synthesized
with WebAudio — engine note tracks RPM, wind rises with airspeed, and the
stall horn, gear clunks, radio blips and thunder are all generated live.

## Run it

Requires Node.js 22.18 or later for the local server (the game itself is
plain static files any HTTP server can host).

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Open the page in a desktop browser, pick a mission and press **TAKE OFF**.

## Screenshots

Deterministic poses are built into the game: append `?shot=cover`,
`?shot=title`, `?shot=landing` or `?shot=storm` (with `&seed=7`) to the
URL to freeze each scene. `shots.json` lists the four captures in
`screenshots/`: the cockpit closing on ring one at golden hour, the
mission-select title, short final over the threshold, and the storm
return in rain.

## Project layout

- `game/index.html` — the page; `game/src/` holds one module per job:
  `config.js` (aircraft + missions), `world.js` (island terrain and
  props), `physics.js` (flight model), `render.js` (pseudo-3D scene),
  `cockpit.js` (instruments), `hud.js` (HUD, screens, pilot),
  `input.js`, `audio.js`, `shots.js`, `random.js`, `main.js` (missions
  and main loop).
- `main.ts` — packages `game/` + `screenshots/` into the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `serve.ts` — zero-dependency static server for local play.
