/* INTERFACE — presentation only. No AudioContext, notes, targets or scheduling are changed here. */
'use strict';
class InterfaceFeedback {
  constructor({ altar, artwork, image, mapping, nodes, engine, sequence, state }) {
    Object.assign(this, { altar, artwork, image, mapping, nodes, engine, sequence, state });
    this.hovered = null;
    this.lastDraw = 0;
    this.lastBeat = -1;
    this.delayBeats = .75;
    this.lastChakra = null;
    this.surfaces = [];
    this.blooms = new Map();
    this.touchMemory = null;
    this.bloomMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.timers = new Map();
    this.sorted = [...mapping].sort((a, b) => a.r - b.r);
    for (const item of mapping) {
      const node = nodes.get(item.id);
      node.dataset.size = item.r >= 90 ? 'large' : item.r >= 25 ? 'medium' : item.r <= 6 ? 'tiny' : 'small';
      node.dataset.family = this.family(item);
      node.style.setProperty('--rim', item.r >= 25 ? '2px' : '1px');
      node.style.setProperty('--lift', item.r >= 90 ? '2px' : '1px');
      // Exterior-only contours are traced from the unchanged vector artwork.
      // The mask leaves every painted petal, ring and iris uncovered.
      const contourArt = CONTROL_CONTOURS[item.id];
      let contour = null;
      if (contourArt) {
        contour = document.createElement('span');
        contour.className = 'control-contour';
        contour.setAttribute('aria-hidden', 'true');
        contour.style.setProperty('--contour-padding', contourArt.padding + 'px');
        contour.innerHTML = contourArt.svg;
      }
      if (item.action === 'step') {
        node.classList.add('step-control');
      } else if (item.id !== 'harmony') {
        const surface = document.createElement('canvas');
        surface.className = 'control-surface';
        surface.setAttribute('aria-hidden', 'true');
        node.append(surface);
        this.surfaces.push({ item, surface });
      }
      // Above the face's rectangular image crop, below the petal animation.
      // Otherwise the copied background would hide the scalloped contour.
      if (contour) node.append(contour);
      if (item.id === 'harmony') node.classList.add('harmony-control');
      // Animate only petals already present in the original drawing.
      // The eye, iris and coloured centre stay fixed.
      if ((item.eye && item.r >= 15) || item.id.startsWith('flower-') || ['shiva', 'echo-time'].includes(item.id)) {
        const petals = document.createElement('canvas');
        petals.className = 'control-surface rosette-petals';
        petals.setAttribute('aria-hidden', 'true');
        const size = item.r * 2.6, resolution = Math.min(2, window.devicePixelRatio || 1);
        petals.width = Math.ceil(size * resolution);
        petals.height = Math.ceil(size * resolution);
        node.append(petals);
        this.blooms.set(item.id, { item, node, petals, context: petals.getContext('2d'), size, resolution, profile: this.motionProfile(item), memory: 0, value: 0, ambient: 0, gesture: 0, start: -10000, duration: 0, strength: 0, last: 0 });
      }
      const bezel = document.createElement('span');
      bezel.className = 'control-bezel';
      bezel.setAttribute('aria-hidden', 'true');
      node.append(bezel);
      if (item.eye && item.r >= 25) {
        const lid = document.createElement('span');
        lid.className = 'eye-lid';
        lid.setAttribute('aria-hidden', 'true');
        node.append(lid);
      }
    }
    image.addEventListener('load', () => this.paintSurfaces());
    if (image.complete && image.naturalWidth) this.paintSurfaces();
    altar.addEventListener('pointerleave', () => {
      this.setHover(null);
      this.releasePress();
    });
    window.addEventListener('pointerup', () => this.releasePress());
    window.addEventListener('pointercancel', () => this.releasePress());
    document.addEventListener('visibilitychange', () => { this.releasePress(); if (document.hidden) this.drawBlooms(performance.now()); });
  }

  family(item) {
    if (item.action === 'earth' || item.action === 'cosmos') return 'voice';
    if (['reverb', 'delay', 'delay-time'].includes(item.action)) return item.action;
    if (['key', 'octave', 'brightness', 'chakra', 'pan', 'volume', 'filter-set'].includes(item.action)) return 'setting';
    return item.action;
  }

  hit(point) {
    return this.sorted.find(h => {
      // Match the visible lower portion of the harmony control, not its hidden cap.
      if (h.id === 'harmony' && point.y < h.y - h.r + h.r * 2 * .42) return false;
      return Math.hypot(point.x - h.x, point.y - h.y) <= h.r;
    }) || null;
  }

  // Rasterize each small face once from the vector master. Moving a face never
  // re-renders thousands of SVG nodes or another full-screen background copy.
  paintSurfaces() {
    if (!this.image.naturalWidth) return;
    for (const { item, surface } of this.surfaces) {
      const size = item.r * 2;
      const resolution = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      surface.width = Math.ceil(size * resolution);
      surface.height = Math.ceil(size * resolution);
      const c = surface.getContext('2d');
      c.setTransform(resolution, 0, 0, resolution, 0, 0);
      c.drawImage(this.image, item.x - item.r, item.y - item.r, size, size, 0, 0, size, size);
      const r = item.r;
      if (item.eye && r > 90) {
        for (const ratio of [.32, .44, .54, .64, .74, .82]) {
          c.beginPath(); c.arc(r, r, r * ratio, 0, Math.PI * 2);
          c.strokeStyle = 'rgba(255,255,220,.55)'; c.lineWidth = .8; c.stroke();
          c.beginPath(); c.arc(r, r + .8, r * ratio + 1, .1, Math.PI - .1);
          c.strokeStyle = 'rgba(51,13,101,.24)'; c.lineWidth = .8; c.stroke();
        }
      }
      if (r >= 14) {
        c.beginPath(); c.arc(r, r, r * (item.eye ? .82 : .88), Math.PI * 1.08, Math.PI * 1.88);
        c.strokeStyle = 'rgba(255,255,226,.8)'; c.lineWidth = r > 90 ? 1.5 : 1.2; c.stroke();
      }
    }
  }

  motionProfile(item) {
    // Size changes the manner of the existing opening, not the number of effects.
    if (item.r >= 90) return { duration: 2850, echo: 1650, attack: .32, softness: .13, amplitude: .85, memory: .15 };
    if (item.r >= 25) return { duration: 1850, echo: 1100, attack: .25, softness: .08, amplitude: .90, memory: .20 };
    return { duration: 1100, echo: 750, attack: .17, softness: .045, amplitude: .75, memory: .24 };
  }

  memoryAt(item, now) {
    if (this.touchMemory?.id !== item.id) return 0;
    const elapsed = now - this.touchMemory.start;
    if (elapsed >= 5600) { this.touchMemory = null; return 0; }
    // A small held opening merges into the normal pulse, then quietly releases.
    const attack = Math.min(1, Math.max(0, elapsed / 500));
    const release = Math.max(0, Math.min(1, (elapsed - 4000) / 1600));
    return attack * attack * (3 - 2 * attack) * (.5 + .5 * Math.cos(release * Math.PI));
  }

  bloom(item, strength = 1, now = performance.now()) {
    const b = this.blooms.get(item?.id);
    if (!b || this.bloomMotion.matches || document.hidden) return;
    if (strength < .5 && b.strength > .5 && now - b.start < b.duration) return;
    // Exactly one remembered direct touch; ripple neighbours never replace it.
    if (strength > .5) this.touchMemory = { id: item.id, start: now };
    // One opening per rosette, at most five at a time; repeated taps never stack.
    const others = [...this.blooms.values()].filter(v => v !== b && v.strength > 0).sort((a, c) => a.start - c.start);
    if (others.length >= 4) {
      const fading = others.find(v => v.strength < .5) || others[0];
      fading.strength = 0;
    }
    b.start = now;
    b.duration = strength > .5 ? b.profile.duration : b.profile.echo;
    b.strength = strength * b.profile.amplitude;
  }

  setHeart(value) {
    const node = this.nodes.get('transport');
    node.style.setProperty('--heart-scale', (1 + value * .022).toFixed(5));
    node.dataset.heart = value.toFixed(3);
  }

  drawBlooms(now) {
    if (this.bloomMotion.matches || document.hidden || !this.sequence.playing) this.touchMemory = null;
    for (const b of this.blooms.values()) {
      b.memory = b.profile.memory * this.memoryAt(b.item, now);
      const remembered = b.memory > .001 ? 'true' : 'false';
      if (b.node.dataset.touchMemory !== remembered) b.node.dataset.touchMemory = remembered;
      if (!b.strength && !b.ambient && !b.gesture && !b.memory && b.value < .001) continue;
      const dt = b.last ? Math.min((now - b.last) / 1000, .1) : 1 / 30;
      b.last = now;
      const t = b.duration ? (now - b.start) / b.duration : 1;
      if (t >= 1 || this.bloomMotion.matches || document.hidden) b.strength = 0;
      const attack = b.profile.attack;
      const envelope = t < attack ? Math.sin(Math.max(0, t) / attack * Math.PI / 2) : .5 + .5 * Math.cos(Math.min(1, (t - attack) / (1 - attack)) * Math.PI);
      const target = Math.max(b.strength * envelope, b.ambient || 0, b.gesture || 0, b.memory);
      b.value += (target - b.value) * (1 - Math.exp(-dt / b.profile.softness));
      if (this.bloomMotion.matches || document.hidden || (!b.strength && !b.ambient && !b.gesture && !b.memory && b.value < .003)) b.value = 0;
      const c = b.context, r = b.item.r, eye = b.item.eye;
      c.setTransform(b.resolution, 0, 0, b.resolution, 0, 0);
      c.clearRect(0, 0, b.size, b.size);
      b.node.dataset.bloom = b.value.toFixed(3);
      if (!b.value) continue;
      c.save(); c.translate(b.size / 2, b.size / 2);
      // Keep the rainbow centre and existing button rim uncovered.
      c.beginPath(); c.rect(-b.size, -b.size, b.size * 2, b.size * 2);
      c.arc(0, 0, r * (eye ? .83 : .745), 0, Math.PI * 2, true); c.clip('evenodd');
      c.globalAlpha = Math.min(1, b.value * 10);
      c.fillStyle = eye ? '#00E5FF' : '#FFEC00';
      c.strokeStyle = eye ? '#FFF200' : '#EE4A69';
      c.lineWidth = r * (eye ? .025 : .04);
      const count = eye ? 24 : 16;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count;
        const growth = b.value * (eye ? .075 : .15) * r;
        c.save(); c.rotate(angle);
        c.beginPath();
        c.ellipse(r * (eye ? .75 : .76), 0, r * (eye ? .225 : .14) + growth, r * (eye ? .1125 : .14) + growth * .08, 0, 0, Math.PI * 2);
        c.fill(); c.stroke(); c.restore();
      }
      c.restore();
    }
  }

  selected(item) {
    const t = this.engine.target;
    switch (item.action) {
      case 'transport': return this.sequence.playing;
      case 'step': return this.sequence.steps[item.value];
      case 'earth': case 'cosmos': return Boolean(t[item.action]);
      case 'reverb': case 'delay': return this.state[item.action];
      case 'key': return t.pitch === scaleNote(item.value);
      case 'octave': return t.octave === -12;
      case 'brightness': return t.brightness > .5;
      case 'chakra': return this.lastChakra === item.value;
      case 'pan': return Math.abs(t.pan - item.value) < .025;
      case 'volume': return Math.abs(t.volume - (.18 + item.value * .56)) < .005;
      case 'filter-set': return Math.abs(this.state.filter - item.value) < .005;
      default: return null;
    }
  }

  sync() {
    for (const item of this.mapping) {
      const node = this.nodes.get(item.id);
      const selected = this.selected(item);
      if (selected !== null) node.dataset.selected = String(Boolean(selected));
      if (['transport', 'step', 'earth', 'cosmos', 'reverb', 'delay', 'octave', 'brightness'].includes(item.action)) {
        node.setAttribute('aria-pressed', String(Boolean(selected)));
      }
      const description = this.describe(item);
      node.setAttribute('aria-label', description.title + '. ' + description.detail + '. ' + description.status);
    }
    this.altar.dataset.muted = String(this.engine.muted);
    this.altar.dataset.uiFilter = this.state.filter.toFixed(3);
    this.altar.dataset.uiVolume = this.engine.target.volume.toFixed(3);
  }

  describe(item, result = false) {
    const t = this.engine.target, s = this.sequence, playing = s.playing;
    const selected = this.selected(item);
    const percent = n => Math.round(n * 100) + '%';
    const pitch = (t.pitch > 0 ? '+' : '') + t.pitch;
    const noteName = degree => {
      const midi = TANTRA.root + scaleNote(degree) + t.pitch;
      return ['До', 'До♯', 'Ре', 'Ми♭', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Ля♭', 'Ля', 'Си♭', 'Си'][((midi % 12) + 12) % 12];
    };
    let title = item.label || 'Музыкальное поле', detail = '', status = '';
    switch (item.action) {
      case 'transport':
        title = 'Круг возвращения';
        detail = 'Начни путешествие по мандале. Четыре минуты, замкнутые в круг';
        status = result ? (playing ? 'Играет · пробел — остановить' : 'Остановлено · пробел — начать заново') : (playing ? 'Нажми — остановить · пробел' : 'Нажми — начать · пробел'); break;
      case 'earth':
        title = 'Голос земли'; detail = 'Низкий бас слева — опора всего звучания';
        status = (selected ? 'Бас включён' : 'Бас выключен') + (result ? '' : ' · нажми — ' + (selected ? 'убрать бас' : 'вернуть бас')); break;
      case 'cosmos':
        title = 'Голос космоса'; detail = 'Высокая мелодия справа — свет над басом';
        status = (selected ? 'Голос включён' : 'Голос выключен') + (result ? '' : ' · нажми — ' + (selected ? 'убрать голос' : 'вернуть голос')); break;
      case 'reverb':
        title = 'Дыхание пространства'; detail = 'Звук выходит за границы: реверберация окружает оба голоса';
        status = (selected ? 'Включено' : 'Выключено') + (result ? '' : ' · нажми, чтобы ' + (selected ? 'выключить' : 'включить')); break;
      case 'delay':
        title = 'Круги эха'; detail = 'Высокая нота возвращается мягкими повторами';
        status = (selected ? 'Включено' : 'Выключено') + (result ? '' : ' · нажми, чтобы ' + (selected ? 'выключить' : 'включить')); break;
      case 'delay-time':
        title = 'Расстояние волн'; detail = 'Приблизь или отдали следующий повтор эха';
        status = (this.delayBeats * 60 / s.bpm).toFixed(2) + ' с' + (this.state.delay ? '' : ' · эхо сейчас выключено') + (result ? '' : ' · нажми — следующий интервал'); break;
      case 'step':
        title = 'Зерно ритма · ' + (item.value + 1); detail = 'Одна из 16 точек круга. Оставь здесь звук или тишину';
        status = (selected ? 'Ноты разрешены' : 'Пауза') + (result ? '' : ' · нажми, чтобы ' + (selected ? 'пропустить' : 'вернуть')); break;
      case 'random':
        title = 'Танец Шивы'; detail = 'Прежний узор растворяется: новые ноты, паузы и оттенки тембра';
        status = result ? 'Рисунок обновлён · композиция продолжается' : 'Нажми — создать вариацию · R'; break;
      case 'tempo':
        title = item.value < 0 ? 'Медленное дыхание' : 'Пробуждение ритма'; detail = item.value < 0 ? 'Ритм замедляется, между повторами эха становится просторнее' : 'Шаги и эхо сближаются — течение музыки ускоряется';
        status = s.bpm + ' BPM' + (result ? '' : ' · нажми: ' + clamp(s.bpm + item.value, 42, 100) + ' BPM'); break;
      case 'key':
        title = 'Цвет звучания · ' + ['До', 'До♯', 'Ре', 'Ми♭', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Ля♭', 'Ля', 'Си♭', 'Си'][((TANTRA.root + scaleNote(item.value)) % 12 + 12) % 12]; detail = 'Окрась всю мандалу одной тональностью — выше или ниже';
        status = result ? 'Сдвиг: ' + pitch + ' полутонов' : (selected ? 'Выбрано · ' : '') + 'Нажми — сдвиг ' + (scaleNote(item.value) > 0 ? '+' : '') + scaleNote(item.value) + ' полутонов'; break;
      case 'pitch':
        title = item.value < 0 ? 'К земле' : 'К свету'; detail = item.value < 0 ? 'Оба голоса опускаются на полтона' : 'Оба голоса поднимаются на полтона';
        status = 'Сдвиг: ' + pitch + ' полутонов' + (result ? '' : ' · нажми'); break;
      case 'octave':
        title = 'Корни звучания'; detail = 'Опусти бас на октаву в глубину или верни его обратно';
        status = selected ? 'На октаву ниже' : 'Исходная октава';
        if (!result) status += ' · нажми — переключить'; break;
      case 'brightness':
        title = 'Внутреннее сияние'; detail = 'Высокий голос становится ярче или мягче';
        status = percent(t.brightness) + ' · ' + (selected ? 'ярче' : 'мягче') + (result ? '' : ' · нажми — переключить'); break;
      case 'harmony':
        title = 'Поворот мандалы'; detail = 'Мелодия меняет очертания, сохраняя свой ритм';
        status = result ? 'Тема изменена · ритм сохранён' : 'Нажми — изменить мелодический рисунок'; break;
      case 'filter': case 'filter-set':
        title = 'Открытый свет'; detail = 'Открой фильтр для яркости или прикрой для мягкого звучания';
        status = 'Открыто на ' + percent(t.filter);
        if (!result) status += item.action === 'filter-set' ? ' · нажми: ' + percent(item.value) : (item.value > 0 ? ' · нажми — ярче' : ' · нажми — мягче'); break;
      case 'volume':
        title = 'Сила присутствия'; detail = 'Сделай всю мандалу тише или громче';
        status = percent(t.volume) + (result ? '' : ' · нажми: ' + percent(.18 + item.value * .56)); break;
      case 'pan':
        title = 'Поле внимания'; detail = 'Смести звучание влево или вправо — оба голоса следуют вместе';
        status = (Math.abs(t.pan) < .05 ? 'По центру' : t.pan < 0 ? 'Левее' : 'Правее') + (result ? '' : ' · нажми — сменить положение'); break;
      case 'chakra':
        title = 'Лепесток резонанса · ' + (item.value + 1); detail = 'Раскрой оттенок: меняются фильтр и тембр, звучит высокая нота';
        status = result ? 'Лепесток раскрыт · окраска выбрана' : 'Нажми — раскрыть этот оттенок'; break;
      case 'pluck':
        title = 'Искра · ' + noteName(item.value); detail = 'Коснись — высокая нота вплетётся в общий узор';
        status = result ? 'Нота прозвучала' : 'Нажми — сыграть'; break;
      case 'bass-pluck':
        title = 'Отзвук земли · ' + noteName(item.value); detail = 'Коснись — низкая нота отзовётся под мелодией';
        status = result ? 'Нота прозвучала' : 'Нажми — сыграть'; break;
      case 'mute':
        title = this.engine.muted ? 'Внутренняя тишина' : 'Возвращение звука'; detail = 'Мандала продолжает свой путь, даже когда её не слышно'; status = 'M — переключить звук'; break;
    }
    if (!playing && !result && !['transport', 'mute'].includes(item.action)) status += ' · запустит композицию';
    return { title, detail, status };
  }

  setHover(item) {
    if (this.hovered?.id === item?.id) return;
    if (this.hovered) this.nodes.get(this.hovered.id)?.classList.remove('is-hovered');
    this.hovered = item;
    if (item) this.nodes.get(item.id)?.classList.add('is-hovered');
  }

  press(item) {
    this.releasePress();
    if (!item) return;
    this.pressed = item;
    this.nodes.get(item.id)?.classList.add('is-pressed');
  }

  releasePress() {
    if (this.pressed) this.nodes.get(this.pressed.id)?.classList.remove('is-pressed');
    this.pressed = null;
  }

  flash(item) {
    if (!item?.id) return;
    const node = this.nodes.get(item.id);
    if (!node) return;
    node.classList.add('is-acknowledged');
    clearTimeout(this.timers.get(item.id));
    this.timers.set(item.id, setTimeout(() => {
      node.classList.remove('is-acknowledged'); this.timers.delete(item.id);
    }, 650));
  }

  afterAction(item) {
    if (item.action === 'chakra') this.lastChakra = item.value;
    if (item.action === 'delay-time') this.delayBeats = [.5, .75, 1.5][this.state.delayMode];
    if (item.action === 'tempo') this.delayBeats = .75;
    if (['filter', 'filter-set', 'brightness'].includes(item.action)) this.lastChakra = null;
    this.sync();
    const target = item.id ? item : this.mapping.find(h => h.action === item.action && (item.value == null || h.value === item.value));
    this.flash(target);
    if (item.action === 'step') {
      for (const h of this.mapping) if (h.action === 'step' && (item.action !== 'step' || h.value === item.value)) this.flash(h);
    }
  }

  frame(now, metrics, beat) {
    // Visuals only: cap UI work at 30fps. AudioEngine.tick keeps its original cadence.
    if (now - this.lastDraw < 1000 / 30) return;
    this.lastDraw = now;
    this.drawBlooms(now);
    for (const { item, surface } of this.surfaces) {
      if (item.eye && item.r > 15) {
        const pulse = item.action === 'earth' && this.engine.target.earth && !this.engine.muted && this.sequence.playing && !matchMedia('(prefers-reduced-motion: reduce)').matches ? metrics.bass * .012 : 0;
        surface.style.setProperty('--beat-scale', String(1 + pulse));
      }
    }
    for (const item of this.mapping) if (item.action === 'pan') {
      this.nodes.get(item.id).dataset.selected = String(this.selected(item));
    }
    const step = this.sequence.playing ? beat.step : -1;
    if (step !== this.lastBeat) {
      for (const item of this.mapping) if (item.action === 'step') {
        this.nodes.get(item.id).classList.toggle('is-current', item.value === step);
      }
      this.lastBeat = step;
    }
  }
}
