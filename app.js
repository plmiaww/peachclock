/* ============================================================
   Peachclock
   One transform per element per frame. The trail is a stack of
   pre-rotated ghosts inside a single rotating group.
   Focus Mode renders a kawarp-inspired WebGL domain-warped
   fluid gradient shader with a 2D canvas fallback.
   ============================================================ */

(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const $ = (sel, root = document) => root.querySelector(sel);
  const pad = (n, len = 2) => String(n).padStart(len, '0');

  const STORAGE_KEYS = {
    theme: 'peachclock-theme',
    hour12: 'peachclock-hour12',
    sweep: 'peachclock-sweep',
    trail: 'peachclock-trail',
    focusStyle: 'peachclock-focus-style',
    focusPalette: 'peachclock-focus-palette',
  };

  function readStore(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const storedHour12 = readStore(STORAGE_KEYS.hour12);
  const storedSweep = readStore(STORAGE_KEYS.sweep);
  const storedTrail = readStore(STORAGE_KEYS.trail);

  const state = {
    hour12: storedHour12 === '1',
    sweep: storedSweep === null ? !reduceMotion : storedSweep === '1',
    trail: storedTrail === null ? !reduceMotion : storedTrail === '1',
  };

  /* ---------------------------------------------------------
     Dial ticks (themed via CSS variables)
     --------------------------------------------------------- */

  {
    const g = $('#ticks');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const a = (i * 6) * Math.PI / 180;
      const r1 = major ? 77 : 82;
      const r2 = 86;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', (100 + Math.sin(a) * r1).toFixed(2));
      line.setAttribute('y1', (100 - Math.cos(a) * r1).toFixed(2));
      line.setAttribute('x2', (100 + Math.sin(a) * r2).toFixed(2));
      line.setAttribute('y2', (100 - Math.cos(a) * r2).toFixed(2));
      line.setAttribute('class', major ? 'tick-major' : 'tick-minor');
      frag.appendChild(line);
    }
    g.appendChild(frag);
  }

  /* ---------------------------------------------------------
     Comet trail
     --------------------------------------------------------- */

  const cometTrail = $('#cometTrail');
  const GHOSTS = 7;
  const STEP = 2.6;

  for (let i = 1; i <= GHOSTS; i++) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '100');
    c.setAttribute('cy', '8');
    c.setAttribute('r', '3.2');
    c.setAttribute('fill', '#ff6b3d');
    c.setAttribute('opacity', (0.44 * Math.pow(0.72, i - 1)).toFixed(3));
    c.setAttribute('transform', 'rotate(' + (-STEP * i) + ' 100 100)');
    cometTrail.appendChild(c);
  }

  cometTrail.style.opacity = state.trail ? '1' : '0';

  /* ---------------------------------------------------------
     Digit slots
     --------------------------------------------------------- */

  function makeSlots(el, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'digit';
      s.textContent = '0';
      el.appendChild(s);
      out.push(s);
    }
    return out;
  }

  const slots = {
    heroH: makeSlots($('#heroH'), 2),
    heroM: makeSlots($('#heroM'), 2),
    heroS: makeSlots($('#heroS'), 2),
    segH: makeSlots($('#segH'), 2),
    segM: makeSlots($('#segM'), 2),
    segS: makeSlots($('#segS'), 2),
  };

  function setSlots(list, str) {
    for (let i = 0; i < list.length; i++) {
      const ch = str[i];
      const slot = list[i];
      if (slot.textContent === ch) continue;
      slot.textContent = ch;
      slot.classList.add('tick');
      clearTimeout(slot._t);
      slot._t = setTimeout(() => slot.classList.remove('tick'), 140);
    }
  }

  /* ---------------------------------------------------------
     Refs
     --------------------------------------------------------- */

  const el = {
    handHour: $('#handHour'),
    handMinute: $('#handMinute'),
    handSecond: $('#handSecond'),
    cometGroup: $('#cometGroup'),
    ms: $('#ms'),
    meridiem: $('#meridiem'),
    heroMs: $('#heroMs'),
    heroMer: $('#heroMer'),
    heroDate: $('#heroDate'),
    greeting: $('#greeting'),
    dateLine: $('#dateLine'),
    iso: $('#iso'),
    fps: $('#fps'),
    tzLabel: $('#tzLabel'),
    footerTz: $('#footerTz'),
    copyYear: $('#copyYear'),
    dayMarker: $('#dayMarker'),
    dayarcTime: $('#dayarcTime'),
    ringDay: $('#ringDay'),
    ringWeek: $('#ringWeek'),
    ringMonth: $('#ringMonth'),
    ringYear: $('#ringYear'),
    valDay: $('#valDay'),
    valWeek: $('#valWeek'),
    valMonth: $('#valMonth'),
    valYear: $('#valYear'),
    footDay: $('#footDay'),
    footWeek: $('#footWeek'),
    footMonth: $('#footMonth'),
    footYear: $('#footYear'),
  };

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  el.tzLabel.textContent = localTz;
  el.footerTz.textContent = localTz;
  if (el.copyYear) el.copyYear.textContent = String(new Date().getFullYear());

  /* ---------------------------------------------------------
     Helpers
     --------------------------------------------------------- */

  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  const RING_C = 2 * Math.PI * 52;
  [el.ringDay, el.ringWeek, el.ringMonth, el.ringYear].forEach((node) => {
    node.style.strokeDasharray = String(RING_C);
  });

  function setRing(node, frac) {
    const f = Math.max(0, Math.min(1, frac));
    node.style.strokeDashoffset = String(RING_C * (1 - f));
  }

  function offsetLabel(minutes, iso = false) {
    const a = Math.abs(Math.round(minutes));
    if (iso && a === 0) return 'Z';
    const sign = minutes < 0 ? (iso ? '-' : '\u2212') : '+';
    const prefix = iso ? '' : 'UTC';
    return prefix + sign + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }

  function isLeap(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function humanLeft(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + 'd ' + h + 'h left';
    if (h > 0) return h + 'h ' + m + 'm left';
    return m + 'm left';
  }

  function greetingFor(h) {
    if (h < 5) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    if (h < 22) return 'Good evening';
    return 'Good night';
  }

  /* ---------------------------------------------------------
     Details, rings, day arc
     --------------------------------------------------------- */

  function updateDetails(d, msFrac) {
    const dayFrac =
      (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + msFrac / 1000) / 86400;

    const dateStr =
      WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();

    el.heroDate.textContent = dateStr;
    el.dateLine.textContent = dateStr;
    el.greeting.textContent = greetingFor(d.getHours());
    if (el.copyYear) el.copyYear.textContent = String(d.getFullYear());

    const localOffsetMin = -d.getTimezoneOffset();
    el.iso.textContent =
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
      '.' + pad(Math.floor(msFrac), 3) + offsetLabel(localOffsetMin, true);

    /* --- day arc --- */
    el.dayMarker.style.setProperty('--p', dayFrac.toFixed(5));
    const displayH = state.hour12 ? (d.getHours() % 12 || 12) : d.getHours();
    const displayMer = state.hour12 ? (d.getHours() < 12 ? ' AM' : ' PM') : '';
    el.dayarcTime.textContent =
      pad(displayH) + ':' + pad(d.getMinutes()) + displayMer + ' \u00b7 ' +
      (dayFrac * 100).toFixed(1) + '% of the day';

    /* --- rings (UTC date diff avoids DST jump) --- */
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const doy = Math.round(
      (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000
    );
    const daysInYear = isLeap(d.getFullYear()) ? 366 : 365;
    const dowMon = (d.getDay() + 6) % 7;

    const dayF = dayFrac;
    const weekF = (dowMon + dayFrac) / 7;
    const monthF = (d.getDate() - 1 + dayFrac) / daysInMonth;
    const yearF = (doy - 1 + dayFrac) / daysInYear;

    setRing(el.ringDay, dayF);
    setRing(el.ringWeek, weekF);
    setRing(el.ringMonth, monthF);
    setRing(el.ringYear, yearF);

    el.valDay.textContent = (dayF * 100).toFixed(1) + '%';
    el.valWeek.textContent = (weekF * 100).toFixed(1) + '%';
    el.valMonth.textContent = (monthF * 100).toFixed(1) + '%';
    el.valYear.textContent = (yearF * 100).toFixed(1) + '%';

    el.footDay.textContent = humanLeft(86400 - dayF * 86400);
    el.footWeek.textContent = humanLeft((1 - weekF) * 7 * 86400);
    el.footMonth.textContent = humanLeft((1 - monthF) * daysInMonth * 86400);
    el.footYear.textContent = humanLeft((1 - yearF) * daysInYear * 86400);
  }

  /* ---------------------------------------------------------
     World clocks (DST-safe formatter cache)
     --------------------------------------------------------- */

  const WORLD = [
    { city: 'New York', region: 'Americas', tz: 'America/New_York' },
    { city: 'London', region: 'Europe', tz: 'Europe/London' },
    { city: 'Tokyo', region: 'Asia', tz: 'Asia/Tokyo' },
    { city: 'Sydney', region: 'Oceania', tz: 'Australia/Sydney' },
  ];

  const worldGrid = $('#worldGrid');
  const worldCards = WORLD.map((w) => {
    const card = document.createElement('article');
    card.className = 'card world-card';
    card.setAttribute('data-reveal', '');
    card.innerHTML =
      '<span class="card-eyebrow">' + w.region + '</span>' +
      '<div class="world-city">' + w.city + '</div>' +
      '<div class="world-time">' +
        '<span data-k="h">--</span><span class="wt-sep">:</span>' +
        '<span data-k="m">--</span><span class="wt-sep">:</span>' +
        '<span data-k="s" class="wt-s">--</span>' +
        '<span data-k="mer" class="wt-mer"></span>' +
      '</div>' +
      '<div class="world-off" data-k="off">\u2014</div>' +
      '<div class="bar"><i data-k="bar"></i></div>';
    worldGrid.appendChild(card);

    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: w.tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    return {
      dtf,
      h: card.querySelector('[data-k="h"]'),
      m: card.querySelector('[data-k="m"]'),
      s: card.querySelector('[data-k="s"]'),
      mer: card.querySelector('[data-k="mer"]'),
      off: card.querySelector('[data-k="off"]'),
      bar: card.querySelector('[data-k="bar"]'),
    };
  });

  function updateWorld(nowMs) {
    const base = new Date(nowMs);
    const utcSecMs = Math.floor(nowMs / 1000) * 1000;

    for (const c of worldCards) {
      const parts = {};
      for (const part of c.dtf.formatToParts(base)) {
        parts[part.type] = part.value;
      }

      const h24 = (+parts.hour) % 24;
      const m = +parts.minute;
      const s = +parts.second;
      const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, h24, m, s);
      const off = Math.round((asUTC - utcSecMs) / 60000);

      const hh = state.hour12 ? (h24 % 12 || 12) : h24;
      c.h.textContent = pad(hh);
      c.m.textContent = pad(m);
      c.s.textContent = pad(s);
      c.mer.textContent = state.hour12 ? (h24 < 12 ? 'AM' : 'PM') : '';
      c.off.textContent = offsetLabel(off);
      c.bar.style.width = (((h24 * 3600 + m * 60 + s) / 86400) * 100).toFixed(2) + '%';
    }
  }

  /* ---------------------------------------------------------
     Stopwatch
     --------------------------------------------------------- */

  const swDisplay = $('#swDisplay');
  const swToggle = $('#swToggle');
  const swLapBtn = $('#swLap');
  const swReset = $('#swReset');
  const swLapsEl = $('#swLaps');

  let swRunning = false;
  let swStartedAt = 0;
  let swAccum = 0;
  let swLapCount = 0;
  let swLastLapTotal = 0;

  function swNow(now) {
    return Math.max(0, swAccum + (swRunning ? now - swStartedAt : 0));
  }

  function fmtSw(ms) {
    const t = Math.max(0, ms);
    const m = Math.floor(t / 60000);
    const s = Math.floor((t % 60000) / 1000);
    const milli = Math.floor(t % 1000);
    return pad(m) + ':' + pad(s) + '.' + pad(milli, 3);
  }

  function swStart() {
    if (swRunning) return;
    swStartedAt = performance.now();
    swRunning = true;
    swToggle.textContent = 'Stop';
    swDisplay.classList.add('is-running');
  }

  function swStop() {
    if (!swRunning) return;
    swAccum += Math.max(0, performance.now() - swStartedAt);
    swRunning = false;
    swToggle.textContent = 'Start';
    swDisplay.classList.remove('is-running');
    swDisplay.textContent = fmtSw(swAccum);
  }

  function swToggleRun() {
    if (swRunning) swStop(); else swStart();
  }

  function swAddLap() {
    const total = swNow(performance.now());
    if (!swRunning && total === 0) return;

    const delta = total - swLastLapTotal;
    swLastLapTotal = total;
    swLapCount += 1;

    const li = document.createElement('li');

    const num = document.createElement('span');
    num.className = 'lap-num';
    num.textContent = 'Lap ' + swLapCount;

    const split = document.createElement('span');
    split.className = 'lap-delta';
    split.textContent = '+' + fmtSw(delta);

    const value = document.createElement('span');
    value.className = 'lap-total';
    value.textContent = fmtSw(total);

    li.appendChild(num);
    li.appendChild(split);
    li.appendChild(value);
    swLapsEl.prepend(li);
  }

  function swDoReset() {
    swRunning = false;
    swAccum = 0;
    swStartedAt = 0;
    swLapCount = 0;
    swLastLapTotal = 0;
    swToggle.textContent = 'Start';
    swDisplay.classList.remove('is-running');
    swDisplay.textContent = '00:00.000';
    swLapsEl.textContent = '';
  }

  swToggle.addEventListener('click', swToggleRun);
  swLapBtn.addEventListener('click', swAddLap);
  swReset.addEventListener('click', swDoReset);

  /* ---------------------------------------------------------
     Focus Mode — kawarp-style WebGL fluid gradient + 2D fallback
     --------------------------------------------------------- */

  const focusOverlay = $('#focusOverlay');
  const focusCanvas = $('#focusCanvas');
  const focusControls = $('#focusControls');
  const focusBtn = $('#focusBtn');
  const heroFocusBtn = $('#heroFocusBtn');
  const focusExitBtn = $('#focusExitBtn');
  const focusFullBtn = $('#focusFullBtn');
  const fcH = $('#fcH');
  const fcM = $('#fcM');
  const fcColon = $('#fcColon');
  const fcMer = $('#fcMer');

  const PALETTES = {
    peach: [
      [1.00, 0.85, 0.76], // #ffd8c2 warm cream peach
      [1.00, 0.68, 0.52], // #ffad85 ripe apricot
      [1.00, 0.53, 0.44], // #ff8770 coral silk
      [0.97, 0.66, 0.74], // #f7a8bc blush rose
      [1.00, 0.90, 0.72], // #ffe6b8 golden mist
    ],
    dusk: [
      [0.15, 0.06, 0.11], // #26101d velvet plum
      [0.36, 0.12, 0.21], // #5c1f35 deep wine
      [0.66, 0.25, 0.23], // #a9403a warm terracotta
      [0.81, 0.37, 0.27], // #cf5f45 ember peach
      [0.23, 0.09, 0.18], // #3a162e muted berry
    ],
    aurora: [
      [0.08, 0.07, 0.18], // #14122e midnight indigo
      [0.21, 0.15, 0.42], // #36256b royal violet
      [0.47, 0.25, 0.56], // #783f8f soft orchid
      [0.79, 0.36, 0.49], // #c95b7d twilight rose
      [0.13, 0.31, 0.47], // #214e78 misty blue
    ],
    sage: [
      [0.06, 0.14, 0.16], // #0f2428 deep pine
      [0.10, 0.26, 0.28], // #1a4247 fjord teal
      [0.17, 0.40, 0.39], // #2b6763 calm sea
      [0.36, 0.57, 0.49], // #5b917d dusty sage
      [0.09, 0.20, 0.23], // #18333b slate mist
    ],
  };

  function clonePalette(name) {
    const src = PALETTES[name] || PALETTES.peach;
    return src.map((c) => [c[0], c[1], c[2]]);
  }

  let focusOpen = false;
  let focusIdleTimer = null;
  let focusLastTrigger = null;
  let focusStyle = readStore(STORAGE_KEYS.focusStyle) || 'serif';
  if (!['serif', 'sans', 'mono'].includes(focusStyle)) focusStyle = 'serif';

  const savedPalette = readStore(STORAGE_KEYS.focusPalette);
  let focusPalette = (savedPalette && PALETTES[savedPalette])
    ? savedPalette
    : (document.documentElement.classList.contains('dusk') ? 'dusk' : 'peach');

  let curColors = clonePalette(focusPalette);
  let targetColors = clonePalette(focusPalette);
  let simTime = 12.0;
  let lastRenderTs = 0;
  let pointerTarget = [0, 0];
  let pointerSmooth = [0, 0];

  /* --- WebGL shader setup (kawarp-inspired domain-warped fluid mesh) --- */

  const VERT_SRC = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif

    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;
    uniform vec3 uC0;
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uC3;
    uniform vec3 uC4;

    mat2 rot(float a) {
      float c = cos(a);
      float s = sin(a);
      return mat2(c, -s, s, c);
    }

    vec2 fluidWarp(vec2 p, float t) {
      vec2 w = p;
      for (int i = 1; i <= 4; i++) {
        float fi = float(i);
        w = rot(0.35 + fi * 0.14) * w;
        float speed = 0.22 + 0.055 * fi;
        vec2 nextW = w;
        nextW.x += (0.46 / fi) * sin(fi * 1.32 * w.y + t * speed + fi * 1.7);
        nextW.y += (0.44 / fi) * cos(fi * 1.24 * w.x - t * (speed * 0.86) + fi * 2.3);
        w = nextW;
      }
      return w;
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
      float aspect = uRes.x / max(uRes.y, 1.0);
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 1.65;

      // Subtle liquid drag toward the pointer
      p -= uMouse * 0.26 * (1.0 - smoothstep(0.0, 1.8, length(p - uMouse * 0.4)));

      float t = uTime * 0.62;
      vec2 w = fluidWarp(p, t);
      vec2 w2 = fluidWarp(p * 0.72 + vec2(2.4, -1.8), -t * 0.78);

      // Moving organic anchor centers in warped space
      vec2 a0 = vec2(sin(t * 0.29) * 0.9, cos(t * 0.21) * 0.7);
      vec2 a1 = vec2(cos(t * 0.23 + 1.4) * 1.05, sin(t * 0.31 + 0.7) * 0.85);
      vec2 a2 = vec2(sin(t * 0.19 + 3.1) * 0.95, sin(t * 0.27 + 2.2) * 0.9);
      vec2 a3 = vec2(cos(t * 0.26 + 4.3) * 0.85, cos(t * 0.17 + 1.1) * 0.95);
      vec2 a4 = vec2(sin(t * 0.15 + 5.0) * 0.65, cos(t * 0.24 + 3.7) * 0.65);

      float d0 = exp(-dot(w - a0, w - a0) * 0.65);
      float d1 = exp(-dot(w - a1, w - a1) * 0.75);
      float d2 = exp(-dot(w2 - a2, w2 - a2) * 0.72);
      float d3 = exp(-dot(w - a3, w - a3) * 0.85);
      float d4 = exp(-dot(w2 - a4, w2 - a4) * 0.90);

      // Extra silk ribbon modulation for that soft luminous kawarp sheen
      float ribbon = 0.5 + 0.5 * sin(w.x * 1.4 + w2.y * 1.3 + t * 0.35);
      float ribbon2 = 0.5 + 0.5 * cos(w2.x * 1.1 - w.y * 1.5 - t * 0.28);

      float wSum = d0 + d1 + d2 + d3 + d4 + 0.0001;
      vec3 col = (uC0 * d0 + uC1 * d1 + uC2 * d2 + uC3 * d3 + uC4 * d4) / wSum;

      // Soft luminous fold between primary tones (preserves rich saturation)
      vec3 silkMix = mix(uC1, uC3, smoothstep(0.15, 0.85, ribbon));
      col = mix(col, silkMix, 0.28 * ribbon2);

      // Subtle anti-banding film grain dithering
      float grain = (hash(gl_FragCoord.xy + fract(uTime * 0.13) * 100.0) - 0.5) * 0.018;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  let gl = null;
  let glProg = null;
  let glUniforms = null;
  let ctx2d = null;
  let rendererMode = 'none';

  function compileShader(context, type, src) {
    const shader = context.createShader(type);
    if (!shader) return null;
    context.shaderSource(shader, src);
    context.compileShader(shader);
    if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
      context.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function initFocusRenderer() {
    if (rendererMode !== 'none') return;

    try {
      gl = focusCanvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'low-power',
      }) || focusCanvas.getContext('experimental-webgl');
    } catch {
      gl = null;
    }

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);

        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
          );
          const posLoc = gl.getAttribLocation(prog, 'aPos');
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
          gl.useProgram(prog);

          glProg = prog;
          glUniforms = {
            uRes: gl.getUniformLocation(prog, 'uRes'),
            uTime: gl.getUniformLocation(prog, 'uTime'),
            uMouse: gl.getUniformLocation(prog, 'uMouse'),
            uC0: gl.getUniformLocation(prog, 'uC0'),
            uC1: gl.getUniformLocation(prog, 'uC1'),
            uC2: gl.getUniformLocation(prog, 'uC2'),
            uC3: gl.getUniformLocation(prog, 'uC3'),
            uC4: gl.getUniformLocation(prog, 'uC4'),
          };
          rendererMode = 'webgl';
          resizeFocusCanvas();
          return;
        }
        gl.deleteProgram(prog);
      }
      gl = null;
    }

    // Fallback: silky 2D radial-blob mesh gradient
    ctx2d = focusCanvas.getContext('2d');
    if (ctx2d) {
      rendererMode = '2d';
      resizeFocusCanvas();
    }
  }

  function resizeFocusCanvas() {
    if (rendererMode === 'none') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 1.0) * 0.85;
    const maxDim = 1280;
    const rawW = Math.max(1, Math.round(vw * scale));
    const rawH = Math.max(1, Math.round(vh * scale));
    const clampScale = Math.min(1, maxDim / Math.max(rawW, rawH));

    focusCanvas.width = Math.max(1, Math.round(rawW * clampScale));
    focusCanvas.height = Math.max(1, Math.round(rawH * clampScale));

    if (rendererMode === 'webgl' && gl) {
      gl.viewport(0, 0, focusCanvas.width, focusCanvas.height);
    }
  }

  function rgbCss(c, alpha = 1) {
    const r = Math.round(c[0] * 255);
    const g = Math.round(c[1] * 255);
    const b = Math.round(c[2] * 255);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function renderFocusGradient(nowMs) {
    if (rendererMode === 'none') return;
    const dt = lastRenderTs ? Math.min(0.05, Math.max(0.001, (nowMs - lastRenderTs) / 1000)) : 0.016;
    lastRenderTs = nowMs;

    const motionScale = reduceMotion ? 0.04 : 1.0;
    simTime += dt * motionScale;

    const colorLerp = 1 - Math.exp(-dt * 2.8);
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 3; j++) {
        curColors[i][j] += (targetColors[i][j] - curColors[i][j]) * colorLerp;
      }
    }

    const mouseLerp = 1 - Math.exp(-dt * 2.2);
    pointerSmooth[0] += (pointerTarget[0] - pointerSmooth[0]) * mouseLerp;
    pointerSmooth[1] += (pointerTarget[1] - pointerSmooth[1]) * mouseLerp;

    if (rendererMode === 'webgl' && gl && glProg) {
      gl.uniform2f(glUniforms.uRes, focusCanvas.width, focusCanvas.height);
      gl.uniform1f(glUniforms.uTime, simTime);
      gl.uniform2f(glUniforms.uMouse, pointerSmooth[0], pointerSmooth[1]);
      gl.uniform3f(glUniforms.uC0, curColors[0][0], curColors[0][1], curColors[0][2]);
      gl.uniform3f(glUniforms.uC1, curColors[1][0], curColors[1][1], curColors[1][2]);
      gl.uniform3f(glUniforms.uC2, curColors[2][0], curColors[2][1], curColors[2][2]);
      gl.uniform3f(glUniforms.uC3, curColors[3][0], curColors[3][1], curColors[3][2]);
      gl.uniform3f(glUniforms.uC4, curColors[4][0], curColors[4][1], curColors[4][2]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      return;
    }

    if (rendererMode === '2d' && ctx2d) {
      const w = focusCanvas.width;
      const h = focusCanvas.height;
      const t = simTime * 0.45;
      ctx2d.fillStyle = rgbCss(curColors[0], 1);
      ctx2d.fillRect(0, 0, w, h);

      const maxR = Math.hypot(w, h) * 0.62;
      const anchors = [
        [0.5 + Math.sin(t * 0.5) * 0.34, 0.5 + Math.cos(t * 0.4) * 0.32, curColors[1]],
        [0.5 + Math.cos(t * 0.42 + 1.6) * 0.36, 0.5 + Math.sin(t * 0.58 + 0.8) * 0.34, curColors[2]],
        [0.5 + Math.sin(t * 0.35 + 3.2) * 0.32, 0.5 + Math.sin(t * 0.48 + 2.4) * 0.36, curColors[3]],
        [0.5 + Math.cos(t * 0.46 + 4.4) * 0.30, 0.5 + Math.cos(t * 0.31 + 1.2) * 0.30, curColors[4]],
      ];

      for (const a of anchors) {
        const cx = (a[0] + pointerSmooth[0] * 0.06) * w;
        const cy = (a[1] - pointerSmooth[1] * 0.06) * h;
        const grad = ctx2d.createRadialGradient(cx, cy, 0, cx, cy, maxR);
        grad.addColorStop(0, rgbCss(a[2], 0.92));
        grad.addColorStop(0.55, rgbCss(a[2], 0.42));
        grad.addColorStop(1, rgbCss(a[2], 0));
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, w, h);
      }
    }
  }

  function syncFocusButtons() {
    document.querySelectorAll('[data-fstyle]').forEach((btn) => {
      const active = btn.dataset.fstyle === focusStyle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-fpalette]').forEach((btn) => {
      const active = btn.dataset.fpalette === focusPalette;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyFocusStyle(styleName, persist = false) {
    focusStyle = styleName;
    focusOverlay.setAttribute('data-style', styleName);
    syncFocusButtons();
    if (persist) writeStore(STORAGE_KEYS.focusStyle, styleName);
  }

  function applyFocusPalette(paletteName, persist = false) {
    if (!PALETTES[paletteName]) return;
    focusPalette = paletteName;
    targetColors = clonePalette(paletteName);
    focusOverlay.setAttribute('data-palette', paletteName);
    syncFocusButtons();
    if (persist) writeStore(STORAGE_KEYS.focusPalette, paletteName);
  }

  applyFocusStyle(focusStyle, false);
  applyFocusPalette(focusPalette, false);

  function bumpFocusActivity() {
    if (!focusOpen) return;
    focusOverlay.classList.remove('is-idle');
    clearTimeout(focusIdleTimer);
    focusIdleTimer = setTimeout(() => {
      if (focusOpen && !focusControls.matches(':hover')) {
        focusOverlay.classList.add('is-idle');
      }
    }, 2200);
  }

  function openFocusMode(triggerEl) {
    if (focusOpen) return;
    focusLastTrigger = triggerEl || document.activeElement;
    initFocusRenderer();

    if (!readStore(STORAGE_KEYS.focusPalette)) {
      const autoPal = document.documentElement.classList.contains('dusk') ? 'dusk' : 'peach';
      focusPalette = autoPal;
      curColors = clonePalette(autoPal);
      targetColors = clonePalette(autoPal);
      focusOverlay.setAttribute('data-palette', autoPal);
      syncFocusButtons();
    }

    focusOpen = true;
    lastRenderTs = 0;
    document.body.classList.add('is-focus-open');
    focusOverlay.removeAttribute('inert');
    focusOverlay.setAttribute('aria-hidden', 'false');
    focusOverlay.classList.add('is-open');
    focusOverlay.classList.remove('is-idle');

    resizeFocusCanvas();
    renderFocusGradient(performance.now());
    bumpFocusActivity();

    focusExitBtn.focus({ preventScroll: true });
  }

  function exitFocusMode() {
    if (!focusOpen) return;
    focusOpen = false;
    clearTimeout(focusIdleTimer);
    focusOverlay.classList.remove('is-open', 'is-idle');
    focusOverlay.setAttribute('aria-hidden', 'true');
    focusOverlay.setAttribute('inert', '');
    document.body.classList.remove('is-focus-open');

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    lastDetail = -Infinity;
    if (focusLastTrigger && typeof focusLastTrigger.focus === 'function') {
      focusLastTrigger.focus({ preventScroll: true });
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (focusOverlay.requestFullscreen) {
        focusOverlay.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  focusBtn.addEventListener('click', () => openFocusMode(focusBtn));
  if (heroFocusBtn) heroFocusBtn.addEventListener('click', () => openFocusMode(heroFocusBtn));
  focusExitBtn.addEventListener('click', exitFocusMode);
  focusFullBtn.addEventListener('click', toggleFullscreen);

  document.querySelectorAll('[data-fstyle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFocusStyle(btn.dataset.fstyle, true);
      bumpFocusActivity();
    });
  });

  document.querySelectorAll('[data-fpalette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFocusPalette(btn.dataset.fpalette, true);
      bumpFocusActivity();
    });
  });

  focusOverlay.addEventListener('pointermove', (e) => {
    pointerTarget[0] = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    pointerTarget[1] = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    bumpFocusActivity();
  });

  focusOverlay.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.focus-controls')) {
      bumpFocusActivity();
    }
  });

  focusOverlay.addEventListener('dblclick', (e) => {
    if (!e.target.closest('.focus-controls')) {
      toggleFullscreen();
    }
  });

  focusControls.addEventListener('pointerenter', () => clearTimeout(focusIdleTimer));
  focusControls.addEventListener('pointerleave', () => bumpFocusActivity());

  focusCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    gl = null;
    glProg = null;
    ctx2d = focusCanvas.getContext('2d');
    rendererMode = ctx2d ? '2d' : 'none';
    if (ctx2d) resizeFocusCanvas();
  });

  window.addEventListener('resize', () => {
    if (focusOpen) resizeFocusCanvas();
  });

  /* ---------------------------------------------------------
     Keyboard shortcuts
     --------------------------------------------------------- */

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

    if (e.key === 'Escape' && focusOpen) {
      e.preventDefault();
      exitFocusMode();
      return;
    }

    const t = e.target;
    const tag = (t && t.tagName) || '';
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (t && t.isContentEditable)
    ) {
      return;
    }

    if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      if (focusOpen) exitFocusMode(); else openFocusMode(document.activeElement);
      return;
    }

    // Do not trigger hidden stopwatch shortcuts while in Focus Mode
    if (focusOpen) {
      bumpFocusActivity();
      return;
    }

    if (tag === 'BUTTON' || tag === 'A') return;

    if (e.code === 'Space') {
      e.preventDefault();
      swToggleRun();
    } else if (e.key === 'l' || e.key === 'L') {
      swAddLap();
    } else if (e.key === 'r' || e.key === 'R') {
      swDoReset();
    }
  });

  /* ---------------------------------------------------------
     Controls & state sync
     --------------------------------------------------------- */

  function syncButtons(selector, activeValue) {
    document.querySelectorAll(selector).forEach((btn) => {
      const val = btn.dataset.format || btn.dataset.sweep || btn.dataset.trail;
      const active = val === activeValue;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncAllControls() {
    syncButtons('[data-format]', state.hour12 ? '12' : '24');
    syncButtons('[data-sweep]', state.sweep ? '1' : '0');
    syncButtons('[data-trail]', state.trail ? '1' : '0');
    cometTrail.style.opacity = state.trail ? '1' : '0';
  }

  syncAllControls();

  document.querySelectorAll('[data-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hour12 = btn.dataset.format === '12';
      writeStore(STORAGE_KEYS.hour12, state.hour12 ? '1' : '0');
      syncButtons('[data-format]', state.hour12 ? '12' : '24');
      lastDetail = -Infinity;
    });
  });

  document.querySelectorAll('[data-sweep]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sweep = btn.dataset.sweep === '1';
      writeStore(STORAGE_KEYS.sweep, state.sweep ? '1' : '0');
      syncButtons('[data-sweep]', state.sweep ? '1' : '0');
    });
  });

  document.querySelectorAll('[data-trail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.trail = btn.dataset.trail === '1';
      writeStore(STORAGE_KEYS.trail, state.trail ? '1' : '0');
      cometTrail.style.opacity = state.trail ? '1' : '0';
      syncButtons('[data-trail]', state.trail ? '1' : '0');
    });
  });

  /* ---------------------------------------------------------
     Dark mode toggle switch (persistent + system aware)
     --------------------------------------------------------- */

  const themeBtn = $('#themeBtn');
  const themeLabel = themeBtn.querySelector('.theme-label');
  const themeIcon = themeBtn.querySelector('.theme-icon');
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function applyTheme(dusk, persist = false) {
    document.documentElement.classList.toggle('dusk', dusk);
    themeBtn.setAttribute('aria-checked', dusk ? 'true' : 'false');
    themeLabel.textContent = dusk ? 'Dark' : 'Light';
    themeIcon.textContent = dusk ? '☾' : '☀';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dusk ? '#1b1114' : '#fff6f0');
    if (persist) writeStore(STORAGE_KEYS.theme, dusk ? 'dusk' : 'peach');
  }

  applyTheme(document.documentElement.classList.contains('dusk'), false);

  themeBtn.addEventListener('click', () => {
    applyTheme(!document.documentElement.classList.contains('dusk'), true);
  });

  const onSystemThemeChange = (e) => {
    if (!readStore(STORAGE_KEYS.theme)) {
      applyTheme(e.matches, false);
    }
  };
  if (typeof darkMedia.addEventListener === 'function') {
    darkMedia.addEventListener('change', onSystemThemeChange);
  }

  /* ---------------------------------------------------------
     Scroll reveal
     --------------------------------------------------------- */

  function observeReveals() {
    const nodes = document.querySelectorAll('[data-reveal]:not(.is-visible)');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });

    nodes.forEach((n) => io.observe(n));
  }

  observeReveals();

  /* ---------------------------------------------------------
     Render loop
     --------------------------------------------------------- */

  let lastDetail = -Infinity;
  let lastTitle = -Infinity;
  let lastFocusColonDim = false;
  let fpsFrames = 0;
  let fpsStart = performance.now();

  function frame(now) {
    const precise = performance.timeOrigin + now;
    const d = new Date(precise);
    const msFrac = ((precise % 1000) + 1000) % 1000;

    const h24 = d.getHours();
    const hh = state.hour12 ? (h24 % 12 || 12) : h24;
    const hhStr = pad(hh);
    const mmStr = pad(d.getMinutes());
    const mer = state.hour12 ? (h24 < 12 ? 'AM' : 'PM') : '';

    if (focusOpen) {
      if (fcH.textContent !== hhStr) fcH.textContent = hhStr;
      if (fcM.textContent !== mmStr) fcM.textContent = mmStr;
      if (fcMer.textContent !== mer) fcMer.textContent = mer;

      const dim = !reduceMotion && d.getSeconds() % 2 === 1;
      if (dim !== lastFocusColonDim) {
        lastFocusColonDim = dim;
        fcColon.classList.toggle('is-dim', dim);
      }

      renderFocusGradient(now);
    } else {
      const secs = d.getSeconds() + (state.sweep ? msFrac / 1000 : 0);
      const mins = d.getMinutes() + secs / 60;
      const hours = (d.getHours() % 12) + mins / 60;

      el.handHour.style.transform = 'rotate(' + (hours * 30).toFixed(3) + 'deg)';
      el.handMinute.style.transform = 'rotate(' + (mins * 6).toFixed(3) + 'deg)';
      el.handSecond.style.transform = 'rotate(' + (secs * 6).toFixed(3) + 'deg)';

      el.cometGroup.style.transform = 'rotate(' + (msFrac * 0.36).toFixed(3) + 'deg)';

      const ssStr = pad(d.getSeconds());

      setSlots(slots.heroH, hhStr);
      setSlots(slots.heroM, mmStr);
      setSlots(slots.heroS, ssStr);
      setSlots(slots.segH, hhStr);
      setSlots(slots.segM, mmStr);
      setSlots(slots.segS, ssStr);

      const msStr = '.' + pad(Math.floor(msFrac), 3);
      el.heroMs.textContent = msStr;
      el.ms.textContent = msStr;
      el.heroMer.textContent = mer;
      el.meridiem.textContent = mer;

      if (swRunning) {
        swDisplay.textContent = fmtSw(swNow(now));
      }

      if (now - lastDetail > 100) {
        lastDetail = now;
        updateDetails(d, msFrac);
        updateWorld(precise);
      }
    }

    if (now - lastTitle > 1000) {
      lastTitle = now;
      document.title = hhStr + ':' + mmStr + (mer ? ' ' + mer : '') + ' \u00b7 Peachclock';
    }

    fpsFrames++;
    if (now - fpsStart >= 500) {
      if (!focusOpen) {
        el.fps.textContent = String(Math.round((fpsFrames * 1000) / (now - fpsStart)));
      }
      fpsFrames = 0;
      fpsStart = now;
    }

    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      fpsStart = performance.now();
      fpsFrames = 0;
      lastRenderTs = 0;
    }
  });

  requestAnimationFrame(frame);
})();
