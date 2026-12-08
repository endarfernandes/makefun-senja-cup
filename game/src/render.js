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

/* ---- broadcast layer: visible in EVERY screenshot (brief #4) ---- */
export function drawHUD(m, t) {
  // Top bar.
  ctx.fillStyle = 'rgba(18,8,40,0.88)';
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#ffd21a';
  ctx.font = 'bold 11px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('SENJA CUP · ' + m.ladder.label, 10, 12);
  ctx.fillStyle = '#ffb347';
  ctx.font = '10px Arial';
  ctx.fillText('QF → SF → FINAL', 10, 25);
  // xG, left of centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px Arial';
  ctx.fillText('xG ' + m.stats.xg[0].toFixed(2) + ' – ' + m.stats.xg[1].toFixed(2), 236, 17);
  // Score bug, centre.
  const bugW = 208, bx = (W - bugW) / 2;
  ctx.fillStyle = '#140a2e';
  ctx.beginPath(); ctx.roundRect(bx, 4, bugW, 26, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,26,0.7)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = m.homeClub.color;
  ctx.fillRect(bx + 4, 8, 12, 18);
  ctx.fillStyle = m.awayClub.color;
  ctx.fillRect(bx + bugW - 16, 8, 12, 18);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Arial';
  ctx.fillText(m.homeClub.short + '  ' + m.score[0] + ' – ' + m.score[1] + '  ' + m.awayClub.short,
               W / 2, 13);
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 10px Arial';
  ctx.fillText(fmtClock(m) + '  ' + halfLabel(m), W / 2, 25);
  // Possession, right.
  const possTotal = m.stats.poss[0] + m.stats.poss[1];
  const p0 = possTotal > 1 ? Math.round(m.stats.poss[0] / possTotal * 100) : 50;
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'right';
  ctx.fillText('POS ' + p0 + '% – ' + (100 - p0) + '%', W - 10, 12);
  ctx.fillStyle = '#cbb8e8'; ctx.font = '10px Arial';
  ctx.fillText('SHOTS ' + m.stats.shots[0] + ' – ' + m.stats.shots[1], W - 10, 25);

  // Momentum bar (thin, under the top bar).
  const my = 36, mw = 300, mx = (W - mw) / 2;
  ctx.fillStyle = 'rgba(18,8,40,0.7)';
  ctx.fillRect(mx - 2, my - 2, mw + 4, 10);
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, m.awayClub.color); grad.addColorStop(0.5, '#888');
  grad.addColorStop(1, m.homeClub.color);
  ctx.fillStyle = grad; ctx.fillRect(mx, my, mw, 6);
  const marker = mx + (m.momentum / 100) * mw;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(marker, my - 2); ctx.lineTo(marker - 4, my - 8);
  ctx.lineTo(marker + 4, my - 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 8px Arial'; ctx.textAlign = 'center';
  ctx.fillText('MOMENTUM', mx + mw / 2, my + 15);

  // Minimap (top-right, under the score bug).
  drawMinimap(m);

  // Stamina bar for the controlled player (bottom-left, above ticker).
  const c = m.controlled;
  if (c && m.phase === 'play') {
    const sx = 10, sy = H - 52;
    ctx.fillStyle = 'rgba(18,8,40,0.8)';
    ctx.fillRect(sx - 2, sy - 2, 138, 20);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Arial'; ctx.textAlign = 'left';
    ctx.fillText(c.name.toUpperCase() + ' #' + c.num + '  STAMINA', sx + 3, sy + 6);
    ctx.fillStyle = '#333';
    ctx.fillRect(sx + 3, sy + 10, 128, 5);
    ctx.fillStyle = c.stamina > 30 ? '#7dff6a' : '#ff5a3c';
    ctx.fillRect(sx + 3, sy + 10, 128 * (c.stamina / 100), 5);
  }

  // Shot power meter while charging (near the shooter). Shown whenever a
  // shot is being charged — in live play that implies the carrier has
  // the ball; staged attack shots keep the meter visible too.
  if (m.charging && c) {
    // Positioned at the shooter's on-screen spot (through the camera),
    // but drawn unscaled like the rest of the HUD.
    const sp = cameraToScreen(m, c.x, depthToY(c.d));
    const px = clamp(sp.x - 75, 8, W - 158), py = sp.y + 10;
    ctx.fillStyle = 'rgba(18,8,40,0.85)';
    ctx.fillRect(px - 4, py - 6, 150, 26);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Arial'; ctx.textAlign = 'left';
    ctx.fillText('TEMBAKAN' + (m.bend < -0.15 ? '  ◀ LENGKUNG' : m.bend > 0.15 ? '  LENGKUNG ▶' : ''),
                 px + 2, py + 2);
    const pw = 138 * clamp(m.charge, 0, 1);
    ctx.fillStyle = m.charge < 0.5 ? '#7dff6a' : m.charge < 0.8 ? '#ffd21a' : '#ff5a3c';
    ctx.fillRect(px + 2, py + 8, pw, 7);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 2, py + 8, 138, 7);
  }

  // Commentary ticker (bottom strip, always on).
  ctx.fillStyle = 'rgba(18,8,40,0.92)';
  ctx.fillRect(0, H - 28, W, 28);
  ctx.fillStyle = '#ffd21a';
  ctx.fillRect(0, H - 28, 4, 28);
  const last = m.ticker[m.ticker.length - 1];
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'left';
  ctx.fillText('KOMENTATOR', 12, H - 18);
  ctx.fillStyle = '#ffffff'; ctx.font = '12px Arial';
  ctx.fillText(last ? last.text : 'Selamat datang di SENJA CUP — sepak bola kampung di bawah senja.',
               96, H - 18);
  if (m.ticker.length > 1) {
    ctx.fillStyle = '#cbb8e8'; ctx.font = '10px Arial';
    ctx.fillText(m.ticker[m.ticker.length - 2].text, 96, H - 6);
  }
}

export function drawMinimap(m) {
  const mx = W - 128, my = 44, mw = 118, mh = 40;
  ctx.fillStyle = 'rgba(18,8,40,0.8)';
  ctx.fillRect(mx - 3, my - 3, mw + 6, mh + 6);
  ctx.fillStyle = '#3f7a34';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);
  ctx.beginPath(); ctx.moveTo(mx + mw / 2, my); ctx.lineTo(mx + mw / 2, my + mh); ctx.stroke();
  const px = (x) => mx + ((x - PITCH.x0) / (PITCH.x1 - PITCH.x0)) * mw;
  const py = (d) => my + d * mh;
  for (const p of m.players) {
    ctx.fillStyle = p.side === 'home' ? m.homeClub.color : m.awayClub.color;
    ctx.beginPath(); ctx.arc(px(p.x), py(p.d), p === m.controlled ? 3.4 : 2.4, 0, 6.2832); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(px(m.ball.x), py(m.ball.d), 3, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#cbb8e8'; ctx.font = '8px Arial'; ctx.textAlign = 'left';
  ctx.fillText('PETA', mx, my - 6);
}

/* ---- banners & overlays ---- */
export function drawGoalBanner(m) {
  const g = m.goalBanner; if (!g) return;
  const pop = g.t < 0.25 ? g.t / 0.25 : 1;
  ctx.save();
  ctx.translate(W / 2, 190); ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(18,8,40,0.85)';
  ctx.beginPath(); ctx.roundRect(-190, -44, 380, 88, 10); ctx.fill();
  ctx.strokeStyle = '#ffd21a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 34px Arial'; ctx.textAlign = 'center';
  ctx.fillText('GOOOL!', 0, -6);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Arial';
  ctx.fillText(g.scorer + '  ·  ' + g.min + '  ·  ' +
               m.homeClub.short + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.short,
               0, 18);
  ctx.fillStyle = '#ffb347'; ctx.font = '11px Arial';
  ctx.fillText('Lapangan Senja bergemuruh!', 0, 36);
  ctx.restore();
}

export function drawTitle(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 46px Arial';
  ctx.fillText('SENJA CUP', W / 2, 150);
  ctx.fillStyle = '#ffb347'; ctx.font = 'bold 16px Arial';
  ctx.fillText('7v7 SEPAK BOLA KAMPUNG · GOLDEN HOUR', W / 2, 178);
  ctx.fillStyle = '#fff'; ctx.font = '13px Arial';
  ctx.fillText(m.homeClub.full + '  vs  ' + m.awayClub.full, W / 2, 208);
  ctx.fillStyle = '#cbb8e8'; ctx.font = '12px Arial';
  ctx.fillText(m.ladder.label + '  ·  Menang untuk melaju ke ' +
               (m.ladderIdx === 0 ? 'SEMI FINAL' : m.ladderIdx === 1 ? 'FINAL' : 'JUARA'), W / 2, 230);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Arial';
  ctx.fillText('Tekan ENTER atau klik untuk kick-off', W / 2, 268);
  ctx.fillStyle = '#cbb8e8'; ctx.font = '11px Arial';
  ctx.fillText('WASD gerak · Shift sprint · X oper · C terobosan · tahan Spasi tembak', W / 2, 292);
  ctx.fillText('Kamu: RIAN #9 — striker Senja FC', W / 2, 310);
}

export function drawHalftime(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 30px Arial';
  ctx.fillText('TURUN MINUM', W / 2, 170);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Arial';
  ctx.fillText(m.homeClub.short + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.short,
               W / 2, 206);
  ctx.fillStyle = '#cbb8e8'; ctx.font = '12px Arial';
  ctx.fillText('xG ' + m.stats.xg[0].toFixed(2) + ' – ' + m.stats.xg[1].toFixed(2) +
               '   ·   Tembakan ' + m.stats.shots[0] + ' – ' + m.stats.shots[1], W / 2, 232);
  ctx.fillText('Babak kedua segera dimulai…', W / 2, 258);
}

export function drawFulltime(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.82)';
  ctx.fillRect(0, 0, W, H);
  const possTotal = m.stats.poss[0] + m.stats.poss[1];
  const p0 = possTotal > 1 ? Math.round(m.stats.poss[0] / possTotal * 100) : 50;
  const won = m.score[0] > m.score[1];
  const draw = m.score[0] === m.score[1];
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dff6a' : draw ? '#ffd21a' : '#ff5a3c';
  ctx.font = 'bold 28px Arial';
  ctx.fillText(won ? 'MENANG!' : draw ? 'SERI — ADU PENALTI?' : 'KALAH', W / 2, 92);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial';
  ctx.fillText(m.homeClub.full + ' ' + m.score[0] + ' – ' + m.score[1] + ' ' + m.awayClub.full,
               W / 2, 124);
  ctx.fillStyle = '#ffb347'; ctx.font = '12px Arial';
  ctx.fillText(m.ladder.label + ' · ' + fmtClock(m) + ' · Wasit meniup peluit panjang', W / 2, 146);
  // Stats table.
  const rows = [
    ['xG', m.stats.xg[0].toFixed(2), m.stats.xg[1].toFixed(2)],
    ['Tembakan', String(m.stats.shots[0]), String(m.stats.shots[1])],
    ['Tembakan tepat sasaran', String(m.stats.onTarget[0]), String(m.stats.onTarget[1])],
    ['Penyelamatan kiper', String(m.stats.saves[0]), String(m.stats.saves[1])],
    ['Kena tiang', String(m.stats.posts[0]), String(m.stats.posts[1])],
    ['Penguasaan bola', p0 + '%', (100 - p0) + '%'],
  ];
  ctx.font = '12px Arial';
  let y = 176;
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 12px Arial';
  ctx.fillText('STATISTIK PERTANDINGAN', W / 2, y); y += 18;
  for (const [label, a, b] of rows) {
    ctx.fillStyle = '#cbb8e8'; ctx.font = '12px Arial';
    ctx.fillText(label, W / 2, y);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Arial';
    ctx.textAlign = 'right'; ctx.fillText(a, W / 2 - 92, y);
    ctx.textAlign = 'left'; ctx.fillText(b, W / 2 + 92, y);
    ctx.textAlign = 'center'; y += 17;
  }
  // Scorers.
  y += 4;
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 12px Arial';
  ctx.fillText('PENCETAK GOL', W / 2, y); y += 16;
  ctx.fillStyle = '#fff'; ctx.font = '12px Arial';
  if (m.stats.scorers.length) {
    for (const s of m.stats.scorers)
      ctx.fillText(s.name + '  ' + s.min + '  (' + (s.side === 'home' ? 'SENJA' : m.awayClub.short) + ')', W / 2, y), y += 15;
  } else ctx.fillText('— tidak ada gol —', W / 2, y), y += 15;
  // Cup ladder position.
  y += 8;
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 12px Arial';
  ctx.fillText('TANGGA SENJA CUP', W / 2, y); y += 16;
  ctx.font = '12px Arial';
  const ladderRows = LADDER.map((L, i) => {
    const res = m.results.find(r => r.round === L.round);
    const mark = res ? (res.won ? ' ✓  ' + res.score[0] + '–' + res.score[1]
                                 : ' ✗  ' + res.score[0] + '–' + res.score[1])
                     : (i === m.ladderIdx ? ' ◀ SEDANG BERMAIN' : '');
    return L.label + ' — ' + (i === 0 ? 'KAMPUNG UTD' : i === 1 ? 'BAMBU RUNCING FC' : 'MERAPI ROVERS') + mark;
  });
  for (const row of ladderRows) {
    ctx.fillStyle = row.includes('◀') ? '#ffd21a' : '#fff';
    ctx.fillText(row, W / 2, y); y += 16;
  }
  ctx.fillStyle = '#cbb8e8'; ctx.font = '11px Arial';
  ctx.fillText(won && m.ladderIdx < 2 ? 'Tekan ENTER — lanjut ke ' + LADDER[m.ladderIdx + 1].label
              : won ? 'Tekan ENTER — angkat trofi!' : 'Tekan R — ulangi pertandingan', W / 2, y + 10);
}

export function drawChampions(m) {
  ctx.fillStyle = 'rgba(20,8,44,0.85)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd21a'; ctx.font = 'bold 40px Arial';
  ctx.fillText('🏆  JUARA SENJA CUP!', W / 2, 200);
  ctx.fillStyle = '#fff'; ctx.font = '15px Arial';
  ctx.fillText('SENJA FC mengangkat trofi di bawah lampu senja.', W / 2, 236);
  ctx.fillStyle = '#cbb8e8'; ctx.font = '12px Arial';
  ctx.fillText('QF ' + m.results[0].score.join('–') + '  ·  SF ' + (m.results[1] || { score: ['?','?'] }).score.join('–') +
               '  ·  Final ' + (m.results[2] || { score: ['?','?'] }).score.join('–'), W / 2, 262);
  ctx.fillText('Tekan R untuk bermain lagi', W / 2, 292);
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
