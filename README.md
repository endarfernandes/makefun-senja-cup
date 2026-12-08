# SENJA CUP — 7v7 Kampung Football at Golden Hour

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/endarfernandes/makefun-senja-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/endarfernandes/makefun-senja-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

SENJA CUP is a complete, original 7v7 kampung football game that plays offline in a desktop browser from its own files — no build step, no network, no external assets. You are **RIAN #9**, striker for **SENJA FC**, under a burning orange sky on a dirt pitch beside kampung houses: outscore **KAMPUNG UTD** across two 45-minute halves and climb the cup ladder — quarter-final → semi-final → final — to lift the Senja Cup.

## Run it

Serve the `game/` folder over HTTP (the game is ES modules now, and
browsers do not load modules from `file://` — serving is still fully
offline, no network):

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 — no build step, no network.

## Controls

- **WASD / arrows** — move (control auto-switches to the Senja player nearest the ball)
- **Shift** — sprint (drains the stamina bar; empty means walk until it refills)
- **X** — pass to a teammate
- **C** — through-ball into space ahead of a running teammate
- **Space** — shoot; hold to charge the power meter, steer with ◀ ▶ to bend the shot, release to strike (the shot rises and curves)
- **Click toward goal** — shoot · **click elsewhere** — pass
- **Enter** — kick-off / advance to the next cup round · **R** — replay the match · **M** — mute

## What is in the game

- **Real player sprites, not circles** — small kit-wearing figures with heads, hair, shirt numbers, animated run cycles, and a diving goalkeeper (Dedi #1 for Senja, Yusuf #1 for Kampung Utd).
- **Named Indonesian clubs and players** — Senja FC (Rian, Bima, Fajar, Seno, Agus, Putra, Dedi-GK) vs Kampung United (Budi, Eko, Joko, Rizky, Andi, Slamet, Yusuf-GK); semi-final vs Bambu Runcing FC, final vs Merapi Rovers.
- **Two halves with a 45:00-style clock** — 45:00 per half, compressed; half-time break, then the second half.
- **Broadcast layer in every frame** — commentary ticker in Indonesian, live xG, possession %, momentum bar, minimap, stamina bar, and a shot power meter with bend indicator.
- **Golden-hour kampung setting** — orange dusk sky, low sun, kampung houses with lit windows, a mosque dome and minaret, string lights, floodlights coming on, a crowd on bamboo benches, and a worn dirt pitch with long shadows.
- **Gameplay that works** — 7v7 with AI teammates making runs and opponents pressing, pass, through-ball, bent shots with a power meter, sprint + stamina, diving goalkeeper, post and crossbar bounces, goal kicks, goal banners, crowd that jumps when Senja scores, and full-time match stats (xG, possession, shots, on-target, saves, posts, scorers) with the cup-ladder position.
- **Procedural WebAudio** — whistle, kick thump, and a crowd bed (starts on first key/click; M mutes).
- **Deterministic** — the match RNG is seeded: `?demo=1&seed=7` replays the same match, and `?selftest=1` simulates a whole match headlessly and prints a checkable report (17 checks, including a byte-identical replay test).

## Layout

- `game/index.html` — thin shell: canvas + styles + one module script
- `game/src/config.js` — constants, pitch geometry, clubs & players, cup ladder, commentary
- `game/src/random.js` — seeded RNG (mulberry32) + math helpers
- `game/src/world.js` — match state, rules, ball physics, goals/saves/posts, tackles, AI, demo autopilot
- `game/src/render.js` — golden-hour setting, dirt pitch, player sprites, broadcast HUD, ball-following camera
- `game/src/audio.js` — procedural WebAudio (whistle, kick, crowd bed)
- `game/src/input.js` — keyboard + mouse; clicks are un-zoomed through the inverse camera transform
- `game/src/shots.js` — staged screenshot scenes (`?scene=…&seed=7`)
- `game/src/main.js` — boot, fixed-step game loop, headless self-test (`?selftest=1`)
- `screenshots/` — the four entry screenshots at 768×480
- `shots.json` — how each screenshot was taken (`?scene=…&seed=7`)

## Screenshots

1. `kickoff.png` — kickoff with the full broadcast HUD
2. `attack.png` — bent-shot attack: shot trail, power meter, diving keeper, commentary
3. `goal.png` — goal: celebration, crowd, GOOOL banner, updated xG
4. `fulltime.png` — full-time: match stats and the cup-ladder position

---

<sub>Entered on [make.fun](https://make.fun/?ref=zpp83a0k&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
