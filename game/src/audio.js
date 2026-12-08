/* SENJA CUP — audio.js
   Procedural WebAudio: whistle, kick thump, looping crowd bed.
   Optional and lazy: nothing here runs until the first key/click
   unlocks the AudioContext, and a failure leaves the game silent
   instead of blocking it. M toggles it (see input.js). */
'use strict';

export const AudioSys = {
  // One shared instance for the whole game; main.js reads events and
  // calls cheer()/whistle()/kick() from them, input.js calls unlock().
  ctx: null, enabled: true, crowdGain: null, master: null,
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      // Looping crowd: filtered noise, quiet bed, swells on goals.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 0.6;
      this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0.035;
      src.connect(bp); bp.connect(this.crowdGain); this.crowdGain.connect(this.master);
      src.start();
    } catch (err) { /* audio unavailable — game stays silent, never blocks */ }
  },
  whistle(long) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    for (const [at, dur] of [[0, long ? 0.9 : 0.35], [long ? 1.0 : 0.45, long ? 0.9 : 0.3]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'square'; o.frequency.value = 2350;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
    }
  },
  kick() {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t0);
    o.frequency.exponentialRampToValueAtTime(55, t0 + 0.09);
    g.gain.setValueAtTime(0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.12);
  },
  cheer(big) {
    if (!this.ctx || !this.enabled || !this.crowdGain) return;
    const t0 = this.ctx.currentTime, g = this.crowdGain.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(g.value, t0);
    g.linearRampToValueAtTime(big ? 0.3 : 0.12, t0 + 0.15);
    g.linearRampToValueAtTime(0.035, t0 + (big ? 3.2 : 1.2));
  },
};
