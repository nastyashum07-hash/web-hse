/* ENTRY — visual threshold only. Never creates or changes audio. */
'use strict';
class MandalaEntry {
  constructor() {
    this.screen = document.getElementById('entry-screen');
    this.button = document.getElementById('entry-enter');
    this.altar = document.getElementById('altar');
    this.time = this.button.querySelector('time');
    this.shapes = ['eye-clip', 'eye-white', 'eye-outline'].map(id => document.getElementById(id));
    this.controls = [...document.querySelectorAll('#sky-time, #sky-demos')];
    this.controls.forEach(node => { node.inert = true; });
    this.ready = false;
    this.closing = false;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.keyboard = event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.code === 'Tab') return;
      event.stopImmediatePropagation();
      if (['Space', 'Enter', 'Escape'].includes(event.code)) {
        event.preventDefault();
        if (!event.repeat) this.enter();
      } else if (event.code.startsWith('Arrow')) event.preventDefault();
    };
    window.addEventListener('keydown', this.keyboard, true);
    this.button.addEventListener('click', event => { event.stopPropagation(); this.enter(); });
    this.tick();
    this.clock = setInterval(() => this.tick(), 1000);
    this.prepare();
  }

  tick() {
    const now = new Date();
    this.time.textContent = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit', hour12: false
    }).format(now);
    this.time.dateTime = now.toISOString();
    const altitude = SolarClock.position(now.getTime()).altitude;
    const t = Math.max(0, Math.min(1, (altitude + 6) / 12));
    const day = (t * t * (3 - 2 * t)).toFixed(3);
    if (day !== this.day) {
      this.day = day;
      this.button.style.setProperty('--day', day);
      this.button.dataset.phase = altitude > 0 ? 'day' : 'night';
    }
  }

  async prepare() {
    const image = document.getElementById('mandala');
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    await Promise.all([
      delay(600),
      Promise.race([image.decode().catch(() => {}), delay(5000)]),
      Promise.race([document.fonts.load('700 36px Eczar').catch(() => {}), delay(2000)])
    ]);
    this.ready = true;
    this.button.disabled = false;
  }

  enter() {
    if (!this.ready || this.closing) return;
    this.closing = true;
    this.button.classList.add('is-open');
    this.button.setAttribute('aria-pressed', 'true');
    const start = performance.now(), duration = this.reduced.matches ? 0 : 1500;
    const open = now => {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      const eased = 1 - Math.pow(1 - t, 3);
      // Reveal the existing iris through the original eye contour.
      const top = 468 + (413.7625 - 468) * eased;
      const bottom = 468 + (506.2375 - 468) * eased;
      const d = `M205.762 460 Q252 ${top} 298.237 460 Q252 ${bottom} 205.762 460Z`;
      this.shapes.forEach(shape => shape.setAttribute('d', d));
      if (t < 1) requestAnimationFrame(open);
      else setTimeout(() => this.reveal(), this.reduced.matches ? 0 : 260);
    };
    requestAnimationFrame(open);
  }

  reveal() {
    if (this.reduced.matches) {
      this.finish();
      return;
    }
    // Keep the same eye above both scenes, then align it with the eye at
    // (832, 576) in the original 1672 × 941 artwork. No audio is involved.
    this.eye = this.button.querySelector('.entry-eye-stage');
    const from = this.eye.getBoundingClientRect();
    // Preserve the caption's position while the eye leaves the flex layout.
    const placeholder = document.createElement('span');
    placeholder.setAttribute('aria-hidden', 'true');
    placeholder.style.cssText = `width:${from.width}px;height:${from.height}px;flex:none;`;
    this.eye.before(placeholder);
    this.eye.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;width:${from.width}px;margin:0;`;
    this.screen.append(this.eye);
    this.eye.classList.add('is-travelling');
    const image = document.getElementById('mandala');
    const measure = () => {
      const rect = image.getBoundingClientRect();
      this.destination = {
        x: rect.left + rect.width * 832 / 1672,
        y: rect.top + rect.height * 576 / 941,
        scale: (rect.width / 1672) * (0.625 / 3.425) * 100 / from.width
      };
    };
    measure();
    window.addEventListener('resize', measure);
    this.screen.classList.add('is-merging');
    document.body.classList.remove('entry-pending');
    document.body.classList.add('entry-leaving');
    const start = performance.now(), duration = 4400;
    const travel = now => {
      const t = Math.min(1, (now - start) / duration);
      // Arrive before the handoff: the overlay and original eye coincide.
      const u = Math.min(1, t / .9);
      const eased = u * u * u * (u * (u * 6 - 15) + 10);
      const target = this.destination;
      const dx = target.x - (from.left + from.width / 2);
      const dy = target.y - (from.top + from.height / 2);
      const scale = Math.exp(Math.log(target.scale) * eased);
      this.eye.style.transform = `translate(${dx * eased}px,${dy * eased}px) scale(${scale})`;
      if (t >= .9 && !this.handedOff) {
        this.handedOff = true;
        this.eye.classList.add('is-arrived');
        document.body.classList.add('entry-arrived');
      }
      if (t < 1) requestAnimationFrame(travel);
      else {
        window.removeEventListener('resize', measure);
        this.finish();
      }
    };
    requestAnimationFrame(travel);
  }

  finish() {
    clearInterval(this.clock);
    this.screen.remove();
    this.altar.inert = false;
    this.altar.style.removeProperty('transform-origin');
    this.controls.forEach(node => { node.inert = false; });
    document.body.classList.remove('entry-pending', 'entry-leaving', 'entry-arrived');
    window.removeEventListener('keydown', this.keyboard, true);
    document.getElementById('control-transport')?.focus({ preventScroll: true });
  }
}
new MandalaEntry();
