/* VISUAL RESPONSE — reads the existing audio clock, notes and analyser only.
   No oscillators, audio connections, scheduling changes or random-number calls. */
'use strict';
class MandalaResponse {
  constructor(engine, sequence, mapping, state, reduced, ui) {
    Object.assign(this, { engine, sequence, mapping, state, reduced, ui });
    this.seen = new WeakSet();
    this.expanse = 0;
    this.wave = null;
    this.retiringWave = null;
    this.sparks = [];
    this.echoes = [];
    this.bass = 0;
    this.space = 0;
    this.lastTime = 0;
    this.lastSpark = -10;
    this.lastEcho = -10;
    this.lastInteraction = -1000;
    document.addEventListener('visibilitychange', () => {
      this.wave = null; this.retiringWave = null; this.sparks.length = 0; this.echoes.length = 0;
      this.lastTime = 0;
    });
  }

  get active() { return Boolean(this.wave || this.retiringWave || this.sparks.length || this.echoes.length || this.space > .005); }

  interact(item) {
    const now = performance.now();
    if (this.reduced.matches || document.hidden) return;
    const source = Number.isFinite(item.x) ? item : this.mapping.find(h => h.action === item.action && (item.value == null || h.value === item.value));
    this.ui.bloom(source, 1, now);
    // A pair of water rings, not an ever-growing particle system.
    // A previous pair fades for 180ms when replaced, then is discarded.
    if (now - this.lastInteraction >= 180) {
      const x = source?.x ?? 832, y = source?.y ?? 480;
      if (this.wave) this.retiringWave = { ...this.wave, retire: now };
      const reach = Math.max((source?.r ?? 8) + 120, 240 + this.expanse * 310);
      const candidates = [...this.ui.blooms.values()].map(b => ({ item: b.item, distance: Math.hypot(b.item.x - x, b.item.y - y), touched: false }))
        .filter(b => b.item.id !== source?.id && b.distance > 8 && b.distance < reach - 20)
        .sort((a, b) => a.distance - b.distance);
      const neighbours = candidates.length <= 4 ? candidates : [...candidates.slice(0, 2), ...candidates.slice(-2)];
      this.wave = { x, y, start: now, radius: source?.r ?? 8, reach, neighbours };
      this.lastInteraction = now;
    }
    if (!this.state.delay) this.echoes.length = 0;
    if (this.engine.muted || !this.sequence.playing) {
      this.sparks.length = 0; this.echoes.length = 0;
    }
  }

  ring(ctx, x, y, radius, alpha, width = 1, colour = '255,251,195') {
    if (alpha < .002) return;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.lineWidth = width; ctx.strokeStyle = `rgba(${colour},${alpha})`; ctx.stroke();
  }

  draw(ctx, now, metrics) {
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, .1) : 1 / 30;
    this.lastTime = now;
    const clock = this.engine.context?.currentTime ?? 0;
    const audible = this.sequence.playing && !this.engine.muted && this.engine.smooth.volume > .005;
    if (this.reduced.matches || document.hidden) {
      this.wave = null; this.retiringWave = null; this.sparks.length = 0; this.echoes.length = 0;
      this.space = this.bass = 0;
      return;
    }
    // Observe note records when they actually start, never when scheduled ahead.
    // WeakSet does not retain ended oscillators; hidden-tab notes are not replayed.
    for (const note of this.engine.voices) {
      if (note.start > clock || this.seen.has(note)) continue;
      this.seen.add(note);
      if (!audible || clock - note.start > .15 || note.voice !== 'cosmos' || this.engine.smooth.cosmos < .05) continue;
      if (clock - this.lastSpark >= .24) {
        this.sparks.push({ start: note.start, index: ((note.midi % 5) + 5) % 5 });
        this.sparks = this.sparks.slice(-2);
        this.lastSpark = clock;
      }
      const spacing = this.engine.delayNode?.delayTime.value ?? .625;
      if (this.state.delay && clock - this.lastEcho >= spacing * 2 + .7) {
        this.echoes = [1, 2].map(i => ({ start: note.start + spacing * i, strength: i === 1 ? .19 : .10 }));
        this.lastEcho = clock;
      }
    }
    if (!audible) { this.sparks.length = 0; this.echoes.length = 0; }
    if (!this.state.delay || this.engine.smooth.cosmos < .05) this.echoes.length = 0;
    const energy = audible ? clamp(metrics.rms * 7, 0, 1) : 0;
    const bassTarget = audible && this.engine.smooth.earth > .05 ? metrics.bass : 0;
    this.bass += (bassTarget - this.bass) * (1 - Math.exp(-dt / .35));
    const spaceTarget = this.state.reverb ? energy : 0;
    this.space += (spaceTarget - this.space) * (1 - Math.exp(-dt / (spaceTarget > this.space ? .35 : .8)));

    ctx.save();
    // One broad, low-opacity halo for the shared reverberant space.
    if (this.space > .005) for (const x of [252, 1412]) {
      this.ring(ctx, x, 460, 151 + this.space * 3, this.space * .055, 9);
      this.ring(ctx, x, 460, 157 + this.space * 3, this.space * .10, 1);
    }
    // Bass breathes slowly; high notes illuminate just one existing small disc.
    this.ring(ctx, 252, 460, 140 + this.bass * 7, this.bass * .22, 1.2);
    this.sparks = this.sparks.filter(s => clock - s.start < .5);
    for (const spark of this.sparks) {
      const phase = clamp((clock - spark.start) / .5, 0, 1);
      const strength = Math.sin(phase * Math.PI) * .38;
      const x = 832 + (spark.index - 2) * 47;
      this.ring(ctx, x, 576, (spark.index === 2 ? 25 : 15) + 2, strength, 1.5);
      this.ring(ctx, 1412, 460, 140, strength * .35, 1);
    }
    this.echoes = this.echoes.filter(e => clock - e.start < .7);
    for (const echo of this.echoes) {
      const phase = (clock - echo.start) / .7;
      if (phase < 0) continue;
      this.ring(ctx, 1412, 460, 142 + phase * 22, Math.sin(phase * Math.PI) * echo.strength, 1.1, '157,241,237');
    }
    for (const w of [this.retiringWave, this.wave]) {
      if (!w) continue;
      const elapsed = now - w.start;
      const retire = w.retire == null ? 1 : Math.max(0, 1 - (now - w.retire) / 180);
      for (let i = 0; i < 2; i++) {
        const phase = (elapsed - i * 210) / 2100;
        if (phase < 0 || phase >= 1) continue;
        const radius = w.radius + 4 + (w.reach - w.radius) * (1 - (1 - phase) ** 1.25);
        const fade = Math.min(1, phase / .10) * (1 - phase) ** 1.5 * retire;
        this.ring(ctx, w.x, w.y, radius, fade * (i ? .12 : .22), 1.15, i ? '169,239,240' : '255,250,205');
        if (i === 0 && w === this.wave) for (const n of w.neighbours) {
          if (!n.touched && radius >= n.distance) {
            n.touched = true;
            // A visual response only: never dispatches a click or audio action.
            this.ui.bloom(n.item, .28, now);
          }
        }
      }
    }
    if (this.wave && now - this.wave.start >= 2310) this.wave = null;
    if (this.retiringWave && now - this.retiringWave.retire >= 180) this.retiringWave = null;
    ctx.restore();
  }
}
