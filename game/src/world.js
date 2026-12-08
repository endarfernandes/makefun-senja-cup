/* SENJA CUP — world.js
   Match state, rules, ball physics, goals/saves/posts, tackles and AI.
   Pure simulation: no canvas, no DOM, no input here — the renderer
   (render.js) and the input layer (input.js) sit on top of this.
   Deterministic: the only randomness is the match rng, drawn in a
   fixed order, so a fixed seed replays identically.
   INVARIANT — do not reorder, add or remove rng draws in this file
   without re-running ?selftest=1 twice: the seed-7 sim must stay
   11–4, shots 29–10, xG 17.50–5.28, events hash 044303ed. */
'use strict';

import { PITCH, GOAL, CLOCK_RATE, HALF_LEN, CLUBS, LADDER, LADDER_OPP, COMMENTARY } from './config.js';
import { makeRng, clamp, lerp, dist2 } from './random.js';

// Pitch coordinates: x in [PITCH.x0..PITCH.x1] (length), d in [0..1] (depth),
// z = ball height above the dirt in px. Screen y = top + d*(bot-top) - z.
export function depthToY(d) { return PITCH.top + d * (PITCH.bot - PITCH.top); }
export function depthScale(d) { return 0.72 + d * 0.55; }   // nearer = bigger
export function pitchX(frac) { return PITCH.x0 + frac * (PITCH.x1 - PITCH.x0); }

export function makePlayer(def, side, club) {
  return {
    name: def.name, num: def.num, role: def.role, side,
    club, homeFrac: def.home[0], homeDepth: def.home[1],
    x: pitchX(def.home[0]), d: def.home[1],
    vx: 0, vy: 0, face: side === 'home' ? 1 : -1,
    stamina: 100, sprinting: false, runPhase: 0, moving: false,
    diveT: 0, diveDir: 0,           // goalkeeper dive animation timer
    hasBall: false, stealT: 0,      // time spent hugging the carrier
    kickFlash: 0,                   // little boot flash after a kick
  };
}

// Expected goals for a shot: closer + more central = higher.
export function calcXG(fromX, fromD, attackRight) {
  const gx = attackRight ? PITCH.x1 : PITCH.x0;
  const dx = Math.abs(gx - fromX);
  const dy = Math.abs(fromD - 0.5) * 220;           // depth off-centre, in px-ish
  const dist = Math.sqrt(dx * dx + dy * dy);
  const angle = clamp(1 - dy / 260, 0.25, 1);
  return clamp(0.92 * Math.exp(-dist / 190) * angle, 0.02, 0.92);
}

export function createMatch(seed, ladderIdx) {
  const rng = makeRng(seed);
  const ladder = LADDER[ladderIdx];
  const awayClub = ladder.opp === 'away' ? CLUBS.away : LADDER_OPP[ladder.opp];
  const m = {
    seed, rng, ladderIdx, ladder,
    homeClub: CLUBS.home, awayClub,
    phase: 'title',                 // title | play | goal | halftime | fulltime | champions
    phaseT: 0,                      // seconds spent in this phase
    half: 1, clock: 0,              // clock = game-seconds into the half
    score: [0, 0],
    players: [],
    ball: { x: pitchX(0.5), d: 0.5, z: 0, vx: 0, vy: 0, vz: 0,
            owner: null, trail: [], loose: false, lastTouch: 'home' },
    controlled: null,               // the home player the user drives
    charge: 0, charging: false, bend: 0,   // shot power meter state
    stats: { shots: [0, 0], xg: [0, 0], poss: [0, 0], onTarget: [0, 0],
             scorers: [], saves: [0, 0], posts: [0, 0] },
    momentum: 50,                   // 0..100, 50 = even; >50 = home on top
    ticker: [],                     // commentary lines (newest last)
    tickerT: 0,
    goalBanner: null,               // {scorer, side, min} while celebrating
    crowdExcite: 0,                 // 0..1 crowd jump energy
    crowd: [],                      // pre-rolled spectators (never uses match rng)
    dirt: [],                       // pre-rolled dirt patches (render-only)
    events: [],                     // structured log for the selftest fingerprint
    kickoffSide: 'home',
    results: [],                    // ladder results so far: [{round, score}]
    demo: false, demoSpeed: 1,
  };
  // Squads.
  for (const def of CLUBS.home.players) m.players.push(makePlayer(def, 'home', CLUBS.home));
  for (const def of awayClub.players) m.players.push(makePlayer(def, 'away', awayClub));
  m.controlled = m.players.find(p => p.role === 'ST' && p.side === 'home');
  // Pre-roll crowd + dirt from a *separate* rng so render never touches match rng.
  const rr = makeRng(seed * 31 + 7);
  const shirts = ['#ff5a3c', '#ffd21a', '#3ec6ff', '#7dff6a', '#ff8fd1', '#ffffff', '#c9a0ff'];
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 46; i++)
      m.crowd.push({ x: 30 + i * 15.5 + rr.range(-4, 4), row,
                     shirt: shirts[Math.floor(rr.next() * shirts.length)],
                     skin: ['#8d5524', '#c68642', '#e0ac69', '#6b4423'][Math.floor(rr.next() * 4)],
                     bob: rr.range(0, 6.28), jump: rr.range(0.7, 1.3) });
  for (let i = 0; i < 130; i++)
    m.dirt.push({ x: rr.range(PITCH.x0, PITCH.x1), d: rr.range(0.02, 0.98),
                  r: rr.range(2, 9), tone: rr.next() < 0.5 ? 'dark' : 'light',
                  a: rr.range(0.05, 0.16) });
  return m;
}

export function say(m, text, kind) {
  m.ticker.push({ text, t: 0, kind: kind || 'info' });
  if (m.ticker.length > 5) m.ticker.shift();
  m.tickerT = 0;
}
export function fillTemplate(t, vars) {
  return t.replace(/\{(\w+)\}/g, (_, k) => vars[k] || '');
}
export function comment(m, key, vars) {
  say(m, fillTemplate(m.rng.pick(COMMENTARY[key]), vars || {}), key);
}
export function logEvent(m, type, detail) {
  m.events.push({ t: fmtClock(m), type, detail });
}

// --- clock helpers -------------------------------------------------------
export function fmtClock(m) {
  const s = Math.floor(m.clock);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return mm + ':' + ss;
}
export function halfLabel(m) { return m.half === 1 ? 'BABAK 1' : 'BABAK 2'; }

// --- kickoff / reset positions -------------------------------------------
export function resetKickoff(m, sideWithBall) {
  for (const p of m.players) {
    p.x = pitchX(p.homeFrac); p.d = p.homeDepth;
    p.vx = 0; p.vy = 0; p.diveT = 0; p.hasBall = false; p.stealT = 0;
    p.face = p.side === 'home' ? 1 : -1;
  }
  const taker = m.players.find(p => p.side === sideWithBall && p.role === 'ST');
  m.ball.x = pitchX(0.5); m.ball.d = 0.5; m.ball.z = 0;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0; m.ball.trail = [];
  m.ball.owner = taker; m.ball.loose = false; m.ball.lastTouch = sideWithBall;
  taker.hasBall = true;
  m.kickoffSide = sideWithBall;
  m.graceT = 2.5;                       // kick-off grace: no pressing/tackles yet
  m.charge = 0; m.charging = false; m.bend = 0;
}

export function startMatch(m) {
  m.phase = 'play'; m.phaseT = 0;
  m.half = 1; m.clock = 0;
  resetKickoff(m, 'home');
  comment(m, 'kickoff');
}

// --- ball actions ---------------------------------------------------------
export function teamOf(p) { return p.side === 'home' ? 0 : 1; }
export function goalXFor(side) { return side === 'home' ? PITCH.x1 : PITCH.x0; } // attacks right if home
export function attackSign(p) { return p.side === 'home' ? 1 : -1; }

export function doPass(m, p, through) {
  if (!p.hasBall) return false;
  const mates = m.players.filter(q => q.side === p.side && q !== p && q.role !== 'GK');
  if (!mates.length) return false;
  // Best receiver: ahead of the carrier, open, and (for through-balls) running.
  let best = null, bestScore = -1e9;
  for (const q of mates) {
    const fwd = (q.x - p.x) * attackSign(p);
    const open = nearestOppDist(m, q.x, q.d);
    let s = fwd * 2.2 + open * 0.9 + (through ? Math.max(0, fwd) * 1.2 : 0);
    if (through && fwd < 30) s -= 400;         // through-ball must go forward
    if (s > bestScore) { bestScore = s; best = q; }
  }
  if (!best) return false;
  const lead = through ? 46 : 14;             // lead the receiver into space
  const tx = clamp(best.x + attackSign(p) * lead, PITCH.x0 + 8, PITCH.x1 - 8);
  const td = clamp(best.d + (best.d - p.d) * 0.4, 0.06, 0.94);
  kickBall(m, p, tx, td, through ? 300 : 215, 0);
  comment(m, through ? 'through' : 'pass', { p: p.name, q: best.name });
  logEvent(m, through ? 'through' : 'pass', p.name + '->' + best.name);
  return true;
}

export function nearestOppDist(m, x, d) {
  // Distance to the nearest opponent of the ball's last-touch side.
  const oppSide = m.ball.lastTouch === 'home' ? 'away' : 'home';
  let best = 1e9;
  for (const q of m.players) {
    if (q.side !== oppSide) continue;
    const dd = Math.sqrt(dist2(x, depthToY(d), q.x, depthToY(q.d)));
    if (dd < best) best = dd;
  }
  return best;
}

// Strike the ball toward (tx, td) with speed; vz = lift. Ball becomes loose.
export function kickBall(m, p, tx, td, speed, vz) {
  const dx = tx - m.ball.x, dy = depthToY(td) - depthToY(m.ball.d);
  const len = Math.max(1, Math.hypot(dx, dy));
  m.ball.vx = dx / len * speed;
  m.ball.vy = dy / len * speed;
  m.ball.vz = vz;
  m.ball.owner = null; m.ball.loose = true;
  p.hasBall = false; p.kickFlash = 0.25;
  m.ball.lastTouch = p.side;
}

// Charge & release a shot. Bend (-1..1) curves the ball sideways in flight.
export function doShoot(m, p, power, bend) {
  if (!p.hasBall) return false;
  const gx = goalXFor(p.side);
  // Aim slightly against the bend so a curved ball still finds the corner.
  const gy = depthToY(0.5) + (m.rng.range(-1, 1)) * 16 - bend * 14;
  const xg = calcXG(m.ball.x, m.ball.d, p.side === 'home');
  const ti = teamOf(p);
  m.stats.shots[ti]++; m.stats.xg[ti] += xg;
  const speed = 330 + power * 260;
  const dx = gx - m.ball.x, dy = gy - depthToY(m.ball.d);
  const len = Math.max(1, Math.hypot(dx, dy));
  m.ball.vx = dx / len * speed;
  m.ball.vy = dy / len * speed + bend * 40;   // bend: lateral curve (mild at release)
  m.ball.vz = 55 + power * 95;                // rising shot
  m.ball.owner = null; m.ball.loose = true; m.ball.lastTouch = p.side;
  m.ball.bend = bend; m.ball.shotXG = xg; m.ball.shotSide = p.side;
  m.ball.shotPower = power; m.ball.shotTargetY = gy;
  m.ball.gkDecided = false;
  m.lastShooter = p;
  p.hasBall = false; p.kickFlash = 0.3;
  comment(m, 'shoot', { p: p.name });
  logEvent(m, 'shot', p.name + ' xG=' + xg.toFixed(2) + ' pow=' + power.toFixed(2));
  return true;
}

// --- goals, posts, saves ---------------------------------------------------
export function goalMouthDepth() { return [0.5 - GOAL.halfDepth, 0.5 + GOAL.halfDepth]; }

export function goalKick(m, defSide) {
  const gk = m.players.find(p => p.side === defSide && p.role === 'GK');
  const b = m.ball;
  b.owner = gk; b.loose = false; b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
  b.shotSide = null; b.bend = 0;
  gk.hasBall = true; gk.holdT = 0; gk.x = defSide === 'home' ? PITCH.x0 + 12 : PITCH.x1 - 12;
  b.lastTouch = defSide;
  if (m.rng.chance(0.5)) say(m, 'Tendangan gawang untuk ' + (defSide === 'home' ? 'SENJA FC' : m.awayClub.full) + '.');
  logEvent(m, 'goalkick', defSide);
}

export function checkGoal(m) {
  const b = m.ball;
  if (b.z > GOAL.crossbarZ) return;            // over the bar: no goal
  const [dLo, dHi] = goalMouthDepth();
  if (b.x <= PITCH.x0 + 2 && b.d > dLo && b.d < dHi && b.vx < 0) return 'away'; // away scores (left goal)
  if (b.x >= PITCH.x1 - 2 && b.d > dLo && b.d < dHi && b.vx > 0) return 'home';
  return null;
}

export function onGoal(m, side) {
  const ti = teamOf({ side });
  const scorer = m.ball.lastTouch === side
    ? (m.players.find(p => p.side === side && p.role === 'ST') || { name: '—' })
    : null;
  const scorerName = (m.lastShooter && m.lastShooter.side === side) ? m.lastShooter.name : (scorer ? scorer.name : '—');
  m.score[ti]++;
  m.stats.scorers.push({ side, name: scorerName, half: m.half, min: fmtClock(m) });
  m.goalBanner = { scorer: scorerName, side, min: fmtClock(m), t: 0 };
  m.crowdExcite = 1;
  m.phase = 'goal'; m.phaseT = 0;
  comment(m, 'goal', { p: scorerName });
  logEvent(m, 'goal', scorerName + ' ' + m.score[0] + '-' + m.score[1]);
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
}

export function checkPosts(m) {
  const b = m.ball;
  if (b.z > GOAL.crossbarZ) return;
  const [dLo, dHi] = goalMouthDepth();
  const postDs = [dLo, dHi];
  for (const gx of [PITCH.x0, PITCH.x1]) {
    for (const pd of postDs) {
      const py = depthToY(pd);
      if (Math.abs(b.x - gx) < 4 && Math.abs(depthToY(b.d) - py) < 3 && Math.abs(b.vx) > 40) {
        b.vx = -b.vx * 0.85; b.vy = (b.vy || 30) * -0.6 + m.rng.range(-30, 30);
        m.stats.posts[teamOf({ side: b.lastTouch })]++;
        comment(m, 'post');
        logEvent(m, 'post', 'x=' + Math.round(b.x));
        return;
      }
    }
    // Crossbar: the ball's path must actually clip the bar (z ≈ 44).
    if (Math.abs(b.x - gx) < 4 && b.z > GOAL.crossbarZ - 5 && b.z < GOAL.crossbarZ + 5 && Math.abs(b.vx) > 40) {
      b.vx = -b.vx * 0.7; b.vz = Math.abs(b.vz) * 0.5 + 60;
      m.stats.posts[teamOf({ side: b.lastTouch })]++;
      comment(m, 'post');
      logEvent(m, 'post', 'bar x=' + Math.round(b.x));
      return;
    }
  }
}

// Goalkeeper: a shot beats him when it is placed away from his dive
// envelope; inside the envelope he still only saves ~3 in 5 —
// a keeper who catches everything makes every match 0-0.
export function gkSaveCheck(m, gk) {
  const b = m.ball;
  if (!b.loose || !b.shotSide || b.shotSide === gk.side) return;
  if (b.gkDecided) return;                  // one decision per shot, not per tick
  const gx = gk.side === 'home' ? PITCH.x0 : PITCH.x1;
  const closing = (gk.side === 'home' && b.vx < 0) || (gk.side === 'away' && b.vx > 0);
  const distToGoal = Math.abs(b.x - gx);
  if (!closing || distToGoal > 200) return;
  b.gkDecided = true;                       // the keeper commits now
  const gkY = depthToY(gk.d);
  const targetY = b.shotTargetY !== undefined ? b.shotTargetY : depthToY(b.d) - b.z;
  const offTarget = Math.abs(targetY - gkY);
  // Placement decides it: straight at him he saves 3 in 4, in the
  // corner only 1 in 4. Beyond his dive envelope there is no save.
  const saveP = offTarget > 44 ? 0 : clamp(0.75 - (offTarget / 44) * 0.5, 0.25, 0.75);
  if (offTarget > 44) {
    // Placed beyond his reach — late dive for the cameras, no save.
    if (distToGoal < 70 && gk.diveT <= 0) { gk.diveT = 0.55; gk.diveDir = targetY > gkY ? 1 : -1; }
    return;
  }
  if (m.rng.chance(saveP) && b.z < GOAL.crossbarZ + 14) {
    // Save! Ball parried clear of the danger area, toward the touchline.
    const ti = teamOf(gk);
    m.stats.saves[ti]++;
    b.vx = -b.vx * 0.7;
    b.vy = (b.d < 0.5 ? -1 : 1) * m.rng.range(200, 280);
    b.vz = 110; b.shotSide = null; b.bend = 0;
    gk.diveT = 0.6; gk.diveDir = targetY > gkY ? 1 : -1;
    comment(m, 'save', { gk: gk.name });
    logEvent(m, 'save', gk.name);
  } else if (distToGoal < 60 && gk.diveT <= 0) {
    // He got a hand to it but it still goes in — dive anyway.
    gk.diveT = 0.55; gk.diveDir = targetY > gkY ? 1 : -1;
  }
}

// --- ball ownership / tackles ----------------------------------------------
export function tryClaimBall(m, p) {
  const b = m.ball;
  if (b.owner) return;
  if (b.shotSide) return;              // a live shot cannot be "caught" mid-flight
  const by = depthToY(b.d) - b.z;
  const py = depthToY(p.d);
  if (Math.hypot(b.x - p.x, by - py) < 15 && b.z < 26) {
    b.owner = p; b.loose = false; b.vx = 0; b.vy = 0; b.vz = 0; b.trail = [];
    p.hasBall = true; b.lastTouch = p.side;
  }
}

export function tryTackle(m, def, carrier) {
  if (!carrier || carrier.side === def.side) return;
  if (m.graceT > 0) return;             // kick-off grace: no tackles yet
  const d = Math.hypot(carrier.x - def.x, depthToY(carrier.d) - depthToY(def.d));
  if (d < 13) {
    def.stealT += 1 / 60;
    // A sprinting carrier is harder to dispossess.
    const p = carrier.sprinting ? 0.14 : 0.28;
    if (def.stealT > 1.0 && m.rng.chance(p)) {
      // Clean steal: defender takes the ball, carrier loses it.
      carrier.hasBall = false; m.ball.owner = def; def.hasBall = true;
      m.ball.lastTouch = def.side; def.stealT = 0;
      comment(m, 'tackle', { p: def.name });
      logEvent(m, 'tackle', def.name + ' <- ' + carrier.name);
    }
  } else def.stealT = 0;
}

// --- per-tick update ---------------------------------------------------------
export function stepWorld(m, dt, input) {
  const b = m.ball;
  m.phaseT += dt;
  m.tickerT += dt;
  if (m.graceT > 0) m.graceT = Math.max(0, m.graceT - dt);
  if (m.ticker.length && m.tickerT > 6) { m.ticker.shift(); m.tickerT = 0; }
  m.crowdExcite = Math.max(0, m.crowdExcite - dt * 0.25);

  if (m.phase === 'goal') {
    if (m.goalBanner) m.goalBanner.t += dt;
    if (m.phaseT > 3.2) {
      m.goalBanner = null;
      m.phase = 'play'; m.phaseT = 0;
      // The conceding team kicks off.
      const conceded = m.score[0] > m.score[1] ? 'away' : 'home';
      resetKickoff(m, conceded);
    }
    return;
  }
  if (m.phase === 'halftime') {
    if (m.phaseT > 3.5) { m.phase = 'play'; m.phaseT = 0; m.half = 2; m.clock = 0;
                          resetKickoff(m, 'away'); comment(m, 'kickoff'); }
    return;
  }
  if (m.phase !== 'play') return;

  // Clock: 30 game-seconds per real second (compressed halves).
  m.clock += dt * CLOCK_RATE * (m.demo ? m.demoSpeed : 1);
  if (m.clock >= HALF_LEN) {
    if (m.half === 1) {
      m.phase = 'halftime'; m.phaseT = 0;
      comment(m, 'half');
      logEvent(m, 'halftime', m.score[0] + '-' + m.score[1]);
    } else {
      m.phase = 'fulltime'; m.phaseT = 0;
      comment(m, 'full');
      logEvent(m, 'fulltime', m.score[0] + '-' + m.score[1]);
      m.results.push({ round: m.ladder.round, label: m.ladder.label,
                       score: m.score.slice(), won: m.score[0] > m.score[1] });
    }
    return;
  }

  // Possession clock.
  if (b.owner) m.stats.poss[teamOf(b.owner)] += dt;
  else if (b.lastTouch) m.stats.poss[teamOf({ side: b.lastTouch })] += dt * 0.5;

  // Controlled player input (human or demo autopilot).
  const ctrl = m.controlled;
  if (ctrl && ctrl.hasBall) { /* handled by input layer via doShoot/doPass */ }
  movePlayer(m, ctrl, input, dt);

  // Ball physics.
  if (b.loose) {
    b.x += b.vx * dt;
    b.d = clamp(b.d + (b.vy * dt) / (PITCH.bot - PITCH.top), 0.02, 0.98);
    if (b.bend) { b.vy += b.bend * 60 * dt; b.bend *= (1 - dt * 1.2); }
    b.z += b.vz * dt; b.vz -= 520 * dt;               // gravity on the lift
    if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 90 ? -b.vz * 0.35 : 0; }
    b.vx *= (1 - dt * 0.55); b.vy *= (1 - dt * 0.55); // rolling friction
    // A shot that has run out of steam stops being a "live shot".
    if (b.shotSide && Math.hypot(b.vx, b.vy) < 70 && b.z === 0) { b.shotSide = null; b.bend = 0; }
    b.trail.push({ x: b.x, y: depthToY(b.d) - b.z });
    if (b.trail.length > 14) b.trail.shift();
    checkPosts(m);
    const scored = checkGoal(m);
    if (scored) { onGoal(m, scored); return; }
    // Crossed the goal line without scoring (wide / over the bar):
    // a goal kick for the defending side — no invisible wall, no rebound.
    if (b.x <= PITCH.x0 - 2 || b.x >= PITCH.x1 + 2) {
      goalKick(m, b.x <= PITCH.x0 - 2 ? 'home' : 'away');
      return;
    }
    if (Math.abs(b.vx) < 12 && Math.abs(b.vy) < 12 && b.z === 0) b.loose = false; // dead ball
    if (b.z > 130) { b.z = 130; b.vz = 0; }           // keep shots in frame
  } else if (b.owner) {
    // Ball glued to the carrier's feet, slightly ahead.
    b.x = b.owner.x + b.owner.face * 9;
    b.d = clamp(b.owner.d + 0.01 * b.owner.face, 0.02, 0.98);
    b.z = 0; b.trail = [];
  }

  // Claims, tackles, GK.
  for (const p of m.players) {
    if (p.diveT > 0) p.diveT -= dt;
    if (p.kickFlash > 0) p.kickFlash -= dt;
    if (!b.owner) tryClaimBall(m, p);
  }
  const carrier = b.owner;
  if (carrier) for (const p of m.players) tryTackle(m, p, carrier);
  for (const p of m.players) if (p.role === 'GK') gkSaveCheck(m, p);

  // Momentum: goals + xG + possession tilt, smoothed.
  const possTotal = m.stats.poss[0] + m.stats.poss[1];
  const possShare = possTotal > 1 ? m.stats.poss[0] / possTotal : 0.5;
  const target = clamp(50 + (m.score[0] - m.score[1]) * 12
    + (m.stats.xg[0] - m.stats.xg[1]) * 14 + (possShare - 0.5) * 40, 5, 95);
  m.momentum += (target - m.momentum) * dt * 0.4;
}

// Move the controlled player from input axes; sprint drains stamina.
export function movePlayer(m, p, input, dt) {
  if (!p || m.phase !== 'play') return;
  let ax = 0, ay = 0;
  if (input) { ax = input.ax || 0; ay = input.ay || 0; }
  const sprinting = input && input.sprint && p.stamina > 1 && (ax || ay);
  const speed = sprinting ? 205 : 128;
  if (ax || ay) {
    const len = Math.hypot(ax, ay);
    p.x = clamp(p.x + ax / len * speed * dt, PITCH.x0 + 6, PITCH.x1 - 6);
    p.d = clamp(p.d + ay / len * speed * dt / (PITCH.bot - PITCH.top), 0.03, 0.97);
    p.face = ax !== 0 ? Math.sign(ax) : p.face;
    p.moving = true; p.runPhase += dt * (sprinting ? 13 : 9);
    p.sprinting = sprinting;
    if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 26);
  } else {
    p.moving = false; p.sprinting = false;
    p.stamina = Math.min(100, p.stamina + dt * 13);
  }
  if (p.hasBall) { /* ball follows in stepWorld */ }
}

// Switch control to the home outfield player nearest the ball.
export function autoSwitchControl(m) {
  let best = null, bd = 1e9;
  for (const p of m.players) {
    if (p.side !== 'home' || p.role === 'GK') continue;
    const d = dist2(p.x, depthToY(p.d), m.ball.x, depthToY(m.ball.d));
    if (d < bd) { bd = d; best = p; }
  }
  if (best && best !== m.controlled) m.controlled = best;
}

/* ---------------- AI ---------------- */
// Every outfield player not under human control runs this each tick.
// Home players attack right (x1), away players attack left (x0).
// Deterministic: the only randomness comes from the match rng.

export function aiStep(m, dt) {
  const b = m.ball;
  for (const p of m.players) {
    if (p.role === 'GK') { aiGoalkeeper(m, p, dt); continue; }
    if (p === m.controlled) continue;   // driven by human input / demo autopilot
    if (p.hasBall) aiWithBall(m, p, dt);
    else aiOffBall(m, p, dt);
    // Stamina: AI sprints only when chasing; regen otherwise.
    p.stamina = clamp(p.stamina + dt * (p.sprinting ? -24 : 11), 0, 100);
  }
  // Auto-switch control to the home player nearest the ball (human + demo).
  if (m.phase === 'play') autoSwitchControl(m);
}

export function moveToward(p, tx, td, dt, speed) {
  const dx = tx - p.x, dy = depthToY(td) - depthToY(p.d);
  const len = Math.hypot(dx, dy);
  if (len < 4) { p.moving = false; return; }
  const sp = speed || 128;
  p.x = clamp(p.x + dx / len * sp * dt, PITCH.x0 + 6, PITCH.x1 - 6);
  p.d = clamp(p.d + (dy / len * sp * dt) / (PITCH.bot - PITCH.top), 0.03, 0.97);
  p.face = dx !== 0 ? Math.sign(dx) : p.face;
  p.moving = true; p.runPhase += dt * 9;
  p.sprinting = sp > 150;
}

export function aiWithBall(m, p, dt) {
  const b = m.ball;
  const gx = goalXFor(p.side);
  const distGoal = Math.abs(gx - p.x);
  const depthOff = Math.abs(p.d - 0.5);
  // Shoot when in range and roughly central — selective, not every touch.
  const shootP = clamp(0.45 - distGoal / 800, 0.02, 0.45) * (1 - depthOff * 0.7) + 0.02;
  const inBox = distGoal < 150;
  if (distGoal < 280 && m.rng.chance(shootP * dt * (inBox ? 3.2 : 2.6))) {
    doShoot(m, p, m.rng.range(0.55, 0.95), m.rng.range(-0.7, 0.7));
    return;
  }
  // Pass when pressed or when a mate is clearly better placed.
  const press = nearestOppDist(m, p.x, p.d) < 34;
  const mateAhead = m.players.some(q => q.side === p.side && q !== p &&
    (q.x - p.x) * attackSign(p) > 60);
  if ((press && m.rng.chance(dt * 1.6)) || (mateAhead && m.rng.chance(dt * 0.35))) {
    doPass(m, p, m.rng.chance(0.5));   // pressed carriers often go long / through
    return;
  }
  // Otherwise dribble toward goal, drifting to the open side —
  // sprint when there is space, like a winger breaking the press.
  const openSide = p.d < 0.5 ? 0.72 : 0.28;
  const tx = p.x + attackSign(p) * 60;
  const td = lerp(p.d, openSide, 0.25);
  const space = nearestOppDist(m, p.x, p.d);
  moveToward(p, tx, td, dt, space > 25 && p.stamina > 25 ? 198 : 140);
}

export function aiOffBall(m, p, dt) {
  const b = m.ball;
  const mySideHasIt = b.lastTouch === p.side && (b.owner ? b.owner.side === p.side : true);
  const anchorX = pitchX(p.homeFrac);
  const anchorD = p.homeDepth;
  if (b.owner && b.owner.side === p.side) {
    // Teammate has it: push up into space, one runner goes beyond.
    const isRunner = p.role === 'ST' || (p.role === 'MF' && p.num === 10);
    const push = isRunner ? 0.34 : 0.18;
    moveToward(p, anchorX + attackSign(p) * 90 * push * 4,
              clamp(anchorD + (p.homeDepth - 0.5) * 0.3, 0.06, 0.94), dt, 118);
    return;
  }
  if (b.owner && b.owner.side !== p.side) {
    // Opponents have it: the nearest one presses, rest hold shape + drop.
    const dBall = Math.hypot(p.x - b.owner.x, depthToY(p.d) - depthToY(b.owner.d));
    const mates = m.players.filter(q => q.side === p.side && q.role !== 'GK');
    const sorted = mates.slice().sort((a, c) =>
      Math.hypot(a.x - b.owner.x, depthToY(a.d) - depthToY(b.owner.d)) -
      Math.hypot(c.x - b.owner.x, depthToY(c.d) - depthToY(b.owner.d)));
    const pressing = sorted[0] === p && m.graceT <= 0;
    if (pressing) {
      moveToward(p, b.owner.x - attackSign(p) * 6, b.owner.d, dt,
                 p.stamina > 40 ? 145 : 128);
    } else {
      // Hold a goal-side shape between ball and own goal.
      const gx = p.side === 'home' ? PITCH.x0 : PITCH.x1;
      const tx = lerp(anchorX, b.owner.x, 0.35);
      moveToward(p, tx, anchorD, dt, 110);
    }
    return;
  }
  // Loose ball: nearest player on each side chases it.
  const dBall = Math.hypot(p.x - b.x, depthToY(p.d) - depthToY(b.d));
  const mates = m.players.filter(q => q.side === p.side && q.role !== 'GK');
  const nearest = mates.reduce((a, c) =>
    Math.hypot(a.x - b.x, depthToY(a.d) - depthToY(b.d)) <
    Math.hypot(c.x - b.x, depthToY(c.d) - depthToY(b.d)) ? a : c);
  if (nearest === p) moveToward(p, b.x, b.d, dt, 165);
  else moveToward(p, anchorX, anchorD, dt, 105);
}

export function aiGoalkeeper(m, gk, dt) {
  const b = m.ball;
  // With the ball (goal kick): hold a beat, then distribute to a defender.
  if (gk.hasBall) {
    gk.holdT = (gk.holdT || 0) + dt;
    if (gk.holdT > 0.9) { gk.holdT = 0; doPass(m, gk, false); }
    return;
  }
  const gx = gk.side === 'home' ? PITCH.x0 + 10 : PITCH.x1 - 10;
  if (gk.diveT > 0) return;                    // mid-dive: stay committed
  // Track the ball's depth, shading toward the centre of the goal
  // (a keeper stands on the ball-to-goal-centre line, not on the ball).
  const trackD = clamp(lerp(b.d, 0.5, 0.35), 0.34, 0.66);
  const tx = gx + (gk.side === 'home' ? 4 : -4);
  moveToward(gk, tx, trackD, dt, 118);
  gk.face = gk.side === 'home' ? 1 : -1;
  // Rush out slightly on a slow loose ball near the box.
  if (b.loose && Math.abs(b.x - gx) < 120 && Math.abs(b.vx) < 120) {
    moveToward(gk, b.x, b.d, dt, 165);
  }
}

// Demo autopilot: drives the *controlled* home player the way a human
// would — chase, pass, shoot — so ?demo=1 plays a full match alone.
export function demoInput(m, dt) {
  const p = m.controlled, b = m.ball;
  const input = { ax: 0, ay: 0, sprint: false };
  if (!p || m.phase !== 'play') return input;
  if (p.hasBall) {
    const gx = goalXFor('home');
    const distGoal = Math.abs(gx - p.x);
    const pressed = nearestOppDist(m, p.x, p.d) < 30;
    const mateAhead = m.players.some(q => q.side === 'home' && q !== p &&
      (q.x - p.x) > 40 && nearestOppDist(m, q.x, q.d) > 25);
    // In shooting range: slow down, look for the shot (or the open mate).
    if (distGoal < 200) {
      if (m.rng.chance(dt * 0.35)) {
        doShoot(m, p, m.rng.range(0.6, 0.95), m.rng.range(-0.8, 0.8));
        return input;
      }
      if (mateAhead && m.rng.chance(dt * 2.0)) { doPass(m, p, false); return input; }
      input.ax = 0.35; input.ay = p.d < 0.5 ? 0.2 : -0.2;   // edge closer, don't sprint into the keeper
      return input;
    }
    // Pass under pressure, or to a team-mate in space ahead.
    if ((pressed && m.rng.chance(dt * 2.5)) || (mateAhead && m.rng.chance(dt * 0.8))) {
      doPass(m, p, m.rng.chance(0.3));
      return input;
    }
    // Dribble goalwards, drifting to the open side.
    input.ax = 1; input.ay = p.d < 0.5 ? 0.3 : -0.3; input.sprint = p.stamina > 30;
    return input;
  }
  // Chase the ball when it is loose or with the away side.
  if (!b.owner || b.owner.side === 'away') {
    const dx = b.x - p.x, dy = depthToY(b.d) - depthToY(p.d);
    const len = Math.hypot(dx, dy) || 1;
    input.ax = dx / len; input.ay = dy / len; input.sprint = p.stamina > 25;
  }
  return input;
}
