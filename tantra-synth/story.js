/* PRESENCE — visual-only: local touch, wider connection, quiet observation.
   Reads playback state only. Never writes audio parameters or consumes randomness. */
'use strict';
class MandalaStory {
  constructor({ altar, mapping, engine, sequence, reduced, ui, response }) {
    Object.assign(this, { altar, mapping, engine, sequence, reduced, ui, response });
    this.regions = new Set();
    this.expanse = 0;
    this.presence = 0;
    this.time = 0;
    this.previous = 0;
    this.lastTouch = performance.now();
    this.wasPlaying = false;
    // Session-local recognition: no storage, tracking or change to musical state.
    this.hasAwakened = false;
    this.lastRosetteId = null;
    this.recentTouches = [];
    this.replyPending = false;
    this.reply = null;
    this.gesture = null;
    this.heart = 0;
    this.heartAt = -10000;
    this.lastHeart = -10000;
    this.wakeParts = [
      ['shiva', 300, .42], ['crown', 650, .40],
      ['fx-reverb', 950, .35], ['fx-delay', 950, .35],
      ['earth', 1250, .30], ['cosmos', 1250, .30]
    ];
    this.quietParts = ['earth', 'cosmos', 'crown', 'fx-reverb', 'fx-delay'];
    this.touch = () => { this.lastTouch = performance.now(); this.reply = null; };
    // Observe gestures without cancelling events or changing their audio action.
    altar.addEventListener('pointerdown', this.touch, { passive: true });
    altar.addEventListener('wheel', this.touch, { passive: true });
    window.addEventListener('keydown', e => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && ['Enter', 'Space', 'ArrowUp', 'ArrowDown', 'KeyR', 'KeyM'].includes(e.code)) this.touch();
    });
    document.addEventListener('visibilitychange', () => {
      this.previous = 0; this.lastTouch = performance.now();
      this.presence = 0; this.time = 0;
      this.setAmbient(0);
      this.gesture = null; this.reply = null; this.replyPending = false;
      this.heart = 0; this.heartAt = -10000;
      this.wasPlaying = this.sequence.playing;
      for (const b of this.ui.blooms.values()) b.gesture = 0;
      this.ui.setHeart(0);
    });
  }

  setAmbient(amount) {
    for (const id of this.quietParts) {
      const b = this.ui.blooms.get(id);
      if (b) b.ambient = amount;
    }
  }

  // Every lifecycle gesture is a finite visual envelope, not a timer queue.
  envelope(elapsed, duration) {
    if (elapsed < 0 || elapsed >= duration) return 0;
    const t = elapsed / duration;
    return t < .3 ? .5 - .5 * Math.cos(t / .3 * Math.PI)
      : .5 + .5 * Math.cos((t - .3) / .7 * Math.PI);
  }

  transition(playing, now) {
    const previousGesture = this.gesture;
    this.reply = null; this.replyPending = false; this.recentTouches = [];
    this.wasPlaying = playing;
    this.presence = 0; this.time = 0; this.setAmbient(0);
    this.response.wave = this.response.retiringWave = null;
    if (playing) {
      this.regions.clear(); this.expanse = 0; this.lastTouch = now;
      this.heartAt = -10000;
      for (const b of this.ui.blooms.values()) b.gesture = 0;
      if (previousGesture?.kind === 'sleeping') {
        const opening = previousGesture.closing.map(part => ({
          b: part.b, from: part.b.value, peak: Math.max(part.b.value, part.from)
        })).filter(part => part.peak > .003);
        this.gesture = { kind: 'returning', start: now, opening,
          heartFrom: this.heart, heartPeak: Math.max(.18, previousGesture.heart) };
      } else {
        this.gesture = this.hasAwakened
          ? { kind: 'recognizing', start: now, remembered: this.lastRosetteId }
          : { kind: 'waking', start: now };
      }
      this.hasAwakened = true;
    } else {
      const closing = [];
      for (const b of this.ui.blooms.values()) {
        const distance = Math.hypot(b.item.x - 832, b.item.y - 480);
        closing.push({ b, from: b.value, delay: Math.max(0, 1 - distance / 620) * 650 });
        b.strength = 0; b.ambient = 0; b.gesture = b.value;
      }
      this.heartAt = -10000;
      this.gesture = { kind: 'sleeping', start: now, closing, heart: this.heart,
        remembered: closing.find(part => part.b.item.id === this.lastRosetteId) || null };
    }
    if (this.reduced.matches) this.gesture = null;
  }

  interact(item) {
    this.touch();
    const now = performance.now(), playing = this.sequence.playing;
    const changed = playing !== this.wasPlaying;
    if (changed) this.transition(playing, now);
    if (!playing) return;
    if (!changed) {
      // A new touch takes priority over the one-off greeting.
      if (['waking', 'recognizing', 'returning'].includes(this.gesture?.kind)) this.gesture = null;
      if (now - this.lastHeart >= 240) {
        this.heartAt = now + (item.action === 'transport' ? 0 : 100);
        this.lastHeart = now;
      }
    }
    const source = Number.isFinite(item.x) ? item : this.mapping.find(h => h.action === item.action && (item.value == null || h.value === item.value));
    if (!source) return;
    // Only a deliberate control action is remembered; ripple responses never call this.
    if (this.ui.blooms.has(source.id)) {
      this.lastRosetteId = source.id;
      // Keep only two distinct deliberate touches, never an accumulating replay queue.
      this.recentTouches = [...this.recentTouches.filter(id => id !== source.id), source.id].slice(-2);
      this.replyPending = this.recentTouches.length === 2;
    }
    // Exploration changes distance, never brightness, speed or the number of waves.
    // Repeated tapping in one region has no cumulative effect.
    const region = source.x < 450 ? 'left' : source.x > 1200 ? 'right'
      : source.y < 360 ? 'upper' : source.y < 650 ? 'middle' : 'lower';
    this.regions.add(region);
  }

  frame(now) {
    if (document.hidden) { this.previous = 0; return; }
    if (this.previous && now - this.previous < 1000 / 30) return;
    const dt = this.previous ? Math.min((now - this.previous) / 1000, .1) : 1 / 30;
    this.previous = now;
    const playing = this.sequence.playing;
    if (playing !== this.wasPlaying) this.transition(playing, now);
    const moving = playing && !this.engine.muted && !this.reduced.matches;
    const exploration = Math.max(0, this.regions.size - 1) / 4;
    this.expanse += ((playing ? exploration : 0) - this.expanse) * (1 - Math.exp(-dt / 4));
    this.response.expanse = this.expanse;
    const quietSeconds = (now - this.lastTouch) / 1000;
    if (this.reduced.matches) { this.reply = null; this.replyPending = false; }
    if (moving && !this.gesture && !this.reply && this.replyPending && quietSeconds >= 6) {
      this.reply = { start: now, ids: [...this.recentTouches] };
      this.replyPending = false;
    }
    const resting = moving && !this.gesture && !this.reply && quietSeconds >= 7;
    // A slow entrance, a quicker retreat: the next click stays the main event.
    this.presence += ((resting ? 1 : 0) - this.presence) * (1 - Math.exp(-dt / (resting ? 2.5 : .45)));
    if (this.reduced.matches) this.presence = 0;
    if (resting || this.presence > .005) this.time += dt;
    else this.time = 0;
    const opening = (.5 - .5 * Math.cos(this.time * Math.PI * 2 / 9)) * .26;
    this.setAmbient(opening * this.presence);
    for (const b of this.ui.blooms.values()) b.gesture = 0;
    let heartTarget = playing ? .18 + this.presence * opening * .35 : 0;
    if (this.gesture) {
      const g = this.gesture, elapsed = now - g.start;
      if (g.kind === 'returning') {
        // Reverse the unfinished closing from the rendered positions, without a new greeting.
        const rise = Math.min(1, elapsed / 400);
        const ease = .5 - .5 * Math.cos(rise * Math.PI);
        const release = Math.min(1, Math.max(0, (elapsed - 400) / 900));
        const settle = .5 + .5 * Math.cos(release * Math.PI);
        for (const { b, from, peak } of g.opening) {
          b.gesture = elapsed < 400 ? from + (peak - from) * ease : peak * settle;
        }
        heartTarget = elapsed < 400 ? g.heartFrom + (g.heartPeak - g.heartFrom) * ease
          : .18 + (g.heartPeak - .18) * settle;
        if (elapsed >= 1400) this.gesture = null;
      } else if (g.kind === 'waking') {
        heartTarget += .75 * this.envelope(elapsed, 1200);
        for (const [id, delay, strength] of this.wakeParts) {
          const b = this.ui.blooms.get(id);
          if (b) b.gesture = strength * this.envelope(elapsed - delay, 1350);
        }
        if (elapsed >= 2800) this.gesture = null;
      } else if (g.kind === 'recognizing') {
        // The second greeting replaces the full awakening with just two gestures.
        heartTarget += .55 * this.envelope(elapsed, 850);
        const b = this.ui.blooms.get(g.remembered);
        if (b) b.gesture = .28 * this.envelope(elapsed - 180, 850);
        if (elapsed >= 1250) this.gesture = null;
      } else {
        for (const { b, from, delay } of g.closing) {
          const endDelay = g.remembered ? delay * .65 : delay;
          const duration = g.remembered ? 700 : 900;
          const t = Math.max(0, Math.min(1, (elapsed - endDelay) / duration));
          b.gesture = from * (.5 + .5 * Math.cos(t * Math.PI));
        }
        if (g.remembered) {
          const { b, from } = g.remembered;
          const t = Math.max(0, Math.min(1, (elapsed - 350) / 1000));
          // If the touch has already faded, acknowledge it once at low amplitude.
          // Then this rosette closes after the others and before the centre.
          b.gesture = Math.max(from * (.5 + .5 * Math.cos(t * Math.PI)),
            .18 * this.envelope(elapsed - 400, 850));
        }
        const delay = g.remembered ? 1450 : 1000;
        const t = Math.max(0, Math.min(1, (elapsed - delay) / (g.remembered ? 750 : 900)));
        heartTarget = g.heart * (.5 + .5 * Math.cos(t * Math.PI));
        if (elapsed >= (g.remembered ? 2500 : 2200)) this.gesture = null;
      }
    }
    if (this.reply && !this.gesture && moving) {
      const elapsed = now - this.reply.start;
      this.reply.ids.forEach((id, i) => {
        const b = this.ui.blooms.get(id);
        if (b) b.gesture = Math.max(b.gesture,
          (b.item.r >= 90 ? .16 : .22) * this.envelope(elapsed - i * 800, 700));
      });
      if (elapsed >= 1550) this.reply = null;
    }
    if (playing && this.gesture?.kind !== 'returning') heartTarget = Math.max(heartTarget, .18 + .55 * this.envelope(now - this.heartAt, 850));
    this.heart += (heartTarget - this.heart) * (1 - Math.exp(-dt / .1));
    if (this.reduced.matches) {
      this.gesture = null; this.heart = 0;
      for (const b of this.ui.blooms.values()) b.gesture = 0;
    }
    if (!playing && !this.gesture && this.heart < .001) this.heart = 0;
    this.ui.setHeart(this.heart);
    this.altar.dataset.lastRosette = this.lastRosetteId || '';
    this.altar.dataset.entityPhase = this.gesture?.kind || (this.reply ? 'replying' : null) || (playing ? 'awake' : 'asleep');
    this.altar.dataset.storyPhase = !playing ? 'rest' : resting ? 'observing' : 'touch';
    this.altar.dataset.storyPresence = this.presence.toFixed(3);
    this.altar.dataset.storyExpanse = this.expanse.toFixed(3);
  }
}
