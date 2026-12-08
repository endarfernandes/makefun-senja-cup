/* SENJA CUP — main.js
   Boot, fixed-step game loop, headless self-test (?selftest=1) and the
   demo autopilot entry point (?demo=1). This is the only script the
   page loads; everything else is imported from here, so the dossier
   lists the modules in load order starting with this file's imports.
   SENJA CUP — 7v7 kampung football at golden hour.
   A from-scratch build. Static canvas game, no external assets.
   Side-on / three-quarter view. Deterministic where it matters:
   the match RNG is seeded, so ?demo=1&seed=N replays identically,
   and ?selftest=1 simulates a whole match headlessly and prints
   a checkable report into #selftest. */
'use strict';

import { PITCH, GOAL, HALF_LEN } from './config.js';
import { hashString } from './random.js';
import { createMatch, startMatch, resetKickoff, doPass, doShoot, checkPosts,
         stepWorld, gkSaveCheck, demoInput, aiStep } from './world.js';
import { cv, render } from './render.js';
import { bindInput, onKeyDown, onKeyUp, onClick, input } from './input.js';
import { AudioSys } from './audio.js';
import { buildScene } from './shots.js';

let currentMatch = null;
let lastT = 0, acc = 0, seenEvents = 0;

// Test handle: the headless click test reads the live match through
// this (ball bend after a click, carrier, phase). Gameplay never uses it.
window.__senja = { get match() { return currentMatch; } };

bindInput({
  getMatch: () => currentMatch,
  setMatch: (m) => { currentMatch = m; },
});

function frame(ts) {
  const m = currentMatch;
  if (!m) return;
  const t = ts / 1000;
  let dt = Math.min(0.1, lastT ? (ts - lastT) / 1000 : 1 / 60);
  lastT = ts;
  // Fixed-step world updates (1/60s), capped so a slow frame can't spiral.
  acc += dt;
  let steps = 0;
  while (acc >= 1 / 60 && steps < 5) {
    const step = 1 / 60;
    if (m.phase === 'play') {
      const inp = m.demo ? demoInput(m, step) : input;
      if (m.charging && m.controlled && m.controlled.hasBall)
        m.charge = Math.min(1, m.charge + step / 0.9);
      aiStep(m, step);
      stepWorld(m, step, inp);
      if (!m.demo && m.phase === 'play') {
        // Human shooting is edge-triggered on keyup; nothing per-tick here.
      }
    } else {
      stepWorld(m, step, { ax: 0, ay: 0, sprint: false });
    }
    acc -= step; steps++;
  }
  if (steps === 5) acc = 0;
  // Audio cues from new events.
  while (seenEvents < m.events.length) {
    const ev = m.events[seenEvents++];
    if (ev.type === 'goal') { AudioSys.cheer(true); AudioSys.whistle(false); }
    else if (ev.type === 'shot') AudioSys.kick();
    else if (ev.type === 'save') AudioSys.cheer(false);
    else if (ev.type === 'fulltime') AudioSys.whistle(true);
  }
  render(m, t);
  requestAnimationFrame(frame);
}

/* ---------------- SELFTEST (headless, ?selftest=1) ---------------- */
// Simulates a whole match with the demo autopilot + unit checks, then
// prints a checkable report into #selftest. Deterministic: two runs
// with the same seed must print byte-identical output.
function runSelftest() {
  const lines = [];
  const ok = (name, cond, detail) => lines.push((cond ? 'PASS ' : 'FAIL ') + name +
    (cond ? '' : ' — ' + (detail || '')));
  const seed = 7;

  // Unit 1: squad shape.
  let m = createMatch(seed, 0);
  ok('squad-7v7', m.players.length === 14 &&
     m.players.filter(p => p.side === 'home').length === 7 &&
     m.players.filter(p => p.side === 'away').length === 7,
     'players=' + m.players.length);
  ok('named-clubs', m.homeClub.full === 'SENJA FC' && m.awayClub.full === 'KAMPUNG UTD' &&
     m.players.every(p => p.name && p.num > 0), 'names missing');

  // Unit 2: kickoff state.
  startMatch(m);
  ok('kickoff-owner', m.ball.owner && m.ball.owner.name === 'Rian' && m.ball.owner.hasBall,
     'owner=' + (m.ball.owner && m.ball.owner.name));
  ok('clock-zero', m.clock === 0 && m.half === 1 && m.phase === 'play');

  // Unit 3: pass makes the ball loose and claimable.
  const carrier = m.ball.owner;
  const didPass = doPass(m, carrier, false);
  ok('pass-loose', didPass && m.ball.loose && !m.ball.owner, 'passed=' + didPass);

  // Unit 4: shot records xG + shot count.
  resetKickoff(m, 'home');
  const st = m.players.find(p => p.name === 'Rian');
  const xgBefore = m.stats.xg[0], shotsBefore = m.stats.shots[0];
  const shot = doShoot(m, st, 0.8, 0.5);
  ok('shoot-xg', shot && m.stats.shots[0] === shotsBefore + 1 && m.stats.xg[0] > xgBefore,
     'shots=' + m.stats.shots[0]);

  // Unit 5: post bounce flips the ball (ball placed inside the post zone).
  m.ball.x = PITCH.x1 - 3; m.ball.d = 0.5 - GOAL.halfDepth; m.ball.z = 10;
  m.ball.vx = 300; m.ball.vy = 0; m.ball.vz = 0; m.ball.loose = true; m.ball.owner = null;
  const postsBefore = m.stats.posts[0] + m.stats.posts[1];
  checkPosts(m);
  ok('post-bounce', m.ball.vx < 0 || (m.stats.posts[0] + m.stats.posts[1]) > postsBefore,
     'vx=' + Math.round(m.ball.vx));

  // Unit 6: goal detection + banner.
  resetKickoff(m, 'home');
  m.ball.owner = null; m.ball.loose = true;
  m.ball.x = PITCH.x1 - 1; m.ball.d = 0.5; m.ball.z = 5; m.ball.vx = 200;
  m.lastShooter = m.players.find(p => p.name === 'Rian');
  const scoreBefore = m.score[0];
  stepWorld(m, 1 / 60, { ax: 0, ay: 0, sprint: false });
  ok('goal-detect', m.score[0] === scoreBefore + 1 && m.phase === 'goal' && !!m.goalBanner,
     'score=' + m.score + ' phase=' + m.phase);

  // Unit 7: goalkeeper save path (direct call, on-target shot, GK aligned).
  const m2 = createMatch(seed, 0); startMatch(m2);
  const gk = m2.players.find(p => p.name === 'Dedi');
  gk.x = PITCH.x0 + 10; gk.d = 0.5;
  m2.ball.owner = null; m2.ball.loose = true;
  m2.ball.x = PITCH.x0 + 150; m2.ball.d = 0.5; m2.ball.z = 10;
  m2.ball.vx = -380; m2.ball.vy = 0; m2.ball.vz = 0;
  m2.ball.shotSide = 'away'; m2.ball.lastTouch = 'away';
  const savesBefore = m2.stats.saves[0];
  gkSaveCheck(m2, gk);
  ok('gk-save', m2.stats.saves[0] === savesBefore + 1 || gk.diveT > 0,
     'saves=' + m2.stats.saves[0] + ' diveT=' + gk.diveT.toFixed(2));

  // Unit 8: half-time transition at 45:00.
  const m3 = createMatch(seed, 0); startMatch(m3);
  m3.clock = HALF_LEN - 0.01;
  stepWorld(m3, 1 / 60, { ax: 0, ay: 0, sprint: false });
  ok('halftime-at-45', m3.phase === 'halftime', 'phase=' + m3.phase);

  // Unit 9: full-match simulation (demo autopilot, both halves).
  function simulate() {
    const sm = createMatch(seed, 0);
    sm.demo = true; sm.demoSpeed = 1;
    startMatch(sm);
    let ticks = 0;
    while (sm.phase !== 'fulltime' && ticks < 40000) {
      const inp = demoInput(sm, 1 / 60);
      if (sm.phase === 'play') aiStep(sm, 1 / 60);
      stepWorld(sm, 1 / 60, inp);
      ticks++;
    }
    return { sm, ticks };
  }
  const a = simulate(), b = simulate();
  const fin = (r) => r.sm.score.join('-') + '|shots' + r.sm.stats.shots.join('-') +
    '|xg' + r.sm.stats.xg.map(v => v.toFixed(2)).join('-') +
    '|poss' + r.sm.stats.poss.map(v => Math.round(v)).join('-') +
    '|ev' + hashString(JSON.stringify(r.sm.events));
  ok('full-match-completes', a.sm.phase === 'fulltime' && a.ticks > 10000 && a.ticks < 40000,
     'phase=' + a.sm.phase + ' ticks=' + a.ticks);
  ok('deterministic-replay', fin(a) === fin(b), 'A=' + fin(a) + ' B=' + fin(b));
  ok('possession-sane', (() => {
    const tot = a.sm.stats.poss[0] + a.sm.stats.poss[1];
    return tot > 100 && tot < 400;
  })(), 'possTotal=' + Math.round(a.sm.stats.poss[0] + a.sm.stats.poss[1]));
  ok('stats-consistent', a.sm.stats.shots[0] + a.sm.stats.shots[1] >= 0 &&
     a.sm.stats.xg.every(v => v >= 0) && a.sm.score.every(v => v >= 0));
  ok('ladder-recorded', a.sm.results.length === 1 && a.sm.results[0].round === 'QF',
     'results=' + JSON.stringify(a.sm.results));
  // Unit 10: no NaN anywhere after a full match.
  let nanFound = false;
  for (const p of a.sm.players)
    if (!isFinite(p.x) || !isFinite(p.d) || !isFinite(p.stamina)) nanFound = true;
  if (!isFinite(a.sm.ball.x) || !isFinite(a.sm.ball.d) || !isFinite(a.sm.ball.z)) nanFound = true;
  ok('no-nan', !nanFound);

  // Unit 11: scenes build without throwing.
  let sceneOk = true;
  try {
    for (const s of ['kickoff', 'attack', 'goal', 'fulltime']) {
      const sm = buildScene(s, seed);
      if (!sm || sm.players.length !== 14) sceneOk = false;
    }
  } catch (err) { sceneOk = false; lines.push('FAIL scene-build — ' + err.message); }
  ok('scene-build', sceneOk);

  const passed = lines.filter(l => l.startsWith('PASS')).length;
  lines.push('---');
  lines.push('SELFTEST ' + passed + '/' + lines.filter(l => l.startsWith('PASS') || l.startsWith('FAIL')).length + ' PASS');
  lines.push('SIM-A final: ' + a.sm.score[0] + '-' + a.sm.score[1] +
             ' shots ' + a.sm.stats.shots.join('-') +
             ' xG ' + a.sm.stats.xg.map(v => v.toFixed(2)).join('-') +
             ' saves ' + a.sm.stats.saves.join('-') +
             ' posts ' + a.sm.stats.posts.join('-') +
             ' poss ' + a.sm.stats.poss.map(v => Math.round(v)).join('s-') + 's' +
             ' events ' + a.sm.events.length + ' hash ' + hashString(JSON.stringify(a.sm.events)));
  const text = lines.join('\n');
  const pre = document.getElementById('selftest');
  pre.textContent = text; pre.style.display = 'block';
  document.title = 'SELFTEST ' + passed + ' PASS';
  return text;
}

function boot() {
  const q = new URLSearchParams(location.search);
  const seed = parseInt(q.get('seed') || '7', 10) || 7;
  const scene = q.get('scene');
  const demo = q.get('demo') === '1';
  const selftest = q.get('selftest') === '1';

  if (selftest) { runSelftest(); return; }

  if (scene) {
    currentMatch = buildScene(scene, seed);
    render(currentMatch, 1.2);          // frozen frame for the screenshot
    return;
  }

  currentMatch = createMatch(seed, 0);
  currentMatch.demo = demo;
  currentMatch.demoSpeed = parseFloat(q.get('speed') || '1') || 1;
  if (demo) startMatch(currentMatch);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  cv.addEventListener('click', onClick);
  requestAnimationFrame(frame);
}
boot();
