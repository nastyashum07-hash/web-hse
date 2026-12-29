/* SKY — real solar clock and visual demonstrations.
   Demo buttons request existing transport through onDemo; no sound synthesis here. */
'use strict';
class SunsetScene {
  constructor(altar, artwork, sequence) {
    Object.assign(this, { altar, sequence });
    this.lastPaint = -Infinity;
    this.top = 0;
    this.bottom = 941;
    this.mode = 'real';
    this.modeAt = performance.now();
    this.readyAt = this.modeAt;
    this.blendFrom = null;
    this.latest = null;
    this.layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.layer.id = 'sunset-sky';
    this.layer.setAttribute('viewBox', '0 0 1672 941');
    this.layer.setAttribute('aria-hidden', 'true');
    this.layer.innerHTML = `<defs>
      <linearGradient id="sky-colors" x2="0" y2="1"><stop/><stop offset=".52"/><stop offset="1"/></linearGradient>
      <linearGradient id="sun-colors" x2="0" y2="1"><stop/><stop offset="1"/></linearGradient>
      <mask id="moon-cut"><rect x="-50" y="-50" width="100" height="100" fill="white"/><circle cx="18" cy="-12" r="33" fill="black"/></mask>
      <radialGradient id="lower-colors"><stop/><stop offset=".47"/><stop offset=".7"/><stop offset=".86"/><stop offset=".96"/><stop offset="1"/></radialGradient>
      <radialGradient id="upper-colors"><stop/><stop offset=".5"/><stop offset=".75"/><stop offset="1"/></radialGradient>
    </defs>
    <rect width="1672" height="941" fill="url(#sky-colors)"/>
    <circle id="sun-disc" cx="832" cy="264" r="210" fill="url(#sun-colors)"/>
    <g id="night-stars" fill="#fff3c7" opacity="0"></g>
    <g id="night-moon" transform="translate(1190 170)" opacity="0"><circle r="34" fill="#ffedb1" mask="url(#moon-cut)"/></g>
    <circle cx="832" cy="590" r="260" fill="url(#lower-colors)"/>
    <circle cx="832" cy="283" r="180" fill="url(#upper-colors)"/>`;
    artwork.prepend(this.layer);
    this.sun = this.layer.querySelector('#sun-disc');
    this.stars = this.layer.querySelector('#night-stars');
    this.moon = this.layer.querySelector('#night-moon');
    // A fixed sparse constellation: no flicker, randomness or extra render loop.
    const stars = [[100,100,1.4],[255,164,1],[370,83,1.6],[454,236,1],
      [78,700,1],[310,754,1.5],[450,636,1],[1190,84,1.2],[1300,210,1],
      [1470,112,1.7],[1587,260,1],[1210,690,1.1],[1440,760,1.5],[1580,648,1]];
    this.stars.innerHTML = stars.map(([x,y,r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
    this.palettes = {
      sky: [ ['#2888df','#70c2f1','#c3edfc'], ['#79115b','#e83f35','#ff9b13'], ['#060630','#170947','#29104f'] ],
      sun: [ ['#ffed22','#ffbf00'], ['#ffbc23','#ff650a'], ['#ff9b00','#ff3900'] ],
      lower: [ ['#ffffb0','#ffff6b','#ffff00','#ffb700','#ff3800','#e72b13'], ['#ffe893','#ffc857','#f5a833','#d75c3a','#b33058','#922166'], ['#d2a25d','#a66d85','#754192','#45307f','#28215e','#191642'] ],
      upper: [ ['#ffffb0','#fff78a','#ffb65c','#f94210'], ['#ffbd87','#ec8f72','#b34d84','#71216c'], ['#7054b5','#6244ae','#432c97','#27166d'] ]
    };
    this.stops = Object.fromEntries(Object.keys(this.palettes).map(key => [key, [...this.layer.querySelectorAll('#' + key + '-colors stop')]]));
    this.createControl();
    this.paint(this.sample(Date.now()));
  }

  resize(top, bottom) {
    this.top = top; this.bottom = bottom;
    this.paint(this.latest || this.sample(Date.now()));
  }

  createControl() {
    this.button = document.createElement('button');
    this.button.id = 'sky-time';
    this.button.type = 'button';
    this.button.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
      <circle class="time-rim" cx="24" cy="24" r="21"/>
      <g class="time-orbit"><circle cx="24" cy="5" r="2.2"/><circle cx="43" cy="24" r="2.2"/><circle cx="24" cy="43" r="2.2"/><circle cx="5" cy="24" r="2.2"/></g>
      <circle class="time-face" cx="24" cy="24" r="10"/>
      <path class="time-hand" d="M24 16v8l5 3"/>
      <circle class="time-live" cx="38" cy="39" r="3"/>
    </svg>`;
    // Outside the musical altar. No click, pointer or keyboard event reaches it.
    document.body.append(this.button);
    this.button.addEventListener('click', () => this.setMode('real'));
    this.button.addEventListener('keydown', e => {
      e.stopPropagation();
      if(e.code === 'Escape') { e.preventDefault(); this.setMode('real'); }
    });
    this.createDemoControls();
    this.updateControl();
  }

  updateControl() {
    this.button.dataset.mode=this.mode;
    this.button.setAttribute('aria-label', this.mode==='real' ? 'Реальное время Санкт-Петербурга включено' : 'Вернуться к реальному времени Санкт-Петербурга');
    this.button.setAttribute('aria-pressed', String(this.mode==='real'));
    for (const [mode, button] of this.demoButtons) button.setAttribute('aria-pressed', String(this.mode==='demo-'+mode));
  }

  createDemoControls() {
    this.demoButtons = new Map();
    this.demoHolder = document.createElement('div');
    this.demoHolder.id = 'sky-demos';
    this.demoHolder.setAttribute('role', 'group');
    this.demoHolder.setAttribute('aria-label', 'Показ рассвета и заката');
    for (const [mode, name] of [['dawn','Рассвет'],['sunset','Закат']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'demo-'+mode;
      button.className = 'sky-demo';
      button.setAttribute('aria-label', name + ' — запустить композицию с начала, 4 минуты');
      const symbol = mode==='dawn'
        ? '<circle cx="24" cy="22" r="7" fill="#ffe579"/><path d="M24 10v-3M12 14l-2-2M36 14l2-2M10 23H7M38 23h3"/>'
        : '<path d="M16 31a8 8 0 0 1 16 0Z" fill="#ff9955" stroke="none"/><path d="M24 16v-3M12 22l-2-2M36 22l2-2"/>';
      button.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="time-rim" cx="24" cy="24" r="21"/><g stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round">${symbol}<path d="M11 32h26M17 36h14"/></g></svg>`;
      button.addEventListener('click', () => this.startDemo(mode));
      button.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.code==='Escape') { e.preventDefault(); this.setMode('real'); }
      });
      this.demoHolder.append(button);
      this.demoButtons.set(mode,button);
    }
    document.body.append(this.demoHolder);
  }

  async startDemo(mode) {
    if(this.demoBusy || !this.onDemo) return;
    this.demoBusy=true;
    this.button.disabled=true;
    for(const button of this.demoButtons.values()) button.disabled=true;
    try {
      const started=await this.onDemo();
      if(started) this.setMode('demo-'+mode);
    } finally {
      this.demoBusy=false;
      this.button.disabled=false;
      for(const button of this.demoButtons.values()) button.disabled=false;
    }
  }

  setMode(mode) {
    this.blendFrom = this.latest;
    this.mode = mode;
    this.modeAt = performance.now();
    this.events = SolarClock.events(Date.now());
    this.updateControl();
  }

  ease(a,b,value) {
    const t=Math.max(0,Math.min(1,(value-a)/(b-a)));
    return t*t*(3-2*t);
  }

  sample(ms) {
    const sun=SolarClock.position(ms);
    // Night symbols arrive only after the sun has completely disappeared.
    const night=1-this.ease(-12,-4,sun.altitude);
    return {dark:1-this.ease(-10,Math.max(5,sun.maximum*.75),sun.altitude),
      height:Math.max(0,Math.min(1,(sun.altitude+2.5)/(sun.maximum+2.5))),
      stars:night,moon:this.ease(.18,.85,night),sun:sun.altitude<=-2.5?0:1};
  }

  demoScene(direction, progress) {
    // Same visual story in either direction, independent of the season.
    // The short empty dusk between sun and stars is intentional.
    const frames = [
      [0,    0,   1,    0, 0, 1],
      [.20, .12, .84,   0, 0, 1],
      [.65, .62, .16,   0, 0, 1],
      [.78, .94,  0,    0, 0, 0],
      [.84,  1,   0,    0, 0, 0],
      [1,    1,   0,    1, 1, 0]
    ];
    const p=Math.max(0,Math.min(1,direction==='dawn'?1-progress:progress));
    let i=0;
    while(i<frames.length-2 && p>frames[i+1][0]) i++;
    const a=frames[i],b=frames[i+1],t=this.ease(a[0],b[0],p);
    return Object.fromEntries(['dark','height','stars','moon','sun'].map((key,n)=>[key,a[n+1]+(b[n+1]-a[n+1])*t]));
  }

  sceneAt(now) {
    const demo=this.mode.startsWith('demo-');
    const progress=Math.min(1,this.sequence.elapsed()/this.sequence.composition.duration);
    const target=demo ? this.demoScene(this.mode.slice(5),progress) : this.sample(Date.now());
    this.altar.dataset.demoProgress=demo?progress.toFixed(5):'';
    if(this.blendFrom) {
      const t=this.ease(0,1800,now-this.modeAt);
      for(const key of Object.keys(target)) target[key]=this.blendFrom[key]+(target[key]-this.blendFrom[key])*t;
      if(t===1) this.blendFrom=null;
    }
    return target;
  }

  // Smooth colour interpolation between day, sunset and night, with no flashes.
  colors(key, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const index = p < .5 ? 0 : 1;
    const t = p < .5 ? p * 2 : (p - .5) * 2;
    const eased = t * t * (3 - 2 * t);
    const [a, b] = [this.palettes[key][index], this.palettes[key][index + 1]];
    return a.map((hex, i) => {
      const from = [1,3,5].map(n => parseInt(hex.slice(n,n+2),16));
      const to = [1,3,5].map(n => parseInt(b[i].slice(n,n+2),16));
      return 'rgb(' + from.map((v,n) => Math.round(v + (to[n]-v)*eased)).join(',') + ')';
    });
  }

  paint(scene) {
    this.latest = {...scene};
    for (const key of Object.keys(this.palettes)) {
      this.colors(key, scene.dark).forEach((color, i) => this.stops[key][i].setAttribute('stop-color', color));
    }
    // Move the whole solar disc below the viewport, even on tall screens.
    const scale=(this.bottom-this.top)/941 || 1;
    const horizon=(this.altar.clientHeight-this.top)/scale;
    const hiddenY=Math.max(941,horizon)+212;
    this.sun.setAttribute('cy', String(hiddenY+(264-hiddenY)*scene.height));
    this.sun.setAttribute('opacity', String(scene.sun));
    const arrival=this.ease(1800,4800,performance.now()-this.readyAt);
    this.stars.setAttribute('opacity', String(scene.stars*.72*arrival));
    this.moon.setAttribute('opacity', String(scene.moon*.85*arrival));
    // One shared night intensity; CSS paints two local, static eye halos.
    const eyeGlow = this.ease(.62, .98, scene.dark).toFixed(4);
    if (eyeGlow !== this.eyeGlow) {
      this.eyeGlow = eyeGlow;
      this.altar.style.setProperty('--night-eye-glow', eyeGlow);
    }
    const sky = this.colors('sky', scene.dark);
    this.altar.style.background = `linear-gradient(180deg,${sky[0]} ${this.top}px,${sky[1]} ${this.top+(this.bottom-this.top)*.52}px,${sky[2]} ${this.bottom}px)`;
    Object.assign(this.altar.dataset,{skyMode:this.mode,skyDark:scene.dark.toFixed(4),sunVisible:scene.sun.toFixed(4),skyLocation:'Saint Petersburg'});
  }

  frame(now) {
    // Reuse the existing loop. Real-time sky needs only 2 paints/second;
    // transitions use 10. Colours and symbols never pulse or flicker.
    const moving=this.blendFrom || (this.mode.startsWith('demo-') && this.sequence.playing && this.sequence.elapsed()<this.sequence.composition.duration) || now-this.readyAt<5000;
    if (now-this.lastPaint<(moving?100:500) || document.hidden) return;
    this.lastPaint=now;
    this.paint(this.sceneAt(now));
  }
}
