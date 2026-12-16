# Barricade Arcade

By **Abhishek Pal**.

Eight browser games in real 3D. Three are street games set in the protest against the NEET
paper leak, election "vote chori" / dhandli and corruption: the sidewalks are full of marchers with
placards, banners and tricolours (slogans in English, Hinglish and Hindi), and the police chase you.
City Rush is a cockpit-view city traffic driving sim, Drop Zone is a first-person island shootout, Station Chaiwala is a food-stall cooking sim on a railway platform, Slam Night is
WWE-style championship wrestling and Mumbai Local is a train driving sim. Plays on laptop
and mobile, and installs as a PWA that works offline. No real politicians, parties or wrestlers are named.

| Game | Route | What you do |
| --- | --- | --- |
| Barricade Run | `/run/` | Dusk city street. 3-lane runner: jump barricades, slide under the police line, dodge riot police and the detention bus. |
| Barricade Drive | `/drive/` | Night highway with guardrails, sign gantries and neon billboards. Drive a kaali-peeli taxi through the chakka jam on 4 lanes. Nitro smashes barricades, brake buys time. |
| City Rush | `/city/` | Driving sim from the driver's seat (right-hand drive, keep left), by day or by night. The title screen has picture cards for four missions, a Day/Night switch and a showroom: a big picture of one car with its top speed, 0-100 km/h time and handling, above a grid of all ten. **City Rush:** city traffic (cars, taxis, auto-rickshaws, SUVs, sports cars, vans, trucks, buses) that signal and change lanes; reach a checkpoint every 1 km before the timer runs out. Every 420 m there is a junction with traffic lights, a zebra crossing and a cross street: traffic queues at red, people cross while the light is red, and the clock pauses while you wait at a red. Jumping a red light costs 10 s; hitting someone on the crossing ends the run. **Highway:** open road with hoardings and crash barriers, faster traffic, a checkpoint every 2 km. **Speed:** stay above a minimum speed that rises 10 km/h every kilometre. **Parking:** stop inside the green bay, lined up, without touching anything; straight-in, turn right, turn left and parallel bays that get tighter. Reverse gear in every mission (R, or hold S at a standstill; then S backs up and W brakes). Rear-view and wing mirrors, indicators (+30 for a signalled lane change), hazard lights, headlights, horn, and five cameras (cockpit, hood, chase, far, top). Every run earns coins; the garage sells ten cars with different shapes (hatchback, saloon, SUV, fastback, GT coupe, wedge hypercar) and top speed, acceleration and grip. 1 free lifeline. |
| Drop Zone | `/zone/` | First-person last-one-standing shootout on an island with four small towns: 16 players (you and 15 bots), loot (ammo, armor, medkits), cover, auto-fire, aim down sights, reload, headshots, and a storm zone that shrinks in five rounds. 1 free redeploy. Score for kills, survival and place. Original setting and names. |
| Station Chaiwala | `/chai/` | First-person cooking sim: you are the chaiwala, walking inside your stall on platform 1 of a big junction (four tracks, an island platform 2, a long platform roof, a foot-over-bridge, signals, benches and passengers). Your local train halts at platform 1 and brings a rush; expresses run through or halt on the other tracks in both directions. Take ingredients from the side shelves, cook on the matching stove, pick up the food and hand it to passengers or park it on the counter; a dustbin takes mistakes. Food left on a stove burns (₹5 to clean). Customers wait 25-35 seconds (shown over their head) and leave without paying if you are too slow. Every evening the rent (₹250, rising ₹120 a day) comes out of your savings; if you cannot pay, the mission fails. Then the evening shop opens: unlock Samosa, Filter Coffee and Bread Omelette (eight dishes in all), and buy bigger pots, faster burners, food warmers, a waiting bench and a new price board. 1 second chance. |
| Rail Roko | `/rail/` | Daytime countryside with fields, trees and small stations. Rail Rush-style trolley ride on a curving line. The trolley never leaves the rails: switch tracks around barricades, stopped coaches and oncoming locos and before a track ends, ring the bell to clear railway police, duck the police line. |
| Slam Night | `/dangal/` | WWE-style championship wrestling in a packed arena. Pick Thunder Singh, Rani Blaze or Kid Cyclone, then punch, kick, slam and pin your way up a 5-match ladder (Brick Bouncer, Iron Danda, Venom Vikram, Dr. Destructo) to the champion King Kursi, who brings a steel chair. Combos, finishers in slow motion, 1-2-3 pins and button-mashing kick-outs. All wrestlers are fictional. |
| Mumbai Local | `/local/` | Motorman sim on the Central line. Drive a 12-car local (white and magenta rake, yellow cab) from Kalyan to CSMT on a fast (7 halts) or slow (all 25) duty, then back. Space to start and to depart after the guard's bell, power and brake notches, 4-aspect signals, speed boards, a stop on the 12-car marker at every halt, the guard's bell, a timetable, passengers hanging from the doors, and station announcements read in Marathi, Hindi and English. Six cameras (cab with 360° look, chase, side, drone, front, trackside) and zoom (wheel, + / -, pinch). |

The hub at `/` shows a still picture of each game (`public/previews/<id>.jpg`). Each game opens on a full-screen title menu (and the in-game shop menus fill the screen too).

Stack: Next.js 16 (App Router, static export), React 19, TypeScript, Three.js 0.181 (WebGL) for the 3D
scenes, and HTML canvas for the HUD and the 2D fallback. No model, image or audio files: every 3D scene is
built from shapes and textures painted at runtime, and the sounds are synthesised with Web Audio.

## 3D

Each game has a `scene3d.ts` that draws the engine state with Three.js, loaded on demand so Three.js is only
downloaded by pages that use it. The 2D renderers stay as a fallback for devices without WebGL, or if the GPU
drops the 3D context.

| Path | Purpose |
| --- | --- |
| `src/games/shared/rig3d.ts` | Jointed 3D people (wrestlers, runner, police), materials, runtime textures |
| `src/games/shared/world3d.ts` | Road/rail base: renderer, sky, lights, scrolling ground, instanced crowd, police props, pickups |
| `src/games/*/scene3d.ts` | Each game's 3D scene and camera |

## Performance

- The hub runs no game code and no WebGL: each card shows a pre-rendered picture from `public/previews/`, and cards have no hover animation. Live previews made the hub lag. To refresh a picture, screenshot the game and save it as a 718×449 JPEG under the game's id.
- City Rush's pictures in `src/games/city/pics/` are taken in the game: missions at 360×225, cars at 640×400. Open `/city/#showroom` to make the chase camera (C twice) look at the car from the front, as in the garage pictures; with that hash the page also exposes the running game as `window.cityGame` for setting up a shot.
- Leaving a game or the hub frees its WebGL contexts at once (`forceContextLoss`) instead of waiting for garbage collection.
- Render resolution is capped (1.5× on desktop, 1.25× on phones) and steps down automatically when frames run slow.
- Hard-edged 1024 px shadow maps (512 px on phones) instead of soft 2048 px ones.
- Crowds, track pieces, sleepers and city blocks are GPU-instanced; Mumbai Local merges each train and station into a few draw calls.
- Scenery is pooled and reused rather than created as you move.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static site in ./out
npm start          # serve ./out (service worker and install work here)
```

If `npm run dev` shows empty thumbnails and Play does nothing, check the browser console for
`SyntaxError: Unexpected end of input`. That means the Console Ninja VS Code extension has patched
`node_modules/next`. Disable the extension for this workspace, run `npm install next --force`, delete
`.next` and start the dev server again.

## Games platforms and ads

Each game also builds as a self-contained bundle (`index.html`, `game.js`, `game.css`, about 0.8 MiB) for a
games platform. The website build is unchanged and shows no ads.

| Command | Output | Platform |
| --- | --- | --- |
| `npm run playables` | `playables/<game>/` and `playables/<game>.zip` | YouTube Playables (upload in the Developer Portal) |
| `npm run crazygames` | `crazygames/<game>/` and `crazygames/<game>.zip` | CrazyGames (upload in the developer portal) |

Add game ids to build only some, for example `npm run crazygames -- local dangal`.

`src/platform/host.ts` is the only place that talks to a platform SDK:

- **Lifecycle:** YouTube `firstFrameReady` / `gameReady`; CrazyGames `init`, `loadingStart` / `loadingStop`, and
  `gameplayStart` / `gameplayStop` whenever play starts or stops (menus, pause, crash, game over).
- **Saves:** best scores and settings go to YouTube `saveData` or the CrazyGames data module instead of localStorage.
- **Pause:** YouTube `onPause` / `onResume` stop the loop, sound and speech completely; elsewhere a hidden tab pauses.
- **Sound:** follows the YouTube mute setting (the in-game mute button is hidden there); the game is silent while an ad plays.
- **Scores:** a new best is sent to the YouTube score display and triggers CrazyGames `happytime`.
- **No links out and no install prompt** in either bundle; Esc is never `preventDefault`ed on YouTube.

Ads, only where the platform has monetization turned on:

- **Rewarded, opt-in:** when you crash with no lifelines left, the crash screen offers "Watch an ad for an extra
  life" next to "Give up". One per run; the decision timer stops while the ad plays.
- **Interstitial / midgame:** on game over, never on the first one of a session and at most every 90 seconds.

Test with each platform's own tools before submitting: the YouTube SDK does nothing when opened locally, and the
CrazyGames QA tool runs the SDK in test mode.

## Controls

| Action | Laptop / PC | Phone / tablet |
| --- | --- | --- |
| Change lane / track | Left/Right arrows or A/D | Swipe left / right |
| Jump (Run) / nitro (Drive) / ring the bell (Rail) | Up arrow, W or Space | Swipe up |
| Slide or duck (Run, Rail) / brake (Drive) | Down arrow or S | Swipe down |
| Pause | P or Esc | Pause button |
| Wrestle (Slam Night) | Move WASD / arrows; J punch, K kick, L grapple / pin / chair, I finisher | Drag to move; PUNCH, KICK, GRAB, FINISH buttons |
| Move the open map / re-centre on you | Drag with the mouse / C | Drag with one finger / ◎ button |
| Cook (Station Chaiwala) | Click the game to capture the mouse; WASD walk, mouse look, E / click / Space use (take, cook, pick up, give, put down), Q drop on the counter, 1-8 / Enter in the evening shop, Esc pause | Left side drag to walk, right side drag to look; USE and DROP buttons |
| Drive (City Rush) | A/D or arrows steer, W gas, S brake (hold S at a standstill for reverse; in reverse S backs up and W brakes), R drive/reverse gear, C camera, H horn, Q / E indicators, X hazard lights, L headlights, M mirrors | ◀ ▶ steer and R/D gear (bottom left), GAS and BRAKE pedals, CAM and HORN (bottom right), dashboard switches for indicators, hazard, lights and mirrors (bottom centre) |
| Shoot (Drop Zone) | Click the game to capture the mouse; WASD move, mouse aim, left click fire (hold), right click aim, R reload, H heal, Space jump, Esc pause | Left side drag to move, right side drag to look; FIRE, AIM, RELOAD, HEAL buttons |

There are no on-screen arrow buttons: swipe anywhere on the screen. The first run on a touch screen
shows a short gesture hint.

Every touch game works with one thumb or two at once. Each finger swipes on its own. In joystick games
the first finger down drives the stick and a tap with the other thumb is the action. In first-person
games the left thumb moves while the right thumb looks around.

## Rules shared by all games

- Clipping the side of an obstacle makes you stumble and the police close in. Stumble again within
  6 seconds and you are caught.
- Every run starts with 1 free lifeline. When you crash the game waits until you use it or give up: the road ahead is
  cleared and you get 2.5 seconds of protection. Heart pickups add lifelines (up to 3).
- Score is distance in metres plus 10 per coin (Drive: plus 25 per smashed barricade). Each game keeps
  its own best score on the device.
- City Rush and Drop Zone have their own rules: no police chase. City Rush ends on a crash, when you hit someone on a zebra crossing, when the timer runs out, or (Speed mission) after too long under the minimum speed.

## Code map

| Path | Purpose |
| --- | --- |
| `src/app/page.tsx`, `src/components/hub.tsx` | Hub with still game pictures |
| `src/app/{run,drive,city,zone,chai,rail,dangal,local}/page.tsx` | One route per game |
| `src/components/game-shell.tsx` | Shared screens, HUD, loop, keyboard and swipe input for any game |
| `src/games/registry.ts` | List of games shown on the hub |
| `src/games/shared/types.ts` | `ArcadeGame` (engine contract) and `GameDef` (game description) |
| `src/games/shared/scene.ts` | Pseudo-3D projection, primitives, buildings, people, the player character, coins |
| `src/games/shared/crowd.ts` | Protesters, banners and flying exam papers |
| `src/games/shared/props.ts` | Barricade, police line, riot police, detention bus |
| `src/games/shared/audio.ts` | Web Audio sound effects and siren |
| `src/games/runner/` | Barricade Run: constants, engine, render, def |
| `src/games/drive/` | Barricade Drive: constants, engine, render, def |
| `src/games/rail/` | Rail Roko: constants, engine, render, def |
| `src/games/chai/` | Station Chaiwala: engine (walking, aiming, carrying, stoves, customers, trains, rent, upgrades shop), first-person HUD with food icons, station and stall scene |
| `src/games/city/` | City Rush: cars, missions and layout (constants), saved coins and garage (`progress.ts`), road engine for Rush, Highway and Speed (traffic AI, checkpoints, traffic lights and pedestrians, dashboard switches), Parking engine (`park.ts`: steering model, levels, bay check), 3D scene (car bodies, five cameras, mirrors, day and night, junctions and people, highway scenery), HUD, title-screen garage (`garage.tsx`, pictures in `pics/`) |
| `src/games/zone/` | Drop Zone: world (map, collision, raycasts), engine (bots, weapons, zone), scene, HUD |
| `src/games/dangal/` | Slam Night: engine (moves, grapples, pins, AI, ladder), render (arena, ring, animated wrestlers, HUD, character select), def |
| `src/components/pwa.tsx`, `src/app/manifest.ts`, `public/sw.js` | Service worker, install prompt, offline cache |
| `scripts/generate-icons.mjs` | Draws the app icons (`npm run icons`) |
| `scripts/make-share.mjs` | Builds the copy-paste setup and sync scripts (`npm run share`) |

To add a game: write an engine that implements `ArcadeGame`, a renderer, and a `GameDef`, add a
`play.tsx` and a route page, and list the def in `src/games/registry.ts`.

## Share with another laptop

```bash
npm run share
```

This writes `barricade-run-share/setup-barricade-run.mjs` (new laptop), `sync-barricade-run.mjs`
(update an existing copy, including the old single-game version) and `HOW-TO-SETUP.md`. The folder is
ignored by git.
