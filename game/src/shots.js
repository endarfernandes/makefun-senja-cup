/* SENJA CUP — shots.js
   Staged scenes for the entry screenshots (?scene=kickoff|attack|goal|
   fulltime&seed=7). Each scene is a real match state rendered by the
   real renderer — no separate fake drawing code. Deterministic from
   the seed, so the four screenshots re-shoot identically.
   Honesty note (ENGINE16): the attack scene shows the ball already
   released and in flight while m.charging keeps the power meter
   visible — a state that cannot occur in live play, where the meter
   only shows before release. It is a staging choice for the shot,
   not a claim about live play. */
'use strict';

import { createMatch, startMatch, say, depthToY } from './world.js';

// Each scene is a real match state rendered by the real renderer —
// no separate fake drawing code. Deterministic from the seed.
export function buildScene(name, seed) {
  const m = createMatch(seed, 0);
  if (name === 'kickoff') {
    startMatch(m);
    m.clock = 0; m.phase = 'play';
    say(m, 'Peluit dibunyikan — SENJA CUP dimulai!');
    return m;
  }
  if (name === 'attack') {
    startMatch(m);
    m.clock = 34 * 60 + 12; m.half = 1;
    m.stats.xg = [0.86, 0.31]; m.stats.shots = [7, 3]; m.stats.onTarget = [3, 1];
    m.stats.poss = [61, 43];
    // Rian has just released a bent shot: ball mid-flight with a trail.
    const rian = m.players.find(p => p.name === 'Rian');
    rian.x = 560; rian.d = 0.42; rian.hasBall = false;
    m.ball.owner = null; m.ball.loose = true;
    m.ball.x = 628; m.ball.d = 0.47; m.ball.z = 26;
    m.ball.vx = 420; m.ball.vy = 55; m.ball.vz = 40; m.ball.bend = 0.7;
    m.ball.lastTouch = 'home'; m.ball.shotSide = 'home'; m.ball.shotXG = 0.31;
    m.ball.trail = [];
    for (let i = 0; i < 14; i++)
      m.ball.trail.push({ x: 560 + i * 5, y: depthToY(0.42 + i * 0.0035) - (6 + i * 1.5) });
    m.controlled = rian;
    m.charging = true; m.charge = 0.72; m.bend = 0.7;   // power meter visible
    m.lastShooter = rian;
    // Yusuf dives.
    const yusuf = m.players.find(p => p.name === 'Yusuf');
    yusuf.diveT = 0.4; yusuf.diveDir = -1; yusuf.d = 0.52;
    say(m, 'Bima menusuk dari sayap — umpan terobosan!');
    say(m, 'RIAN MENEMBAK! Bola melengkung ke tiang jauh!');
    return m;
  }
  if (name === 'goal') {
    startMatch(m);
    m.clock = 41 * 60 + 19; m.half = 1;
    m.score = [1, 0];
    m.stats.xg = [1.24, 0.31]; m.stats.shots = [8, 3]; m.stats.onTarget = [4, 1];
    m.stats.poss = [64, 46];
    m.stats.scorers = [{ side: 'home', name: 'Rian', half: 1, min: "41:19" }];
    m.goalBanner = { scorer: 'Rian', side: 'home', min: '41:19', t: 0.4 };
    m.phase = 'goal'; m.phaseT = 0.4; m.crowdExcite = 1;
    // Celebration cluster around Rian near the right goal.
    const rian = m.players.find(p => p.name === 'Rian');
    rian.x = 668; rian.d = 0.5;
    const bima = m.players.find(p => p.name === 'Bima');
    bima.x = 640; bima.d = 0.62;
    const fajar = m.players.find(p => p.name === 'Fajar');
    fajar.x = 636; fajar.d = 0.38;
    m.ball.x = 700; m.ball.d = 0.5; m.ball.z = 0;
    m.ball.vx = 0; m.ball.vy = 0; m.ball.owner = null; m.ball.loose = false;
    m.controlled = rian;
    say(m, 'GOOOL! RIAN membobol gawang Kampung United!');
    say(m, 'Penonton di bangku bambu bersorak!');
    return m;
  }
  if (name === 'fulltime') {
    startMatch(m);
    m.half = 2; m.clock = 45 * 60; m.phase = 'fulltime'; m.phaseT = 0;
    m.score = [2, 1];
    m.stats.xg = [1.84, 0.74]; m.stats.shots = [11, 6]; m.stats.onTarget = [5, 2];
    m.stats.saves = [1, 3]; m.stats.posts = [1, 0];
    m.stats.poss = [168, 132];
    m.stats.scorers = [
      { side: 'home', name: 'Rian', half: 1, min: '23:41' },
      { side: 'away', name: 'Budi', half: 2, min: '58:02' },
      { side: 'home', name: 'Bima', half: 2, min: '81:17' },
    ];
    m.results = [{ round: 'QF', label: 'PEREMPAT FINAL', score: [2, 1], won: true }];
    say(m, 'Peluit panjang! Senja FC melaju ke semi final!');
    return m;
  }
  return m;
}
