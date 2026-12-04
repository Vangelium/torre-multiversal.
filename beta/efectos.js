/*
 * Torre Multiversal · beta/efectos.js — Motor de efectos (v1, 04-12-2026)
 *
 * Herramientas para que las habilidades se sientan enormes sin dejar de ser pixel art:
 *  - Círculos de runas que se dibujan solos, sol/eclipse en el cielo, haces de luz, bola de fuego,
 *    onda en el suelo, cráter con grietas de lava, campo de llamas que se esparce, escombros,
 *    brasas y humo. Todo se dibuja por código (sin imágenes) y en la rejilla de 16 px por unidad.
 *  - Pantalla: tinte de color que se adueña del mundo, destello y onda expansiva (dentro del
 *    filtro final del motor, con el mismo tramado 4×4), barras de cine, título y HUD atenuado.
 *  - Luz: oscurece el ambiente (eclipse) y suma luces de colores que iluminan el mundo de verdad.
 *  - Cámara: temblor por «trauma» y paneo hacia el impacto (siempre en múltiplos de 1 px).
 *  - Sonido sintetizado con el mismo audio del motor (respeta su volumen de efectos).
 *
 * No toca reglas de juego ni el guardado. Lo usan beta/combate.js (Meteoro) y beta/definitivas.js.
 * Se apaga con ?efectos=0 (las habilidades vuelven a sus efectos anteriores).
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;

  // ════════════════════════════════════════════════════════════════════
  // 1. Utilidades
  // ════════════════════════════════════════════════════════════════════
  const TAU = Math.PI * 2, SQ = Math.SQRT1_2;
  const nowS = () => (root.performance ? root.performance.now() : Date.now()) / 1000;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const easeIn = t => clamp(t, 0, 1) ** 3;
  const easeOut = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
  /** Azar con semilla: el mismo dibujo en todos los celulares de la sala. */
  function rngOf(seed) {
    let a = (seed >>> 0) || 1;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hex3 = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const v3 = h => new THREE.Vector3(...hex3(h));
  function placeUp(m, x, z, y, b = 0.35) { const o = Math.round(x * 16) / 16, r = Math.round((z - y) * 16) / 16; m.position.set(o, z + b * SQ, z - r + b * SQ); }
  function placeFlat(m, x, z, y, lift = 0.03) { const n = z + lift; m.position.set(Math.round(x * 16) / 16, n, n - Math.round((n - y) * 16) / 16); }

  /** Paletas (oscuro → brillante). */
  const PAL = Object.freeze({
    oro: ['#3a2208', '#a8701a', '#ffd76a', '#fff6d0'],
    fuego: ['#3a0e06', '#8a2a0c', '#e0561a', '#f8a838', '#ffe890', '#fffbe8'],
    eclipse: ['#0b0614', '#4a2a5a', '#f0c860'],
    impacto: ['#2a0804', '#d24a16', '#fff0b8'],
    ceniza: ['#1c1412', '#3a2c26', '#5e4a3e']
  });

  // ════════════════════════════════════════════════════════════════════
  // 2. Sombreadores (GLSL): todo se calcula por pixel del juego (1/16 de unidad)
  // ════════════════════════════════════════════════════════════════════
  const GL_COMMON = `
    varying vec2 vUv;
    float fxB2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float fxBayer(vec2 a) { return fxB2(0.5 * a) * 0.25 + fxB2(a); }
    float fxH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float fxN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(fxH(i), fxH(i + vec2(1.0, 0.0)), f.x), mix(fxH(i + vec2(0.0, 1.0)), fxH(i + vec2(1.0, 1.0)), f.x), f.y); }
    vec2 fxPx(vec2 size) { return floor((vUv - 0.5) * size * 16.0) + 0.5; }
  `;
  const GL_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const FIRE_GLSL = `
    vec3 fxFire(float h) {
      if (h > 0.84) return vec3(1.0, 0.984, 0.91);
      if (h > 0.66) return vec3(1.0, 0.91, 0.565);
      if (h > 0.48) return vec3(0.973, 0.659, 0.22);
      if (h > 0.30) return vec3(0.878, 0.337, 0.102);
      if (h > 0.14) return vec3(0.541, 0.165, 0.047);
      return vec3(0.227, 0.055, 0.024);
    }`;

  /** Círculo de runas (plano en el suelo): anillos, runas que giran, hexagrama y rayos. */
  const RUNE_FS = GL_COMMON + `
    uniform vec2 uSize; uniform float uR, uT, uReveal, uAlpha, uSpin, uSeed, uPulse, uStyle;
    uniform vec3 uC0, uC1, uC2;
    float glyph(float id, vec2 g) {
      float sym = min(g.x, 4.0 - g.x);
      float b = step(0.52, fxH(vec2(id * 13.0 + sym, g.y * 7.0 + uSeed)));
      if (g.x == 2.0 && fxH(vec2(id, uSeed + 3.0)) > 0.35) b = 1.0;
      return b;
    }
    void main() {
      vec2 u = fxPx(uSize);
      float d = length(u), Rp = uR * 16.0;
      if (d > Rp + 2.0) discard;
      float an = fract(atan(u.y, u.x) / 6.2831853 + 1.25);
      if (an > uReveal) discard;
      float th = fxBayer(gl_FragCoord.xy);
      float v = 0.0;
      float r2 = Rp - 9.0, r3 = Rp * 0.62, r4 = Rp * 0.30;
      if (abs(d - Rp) < 1.0) v = 3.0;
      else if (abs(d - (Rp - 2.5)) < 0.5) v = 2.0;
      if (uStyle < 0.5) {
        if (abs(d - r2) < 0.6) v = max(v, 2.0);
        if (abs(d - r3) < 0.8) v = max(v, 3.0);
        if (abs(d - r4) < 0.6) v = max(v, 2.0);
        if (d > r2 + 0.5 && d < Rp - 3.0) {
          float circ = Rp * 6.2831853, N = max(8.0, floor(circ / 12.0));
          float aa = fract(an + uT * uSpin), cell = floor(aa * N);
          float lx = (aa * N - cell) * (circ / N), ly = d - (r2 + 0.5);
          float band = (Rp - 3.0) - (r2 + 0.5);
          vec2 g = floor(vec2(lx - (circ / N - 5.0) * 0.5, ly - (band - 5.0) * 0.5));
          if (g.x >= 0.0 && g.x < 5.0 && g.y >= 0.0 && g.y < 5.0 && glyph(cell, g) > 0.5)
            v = max(v, 2.0 + step(0.8, fract(uT * 1.7 + cell * 0.37)));
        }
        float rot = -uT * uSpin * 6.2831853 * 1.6, c = cos(rot), s = sin(rot);
        vec2 q = vec2(c * u.x - s * u.y, s * u.x + c * u.y);
        if (d < r3) for (int k = 0; k < 6; k++) {
          float ang = float(k) * 1.0471976 + 0.5235988;
          if (abs(dot(q, vec2(cos(ang), sin(ang))) - r3 * 0.5) < 0.6) v = max(v, 2.0);
        }
        if (d > r4 && d < r3) for (int k = 0; k < 6; k++) {
          float ang = float(k) * 1.0471976 - rot;
          vec2 n = vec2(-sin(ang), cos(ang));
          if (abs(dot(u, n)) < 0.55 && dot(u, vec2(cos(ang), sin(ang))) > 0.0) v = max(v, 1.0);
        }
        if (abs(d - 4.0) < 0.6 || d < 1.6) v = max(v, 3.0);
      } else {
        float aa = fract(an + uT * uSpin);
        if (d > Rp - 6.0 && d < Rp - 3.0 && fract(aa * 16.0) < 0.35) v = max(v, 2.0);
        if (abs(d - Rp * 0.5) < 0.6) v = max(v, 2.0);
        if (d < Rp - 3.0 && th < 0.09 + 0.1 * uPulse) v = max(v, 1.0);
      }
      if (v < 0.5 && d < Rp && th < 0.05 + 0.08 * uPulse) v = 1.0;
      if (uReveal < 1.0 && uReveal - an < 0.025 && abs(d - Rp) < 3.0) v = 3.0;
      if (v < 0.5 || th >= uAlpha) discard;
      vec3 col = v > 2.5 ? uC2 : v > 1.5 ? uC1 : uC0;
      if (uPulse > 0.0 && v > 1.5 && th < uPulse * 0.5) col = vec3(1.0, 0.98, 0.9);
      gl_FragColor = vec4(col, 1.0);
    }`;

  /** Eclipse → sol (de pie, en el cielo). uMode: 0 nada · 1 eclipse · 2 sol. */
  const SKY_FS = GL_COMMON + FIRE_GLSL + `
    uniform vec2 uSize; uniform float uR, uT, uMode, uAlpha, uSeed;
    void main() {
      vec2 u = fxPx(uSize);
      float Rp = uR * 16.0, d = length(u) / Rp, a = atan(u.y, u.x);
      float th = fxBayer(gl_FragCoord.xy);
      float ecl = clamp(uMode, 0.0, 1.0), sun = clamp(uMode - 1.0, 0.0, 1.0);
      vec3 col;
      if (d < 1.0) {
        if (ecl <= 0.0) discard;
        float n = fxN(u * 0.16 + vec2(uT * 0.7, -uT * 0.45)) * 0.6 + fxN(u * 0.42 - uT * 1.1) * 0.4;
        float heat = n * (1.0 - d * d * 0.5) + 0.25;
        float burn = (sun > 0.0 && 1.0 - d < sun * 1.25 + (n - 0.5) * 0.35) ? 1.0 : 0.0;
        if (burn > 0.5) col = fxFire(floor(heat * 6.0 + th) / 6.0);
        else col = d > 0.92 ? vec3(0.97, 0.66, 0.22) : vec3(0.05, 0.03, 0.08);
        if (ecl < 1.0 && th > ecl * 1.2) discard;
      } else {
        float rays = 0.55 + 0.45 * fxN(vec2(a * 5.0 + uSeed, uT * 0.9));
        float cor = (1.0 - smoothstep(1.0, 1.0 + 0.62 * rays, d)) * ecl;
        float sp = pow(abs(cos(a * 4.0 + 0.4)), 80.0) * (1.0 - smoothstep(1.0, 2.5, d)) * ecl * (1.0 - sun);
        float fl = 0.0;
        if (sun > 0.0) { float t = fxN(vec2(a * 6.0 + uSeed, uT * 3.0 - d * 4.0)); fl = (1.0 - smoothstep(1.0, 1.08 + 0.4 * t, d)) * sun; }
        float I = max(max(cor * (1.0 - sun * 0.4), sp), fl);
        float q = floor(I * 4.0 + th) / 4.0;
        if (q < 0.25) discard;
        col = sun > 0.5 ? fxFire(0.35 + q * 0.6) : (q < 0.5 ? vec3(0.78, 0.56, 0.2) : q < 0.75 ? vec3(1.0, 0.86, 0.5) : vec3(1.0, 0.98, 0.9));
      }
      if (th >= uAlpha) discard;
      gl_FragColor = vec4(col, 1.0);
    }`;

  /** Haces de luz verticales (de pie). */
  const BEAM_FS = GL_COMMON + `
    uniform vec2 uSize; uniform float uT, uAlpha, uSeed; uniform vec3 uC;
    void main() {
      vec2 u = floor(vUv * uSize * 16.0);
      float th = fxBayer(gl_FragCoord.xy);
      float n = fxN(vec2(u.x * 0.32 + uSeed, uT * 1.3)) * 0.7 + fxN(vec2(u.x * 0.9 - uSeed, uT * 2.1)) * 0.3;
      float beam = smoothstep(0.5, 0.78, n);
      float ex = 1.0 - abs(vUv.x - 0.5) * 2.0;
      float I = beam * (0.25 + 0.75 * vUv.y) * smoothstep(0.0, 0.3, ex) * uAlpha;
      if (th >= I) discard;
      gl_FragColor = vec4(uC, 1.0);
    }`;

  /** Bola de fuego que se expande, sube y termina en humo. */
  const BLAST_FS = GL_COMMON + FIRE_GLSL + `
    uniform vec2 uSize; uniform float uR, uLife, uSeed, uT;
    void main() {
      vec2 u = fxPx(uSize);
      float th = fxBayer(gl_FragCoord.xy);
      float grow = 1.0 - pow(1.0 - clamp(uLife / 0.16, 0.0, 1.0), 3.0);
      float R = uR * 16.0 * (0.3 + 0.7 * grow);
      u.y -= uLife * uR * 16.0 * 0.4;
      float n = fxN(u * 0.11 + uSeed + vec2(0.0, uT * 1.6)) * 0.65 + fxN(u * 0.28 - uT * 2.2) * 0.35;
      float d = length(u) / R + (n - 0.5) * 0.5;
      if (d > 1.0) discard;
      float cool = clamp((uLife - 0.1) / 0.5, 0.0, 1.0);
      if (uLife > 0.4 && n * 0.8 + th * 0.4 < (uLife - 0.4) / 0.6 * 1.25) discard;
      float heat = (1.0 - d) * (1.2 - cool) + n * 0.3 - cool * 0.45;
      vec3 col;
      if (heat < 0.22 && cool > 0.25) {
        float g = fxN(u * 0.35 + uT * 0.8) + th * 0.25;
        col = g > 0.75 ? vec3(0.45, 0.39, 0.36) : g > 0.45 ? vec3(0.3, 0.25, 0.23) : vec3(0.18, 0.15, 0.14);
      } else col = fxFire(floor(clamp(heat, 0.0, 1.0) * 6.0 + th) / 6.0);
      gl_FragColor = vec4(col, 1.0);
    }`;

  /** Onda en el suelo (anillo que se expande). */
  const SHOCK_FS = GL_COMMON + `
    uniform vec2 uSize; uniform float uRad, uW, uAlpha; uniform vec3 uC1, uC2;
    void main() {
      vec2 u = fxPx(uSize);
      float dd = abs(length(u) - uRad * 16.0);
      if (dd > uW) discard;
      if (fxBayer(gl_FragCoord.xy) >= uAlpha) discard;
      gl_FragColor = vec4(dd < uW * 0.45 ? uC2 : uC1, 1.0);
    }`;

  /** Cráter quemado con grietas de lava que se enfrían. */
  const CRATER_FS = GL_COMMON + FIRE_GLSL + `
    uniform vec2 uSize; uniform float uR, uHeat, uAlpha, uSeed, uT;
    void main() {
      vec2 u = fxPx(uSize);
      float Rp = uR * 16.0, d = length(u) / Rp, a = atan(u.y, u.x);
      float th = fxBayer(gl_FragCoord.xy);
      float n = fxN(u * 0.13 + uSeed);
      float edge = 1.0 + (n - 0.5) * 0.4;
      if (d > edge) discard;
      if (d > 0.82 * edge && th < (d / edge - 0.82) / 0.18) discard;
      vec3 col = d < 0.45 * edge ? vec3(0.07, 0.05, 0.05) : d < 0.72 * edge ? vec3(0.15, 0.11, 0.09) : vec3(0.26, 0.19, 0.14);
      float cr = abs(fract(a / 6.2831853 * 9.0 + fxN(vec2(d * 5.0, uSeed)) * 0.7) - 0.5);
      float crack = step(cr, 0.03 + 0.03 * (1.0 - d)) * step(0.12, d) * step(d, 0.9 * edge);
      float pool = step(d, 0.24 + 0.08 * n);
      float hot = (crack + pool) * uHeat;
      if (hot > 0.0) {
        float f = hot * (0.75 + 0.25 * fxN(u * 0.4 + uT * 1.5));
        col = fxFire(floor(f * 5.0 + th) / 5.0 * 0.95);
      }
      if (th >= uAlpha) discard;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // ════════════════════════════════════════════════════════════════════
  // 3. Sprites pixel (lienzo): llamas, escombros, brasas, humo
  // ════════════════════════════════════════════════════════════════════
  const TEXC = new Map();
  function tex(key, w, h, draw) {
    if (TEXC.has(key)) return TEXC.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    const v = { t, w, h }; TEXC.set(key, v); return v;
  }
  const dot = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  const SPR = {
    /** 4 cuadros de llama, 9 × 14 px. */
    flame(f) {
      return tex('fx-flame' + f, 9, 14, g => {
        const F = PAL.fuego, r = rngOf(91 + f * 17);
        for (let y = 0; y < 14; y++) for (let x = 0; x < 9; x++) {
          const k = y / 13, half = 1 + k * 3.2 + Math.sin(y * 0.9 + f * 1.7) * 0.7 * (1 - k);
          const cx = 4 + Math.sin(y * 0.55 + f * 1.3) * (1 - k) * 1.3, dx = Math.abs(x - cx);
          if (dx > half || (y < 3 && r() < 0.35)) continue;
          const hot = (1 - dx / (half + 0.01)) * 0.7 + k * 0.45;
          dot(g, x, y, hot > 0.95 ? F[5] : hot > 0.78 ? F[4] : hot > 0.58 ? F[3] : hot > 0.38 ? F[2] : F[1]);
        }
      });
    },
    chunk(kind) {
      return tex('fx-chunk' + kind, 7, 6, g => {
        const grass = ['#3e7a2a', '#5aa838', '#8ad45a'], dirt = ['#3a2614', '#6a4626', '#94683c'], rock = ['#3a3a44', '#6a6a76', '#9a9aa6'];
        const top = kind === 0 ? grass : kind === 1 ? dirt : rock, side = kind === 2 ? rock : dirt, w = kind === 1 ? 6 : 7;
        for (let y = 0; y < 6; y++) for (let x = 0; x < w; x++) {
          if ((x === 0 || x === w - 1) && (y === 0 || y === 5)) continue;
          const c = y < 2 ? (y === 0 ? top[2] : top[1]) : (x === w - 1 || y === 5 ? side[0] : x === 0 ? side[2] : side[1]);
          dot(g, x, y, c);
        }
      });
    },
    ember(c) { return tex('fx-ember' + c, 2, 2, g => { g.fillStyle = c; g.fillRect(0, 0, 2, 2); }); },
    smoke() {
      return tex('fx-smoke', 14, 12, g => {
        const B = [[7, 7, 5], [4, 8, 3.6], [10, 8, 3.6], [6, 4.5, 3.2], [9, 5, 2.8]];
        for (let y = 0; y < 12; y++) for (let x = 0; x < 14; x++) {
          let k = -1; for (const b of B) { const d = Math.hypot(x - b[0], y - b[1]) / b[2]; if (d <= 1) k = Math.max(k, 1 - d); }
          if (k < 0) continue; dot(g, x, y, k > 0.55 ? PAL.ceniza[2] : k > 0.25 ? PAL.ceniza[1] : PAL.ceniza[0]);
        }
      });
    }
  };

  // ════════════════════════════════════════════════════════════════════
  // 4. Sonido sintetizado (bus de efectos del motor)
  // ════════════════════════════════════════════════════════════════════
  class Sfx {
    constructor(app) { this.app = app; this.noise = null; this.live = new Set(); }
    ctx() { const a = this.app.audio; return a && a.ctx && a.buses && a.ctx.state === 'running' ? a.ctx : null; }
    out() { return this.app.audio.buses.sfx; }
    noiseBuf(c) {
      if (this.noise) return this.noise;
      const n = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), r = rngOf(777);
      for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
      return (this.noise = b);
    }
    env(c, g, t0, a, peak, hold, rel) {
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.setValueAtTime(peak, t0 + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + hold + rel);
    }
    track(src, stopAt) { this.live.add(src); src.onended = () => this.live.delete(src); try { src.stop(stopAt); } catch (_) { /* ya parado */ } }
    /** Acorde brillante que sube (al lanzar). */
    cast() {
      const c = this.ctx(); if (!c) return; const t = c.currentTime;
      [392, 494, 587, 784].forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = i % 2 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(f * 0.5, t + i * 0.06); o.frequency.exponentialRampToValueAtTime(f, t + i * 0.06 + 0.5);
        this.env(c, g, t + i * 0.06, 0.04, 0.09, 0.35, 0.6); o.connect(g).connect(this.out()); o.start(t + i * 0.06); this.track(o, t + 1.6);
      });
    }
    /** Zumbido grave que crece (eclipse). Devuelve una función para cortarlo de golpe. */
    drone(dur) {
      const c = this.ctx(); if (!c) return () => {}; const t = c.currentTime;
      const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = 55; o2.frequency.value = 55.6;
      f.type = 'lowpass'; f.frequency.setValueAtTime(120, t); f.frequency.exponentialRampToValueAtTime(900, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + dur);
      o.connect(f); o2.connect(f); f.connect(g).connect(this.out()); o.start(t); o2.start(t);
      this.track(o, t + dur + 3); this.track(o2, t + dur + 3);
      return () => { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.03); try { o.stop(n + 0.05); o2.stop(n + 0.05); } catch (_) { /* nada */ } };
    }
    noiseHit(t, dur, f0, f1, q, peak, type = 'bandpass') {
      const c = this.ctx(); if (!c) return;
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf(c); s.loop = true; f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      this.env(c, g, t, 0.02, peak, dur * 0.4, dur * 0.6); s.connect(f).connect(g).connect(this.out()); s.start(t); this.track(s, t + dur + 0.1);
    }
    ignite() { const c = this.ctx(); if (!c) return; this.noiseHit(c.currentTime, 0.45, 300, 5200, 1.2, 0.22); }
    fall(dur) {
      const c = this.ctx(); if (!c) return; const t = c.currentTime;
      this.noiseHit(t, dur, 2400, 180, 2.5, 0.2);
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
      o.frequency.setValueAtTime(1300, t); o.frequency.exponentialRampToValueAtTime(140, t + dur);
      this.env(c, g, t, 0.05, 0.05, dur * 0.7, dur * 0.25); o.connect(g).connect(this.out()); o.start(t); this.track(o, t + dur + 0.1);
    }
    boom(big = 1) {
      const c = this.ctx(); if (!c) return; const t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(90 * big, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
      this.env(c, g, t, 0.005, 0.55 * big, 0.08, 1.2); o.connect(g).connect(this.out()); o.start(t); this.track(o, t + 1.5);
      this.noiseHit(t, 1.1, 1800, 90, 0.6, 0.45 * big, 'lowpass');
      this.noiseHit(t + 0.02, 0.25, 6000, 2000, 0.8, 0.18 * big);
    }
    crackle(dur) {
      const c = this.ctx(); if (!c) return; const t0 = c.currentTime, r = rngOf(4242);
      for (let i = 0; i < dur * 9; i++) this.noiseHit(t0 + r() * dur, 0.05 + r() * 0.06, 2500 + r() * 3000, 900, 3, 0.04 + r() * 0.05 * (1 - i / (dur * 9)));
    }
    stopAll() { for (const s of this.live) { try { s.stop(); } catch (_) { /* nada */ } } this.live.clear(); }
  }

  // ════════════════════════════════════════════════════════════════════
  // 5. Motor de efectos
  // ════════════════════════════════════════════════════════════════════
  const STYLE = `
  #tm-cine{position:fixed;inset:0;z-index:27;pointer-events:none}
  #tm-cine i{position:absolute;left:0;right:0;height:9vh;background:#05030a;transition:transform .28s cubic-bezier(.2,.8,.2,1)}
  #tm-cine i.t{top:0;transform:translateY(-100%)} #tm-cine i.b{bottom:0;transform:translateY(100%)}
  #tm-cine.on i{transform:none}
  #tm-cine-title{position:fixed;left:50%;top:70%;z-index:41;pointer-events:none;text-align:center;transform:translate(-50%,-50%) scale(1.25);opacity:0;transition:opacity .22s,transform .35s cubic-bezier(.2,1.4,.3,1)}
  #tm-cine-title.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
  #tm-cine-title b{display:block;font:700 clamp(34px,11vw,58px)/1 var(--font-label);letter-spacing:.08em;color:var(--fx-c2,#fff2b8);
    text-shadow:0 4px 0 var(--fx-c0,#3a1606),3px 0 0 var(--fx-c0,#3a1606),-3px 0 0 var(--fx-c0,#3a1606),0 -3px 0 var(--fx-c0,#3a1606),0 0 22px var(--fx-c1,#f0a030)}
  #tm-cine-title small{display:inline-block;margin-top:8px;padding:3px 10px;font:700 11px/1.4 var(--font-label);letter-spacing:.12em;color:#fff;background:rgba(5,3,10,.72);border:2px solid var(--fx-c1,#f0a030)}
  body.tm-cine-dim #hud,body.tm-cine-dim #tm-skills,body.tm-cine-dim #tm-oficio,body.tm-cine-dim #tm-combo,body.tm-cine-dim #tm-ult{opacity:.28;transition:opacity .25s}
  #hud,#tm-skills,#tm-oficio,#tm-combo{transition:opacity .4s}
  `;

  class FX {
    constructor(app) {
      this.app = app; this.list = []; this.view = null; this.t = 0; this.scale = 1; this.freezeUntil = 0;
      this.trauma = 0; this.traumaHold = 0; this.pan = { x: 0, y: 0, tx: 0, ty: 0, k: 0 };
      this.lights = []; this.amb = { k: 1, tint: [1, 1, 1] };
      this.post = { grade: 0, c: [v3(PAL.eclipse[0]), v3(PAL.eclipse[1]), v3(PAL.eclipse[2])], flash: 0, flashC: v3('#fffbe8'), shock: null };
      this.tracks = [];   // animaciones de parámetros (tinte, luz, temblor…)
      this.sfx = new Sfx(app); this.stats = { spawned: 0, peak: 0, frames: 0, ms: 0, msMax: 0, postOk: false, warm: false };
      this.mats = {}; this.geo = new THREE.PlaneGeometry(1, 1); this.geoFlat = new THREE.PlaneGeometry(1, 1); this.geoFlat.rotateX(-Math.PI / 2);
      this.ui(); this.hook();
      root.__TM_FX__ = this;
    }
    reduced() {
      const t = nowS(); if (t - (this._rdT || -9) > 1) { this._rdT = t; this._rd = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
      return this._rd;
    }
    scene() { const v = this.app.view; return v && v.scene; }
    clock() { return this.t; }

    // ── Integración con el motor ──
    hook() {
      const a = this.app, self = this;
      const render = a._render;
      a._render = function () {
        const r = render.apply(a, arguments);
        if (a.pr && !a.pr.__tmFxPatched) self.patch(a.pr);
        return r;
      };
    }
    patch(pr) {
      pr.__tmFxPatched = true;
      this.patchPost(pr);
      const self = this, fn = pr.render;
      let last = nowS();
      pr.render = function () {
        const t = nowS(), dt = Math.min(0.05, Math.max(0, t - last)); last = t;
        const t0 = root.performance ? root.performance.now() : 0;
        let undo = null;
        try { self.frame(dt); undo = self.apply(pr); } catch (e) { self.fail(e); }
        const ms = (root.performance ? root.performance.now() : 0) - t0;
        if (self.list.length) { self.stats.frames++; self.stats.ms += ms; self.stats.msMax = Math.max(self.stats.msMax, ms); }
        try { return fn.apply(pr, arguments); } finally { if (undo) undo(); }
      };
    }
    /** Agrega tinte, destello y onda al filtro final del motor (mismo tramado 4×4). */
    patchPost(pr) {
      const P = pr.post; if (!P || !P.fragmentShader || !P.uniforms) return;
      const src = P.fragmentShader, A = 'vec3 c = texture2D(tDiffuse, (p + 0.5) / uSize).rgb;', B = 'gl_FragColor = vec4(c, 1.0);';
      if (src.indexOf(A) < 0 || src.indexOf(B) < 0 || src.indexOf('bayer4') < 0) return;
      Object.assign(P.uniforms, {
        uFxGrade: { value: 0 }, uFxC0: { value: new THREE.Vector3() }, uFxC1: { value: new THREE.Vector3() }, uFxC2: { value: new THREE.Vector3() },
        uFxFlash: { value: 0 }, uFxFlashC: { value: new THREE.Vector3(1, 1, 1) }, uFxShock: { value: new THREE.Vector4(0, 0, 0, 0) }
      });
      P.fragmentShader = src
        .replace('uniform float uDark;', 'uniform float uDark; uniform float uFxGrade; uniform vec3 uFxC0; uniform vec3 uFxC1; uniform vec3 uFxC2; uniform float uFxFlash; uniform vec3 uFxFlashC; uniform vec4 uFxShock;')
        .replace(A, `vec2 sp = p;
          if (uFxShock.w != 0.0) { vec2 dd = p - uFxShock.xy; float L = length(dd) + 0.001; float band = 1.0 - clamp(abs(L - uFxShock.z) / 9.0, 0.0, 1.0); sp = floor(p - dd / L * band * uFxShock.w); }
          vec3 c = texture2D(tDiffuse, (sp + 0.5) / uSize).rgb;`)
        .replace(B, `if (uFxGrade > 0.0) {
            float th = bayer4(p), l = dot(c, vec3(0.299, 0.587, 0.114));
            float lq = clamp(floor(l * 1.25 * 6.0 + th) / 6.0, 0.0, 1.0);
            vec3 g = lq < 0.5 ? mix(uFxC0, uFxC1, lq * 2.0) : mix(uFxC1, uFxC2, (lq - 0.5) * 2.0);
            c = mix(c, g, clamp(floor(uFxGrade * 4.0 + th) / 4.0, 0.0, 1.0));
          }
          if (uFxFlash > 0.0) { float th2 = bayer4(p + 2.0); c = mix(c, uFxFlashC, clamp(floor(uFxFlash * 4.0 + th2) / 4.0, 0.0, 1.0)); }
          ${B}`);
      P.needsUpdate = true;
      this.postOk = true; this.stats.postOk = true;
    }
    /** Antes de dibujar: luz, cámara y filtro. Devuelve cómo deshacerlo después del cuadro. */
    apply(pr) {
      const v = this.app.view, rig = v && v.rig, cam = pr.camera, undo = [];
      // Luz ambiente y luces de colores
      if (rig && (this.amb.k !== 1 || this.lights.length)) {
        const A = rig.uAmbient.value, S = rig.uSunColor.value, ax = A.x, ay = A.y, az = A.z, sx = S.x, sy = S.y, sz = S.z;
        const k = this.amb.k, T = this.amb.tint;
        A.set(ax * k * T[0], ay * k * T[1], az * k * T[2]); S.set(sx * k * T[0], sy * k * T[1], sz * k * T[2]);
        const n0 = rig.uLightCount.value; let n = n0;
        const pos = rig.uLightPos.value, col = rig.uLightCol.value, saved = [];
        const ls = this.lights.slice().sort((p, q) => q.i - p.i);
        for (const L of ls) {
          if (L.i <= 0.01) continue;
          const idx = n < 8 ? n++ : 7;   // si no hay sitio, reemplaza la luz menos importante
          saved.push([idx, pos[idx].clone(), col[idx].clone()]);
          pos[idx].set(L.x, L.z, L.y, L.r); col[idx].set(L.c[0] * L.i, L.c[1] * L.i, L.c[2] * L.i);
        }
        rig.uLightCount.value = n;
        undo.push(() => { A.set(ax, ay, az); S.set(sx, sy, sz); for (let i = saved.length - 1; i >= 0; i--) { pos[saved[i][0]].copy(saved[i][1]); col[saved[i][0]].copy(saved[i][2]); } rig.uLightCount.value = n0; });
      }
      // Cámara: paneo (mover la cámara lo mismo que el punto en el suelo lo centra) + temblor, en múltiplos de 1 px
      if (cam) {
        const red = this.reduced() ? 0.25 : 1, sh = Math.min(1, this.trauma) ** 2 * red, t = nowS();
        const ox = Math.round((this.pan.x + sh * 0.6 * (Math.sin(t * 61.3) * 0.6 + Math.sin(t * 37.1 + 1.3) * 0.4)) * 16) / 16;
        const oy = Math.round(sh * 0.6 * (Math.sin(t * 53.7 + 2.1) * 0.6 + Math.sin(t * 29.3) * 0.4) * 16) / 16;
        const oz = Math.round(this.pan.y * 16) / 16;
        if (ox || oy || oz) { cam.position.x += ox; cam.position.y += oy; cam.position.z += oz; cam.updateMatrixWorld(); undo.push(() => { cam.position.x -= ox; cam.position.y -= oy; cam.position.z -= oz; cam.updateMatrixWorld(); }); }
      }
      // Filtro final
      if (this.postOk) {
        const U = pr.post.uniforms, P = this.post, red = this.reduced() ? 0.4 : 1;
        U.uFxGrade.value = clamp(P.grade, 0, 1);
        U.uFxC0.value.copy(P.c[0]); U.uFxC1.value.copy(P.c[1]); U.uFxC2.value.copy(P.c[2]);
        U.uFxFlash.value = clamp(P.flash * red, 0, 1); U.uFxFlashC.value.copy(P.flashC);
        const s = P.shock;
        if (s && cam) {
          const q = new THREE.Vector3(s.x, s.z, s.y).project(cam);
          U.uFxShock.value.set((q.x * 0.5 + 0.5) * pr.iw, (q.y * 0.5 + 0.5) * pr.ih, s.rad, s.str * red);
        } else U.uFxShock.value.set(0, 0, 0, 0);
      }
      return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
    }
    fail(e) { if (this._f) return; this._f = true; console.error('Efectos beta:', e); setTimeout(() => { this._f = false; }, 4000); }

    // ── Cuadro a cuadro ──
    frame(dt) {
      if (this.app.view !== this.view) { this.clear(); this.view = this.app.view; }
      if (!this.stats.warm && !this._warmTried && this.scene()) { this._warmTried = true; try { this.warm(); } catch (_) { /* se compilarán al usarlos */ } }
      const frozen = this.freezeUntil > nowS();
      const fdt = dt * (frozen ? 0.04 : this.scale);
      this.t += fdt;
      for (let i = this.tracks.length - 1; i >= 0; i--) {
        const k = this.tracks[i]; k.e += dt;
        try { k.fn(clamp(k.e / k.d, 0, 1), dt); } catch (e) { this.fail(e); }
        if (k.e >= k.d) this.tracks.splice(i, 1);
      }
      this.trauma = Math.max(0, this.trauma - dt * (this.traumaHold > 0 ? 0 : 1.6)); this.traumaHold = Math.max(0, this.traumaHold - dt);
      this.pan.x += (this.pan.tx - this.pan.x) * Math.min(1, dt * 6); this.pan.y += (this.pan.ty - this.pan.y) * Math.min(1, dt * 6);
      for (let i = this.list.length - 1; i >= 0; i--) {
        const o = this.list[i], k = (this.t - o.t0) / o.dur;
        if (k >= 1 || o.dead) { this.kill(o); this.list.splice(i, 1); continue; }
        if (k >= 0) try { o.upd(o, k, fdt); } catch (e) { this.fail(e); o.dead = true; }
      }
      this.stats.peak = Math.max(this.stats.peak, this.list.length);
    }
    /** Anima un valor en el tiempo real (no se congela con la pausa dramática). */
    track(d, fn) { const k = { e: 0, d: Math.max(0.001, d), fn }; this.tracks.push(k); return k; }
    clear() {
      for (const o of this.list) this.kill(o); this.list.length = 0; this.tracks.length = 0; this.lights.length = 0;
      this.amb.k = 1; this.amb.tint = [1, 1, 1]; this.post.grade = 0; this.post.flash = 0; this.post.shock = null; this.trauma = 0; this.pan.tx = this.pan.ty = 0;
      this.cine(false); this.sfx.stopAll();
    }
    add(o) {
      if (this.list.length > 360) { const old = this.list.shift(); this.kill(old); }
      o.t0 = o.t0 === undefined ? this.t : o.t0; this.list.push(o); this.stats.spawned++; return o;
    }
    kill(o) { if (!o || !o.m) return; const sc = this.scene(); if (sc) sc.remove(o.m); if (o.ownMat) o.m.material.dispose(); o.m = null; }
    mesh(mat, flat, w, h, order) {
      const m = new THREE.Mesh(flat ? this.geoFlat : this.geo, mat); m.scale.set(w, flat ? 1 : h, flat ? h : 1);
      m.renderOrder = order; m.frustumCulled = false;
      const sc = this.scene(); if (sc) sc.add(m); return m;
    }
    shader(name, fs, uniforms, o = {}) {
      if (!this.mats[name]) this.mats[name] = new THREE.ShaderMaterial({ uniforms, vertexShader: GL_VERT, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: o.depthTest !== false });
      const m = this.mats[name].clone();   // mismo programa: sin recompilar
      for (const k in uniforms) m.uniforms[k] = { value: uniforms[k].value && uniforms[k].value.clone ? uniforms[k].value.clone() : uniforms[k].value };
      return m;
    }
    basic(t) { return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.4, depthWrite: false }); }
    surface(x, y) { const T = this.app.terrain, z = T && T.surfaceAt ? T.surfaceAt(x, y) : 0; return z === z ? z : 0; }

    // ════ Piezas ════
    /** Círculo de runas en el suelo. o: {x,y,z,r,pal:[c0,c1,c2],dur,draw,spin,style,seed,follow:()=>{x,y,z}} */
    runes(o) {
      const S = o.r * 2 + 0.5, pal = o.pal || PAL.oro.slice(1);
      const mat = this.shader('runes', RUNE_FS, {
        uSize: { value: new THREE.Vector2(S, S) }, uR: { value: o.r }, uT: { value: 0 }, uReveal: { value: 0 }, uAlpha: { value: 1 }, uSpin: { value: o.spin || 0.04 },
        uSeed: { value: (o.seed || 1) % 97 }, uPulse: { value: 0 }, uStyle: { value: o.style || 0 }, uC0: { value: v3(pal[0]) }, uC1: { value: v3(pal[1]) }, uC2: { value: v3(pal[2]) }
      });
      const m = this.mesh(mat, true, S, S, 3), h = { x: o.x, y: o.y, z: o.z, alpha: 1, pulse: 0, gone: false };
      placeFlat(m, o.x, o.z, o.y, 0.045);
      this.add({ m, ownMat: true, dur: o.dur, upd: (q, k) => {
        if (o.follow && !h.locked) { const p = o.follow(); if (p) { h.x = p.x; h.y = p.y; h.z = p.z; } }
        placeFlat(q.m, h.x, h.z, h.y, 0.045);
        const U = q.m.material.uniforms, el = k * o.dur;
        U.uT.value = this.t; U.uReveal.value = o.draw ? easeOut(el / o.draw) : 1; U.uPulse.value = h.pulse;
        U.uAlpha.value = h.alpha * (k > 0.9 ? 1 - (k - 0.9) / 0.1 : 1);
        if (h.gone) q.dead = true;
      } });
      return h;
    }
    /** Eclipse/sol en el cielo. Devuelve un manejador con {x,y,h,r,mode,alpha}. */
    sky(o) {
      const S = o.r * 5.2;
      const mat = this.shader('sky', SKY_FS, { uSize: { value: new THREE.Vector2(S, S) }, uR: { value: o.r }, uT: { value: 0 }, uMode: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: (o.seed || 1) % 53 } }, { depthTest: false });
      const m = this.mesh(mat, false, S, S, 60), h = { x: o.x, y: o.y, z: o.z, h: o.h, r: o.r, mode: 0, alpha: 1, gone: false };
      this.add({ m, ownMat: true, dur: o.dur, upd: (q) => {
        const U = q.m.material.uniforms, sc = h.r / o.r;
        q.m.scale.set(S * sc, S * sc, 1); U.uR.value = o.r; U.uT.value = this.t; U.uMode.value = h.mode; U.uAlpha.value = h.alpha;
        placeUp(q.m, h.x, h.z + h.h, h.y, 2);
        if (h.gone) q.dead = true;
      } });
      return h;
    }
    /** Haces de luz desde el cielo hasta el suelo. */
    beams(o) {
      const mat = this.shader('beam', BEAM_FS, { uSize: { value: new THREE.Vector2(o.w, o.h) }, uT: { value: 0 }, uAlpha: { value: 0 }, uSeed: { value: (o.seed || 1) % 31 }, uC: { value: v3(o.c || '#fff0b8') } }, { depthTest: false });
      const m = this.mesh(mat, false, o.w, o.h, 58), h = { x: o.x, y: o.y, z: o.z, alpha: 0, gone: false };
      this.add({ m, ownMat: true, dur: o.dur, upd: (q) => {
        const U = q.m.material.uniforms; U.uT.value = this.t; U.uAlpha.value = h.alpha;
        placeUp(q.m, h.x, h.z + o.h * 0.5, h.y, 1.5);
        if (h.gone) q.dead = true;
      } });
      return h;
    }
    blast(x, y, z, r, o = {}) {
      const S = r * 2.6, life = o.life || 1.1;
      const mat = this.shader('blast', BLAST_FS, { uSize: { value: new THREE.Vector2(S, S) }, uR: { value: r }, uLife: { value: 0 }, uSeed: { value: (o.seed || 3) % 41 }, uT: { value: 0 } }, { depthTest: false });
      const m = this.mesh(mat, false, S, S, 59); placeUp(m, x, z + r * 0.55, y, 2.2);
      this.add({ m, ownMat: true, dur: life, upd: (q, k) => { const U = q.m.material.uniforms; U.uLife.value = k; U.uT.value = this.t; } });
    }
    shock(x, y, z, r0, r1, dur, o = {}) {
      const S = r1 * 2 + 1, pal = o.pal || [PAL.oro[2], PAL.oro[3]];
      const mat = this.shader('shock', SHOCK_FS, { uSize: { value: new THREE.Vector2(S, S) }, uRad: { value: r0 }, uW: { value: o.w || 2.2 }, uAlpha: { value: 1 }, uC1: { value: v3(pal[0]) }, uC2: { value: v3(pal[1]) } });
      const m = this.mesh(mat, true, S, S, 3); placeFlat(m, x, z, y, 0.05);
      this.add({ m, ownMat: true, t0: this.t + (o.delay || 0), dur: dur, upd: (q, k) => { const U = q.m.material.uniforms; U.uRad.value = lerp(r0, r1, easeOut(k)); U.uAlpha.value = 1 - k * k; U.uW.value = (o.w || 2.2) * (1 - k * 0.5); } });
    }
    crater(x, y, z, r, dur, o = {}) {
      const S = r * 2.6;
      const mat = this.shader('crater', CRATER_FS, { uSize: { value: new THREE.Vector2(S, S) }, uR: { value: r }, uHeat: { value: 1 }, uAlpha: { value: 1 }, uSeed: { value: (o.seed || 5) % 61 }, uT: { value: 0 } });
      const m = this.mesh(mat, true, S, S, 2); placeFlat(m, x, z, y, 0.035);
      const cool = o.cool || dur * 0.55;
      this.add({ m, ownMat: true, dur, upd: (q, k) => {
        const U = q.m.material.uniforms, el = k * dur; U.uT.value = this.t;
        U.uHeat.value = clamp(1 - el / cool, 0, 1) ** 0.7; U.uAlpha.value = k > 0.85 ? 1 - (k - 0.85) / 0.15 : clamp(el / 0.08, 0, 1);
      } });
    }
    /** Campo de llamas que se enciende desde el centro hacia fuera. */
    flames(x, y, z, r, dur, o = {}) {
      const rnd = rngOf(o.seed || 7), n = o.n || Math.round(10 + r * r * 2.2), spread = o.spread || 1;
      const fr = [0, 1, 2, 3].map(i => SPR.flame(i)), self = this;
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d, fz = this.surface(fx, fy);
        const delay = (d / Math.max(0.1, r)) * spread + rnd() * 0.15, life = dur * (0.6 + rnd() * 0.4), ph = Math.floor(rnd() * 4), sz = 0.7 + rnd() * 0.6;
        const mat = this.basic(fr[ph].t), m = this.mesh(mat, false, 9 / 16 * sz, 14 / 16 * sz, 5);
        m.geometry = this.geoUp || (this.geoUp = (() => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; })());
        m.visible = false; placeUp(m, fx, fz, fy, 0.3);
        this.add({ m, ownMat: true, t0: this.t + delay, dur: life, upd(q, k) {
          q.m.visible = true;
          const f = (Math.floor(self.t * 10 + ph) % 4); if (q.f !== f) { q.f = f; q.m.material.map = fr[f].t; }
          const grow = clamp(k * life / 0.18, 0, 1), die = k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1;
          q.m.scale.set(9 / 16 * sz * (0.6 + 0.4 * grow), 14 / 16 * sz * grow * die, 1);
        } });
      }
    }
    /** Trozos de suelo que salen volando y caen. */
    debris(x, y, z, n, o = {}) {
      const rnd = rngOf(o.seed || 11), pow = o.power || 1, self = this;
      for (let i = 0; i < n; i++) {
        const kind = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2, a = rnd() * TAU, sp = (1.4 + rnd() * 3.2) * pow, vh = (3.5 + rnd() * 5) * pow, sz = 0.7 + rnd() * 0.7;
        const t = SPR.chunk(kind), m = this.mesh(this.basic(t.t), false, t.w / 16 * sz, t.h / 16 * sz, 5);
        const p = { x, y, h: 0.1 }, v = { x: Math.cos(a) * sp, y: Math.sin(a) * sp * 0.75, h: vh }, life = 1.8 + rnd() * 1.4;
        this.add({ m, ownMat: true, dur: life, upd(q, k, dt) {
          if (!q.rest) {
            p.x += v.x * dt; p.y += v.y * dt; v.h -= 16 * dt; p.h += v.h * dt;
            if (p.h <= 0) { p.h = 0; if (Math.abs(v.h) > 3) { v.h = -v.h * 0.32; v.x *= 0.5; v.y *= 0.5; } else q.rest = true; }
            q.m.rotation.z = Math.round((q.spin = (q.spin || 0) + dt * (v.x > 0 ? -9 : 9)) / (Math.PI / 2)) * (Math.PI / 2) * (q.rest ? 0 : 1);
          }
          placeUp(q.m, p.x, self.surface(p.x, p.y) + p.h, p.y, 0.2);
          q.m.material.alphaTest = k > 0.75 ? 0.4 + (k - 0.75) / 0.25 * 0.6 : 0.4;
        } });
      }
    }
    embers(x, y, z, n, dur, o = {}) {
      const rnd = rngOf(o.seed || 13), cols = [PAL.fuego[3], PAL.fuego[4], PAL.fuego[2], PAL.fuego[5]], r = o.r || 1.5, self = this;
      for (let i = 0; i < n; i++) {
        const c = cols[i % 4], m = this.mesh(this.basic(SPR.ember(c).t), false, 2 / 16, 2 / 16, 6), d0 = rnd() * dur * 0.6;
        const p = { x: x + (rnd() - 0.5) * r * 2, y: y + (rnd() - 0.5) * r * 1.4, h: rnd() * 0.5 }, vh = 0.8 + rnd() * 1.6, wob = rnd() * TAU, life = 1 + rnd() * 1.6;
        m.visible = false;
        this.add({ m, ownMat: true, t0: this.t + d0, dur: life, upd(q, k, dt) { q.m.visible = !(k > 0.7 && (Math.floor(self.t * 20 + wob) % 2)); p.h += vh * dt; p.x += Math.sin(self.t * 3 + wob) * dt * 0.4; placeUp(q.m, p.x, z + 0.3 + p.h, p.y, 0.6); } });
      }
    }
    smoke(x, y, z, n, o = {}) {
      const rnd = rngOf(o.seed || 17), r = o.r || 1.5, t = SPR.smoke();
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, d = rnd() * r, px0 = x + Math.cos(a) * d, py0 = y + Math.sin(a) * d * 0.7, sz = 1 + rnd() * 1.2, life = 1.6 + rnd() * 1.6;
        const m = this.mesh(this.basic(t.t), false, 14 / 16 * sz, 12 / 16 * sz, 5);
        this.add({ m, ownMat: true, t0: this.t + rnd() * 0.3, dur: life, upd(q, k) { placeUp(q.m, px0 + Math.cos(a) * k * 0.6, z + 0.2 + k * 1.6, py0, 0.5); q.m.material.alphaTest = 0.25 + 0.7 * k; } });
      }
    }
    /** Luz de color que ilumina el mundo. h: {x,y,z,r,c:[r,g,b],i} — la animas tú. */
    light(x, y, z, r, c, i) { const L = { x, y, z, r, c, i }; this.lights.push(L); return L; }
    unlight(L) { const k = this.lights.indexOf(L); if (k >= 0) this.lights.splice(k, 1); }
    /** Temblor de cámara (trauma 0..1, se suma). */
    shake(tr, hold) { this.trauma = Math.min(1.2, this.trauma + tr); if (hold) this.traumaHold = Math.max(this.traumaHold, hold); }
    /** Congela la animación de los efectos un momento (la pausa dramática). */
    freeze(d) { this.freezeUntil = nowS() + d; }

    // ── Pantalla de cine ──
    ui() {
      if (!document.getElementById('tm-fx-style')) { const st = document.createElement('style'); st.id = 'tm-fx-style'; st.textContent = STYLE; document.head.appendChild(st); }
      const c = this.cineEl = document.createElement('div'); c.id = 'tm-cine'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<i class="t"></i><i class="b"></i>';
      const t = this.titleEl = document.createElement('div'); t.id = 'tm-cine-title'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.innerHTML = '<b></b><small></small>';
      document.body.appendChild(c); document.body.appendChild(t);
    }
    /** Barras de cine, título grande y HUD atenuado. */
    cine(on, title, sub, pal) {
      this.cineEl.classList.toggle('on', !!on); document.body.classList.toggle('tm-cine-dim', !!on);
      if (on) {
        this.titleEl.querySelector('b').textContent = title || ''; this.titleEl.querySelector('small').textContent = sub || '';
        this.titleEl.querySelector('small').hidden = !sub;
        if (pal) { this.titleEl.style.setProperty('--fx-c0', pal[0]); this.titleEl.style.setProperty('--fx-c1', pal[1]); this.titleEl.style.setProperty('--fx-c2', pal[2]); }
        this.titleEl.classList.add('on');
      } else this.titleEl.classList.remove('on');
    }
    title(on) { this.titleEl.classList.toggle('on', !!on); }

    /** Precompila los sombreadores para que el primer uso no se trabe. */
    warm() {
      const pr = this.app.pr, sc0 = this.scene(); if (!pr || !pr.renderer || !sc0 || this.stats.warm) return;
      const tmp = new THREE.Scene(), z = 0;
      const all = [
        this.shader('runes', RUNE_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uT: { value: 0 }, uReveal: { value: 1 }, uAlpha: { value: 1 }, uSpin: { value: 0 }, uSeed: { value: 1 }, uPulse: { value: 0 }, uStyle: { value: 0 }, uC0: { value: new THREE.Vector3() }, uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() } }),
        this.shader('sky', SKY_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uT: { value: 0 }, uMode: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: 1 } }, { depthTest: false }),
        this.shader('beam', BEAM_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uAlpha: { value: 0 }, uSeed: { value: 1 }, uC: { value: new THREE.Vector3() } }, { depthTest: false }),
        this.shader('blast', BLAST_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uLife: { value: 0 }, uSeed: { value: 1 }, uT: { value: 0 } }, { depthTest: false }),
        this.shader('shock', SHOCK_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uRad: { value: 1 }, uW: { value: 1 }, uAlpha: { value: 1 }, uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() } }),
        this.shader('crater', CRATER_FS, { uSize: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uHeat: { value: 1 }, uAlpha: { value: 1 }, uSeed: { value: 1 }, uT: { value: 0 } })
      ];
      for (const m of all) { const q = new THREE.Mesh(this.geo, m); q.position.set(0, z, 0); tmp.add(q); }
      try { pr.renderer.compile(tmp, pr.camera); this.stats.warm = true; } catch (_) { /* se compilarán al usarlos */ }
      for (const m of all) m.dispose();
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // 6. Instalación (junto al combate, sin tocar el motor)
  // ════════════════════════════════════════════════════════════════════
  const apagado = () => { try { return new URLSearchParams(root.location.search).get('efectos') === '0'; } catch (_) { return false; } };
  function instalar(app) {
    if (root.__TM_FX__ || !app || apagado() || !THREE) return;
    try { new FX(app); } catch (e) { try { console.error('Efectos beta:', e); } catch (_) { /* nada */ } }
  }
  const prev = root.__TM_COMBAT_INSTALL__;
  if (typeof prev === 'function' && !prev.__tmFx) {
    const w = function (app) { instalar(app); return prev.apply(this, arguments); };
    w.__tmFx = true; root.__TM_COMBAT_INSTALL__ = w;
  }
  root.__TM_FX_API__ = Object.freeze({ PAL, rngOf, ease, easeIn, easeOut, clamp, lerp, hex3, placeFlat, placeUp, instalar,
    _glsl: { RUNE_FS, SKY_FS, BEAM_FS, BLAST_FS, SHOCK_FS, CRATER_FS, GL_VERT } });
})(typeof window !== 'undefined' ? window : globalThis);
