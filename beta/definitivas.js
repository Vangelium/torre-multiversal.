/*
 * Torre Multiversal · beta/definitivas.js — Definitivas (v1, 04-12-2026)
 *
 * Decisiones de Yonnah (04-12): las Definitivas se cargan peleando y salen una vez cada uno o dos minutos,
 * con todo el cine para TODOS los de la sala (lo mismo, igual de exagerado). Se pueden combinar roles:
 * cualquier personaje puede usar una Definitiva, y el rol que tiene afinidad con ella la potencia
 * (+20 % de daño y se carga un 25 % más rápido). Mientras llega el árbol de escuelas, todos tienen la primera:
 * ZENITH (afinidad: mago). Apagas el sol, lo encierras en un círculo de runas y lo dejas caer.
 *
 * Carga (de 0 a 100, se gana peleando; no se guarda al cerrar el juego):
 *   golpe del arma +0,6 · golpe de habilidad +0,25 · lanzar habilidad +2,5 · vencer +2,5 · élite +10
 *   (peleando sin parar se llena en un minuto; con caminatas y pausas, cada uno o dos minutos)
 * Botón ☀ junto a las habilidades (brilla cuando está lista) · tecla Y.
 * Red: ['xu', definitiva, x0, y0, xObjetivo, yObjetivo, idObjetivo, semilla] → los demás ven la misma
 * coreografía (misma semilla: mismos escombros y llamas). El daño lo aplica solo quien la lanza,
 * por el mismo camino de las habilidades (el anfitrión valida a los invitados).
 * Se apaga con ?definitiva=0.
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════════════════════════════════
  // 1. Reglas (funciones puras)
  // ════════════════════════════════════════════════════════════════════
  const ULTS = Object.freeze({
    zenith: Object.freeze({
      id: 'zenith', affinity: 'mago', school: 'fuego', name: 'Zenith', glyph: '☀', r: 3.4, range: 9, dmg: 120, stun: 1.2, core: 0.55, edge: 0.72,
      burnDps: 9, burnDur: 6, pal: ['#3a1606', '#f0a030', '#fff2b8'],
      desc: 'Apagas el sol, lo encierras en un círculo de runas y lo dejas caer: daño enorme en un área grande, aturde y deja el suelo ardiendo.'
    })
  });
  const ORDER = Object.freeze(['zenith']);
  const BY_ID = Object.freeze(Object.fromEntries(Object.values(ULTS).map(u => [u.id, u])));
  const CHARGE = Object.freeze({ max: 100, hit: 0.6, skillHit: 0.25, cast: 2.5, kill: 2.5, elite: 10 });
  /** Afinidad: el rol que domina la escuela de la Definitiva la potencia. */
  const AFFINITY = Object.freeze({ dmg: 0.2, charge: 0.25 });
  /** Por ahora todos los roles llevan el Zenith; con el árbol de escuelas cada uno elegirá la suya. */
  function ultFor(role) { return role ? ULTS.zenith : null; }
  function hasAffinity(u, role) { return !!(u && role && u.affinity === role); }
  /** Tiempos del Zenith (segundos desde que se lanza). */
  const ZT = Object.freeze({ sky: 0.2, lock: 0.95, ignite: 1.25, impact: 1.85, cineOff: 2.65, end: 3.1 });
  const COOLDOWN_REMOTE = 4;   // anti-spam: una Definitiva ajena cada 4 s por jugador

  function gain(cur, kind, n = 1, affinity = false) { return Math.max(0, Math.min(CHARGE.max, (+cur || 0) + (CHARGE[kind] || 0) * Math.max(0, n) * (affinity ? 1 + AFFINITY.charge : 1))); }
  function ready(cur) { return (+cur || 0) >= CHARGE.max; }
  /** Daño base: escala con el poder del personaje y un poco con su nivel; nunca pasa el tope que acepta el anfitrión. */
  function dmgFor(u, power = 1, level = 1, affinity = false) {
    const lv = Math.max(1, Math.min(60, level | 0 || 1)), cap = Math.ceil(260 * (1 + 0.02 * (lv - 1)));
    return Math.max(1, Math.min(cap, Math.round(u.dmg * (power > 0 ? power : 1) * (1 + 0.02 * (lv - 1)) * (affinity ? 1 + AFFINITY.dmg : 1))));
  }
  /** Centro del círculo: daño completo; borde: 72 %. */
  function falloff(u, d) { return d <= u.r * u.core ? 1 : u.edge; }
  function encode(u, x0, y0, tx, ty, tid, seed) {
    return ['xu', ORDER.indexOf(u.id), Math.round(x0 * 10), Math.round(y0 * 10), Math.round(tx * 10), Math.round(ty * 10), tid | 0, (seed >>> 0) % 2147483647];
  }
  function decode(t) {
    if (!Array.isArray(t) || t[0] !== 'xu' || t.length < 8) return null;
    const u = BY_ID[ORDER[t[1] | 0]]; if (!u || !Number.isInteger(t[1])) return null;
    const n = v => (Number.isFinite(+v) ? +v / 10 : NaN), x0 = n(t[2]), y0 = n(t[3]), tx = n(t[4]), ty = n(t[5]);
    if (![x0, y0, tx, ty].every(Number.isFinite) || Math.hypot(tx - x0, ty - y0) > u.range + 2) return null;
    const seed = Number.isInteger(t[7]) && t[7] >= 0 ? t[7] : null; if (seed === null) return null;
    return { u, x0, y0, tx, ty, tid: t[6] | 0, seed };
  }
  const API = Object.freeze({ ULTS, ORDER, BY_ID, CHARGE, AFFINITY, ZT, ultFor, hasAffinity, gain, ready, dmgFor, falloff, encode, decode });

  // ════════════════════════════════════════════════════════════════════
  // 2. Botón (zona F, junto a las habilidades)
  // ════════════════════════════════════════════════════════════════════
  const STYLE = `
  #tm-ult{position:fixed;z-index:30;width:66px;height:66px;padding:0;border-radius:50%;border:3px solid #2a1a0a;cursor:pointer;
    background:radial-gradient(circle at 50% 42%,#4a2a14 0,#1c1008 70%);color:#ffd76a;font-family:var(--font-label);
    box-shadow:0 3px 0 #0a0604,inset 0 0 0 2px #5a3a18;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none}
  #tm-ult[hidden]{display:none}
  #tm-ult::before{content:"";position:absolute;inset:-6px;border-radius:50%;
    background:conic-gradient(#ffd76a 0 var(--p,0%),rgba(40,24,10,.85) var(--p,0%) 100%);
    -webkit-mask:radial-gradient(circle,transparent 34px,#000 35px);mask:radial-gradient(circle,transparent 34px,#000 35px)}
  #tm-ult .ic{display:block;font-size:26px;line-height:30px;margin-top:6px;text-shadow:0 2px 0 #000;filter:grayscale(.75) brightness(.8)}
  #tm-ult small{display:block;font-size:8px;line-height:10px;letter-spacing:.08em;color:#d8b878}
  #tm-ult em{position:absolute;left:-2px;top:-2px;font:8px/12px var(--font-label);font-style:normal;color:#b89868}
  #tm-ult b{position:absolute;right:-8px;bottom:-6px;min-width:24px;padding:1px 3px;border-radius:7px;background:#1c1008;border:2px solid #5a3a18;font:700 9px/12px var(--font-label);color:#ffd76a}
  #tm-ult.is-ready{border-color:#fff2b8;background:radial-gradient(circle at 50% 42%,#ffcf5a 0,#c85a12 62%,#4a1a06 100%);animation:tmUltPulse 1.1s steps(4) infinite}
  #tm-ult.is-ready .ic{filter:none;color:#fffbe8;text-shadow:0 2px 0 #6a2008,0 0 10px #fff2b8}
  #tm-ult.is-ready small{color:#fffbe8} #tm-ult.is-ready b{background:#c85a12;color:#fffbe8;border-color:#fff2b8}
  #tm-ult.is-down{transform:translateY(2px);box-shadow:0 1px 0 #0a0604}
  #tm-ult.has-af small::after{content:" ★";color:#ffd76a}
  #tm-ult.is-active{opacity:.5}
  @keyframes tmUltPulse{0%{box-shadow:0 3px 0 #0a0604,0 0 0 0 rgba(255,215,106,.85)}50%{box-shadow:0 3px 0 #0a0604,0 0 0 10px rgba(255,215,106,.25)}100%{box-shadow:0 3px 0 #0a0604,0 0 0 16px rgba(255,215,106,0)}}
  @media (prefers-reduced-motion:reduce){#tm-ult.is-ready{animation:none;box-shadow:0 3px 0 #0a0604,0 0 0 6px rgba(255,215,106,.5)}}
  `;

  // ════════════════════════════════════════════════════════════════════
  // 3. Controlador
  // ════════════════════════════════════════════════════════════════════
  class Definitivas {
    constructor(app) {
      this.app = app; this.charge = 0; this.busyUntil = 0; this.lastRemote = new Map(); this.view = null;
      this.stats = { casts: 0, remote: 0, hits: 0, gained: 0, rejected: 0 };
      this.hook(); this.ui();
      root.__TM_DEFINITIVA__ = this;
    }
    C() { return root.__TM_COMBAT__ || null; }
    F() { return root.__TM_FX__ || null; }
    role() { const c = this.C(); return c && c.role ? c.role() : null; }
    ult() { return ultFor(this.role()); }
    affinity() { return hasAffinity(this.ult(), this.role()); }
    clock() { return (root.performance ? root.performance.now() : Date.now()) / 1000; }
    fail(e) { if (this._f) return; this._f = true; console.error('Definitivas beta:', e); setTimeout(() => { this._f = false; }, 4000); }

    hook() {
      const a = this.app, C = this.C(), self = this;
      if (C) {
        const onOwnHit = C.onOwnHit, cast = C.cast;
        C.onOwnHit = function (h, crit, skill) { const r = onOwnHit.apply(C, arguments); try { self.add(skill ? 'skillHit' : 'hit'); } catch (e) { self.fail(e); } return r; };
        C.cast = function () { const r = cast.apply(C, arguments); if (r === true) try { self.add('cast'); } catch (e) { self.fail(e); } return r; };
        if (C.net) C.net.on('xu', (e, t, s) => { try { this.onRemote(e, t, s); } catch (er) { this.fail(er); } });
      }
      if (a.bus && a.bus.on) {
        a.bus.on('combat:kill', e => { if (e && e.mine) this.add('kill'); });
        a.bus.on('elite:down', e => { if (e && e.self) this.add('elite'); });
      }
      root.addEventListener('keydown', e => {
        if (e.repeat || a.mode !== 'game' || e.code !== 'KeyY') return;
        const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        e.preventDefault(); this.lanzar();
      });
    }
    /** Hay una Definitiva en pantalla (propia o de un compañero): no se carga ni se lanza otra encima. */
    get active() { return this.clock() < this.busyUntil; }
    add(kind, n = 1) {
      if (this.active || !this.ult()) return;
      const was = ready(this.charge); this.charge = gain(this.charge, kind, n, this.affinity()); this.stats.gained++;
      if (!was && ready(this.charge)) this.onReady();
      this.render();
    }
    onReady() {
      const u = this.ult(), C = this.C(); if (!u) return;
      try { this.app.audio && this.app.audio.play('levelup', { pitch: 1.25 }); } catch (_) { /* nada */ }
      if (C && C.banner) C.banner(u.glyph, '¡DEFINITIVA LISTA!', `${u.name}: toca ${u.glyph} o la tecla Y`, u.pal);
    }

    // ── Botón ──
    ui() {
      if (!document.getElementById('tm-ult-style')) { const st = document.createElement('style'); st.id = 'tm-ult-style'; st.textContent = STYLE; document.head.appendChild(st); }
      const b = this.btn = document.createElement('button'); b.id = 'tm-ult'; b.type = 'button'; b.hidden = true;
      b.innerHTML = '<span class="ic">☀</span><small>ZENITH</small><em>Y</em><b>0%</b>';
      document.body.appendChild(b);
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('is-down'); });
      const up = e => { e.preventDefault(); e.stopPropagation(); const was = b.classList.contains('is-down'); b.classList.remove('is-down'); if (was && e.type === 'pointerup') this.lanzar(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', () => b.classList.remove('is-down'));
      b.addEventListener('contextmenu', e => e.preventDefault());
      setInterval(() => { try { this.layout(); } catch (e) { this.fail(e); } }, 300);
      root.addEventListener('resize', () => this.layout());
    }
    layout() {
      const C = this.C(), bar = C && C.bar, u = this.ult();
      const on = !!(u && bar && !bar.hidden && this.app.mode === 'game');
      this.btn.hidden = !on; if (!on) return;
      const slots = bar.querySelectorAll('.tm-sk'), r0 = slots[0] && slots[0].getBoundingClientRect(), r1 = slots[1] && slots[1].getBoundingClientRect();
      if (!r0 || !r1 || !r0.width) return;
      const cy = (r0.top + r1.bottom) / 2, left = r0.left - 66 - 14;
      Object.assign(this.btn.style, { left: Math.max(4, Math.round(left)) + 'px', top: Math.round(cy - 33) + 'px' });
      this.render();
    }
    render() {
      const u = this.ult(), b = this.btn; if (!u || b.hidden) return;
      const p = Math.floor(Math.min(100, this.charge)), key = u.id + p + (this.active ? 'a' : '') + (this.affinity() ? 'f' : '');
      if (key === this._rk) return; this._rk = key;
      b.style.setProperty('--p', p + '%');
      b.querySelector('.ic').textContent = u.glyph; b.querySelector('small').textContent = u.name.toUpperCase();
      b.querySelector('b').textContent = p >= 100 ? 'LISTA' : p + '%';
      b.classList.toggle('is-ready', p >= 100 && !this.active); b.classList.toggle('is-active', !!this.active); b.classList.toggle('has-af', this.affinity());
      const af = this.affinity() ? ' Tu rol tiene afinidad: +20 % de daño y carga más rápida.' : '';
      const t = (p >= 100 ? `Definitiva ${u.name} lista: toca para lanzarla (Y).` : `Definitiva ${u.name}: ${p} % cargada. Se carga peleando.`) + af;
      b.title = t; b.setAttribute('aria-label', t);
    }

    // ── Lanzar ──
    lanzar() {
      const a = this.app, s = a.session, C = this.C(), u = this.ult();
      if (!s || a.mode !== 'game' || !s.avatar || !C) return false;
      if (!u) return false;
      if (this.active) return false;
      if (!ready(this.charge)) { if (C.toast) C.toast(`${u.name} se carga peleando: ${Math.floor(this.charge)} %`); return false; }
      if (s.isDown && s.isDown(s.self.pid)) return false;
      if (s.statusOf && (s.statusOf(s.self.pid) & 3)) { if (C.toast) C.toast('No puedes lanzarla mientras estás enredado o derribado'); return false; }
      const av = s.avatar, tgt = C.target(u.range), f = C.facing ? C.facing() : [0, 1];
      const tx = tgt ? tgt.x : av.x + f[0] * 5, ty = tgt ? tgt.y : av.y + f[1] * 5, seed = Math.floor(Math.random() * 2147483646) + 1;
      this.charge = 0; this.stats.casts++;
      if (C.net) C.net.send(s, encode(u, av.x, av.y, tx, ty, tgt ? tgt.id : 0, seed));
      this.play({ u, x0: av.x, y0: av.y, tx, ty, tid: tgt ? tgt.id : 0, seed, own: true, name: null });
      this.render();
      return true;
    }
    onRemote(e, t, s) {
      if (!e || !s || (s._sameMap && !s._sameMap(e))) return;
      const m = decode(t); if (!m) { this.stats.rejected++; return; }
      const now = this.clock(), last = this.lastRemote.get(e.pid) || -1e9;
      if (now - last < COOLDOWN_REMOTE) { this.stats.rejected++; return; }
      this.lastRemote.set(e.pid, now); this.stats.remote++;
      const name = ((s.roster || []).find(r => r.pid === e.pid) || {}).name || 'Tu compañero';
      this.play(Object.assign(m, { own: false, name }));
    }

    // ── Coreografía ──
    play(o) { if (o.u.id === 'zenith') this.zenith(o); }
    zenith(o) {
      const a = this.app, C = this.C(), F = this.F(), u = o.u, view0 = a.view, T = a.terrain;
      const surf = (x, y) => { const z = T && T.surfaceAt ? T.surfaceAt(x, y) : 0; return z === z ? z : 0; };
      let tx = o.tx, ty = o.ty, tz = surf(tx, ty); const z0 = surf(o.x0, o.y0);
      const alive = () => a.view === view0 && a.session;
      // Un solo reloj para toda la coreografía: el de los efectos (cuadro a cuadro); sin efectos, el del combate.
      const at = (t, fn) => {
        const go = () => { if (alive()) try { fn(); } catch (e) { this.fail(e); } };
        if (F) { let done = false; F.track(t, k => { if (k >= 1 && !done) { done = true; go(); } }); } else if (C && C.at) C.at(t, go); else setTimeout(go, t * 1000);
      };
      const followT = () => { if (!o.tid || !C) return null; const e = C.enemy(o.tid); return e ? { x: e.x, y: e.y, z: e.z || surf(e.x, e.y) } : null; };
      this.busyUntil = Math.max(this.busyUntil, this.clock() + ZT.end); this.render();
      setTimeout(() => this.render(), ZT.end * 1000 + 50);
      const impact = () => {
        if (!o.own || !C) return;
        const P = C.power ? C.power() : 1, lv = C.level ? C.level() : 1, dmg = dmgFor(u, P, lv, this.affinity());
        for (const q of C.inRange(tx, ty, u.r)) {
          const d = Math.hypot(q.x - tx, q.y - ty);
          C.hit(q, Math.round(dmg * falloff(u, d)), { heavy: true, stun: u.stun, element: 'fuego', splash: q.id !== o.tid });
          this.stats.hits++;
        }
        if (Array.isArray(C.zones)) C.zones.push({ x: tx, y: ty, r: u.r * 1.05, left: u.burnDur, tick: 0.5, dps: Math.max(1, Math.round(u.burnDps * P)), slow: 0, element: 'fuego' });
        if (C.solo && C.solo()) C.stopT = Math.max(C.stopT || 0, 0.14);
      };
      if (!F) {   // sin motor de efectos: versión sencilla con lo que ya trae el combate
        if (C) C.markAt(tx, ty, tz, u.r, ['#5a2a08', '#e0a030', '#fff2b8'], ZT.impact);
        at(ZT.impact, () => { impact(); if (C) { C.ring(tx, ty, tz, u.r, ['#5a2a08', '#e0a030', '#fff2b8'], 0.5); C.shake(0.3, 0.4); } });
        return;
      }
      const { PAL, easeIn, easeOut, ease, lerp, hex3 } = root.__TM_FX_API__;
      const sub = o.own ? 'DEFINITIVA' : (String(o.name).toUpperCase().slice(0, 16) + ' USÓ SU DEFINITIVA');
      const v3 = h => { const c = hex3(h); return new root.THREE.Vector3(c[0], c[1], c[2]); };
      const R = u.r, H = 7.5, seed = o.seed;

      // 0 · Llamado: cine, runas, el mundo se apaga
      if (C && C.banEl) C.banEl.hidden = true;   // el aviso de «lista» no compite con el título
      F.cine(true, u.name.toUpperCase(), sub, u.pal);
      F.sfx.cast(); const stopDrone = F.sfx.drone(ZT.lock);
      const circle = F.runes({ x: tx, y: ty, z: tz, r: R, dur: ZT.impact + 0.3, draw: 0.7, spin: 0.05, seed, pal: ['#6a3a08', '#e8a830', '#fff6d0'], follow: followT });
      const mine = F.runes({ x: o.x0, y: o.y0, z: z0, r: 1.1, dur: ZT.impact, draw: 0.25, spin: -0.14, style: 1, seed: seed + 1, pal: ['#6a3a08', '#e8a830', '#fff6d0'] });
      F.post.c = [v3(PAL.eclipse[0]), v3(PAL.eclipse[1]), v3(PAL.eclipse[2])];
      F.track(0.9, k => { F.post.grade = 0.82 * ease(k); F.amb.k = lerp(1, 0.34, ease(k)); F.amb.tint = [0.82, 0.78, 1.12]; });
      F.track(ZT.lock, k => { F.trauma = Math.max(F.trauma, 0.16 + 0.24 * k); });
      const av = a.session && a.session.avatar;
      // Encuadre: la cámara se mueve hacia el punto medio entre el círculo y el sol (que está 7,5 más arriba).
      if (av) { const cx = (tx - av.x) * 0.6, cy = (ty - 3.4 - av.y) * 0.6; F.pan.tx = Math.max(-4, Math.min(4, cx)); F.pan.ty = Math.max(-4, Math.min(3, cy)); }

      // 0,2 · Eclipse en el cielo y haces de luz
      let sky = null, beams = null, L1 = null;
      at(ZT.sky, () => {
        const p = circle; tx = p.x; ty = p.y; tz = p.z;
        sky = F.sky({ x: tx, y: ty, z: tz, h: H, r: 2, dur: ZT.impact - ZT.sky + 0.05, seed });
        beams = F.beams({ x: tx, y: ty, z: tz, w: R * 1.7, h: H, dur: ZT.ignite - ZT.sky + 0.35, seed, c: '#fff0c0' });
        L1 = F.light(tx, ty, tz + H, 13, [0.55, 0.45, 0.95], 0);
        F.track(0.6, k => { if (sky) sky.mode = ease(k); if (beams) beams.alpha = 0.55 * ease(k); if (L1) L1.i = ease(k); });
        F.track(ZT.lock - ZT.sky, () => { if (sky && !circle.locked) { sky.x = circle.x; sky.y = circle.y; sky.z = circle.z; beams.x = circle.x; beams.y = circle.y; beams.z = circle.z; L1.x = circle.x; L1.y = circle.y; } });
      });

      // 0,95 · El instante de silencio: todo se detiene
      at(ZT.lock, () => {
        circle.locked = true; tx = circle.x; ty = circle.y; tz = circle.z;
        stopDrone(); F.freeze(0.3); F.trauma = 0; circle.pulse = 0.6;
        if (C && C.solo && C.solo()) C.stopT = Math.max(C.stopT || 0, 0.3);
        F.track(0.3, k => { F.post.grade = 0.82 + 0.18 * k; });
      });

      // 1,25 · El sol se enciende y cae
      at(ZT.ignite, () => {
        F.sfx.ignite(); F.sfx.fall(ZT.impact - ZT.ignite);
        F.post.flash = 0.4; F.post.flashC = v3('#fff6d0'); F.track(0.18, k => { F.post.flash = 0.4 * (1 - k); });
        F.post.c = [v3('#2a0804'), v3('#b8401a'), v3('#ffe8a8')];
        F.track(0.25, k => { F.post.grade = lerp(1, 0.55, k); F.amb.k = lerp(0.34, 0.55, k); F.amb.tint = [1.25, 0.82, 0.58]; });
        if (beams) F.track(0.3, k => { beams.alpha = 0.55 * (1 - k); });
        if (L1) { L1.c = [2.4, 1.25, 0.42]; L1.r = 18; }
        const dur = ZT.impact - ZT.ignite;
        F.track(0.18, k => { if (sky) sky.mode = 1 + k; });
        F.track(dur, k => {
          const e = easeIn(k); if (sky) { sky.h = lerp(H, 0.7, e); sky.r = lerp(2, 2.9, e); }
          if (L1) L1.z = tz + lerp(H, 0.7, e);
          F.trauma = Math.max(F.trauma, 0.22 + 0.55 * k); circle.pulse = 0.4 + 0.6 * k;
          if ((this._ek = ((this._ek || 0) + 1)) % 3 === 0) F.embers(tx, ty, tz + lerp(H, 0.7, e) - 1.2, 2, 0.4, { r: 1.2, seed: seed + this._ek });
        });
      });

      // 1,85 · Impacto
      at(ZT.impact, () => {
        if (sky) sky.gone = true; if (beams) beams.gone = true; circle.gone = true; mine.gone = true;
        if (L1) F.unlight(L1);
        F.post.flash = 1; F.post.flashC = v3('#fffbe8'); F.track(0.5, k => { F.post.flash = (1 - k) ** 2; });
        const shock = F.post.shock = { x: tx, y: ty, z: tz + 0.3, rad: 0, str: 7 };
        F.track(0.65, k => { shock.rad = 8 + 300 * easeOut(k); shock.str = 7 * (1 - k); if (k >= 1 && F.post.shock === shock) F.post.shock = null; });
        F.shake(1, 0.16); F.freeze(0.07);
        F.blast(tx, ty, tz, R * 0.95, { seed, life: 1.35 });
        F.shock(tx, ty, tz, 0.3, R * 2.4, 0.5, { w: 3 });
        F.shock(tx, ty, tz, 0.2, R * 1.5, 0.75, { delay: 0.1, pal: [PAL.fuego[2], PAL.fuego[4]] });
        F.debris(tx, ty, tz, 30, { seed, power: 1.25 });
        F.smoke(tx, ty, tz, 10, { seed: seed + 3, r: R * 0.8 });
        F.embers(tx, ty, tz, 46, 3.2, { seed: seed + 5, r: R });
        F.crater(tx, ty, tz, R * 0.85, 22, { seed, cool: 11 });
        F.flames(tx, ty, tz, R * 1.1, u.burnDur + 0.6, { seed: seed + 7, spread: 1.1, n: 40 });
        const L2 = F.light(tx, ty, tz + 1.2, 17, [2.8, 1.55, 0.5], 1);
        F.track(1.6, k => { L2.i = 1 - 0.78 * k; });
        at(1.6, () => F.track(u.burnDur - 1, k => { L2.i = (0.22 + 0.06 * Math.sin(k * 90)) * (1 - k); L2.r = 9; if (k >= 1) F.unlight(L2); }));
        F.post.c = [v3(PAL.impacto[0]), v3(PAL.impacto[1]), v3(PAL.impacto[2])];
        F.track(1.5, k => { F.post.grade = 1 - ease(k); F.amb.k = lerp(0.55, 1, ease(k)); const w = 1 - ease(k); F.amb.tint = [1 + 0.25 * w, 1 - 0.18 * w, 1 - 0.42 * w]; });
        F.sfx.boom(1.2); F.sfx.crackle(5);
        impact();
      });
      at(ZT.cineOff, () => { F.cine(false); F.pan.tx = 0; F.pan.ty = 0; });
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // 4. Instalación (después del combate, sin tocar el motor)
  // ════════════════════════════════════════════════════════════════════
  const apagado = () => { try { return new URLSearchParams(root.location.search).get('definitiva') === '0'; } catch (_) { return false; } };
  function instalar(app) {
    if (root.__TM_DEFINITIVA__ || !app || apagado() || !root.__TM_COMBAT__) return;
    try { new Definitivas(app); } catch (e) { try { console.error('Definitivas beta:', e); } catch (_) { /* nada */ } }
  }
  const prev = root.__TM_COMBAT_INSTALL__;
  if (typeof prev === 'function' && !prev.__tmUlt) {
    const w = function (app) { const r = prev.apply(this, arguments); instalar(app); return r; };
    w.__tmUlt = true; root.__TM_COMBAT_INSTALL__ = w;
  }
  root.__TM_DEFINITIVA_API__ = API;
})(typeof window !== 'undefined' ? window : globalThis);
