/* SENJA CUP — input.js
   Keyboard + mouse for the human player. The live match lives in
   main.js; this module reaches it through the host bound by
   bindInput({ getMatch, setMatch }) — there is no global currentMatch.
   Controls: WASD/arrows move, Shift sprint, X pass, C through-ball,
   hold Space to charge a shot (arrows steer the bend), click toward
   goal to shoot / elsewhere to pass, Enter advance, R replay, M mute. */
'use strict';

import { W, H, LADDER } from './config.js';
import { clamp } from './random.js';
import { depthToY, doPass, doShoot, startMatch, createMatch } from './world.js';
import { cv, cameraToWorld } from './render.js';
import { AudioSys } from './audio.js';

// Bound by main.js at boot: { getMatch: () => match, setMatch: (m) => … }.
let host = null;
export function bindInput(h) { host = h; }
function currentMatch() { return host.getMatch(); }

export const keys = {};
export const input = { ax: 0, ay: 0, sprint: false };
let chargeKeyHeld = false;

export function readAxes() {
  let ax = 0, ay = 0;
  if (keys['arrowleft'] || keys['a']) ax -= 1;
  if (keys['arrowright'] || keys['d']) ax += 1;
  if (keys['arrowup'] || keys['w']) ay -= 1;
  if (keys['arrowdown'] || keys['s']) ay += 1;
  input.ax = ax; input.ay = ay;
  input.sprint = !!(keys['shift']);
  // Bend follows the horizontal keys while a shot is charging.
  if (chargeKeyHeld) {
    if (keys['arrowleft'] || keys['a']) currentMatch().bend = -0.85;
    else if (keys['arrowright'] || keys['d']) currentMatch().bend = 0.85;
    else currentMatch().bend = 0;
  }
}
export function pressKey(code) { keys[code] = true; readAxes(); }
export function releaseKey(code) { keys[code] = false; readAxes(); }

export function onKeyDown(e) {
  const code = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(code)) e.preventDefault();
  if (e.repeat) return;
  pressKey(code);
  AudioSys.unlock();
  const m = currentMatch();
  if (code === 'enter') return advancePhase(m);
  if (code === 'r') return restartMatch(m);
  if (code === 'm') { AudioSys.enabled = !AudioSys.enabled; return; }
  if (m.phase !== 'play') return;
  const c = m.controlled;
  if (code === 'x' && c && c.hasBall) doPass(m, c, false);
  if (code === 'c' && c && c.hasBall) doPass(m, c, true);
  if (code === ' ' && c && c.hasBall && !chargeKeyHeld) {
    chargeKeyHeld = true; m.charging = true; m.charge = 0;
  }
}
export function onKeyUp(e) {
  const code = e.key.toLowerCase();
  releaseKey(code);
  const m = currentMatch();
  if (code === ' ' && chargeKeyHeld) {
    chargeKeyHeld = false;
    if (m.phase === 'play' && m.controlled && m.controlled.hasBall) {
      doShoot(m, m.controlled, clamp(m.charge, 0.25, 1), m.bend);
      AudioSys.kick();
    }
    m.charging = false; m.charge = 0; m.bend = 0;
  }
}
export function onClick(e) {
  AudioSys.unlock();
  const m = currentMatch();
  const rect = cv.getBoundingClientRect();
  const cx = (e.clientX - rect.left) * (W / rect.width);
  const cy = (e.clientY - rect.top) * (H / rect.height);
  if (m.phase === 'title' || m.phase === 'fulltime') return advancePhase(m);
  if (m.phase !== 'play') return;
  const c = m.controlled;
  if (!c || !c.hasBall) return;
  // Clicks arrive in screen pixels, but the pitch is drawn through the
  // 1.6x ball-following camera — un-zoom through the inverse camera
  // transform first, so shoot/pass targeting is exact under zoom.
  // (Before the refactor the screen point was compared 1:1 with world
  // coordinates, which aimed wide/low whenever the camera had moved.)
  // Check: at kickoff the camera sits on the ball (cx≈463.7, cy=325),
  // so a click at screen (762, 462) must resolve to world (700, 385)
  // and a bend of +0.40 — verified by the headless CDP click test.
  const w = cameraToWorld(m, cx, cy);
  const towardGoal = (c.side === 'home' && w.x > c.x + 40) || (c.side === 'away' && w.x < c.x - 40);
  if (towardGoal) {
    const bend = clamp((w.y - depthToY(c.d)) / 120, -1, 1) * 0.8;
    doShoot(m, c, 0.75, bend); AudioSys.kick();
  } else doPass(m, c, false);
}

export function advancePhase(m) {
  if (m.phase === 'title') { startMatch(m); AudioSys.whistle(false); return; }
  if (m.phase === 'fulltime') {
    const won = m.score[0] > m.score[1];
    if (won && m.ladderIdx < 2) {
      const res = m.results.slice();
      const nm = createMatch(m.seed + 1, m.ladderIdx + 1);
      nm.results = res; host.setMatch(nm); startMatch(nm);
    } else if (won) { m.phase = 'champions'; m.phaseT = 0; }
    else restartMatch(m);
    return;
  }
}
export function restartMatch(m) {
  const nm = createMatch(m.seed, m.ladderIdx);
  nm.results = m.results.filter(r => LADDER.findIndex(l => l.round === r.round) < m.ladderIdx);
  host.setMatch(nm);
  if (m.demo) { nm.demo = true; nm.demoSpeed = m.demoSpeed; startMatch(nm); }
}
