/* SENJA CUP — render.js
   Everything drawn: the golden-hour kampung setting, the dirt pitch,
   kit-wearing player sprites, the ball, and the broadcast layer
   (score bug, xG, possession, momentum, minimap, stamina, ticker).
   The setting is drawn unscaled; the pitch world is drawn through the
   ball-following camera; the HUD is drawn unscaled on top.
   Render-only: it never draws from the match rng (crowd/dirt are
   pre-rolled in world.js), so drawing can never change a replay. */
'use strict';

import { W, H, PITCH, GOAL, LADDER } from './config.js';
import { clamp, lerp } from './random.js';
import { depthToY, depthScale, fmtClock, halfLabel, goalMouthDepth } from './world.js';

export const cv = document.getElementById('game');
export const ctx = cv.getContext('2d');

/* ---- broadcast design system (UI polish, 8 Des 2026) ----
   One type system (Arial only — system stack, works offline and from
   file:// or http), one token palette (deep indigo night, sunset
   amber, cream; team colours kept for SENJA orange / KPG teal), one
   pill language. Presentation only: no gameplay, timing, or data
   changes — every number shown is the same match data as before. */
const UI = {
  ink: '#150a2c', panelSolid: '#1d0f38',
  gold: '#ffd21a', amber: '#ffb347', cream: '#fff6e0', muted: '#cbb8e8',
  line: 'rgba(255,255,255,0.16)', faint: 'rgba(255,255,255,0.08)',
};
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function panel(x, y, w, h, r, fill, stroke) {
  rr(x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function text(str, x, y, font, color, align = 'left', baseline = 'middle') {
  ctx.font = font; ctx.fillStyle = color;
  ctx.textAlign = align; ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}
function track(px) { ctx.letterSpacing = px + 'px'; }

/* The setting (sky, sun, houses, floodlights, crowd) is drawn unscaled:
   the camera below zooms the pitch only, never the setting. */
export function drawSetting(m, t) {
  // Golden-hour sky: dusk purple up top, burning orange at the horizon.
  const sky = ctx.createLinearGradient(0, 0, 0, 260);
  sky.addColorStop(0, '#3a2560'); sky.addColorStop(0.45, '#8a3a6e');
  sky.addColorStop(0.75, '#e8632c'); sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 262);
  // Low sun with glow.
  const sunX = 596, sunY = 168;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.35, 'rgba(255,170,80,0.55)');
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 95, sunY - 95, 190, 190);
  ctx.fillStyle = '#fff0b8';
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, 6.2832); ctx.fill();
  // Drifting clouds, lit pink underneath.
  ctx.fillStyle = 'rgba(255,190,150,0.5)';
  for (const [cx, cy, cw] of [[110, 66, 92], [330, 44, 120], [520, 92, 70], [690, 52, 84]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, cw / 2, 9, 0, 0, 6.2832); ctx.fill();
  }
  // Kampung houses along the horizon: gabled roofs, lit windows,
  // a small mosque dome + minaret on the left.
  drawHouses(m, t);
  // Floodlight poles + string lights between them.
  drawFloodlights(m, t);
  // Bamboo benches + crowd behind the far touchline.
  drawCrowd(m, t);
}

export function drawHouses(m, t) {
  const base = 246; // roofline sits just above the pitch top
  ctx.fillStyle = '#2c1740';
  // Mosque: dome + minaret, left side.
  ctx.fillRect(56, base - 34, 34, 34);
  ctx.beginPath(); ctx.arc(73, base - 34, 15, Math.PI, 0); ctx.fill();
  ctx.fillRect(69, base - 52, 8, 20);
  ctx.beginPath(); ctx.arc(73, base - 54, 5, 0, 6.2832); ctx.fill();
  // Row of houses with pitched roofs.
  const houses = [[108, 66, 40], [182, 54, 34], [244, 74, 44], [330, 58, 36],
                   [402, 70, 42], [482, 56, 34], [648, 66, 40], [712, 52, 30]];
  for (const [hx, hw, hh] of houses) {
    ctx.fillRect(hx, base - hh, hw, hh);
    ctx.beginPath();
    ctx.moveTo(hx - 5, base - hh); ctx.lineTo(hx + hw / 2, base - hh - 18);
    ctx.lineTo(hx + hw + 5, base - hh); ctx.closePath(); ctx.fill();
    // Lit windows — warm gold, a couple flicker gently.
    ctx.fillStyle = 'rgba(255,205,110,0.92)';
    ctx.fillRect(hx + 8, base - hh + 10, 9, 11);
    ctx.fillRect(hx + hw - 19, base - hh + 10, 9, 11);
    ctx.fillStyle = '#2c1740';
  }
  // A palm silhouette on the right.
  ctx.strokeStyle = '#2c1740'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(668, base); ctx.quadraticCurveTo(664, base - 34, 672, base - 52); ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const a = -0.4 - i * 0.45;
    ctx.beginPath(); ctx.moveTo(672, base - 52);
    ctx.quadraticCurveTo(672 + Math.cos(a) * 16, base - 52 + Math.sin(a) * 12,
                         672 + Math.cos(a) * 26, base - 52 + Math.sin(a) * 22); ctx.stroke();
  }
}

export function drawFloodlights(m, t) {
  // Two tall poles; heads glow now that the sun is low.
  for (const fx of [150, 618]) {
    ctx.strokeStyle = '#241335'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(fx, 252); ctx.lineTo(fx, 96); ctx.stroke();
    ctx.fillStyle = '#241335'; ctx.fillRect(fx - 16, 88, 32, 12);
    const lg = ctx.createRadialGradient(fx, 100, 2, fx, 100, 70);
    lg.addColorStop(0, 'rgba(255,244,200,0.85)');
    lg.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(fx, 100, 70, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff6cf';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(fx + i * 10, 94, 3, 0, 6.2832); ctx.fill(); }
  }
  // String lights sagging between the poles, warm bulbs.
  ctx.strokeStyle = 'rgba(40,20,60,0.9)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(150, 100);
  ctx.quadraticCurveTo(384, 148, 618, 100); ctx.stroke();
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const bx = lerp(150, 618, u);
    const sag = 100 + (148 - 100) * Math.sin(u * Math.PI);
    ctx.fillStyle = i % 2 ? '#ffd21a' : '#ff9d5c';
    ctx.beginPath(); ctx.arc(bx, sag + 3, 2.6, 0, 6.2832); ctx.fill();
  }
}

export function drawCrowd(m, t) {
  // Two bamboo-bench rows behind the far touchline.
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(24, 232, 720, 5); ctx.fillRect(24, 243, 720, 5);
  for (const c of m.crowd) {
    const bob = Math.sin(t * 3 + c.bob) * (m.crowdExcite > 0.2 ? 3.2 * c.jump * m.crowdExcite : 0.8);
    const y = (c.row === 0 ? 231 : 242) - bob;
    ctx.fillStyle = c.shirt;
    ctx.fillRect(c.x - 3.5, y - 7, 7, 7);          // shoulders
    ctx.fillStyle = c.skin;
    ctx.beginPath(); ctx.arc(c.x, y - 9.5, 3.4, 0, 6.2832); ctx.fill(); // head
  }
}

export function drawPitch(m) {
  // Dirt pitch: warm brown base, worn patches, faint stripes.
  ctx.fillStyle = '#b5763f';
  ctx.fillRect(PITCH.x0 - 14, PITCH.top - 6, PITCH.x1 - PITCH.x0 + 28, PITCH.bot - PITCH.top + 16);
  ctx.fillStyle = 'rgba(255,220,160,0.10)';
  for (let i = 0; i < 6; i++) ctx.fillRect(PITCH.x0 + i * 112, PITCH.top - 6, 56, PITCH.bot - PITCH.top + 16);
  for (const p of m.dirt) {
    ctx.fillStyle = p.tone === 'dark' ? `rgba(90,50,20,${p.a})` : `rgba(255,220,170,${p.a})`;
    ctx.beginPath(); ctx.ellipse(p.x, depthToY(p.d), p.r, p.r * 0.45, 0, 0, 6.2832); ctx.fill();
  }
  // Chalk lines (slightly dusty white).
  ctx.strokeStyle = 'rgba(255,250,235,0.85)'; ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x0, PITCH.top, PITCH.x1 - PITCH.x0, PITCH.bot - PITCH.top);
  ctx.beginPath(); ctx.moveTo((PITCH.x0 + PITCH.x1) / 2, PITCH.top);
  ctx.lineTo((PITCH.x0 + PITCH.x1) / 2, PITCH.bot); ctx.stroke();
  ctx.beginPath();
  ctx.ellipse((PITCH.x0 + PITCH.x1) / 2, (PITCH.top + PITCH.bot) / 2, 58, 20, 0, 0, 6.2832);
  ctx.stroke();
  // Penalty areas as trapezoids hugging each goal.
  for (const [gx, dir] of [[PITCH.x0, 1], [PITCH.x1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(gx, depthToY(0.5 - 0.30)); ctx.lineTo(gx + dir * 78, depthToY(0.5 - 0.24));
    ctx.lineTo(gx + dir * 78, depthToY(0.5 + 0.24)); ctx.lineTo(gx, depthToY(0.5 + 0.30));
    ctx.closePath(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx, depthToY(0.5 - 0.18)); ctx.lineTo(gx + dir * 34, depthToY(0.5 - 0.15));
    ctx.lineTo(gx + dir * 34, depthToY(0.5 + 0.15)); ctx.lineTo(gx, depthToY(0.5 + 0.18));
    ctx.closePath(); ctx.stroke();
  }
  // Goals: posts + crossbar + net, drawn side-on at each end.
  drawGoal(PITCH.x0, -1); drawGoal(PITCH.x1, 1);
}

export function drawGoal(gx, dir) {
  const [dLo, dHi] = goalMouthDepth();
  const yTop = depthToY(dLo) - GOAL.crossbarZ;
  const yBot = depthToY(dHi);
  // Net (behind the line).
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.moveTo(gx, yTop); ctx.lineTo(gx - dir * 20, yTop + 8);
  ctx.lineTo(gx - dir * 20, yBot); ctx.lineTo(gx, yBot); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(gx - dir * 5 * i, yTop + 2 * i);
    ctx.lineTo(gx - dir * 5 * i, yBot - 2 * i); ctx.stroke();
  }
  // Posts + crossbar.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(gx, depthToY(dLo)); ctx.lineTo(gx, yTop); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(gx, depthToY(dHi)); ctx.lineTo(gx, yBot); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(gx, yTop); ctx.lineTo(gx, yBot); ctx.stroke();
}

/* ---- player sprites: kit-wearing figures, never circles ---- */
export function drawPlayer(m, p, t) {
  const s = depthScale(p.d);
  const x = p.x, y = depthToY(p.d);
  const h = 30 * s;                       // figure height
  const diving = p.diveT > 0;
  // Long golden-hour shadow, cast to the left.
  ctx.fillStyle = 'rgba(60,25,5,0.30)';
  ctx.beginPath(); ctx.ellipse(x - 12 * s, y + 2, 13 * s, 3.2 * s, 0, 0, 6.2832); ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  if (diving) { ctx.rotate(p.diveDir * 1.15); ctx.translate(0, -4 * s); }
  const legSwing = p.moving ? Math.sin(p.runPhase) * 5 * s : 0;
  const kit = p.role === 'GK' ? p.club.gkColor : p.club.color;
  const shorts = p.role === 'GK' ? '#22223a' : p.club.dark;
  // Legs (animated run cycle) + boots.
  ctx.strokeStyle = '#20202e'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -h * 0.52);
  ctx.lineTo(-legSwing * 0.4 + p.face * 2 * s, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -h * 0.52);
  ctx.lineTo(legSwing * 0.4 - p.face * 2 * s, 0); ctx.stroke();
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(-legSwing * 0.4 + p.face * 2 * s - 2.4 * s, -2.4 * s, 5 * s, 2.6 * s);
  ctx.fillRect(legSwing * 0.4 - p.face * 2 * s - 2.4 * s, -2.4 * s, 5 * s, 2.6 * s);
  // Shirt (kit colour) with trim + number.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.roundRect(-5.4 * s, -h * 0.94, 10.8 * s, h * 0.44, 2.5 * s);
  ctx.fill();
  ctx.fillStyle = p.club.trim;
  ctx.fillRect(-5.4 * s, -h * 0.94, 10.8 * s, 1.8 * s);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(6, 7.5 * s)}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, -h * 0.72);
  // Arms.
  ctx.strokeStyle = kit; ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.moveTo(-5 * s, -h * 0.88);
  ctx.lineTo(-7.5 * s, -h * 0.62 + legSwing * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5 * s, -h * 0.88);
  ctx.lineTo(7.5 * s, -h * 0.62 - legSwing * 0.3); ctx.stroke();
  // Shorts.
  ctx.fillStyle = shorts;
  ctx.fillRect(-5 * s, -h * 0.52, 10 * s, 4.4 * s);
  // Head + hair.
  ctx.fillStyle = '#c68642';
  ctx.beginPath(); ctx.arc(0, -h * 1.0, 4.6 * s, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#1c1410';
  ctx.beginPath(); ctx.arc(-p.face * 0.8 * s, -h * 1.02 - 1.6 * s, 4.4 * s, Math.PI, 0); ctx.fill();
  // Kick flash.
  if (p.kickFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${p.kickFlash * 2})`;
    ctx.beginPath(); ctx.arc(p.face * 8 * s, -3, 5 * s, 0, 6.2832); ctx.fill();
  }
  ctx.restore();
  // Controlled-player marker + name tag (also shown for the carrier).
  if (p === m.controlled || p.hasBall) {
    ctx.fillStyle = p === m.controlled ? '#ffd21a' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x, y - h - 12); ctx.lineTo(x - 4, y - h - 18); ctx.lineTo(x + 4, y - h - 18);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 9px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(20,10,40,0.75)';
    const label = p.name + ' #' + p.num;
    const tw = ctx.measureText(label).width;
    ctx.fillRect(x - tw / 2 - 3, y - h - 30, tw + 6, 11);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, y - h - 19);
  }
}

export function drawBall(m) {
  const b = m.ball;
  const y = depthToY(b.d) - b.z;
  // Shot trail: fading white-orange streak.
  if (b.trail.length > 1) {
    for (let i = 1; i < b.trail.length; i++) {
      const a = i / b.trail.length;
      ctx.strokeStyle = `rgba(255,${Math.floor(140 + 90 * a)},60,${a * 0.9})`;
      ctx.lineWidth = 1.5 + a * 3.5;
      ctx.beginPath(); ctx.moveTo(b.trail[i - 1].x, b.trail[i - 1].y);
      ctx.lineTo(b.trail[i].x, b.trail[i].y); ctx.stroke();
    }
  }
  // Shadow on the dirt (stays on the ground even when the ball flies).
  ctx.fillStyle = 'rgba(60,25,5,0.35)';
  ctx.beginPath(); ctx.ellipse(b.x, depthToY(b.d) + 2, 6 - Math.min(3, b.z / 30), 2.2, 0, 0, 6.2832); ctx.fill();
  // The ball: white with dark patches.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, y, 5.2, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#22222e';
  ctx.beginPath(); ctx.arc(b.x - 1.5, y - 1, 1.8, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 2, y + 1.8, 1.4, 0, 6.2832); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(b.x, y, 5.2, 0, 6.2832); ctx.stroke();
}

/* ---- broadcast layer: visible in EVERY screenshot (brief #4) ----
   Redesigned 8 Des 2026: one 42px top bar (competition | score bug |
   match stats), a neutral-centre momentum bar, a panelled minimap,
   a stamina pill, a pill power meter, and a single-line ticker.
   Same data as before — only the presentation changed. */
export function drawHUD(m, t) {
  // Top bar with a gold hairline under it.
  ctx.fillStyle = 'rgba(21,10,44,0.92)';
  ctx.fillRect(0, 0, W, 42);
  ctx.fillStyle = 'rgba(255,210,26,0.45)';
  ctx.fillRect(0, 42, W, 1);

  // Left: competition + round.
  text('SENJA CUP', 12, 14, 'bold 13px Arial', UI.gold);
  track(2); text(m.ladder.label, 12, 30, '9px Arial', UI.muted); track(0);

  // Centre: score bug — team chips + score on tier 1, clock + half on tier 2.
  const bugW = 252, bx = (W - bugW) / 2;
  panel(bx, 5, bugW, 32, 7, UI.panelSolid, 'rgba(255,210,26,0.35)');
  panel(bx + 4, 9, 52, 14, 3, m.homeClub.color);
  text(m.homeClub.short, bx + 30, 16.5, 'bold 10px Arial', '#ffffff', 'center');
  panel(bx + bugW - 56, 9, 52, 14, 3, m.awayClub.color);
  text(m.awayClub.short, bx + bugW - 30, 16.5, 'bold 10px Arial', '#ffffff', 'center');
  text(m.score[0] + ' – ' + m.score[1], W / 2, 16.5, 'bold 17px Arial', UI.cream, 'center');
  ctx.fillStyle = UI.faint; ctx.fillRect(bx + 8, 26, bugW - 16, 1);
  text(fmtClock(m) + '  ·  ' + halfLabel(m), W / 2, 32, 'bold 10px Arial', UI.gold, 'center');

  // Right: match stats, two tidy lines (xG gold label, rest muted).
  const possTotal = m.stats.poss[0] + m.stats.poss[1];
  const p0 = possTotal > 1 ? Math.round(m.stats.poss[0] / possTotal * 100) : 50;
  const xgVal = m.stats.xg[0].toFixed(2) + ' – ' + m.stats.xg[1].toFixed(2);
  ctx.font = 'bold 11px Arial';
  const xgW = ctx.measureText(xgVal).width;
  text('xG', W - 12 - xgW - 5, 14, 'bold 11px Arial', UI.gold, 'right');
  text(xgVal, W - 12, 14, 'bold 11px Arial', UI.cream, 'right');
  text('POS ' + p0 + '% – ' + (100 - p0) + '%   ·   SHOTS ' + m.stats.shots[0] + ' – ' + m.stats.shots[1],
       W - 12, 30, '10px Arial', UI.muted, 'right');

  // Momentum: neutral-centre bar — fill grows from the middle toward
  // the side in front, in that side's team colour; white marker.
  const mw = 280, mx = (W - mw) / 2, my = 52;
  panel(mx - 2, my - 2, mw + 4, 9, 4.5, 'rgba(21,10,44,0.75)');
  const mid = mx + mw / 2;
  const mk = mx + (m.momentum / 100) * mw;
  if (m.momentum > 50) {
    ctx.fillStyle = m.homeClub.color;
    rr(mid, my, mk - mid, 5, 2.5); ctx.fill();
  } else if (m.momentum < 50) {
    ctx.fillStyle = m.awayClub.color;
    rr(mk, my, mid - mk, 5, 2.5); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mk - 1, my - 2, 2, 9);
  ctx.beginPath(); ctx.moveTo(mk, my - 2); ctx.lineTo(mk - 4, my - 8); ctx.lineTo(mk + 4, my - 8); ctx.closePath(); ctx.fill();
  text(m.awayClub.short, mx - 6, my + 2.5, 'bold 8px Arial', UI.muted, 'right');
  text(m.homeClub.short, mx + mw + 6, my + 2.5, 'bold 8px Arial', UI.muted, 'left');
  track(2); text('MOMENTUM', W / 2, my + 14, '7.5px Arial', UI.muted, 'center'); track(0);

  // Minimap (top-right, panelled).
  drawMinimap(m);

  // Stamina pill for the controlled player (bottom-left, above ticker).
  const c = m.controlled;
  if (c && m.phase === 'play') {
    const sx = 10, sy = H - 62, sw = 152, sh = 28;
    panel(sx, sy, sw, sh, 8, 'rgba(21,10,44,0.85)', UI.line);
    text(c.name.toUpperCase() + ' #' + c.num, sx + 12, sy + 10, 'bold 9px Arial', UI.cream);
    track(1.5); text('STAMINA', sx + sw - 12, sy + 10, '7.5px Arial', UI.muted, 'right'); track(0);
    const bx2 = sx + 12, bw = sw - 24, by = sy + 19;
    rr(bx2, by, bw, 5, 2.5); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
    const frac = clamp(c.stamina / 100, 0, 1);
    if (frac > 0) {
      rr(bx2, by, bw * frac, 5, 2.5);
      ctx.fillStyle = c.stamina > 30 ? '#7dff6a' : '#ff5a3c'; ctx.fill();
    }
  }

  // Shot power meter while charging (near the shooter). Shown whenever a
  // shot is being charged — in live play that implies the carrier has
  // the ball; staged attack shots keep the meter visible too.
  if (m.charging && c) {
    // Positioned at the shooter's on-screen spot (through the camera),
    // but drawn unscaled like the rest of the HUD.
    const sp = cameraToScreen(m, c.x, depthToY(c.d));
    const px = clamp(sp.x - 75, 8, W - 158), py = sp.y + 10;
    panel(px - 4, py - 6, 150, 30, 8, 'rgba(21,10,44,0.92)', UI.line);
    text('TEMBAKAN', px + 2, py + 2, 'bold 9px Arial', UI.cream);
    const bendTxt = m.bend < -0.15 ? '◀ LENGKUNG' : m.bend > 0.15 ? 'LENGKUNG ▶' : '';
    if (bendTxt) text(bendTxt, px + 146, py + 2, 'bold 9px Arial', UI.gold, 'right');
    rr(px + 2, py + 10, 138, 7, 3.5); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
    const pw = 138 * clamp(m.charge, 0, 1);
    if (pw > 0) {
      rr(px + 2, py + 10, pw, 7, 3.5);
      ctx.fillStyle = m.charge < 0.5 ? '#7dff6a' : m.charge < 0.8 ? '#ffd21a' : '#ff5a3c';
      ctx.fill();
    }
    rr(px + 2, py + 10, 138, 7, 3.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  }

  // Commentary ticker (bottom strip, always on) — single line, no clipping.
  ctx.fillStyle = 'rgba(21,10,44,0.95)';
  ctx.fillRect(0, H - 26, W, 26);
  ctx.fillStyle = 'rgba(255,210,26,0.5)';
  ctx.fillRect(0, H - 26, W, 1);
  panel(10, H - 21, 88, 16, 8, UI.gold);
  text('KOMENTATOR', 54, H - 12.5, 'bold 9px Arial', UI.ink, 'center');
  const last = m.ticker[m.ticker.length - 1];
  text(last ? last.text : 'Selamat datang di SENJA CUP — sepak bola kampung di bawah senja.',
       108, H - 12.5, '12px Arial', UI.cream);
}

export function drawMinimap(m) {
  const mx = W - 128, my = 50, mw = 118, mh = 30;
  panel(mx - 4, my - 4, mw + 8, mh + 20, 6, 'rgba(21,10,44,0.85)', UI.line);
  track(2); text('PETA', mx, my + 3, '8px Arial', UI.gold); track(0);
  const py0 = my + 8;
  ctx.fillStyle = '#2f6b2a';
  ctx.fillRect(mx, py0, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, py0 + 0.5, mw - 1, mh - 1);
  ctx.beginPath(); ctx.moveTo(mx + mw / 2, py0); ctx.lineTo(mx + mw / 2, py0 + mh); ctx.stroke();
  const px = (x) => mx + ((x - PITCH.x0) / (PITCH.x1 - PITCH.x0)) * mw;
  const py = (d) => py0 + d * mh;
  for (const p of m.players) {
    ctx.fillStyle = p.side === 'home' ? m.homeClub.color : m.awayClub.color;
    ctx.beginPath(); ctx.arc(px(p.x), py(p.d), p === m.controlled ? 3.2 : 2.3, 0, 6.2832); ctx.fill();
    if (p === m.controlled) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px(p.x), py(p.d), 4.4, 0, 6.2832); ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px(m.ball.x), py(m.ball.d), 3, 0, 6.2832); ctx.fill();
  ctx.strokeStyle = 'rgba(21,10,44,0.9)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px(m.ball.x), py(m.ball.d), 3, 0, 6.2832); ctx.stroke();
}

/* ---- banners & overlays ---- */
export function drawGoalBanner(m) {
  const g = m.goalBanner; if (!g) return;
  const pop = g.t < 0.25 ? g.t / 0.25 : 1;
  const accent = g.side === 'home' ? m.homeClub.color : m.awayClub.color;
  ctx.save();
  ctx.translate(W / 2, 190); ctx.scale(pop, pop);
  panel(-215, -48, 430, 96, 12, 'rgba(21,10,44,0.94)', 'rgba(255,210,26,0.55)');
  // Scorer's team colour as a left accent stripe + gold top hairline,
  // clipped to the card's rounded corners.
  ctx.save();
  rr(-215, -48, 430, 96, 12); ctx.clip();
  ctx.fillStyle = accent; ctx.fillRect(-215, -48, 7, 96);
  ctx.fillStyle = 'rgba(255,210,26,0.9)'; ctx.fillRect(-208, -48, 430, 2);
  ctx.restore();
  // GOOOL! with a soft drop shadow.
  ctx.font = 'bold 36px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText('GOOOL!', 2, -8);
  ctx.fillStyle = UI.gold; ctx.fillText('GOOOL!', 0, -10);
  text(g.scorer.toUpperCase() + '  ·  ' + g.min + '  ·  ' +
       m.homeClub.short + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.short,
       0, 15, 'bold 14px Arial', UI.cream, 'center');
  ctx.font = 'italic 11px Arial'; ctx.fillStyle = UI.amber;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Lapangan Senja bergemuruh!', 0, 36);
  ctx.restore();
}

export function drawTitle(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px Arial';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText('SENJA CUP', W / 2 + 2, 122);
  ctx.fillStyle = UI.gold; ctx.fillText('SENJA CUP', W / 2, 120);
  track(3); text('7v7 SEPAK BOLA KAMPUNG · GOLDEN HOUR', W / 2, 152, 'bold 14px Arial', UI.amber, 'center'); track(0);
  ctx.fillStyle = UI.line; ctx.fillRect(W / 2 - 90, 170, 180, 1);
  text(m.homeClub.full + '  vs  ' + m.awayClub.full, W / 2, 192, 'bold 14px Arial', UI.cream, 'center');
  text(m.ladder.label + '  ·  Menang untuk melaju ke ' +
       (m.ladderIdx === 0 ? 'SEMI FINAL' : m.ladderIdx === 1 ? 'FINAL' : 'JUARA'), W / 2, 214, '12px Arial', UI.muted, 'center');
  // Pill prompt — one consistent pill style for all prompts.
  panel(W / 2 - 140, 240, 280, 34, 17, 'rgba(255,210,26,0.12)', UI.gold);
  text('TEKAN ENTER UNTUK KICK-OFF', W / 2, 257.5, 'bold 12px Arial', UI.gold, 'center');
  text('WASD gerak · Shift sprint · X oper · C terobosan · tahan Spasi tembak', W / 2, 296, '11px Arial', UI.muted, 'center');
  text('Kamu: RIAN #9 — striker Senja FC', W / 2, 316, '11px Arial', UI.cream, 'center');
}

export function drawHalftime(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(214, 128, 340, 156, 12, 'rgba(21,10,44,0.95)', UI.line);
  ctx.save(); rr(214, 128, 340, 156, 12); ctx.clip();
  ctx.fillStyle = UI.gold; ctx.fillRect(214, 128, 340, 3); ctx.restore();
  text('TURUN MINUM', W / 2, 162, 'bold 26px Arial', UI.gold, 'center');
  text(m.homeClub.short + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.short,
       W / 2, 196, 'bold 20px Arial', UI.cream, 'center');
  text('xG ' + m.stats.xg[0].toFixed(2) + ' – ' + m.stats.xg[1].toFixed(2) +
       '   ·   Tembakan ' + m.stats.shots[0] + ' – ' + m.stats.shots[1], W / 2, 222, '12px Arial', UI.muted, 'center');
  text('Babak kedua segera dimulai…', W / 2, 250, '12px Arial', UI.cream, 'center');
}

export function drawFulltime(m) {
  // Lighter dim than before (0.55) so the golden-hour setting still
  // shows through around the card.
  ctx.fillStyle = 'rgba(20,8,44,0.55)';
  ctx.fillRect(0, 0, W, H);
  const possTotal = m.stats.poss[0] + m.stats.poss[1];
  const p0 = possTotal > 1 ? Math.round(m.stats.poss[0] / possTotal * 100) : 50;
  const won = m.score[0] > m.score[1];
  const draw = m.score[0] === m.score[1];
  const resultColor = won ? '#7dff6a' : draw ? UI.gold : '#ff5a3c';
  const accent = won ? m.homeClub.color : draw ? UI.gold : m.awayClub.color;
  // Card with a winner-colour accent strip on top.
  const cx0 = 154, cy0 = 40, cw = 460, ch = 400;
  panel(cx0, cy0, cw, ch, 14, 'rgba(21,10,44,0.96)', UI.line);
  ctx.save(); rr(cx0, cy0, cw, ch, 14); ctx.clip();
  ctx.fillStyle = accent; ctx.fillRect(cx0, cy0, cw, 4); ctx.restore();

  text(won ? 'MENANG!' : draw ? 'SERI — ADU PENALTI?' : 'KALAH', W / 2, 76, 'bold 26px Arial', resultColor, 'center');
  text(m.homeClub.full + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.full,
       W / 2, 106, 'bold 20px Arial', UI.cream, 'center');
  text(m.ladder.label + ' · ' + fmtClock(m) + ' · Wasit meniup peluit panjang', W / 2, 126, '11px Arial', UI.muted, 'center');
  ctx.fillStyle = UI.faint; ctx.fillRect(cx0 + 24, 138, cw - 48, 1);

  // Stats table: label right-aligned, home value, away value, with a
  // vertical divider; the better number in each row takes its team colour.
  const labX = 350, homeX = 384, awayX = 448, divX = 416;
  track(2); text('STATISTIK PERTANDINGAN', W / 2, 154, 'bold 11px Arial', UI.gold, 'center'); track(0);
  text(m.homeClub.short, homeX, 171, 'bold 10px Arial', m.homeClub.color, 'center');
  text(m.awayClub.short, awayX, 171, 'bold 10px Arial', m.awayClub.color, 'center');
  const rows = [
    ['xG', m.stats.xg[0].toFixed(2), m.stats.xg[1].toFixed(2), m.stats.xg[0], m.stats.xg[1]],
    ['Tembakan', String(m.stats.shots[0]), String(m.stats.shots[1]), m.stats.shots[0], m.stats.shots[1]],
    ['Tembakan tepat sasaran', String(m.stats.onTarget[0]), String(m.stats.onTarget[1]), m.stats.onTarget[0], m.stats.onTarget[1]],
    ['Penyelamatan kiper', String(m.stats.saves[0]), String(m.stats.saves[1]), m.stats.saves[0], m.stats.saves[1]],
    ['Kena tiang', String(m.stats.posts[0]), String(m.stats.posts[1]), m.stats.posts[0], m.stats.posts[1]],
    ['Penguasaan bola', p0 + '%', (100 - p0) + '%', p0, 100 - p0],
  ];
  let y = 188;
  for (const [label, a, b, na, nb] of rows) {
    text(label, labX, y, '12px Arial', UI.muted, 'right');
    text(a, homeX, y, 'bold 12px Arial', na >= nb ? m.homeClub.color : UI.muted, 'center');
    text(b, awayX, y, 'bold 12px Arial', nb >= na ? m.awayClub.color : UI.muted, 'center');
    ctx.fillStyle = UI.faint; ctx.fillRect(cx0 + 24, y + 8, cw - 48, 1);
    y += 15;
  }
  ctx.fillStyle = UI.faint; ctx.fillRect(divX, 166, 1, y - 166 - 8);

  // Scorers: team-colour dot + name + minute, centred as a group.
  track(2); text('PENCETAK GOL', W / 2, 284, 'bold 11px Arial', UI.gold, 'center'); track(0);
  y = 300;
  if (m.stats.scorers.length) {
    for (const s of m.stats.scorers) {
      const col = s.side === 'home' ? m.homeClub.color : m.awayClub.color;
      const line = s.name + '  ' + s.min;
      ctx.font = '12px Arial';
      const tw = ctx.measureText(line).width;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(W / 2 - tw / 2 - 10, y, 3.5, 0, 6.2832); ctx.fill();
      text(line, W / 2, y, '12px Arial', UI.cream, 'center');
      y += 15;
    }
  } else { text('— tidak ada gol —', W / 2, y, '12px Arial', UI.muted, 'center'); y += 15; }

  // Cup ladder: round | opponent | result, aligned columns.
  track(2); text('TANGGA SENJA CUP', W / 2, 348, 'bold 11px Arial', UI.gold, 'center'); track(0);
  y = 364;
  for (let i = 0; i < LADDER.length; i++) {
    const L = LADDER[i];
    const res = m.results.find(r => r.round === L.round);
    const opp = i === 0 ? 'KAMPUNG UTD' : i === 1 ? 'BAMBU RUNCING FC' : 'MERAPI ROVERS';
    text(L.label, cx0 + 24, y, 'bold 11px Arial', i === m.ladderIdx ? UI.gold : UI.cream);
    text('— ' + opp, 330, y, '11px Arial', UI.muted);
    let mark = '', col = UI.muted;
    if (res) {
      mark = (res.won ? '✓  ' : '✗  ') + res.score[0] + '–' + res.score[1];
      col = res.won ? '#7dff6a' : '#ff5a3c';
    } else if (i === m.ladderIdx) { mark = '▶  SEDANG BERMAIN'; col = UI.gold; }
    if (mark) text(mark, cx0 + cw - 24, y, 'bold 11px Arial', col, 'right');
    y += 15;
  }
  // Footer prompt as a pill (same pill language as the title screen).
  const fTxt = won && m.ladderIdx < 2 ? 'TEKAN ENTER — LANJUT KE ' + LADDER[m.ladderIdx + 1].label
             : won ? 'TEKAN ENTER — ANGKAT TROFI!' : 'TEKAN R — ULANGI PERTANDINGAN';
  panel(W / 2 - 150, 408, 300, 22, 11, 'rgba(255,210,26,0.12)', UI.gold);
  text(fTxt, W / 2, 419.5, 'bold 11px Arial', UI.gold, 'center');
}

export function drawChampions(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 38px Arial';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText('★  JUARA SENJA CUP!  ★', W / 2 + 2, 202);
  ctx.fillStyle = UI.gold; ctx.fillText('★  JUARA SENJA CUP!  ★', W / 2, 200);
  text('SENJA FC mengangkat trofi di bawah lampu senja.', W / 2, 238, '15px Arial', UI.cream, 'center');
  text('QF ' + m.results[0].score.join('–') + '  ·  SF ' + (m.results[1] || { score: ['?','?'] }).score.join('–') +
       '  ·  Final ' + (m.results[2] || { score: ['?','?'] }).score.join('–'), W / 2, 264, '12px Arial', UI.muted, 'center');
  panel(W / 2 - 130, 286, 260, 30, 15, 'rgba(255,210,26,0.12)', UI.gold);
  text('TEKAN R UNTUK BERMAIN LAGI', W / 2, 301.5, 'bold 11px Arial', UI.gold, 'center');
}

/* ---- ball-following camera (Engine 16 revision, renderer only) ----
   1.6x zoom centred on the ball's ground position. The screen anchor is
   the centre of the pitch band (W/2, 366), so the golden-hour setting
   above the pitch is never covered by zoomed dirt. The visible window is
   clamped horizontally to the pitch (with its dirt margin); vertically
   the ball is clamped into the band that keeps the pitch top edge below
   the houses/crowd and near-touchline players above the ticker. The HUD
   is drawn after the transform is restored, i.e. unscaled; only the shot
   power meter (which tracks the shooter) is re-positioned through the
   camera via cameraToScreen(). */
export const CAM = { scale: 1.6, ax: W / 2, ay: 366 };
export function cameraFor(m) {
  const halfW = (W / 2) / CAM.scale;               // 240 world px
  const cx = clamp(m.ball.x, PITCH.x0 - 14 + halfW, PITCH.x1 + 14 - halfW);
  const cy = clamp(depthToY(m.ball.d), 315, 331);
  return { cx, cy };
}
export function applyCamera(m) {
  const c = cameraFor(m);
  ctx.translate(CAM.ax, CAM.ay);
  ctx.scale(CAM.scale, CAM.scale);
  ctx.translate(-c.cx, -c.cy);
}
// World -> screen through the camera, for HUD pieces that track the world
// (the shot power meter) while staying unscaled.
export function cameraToScreen(m, x, y) {
  const c = cameraFor(m);
  return { x: CAM.ax + CAM.scale * (x - c.cx), y: CAM.ay + CAM.scale * (y - c.cy) };
}
// Screen -> world, the inverse of cameraToScreen: input clicks arrive in
// screen pixels, but shoot/pass targets live in world coordinates, so
// clicks must be un-zoomed before they are compared with a player.
export function cameraToWorld(m, sx, sy) {
  const c = cameraFor(m);
  return { x: c.cx + (sx - CAM.ax) / CAM.scale, y: c.cy + (sy - CAM.ay) / CAM.scale };
}

export function render(m, t) {
  ctx.clearRect(0, 0, W, H);
  drawSetting(m, t);
  // World under the camera: pitch, goals, players, ball, shot trail, shadows.
  ctx.save();
  applyCamera(m);
  drawPitch(m);
  // Players, far-to-near so nearer figures overlap correctly.
  const sorted = m.players.slice().sort((a, b) => a.d - b.d);
  for (const p of sorted) drawPlayer(m, p, t);
  drawBall(m);
  ctx.restore();
  // HUD + overlays, unscaled.
  drawHUD(m, t);
  if (m.phase === 'goal') drawGoalBanner(m);
  if (m.phase === 'title') drawTitle(m);
  if (m.phase === 'halftime') drawHalftime(m);
  if (m.phase === 'fulltime') drawFulltime(m);
  if (m.phase === 'champions') drawChampions(m);
}
