# Coastal Apex

A 2D canvas top-down racing game: 3 laps around a coastal circuit against
3 AI rivals. Faster on the asphalt, slower on the grass — don't kiss the
barriers.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
http://localhost:8080).

- **Arrows / WASD** — drive (up accelerates, down brakes/reverses)
- **Space** — handbrake drift
- **P** — pause, **R** — restart, **M** — mute, **Enter** — start

Cross the checkered line to count a lap. Three laps and the race is over:
the finish screen shows your total time, best lap and final position.
The HUD shows the lap counter, race time, live position, a speed readout
and a minimap of the whole circuit. A wrong-way warning appears if you
turn back.

## The circuit

A closed coastal loop: a start/finish straight with a grandstand, a sea
straight along the east coast, a bridge over the north-east bay, S-curves
across the north and a tight hairpin on the west side with a sand runoff.
Red/white curbs mark the bends; palm trees and tyre stacks dress the
runoff areas.

## Under the hood

All art is procedural canvas drawing and all sound is WebAudio synthesis —
no asset files, no network, no libraries.

- `game/index.html` — canvas + HUD shell
- `game/src/config.js` — track spline points, cars, physics, race constants
- `game/src/random.js` — seeded RNG so screenshot scenes are deterministic
- `game/src/input.js` — keyboard + mouse
- `game/src/world.js` — track spline, car physics, AI racing line, laps,
  finish detection, collisions, positions, race timer
- `game/src/audio.js` — engine hum, skid, lap chime, finish fanfare
- `game/src/render.js` — all canvas drawing: track, scenery, cars, HUD,
  minimap, title / pause / finish screens
- `game/src/shots.js` — deterministic screenshot scenes behind
  `?shot=start|play|battle|finish&seed=1`
- `game/src/main.js` — boot, game loop, screen state machine
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `/output`
  and writes `/output/dossier.json` with `buildDossier`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Screenshot scenes (`?shot=` + `&seed=1`): `start` is the title screen over
the circuit, `play` is lap 2 on the main straight (the cover), `battle`
is the hairpin side-by-side with a rival, `finish` is the lap-3 line
crossing. `?test=1` runs a headless self-test (full autopilot race: lap
counting, finish, positions) and writes the result into the page.
