/* Torre Multiversal · Oficio v1 «Kit de campo» (beta) · 01-12-2026
 *
 * Primera etapa del crafteo mínimo (ruta del prototipo, etapa 3.1: que lo recolectado sirva).
 *  - VENDAS DE FIBRA: con 3 fibras de pasto te vendas y recuperas el 30 % de tu vida en 4 s.
 *    Recarga de 15 s. Botón ✚ debajo de las habilidades (tecla V). El número del botón dice
 *    cuántas vendas alcanzan con la fibra que llevas en la bolsa.
 *  - La receta se usa en el momento: las fibras salen de la bolsa (`progress.materials`, que el
 *    motor ya normaliza, guarda y sube a la nube). No se crea ningún objeto nuevo que guardar,
 *    así que el formato del guardado no cambia y no se pierde nada al recargar.
 *  - Cooperativo: la curación entra por el mismo camino que las curas de las habilidades del
 *    combate (solitario o anfitrión: directa; invitado: se la pide al anfitrión, que la limita).
 *    Si el anfitrión no puede aplicarla, no se gasta ninguna fibra.
 * Próximas etapas: cebo de semillas (ayuda a domar) y flechas de caña.
 *
 * Instalación: se engancha al mismo punto donde el motor instala los demás módulos de la beta,
 * así que solo funciona con el almacenamiento aislado de la beta (nunca en la partida oficial).
 * Desactivar con ?oficio=0.
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════════════════════════════════
  // 1. Reglas puras (probadas con node --test)
  // ════════════════════════════════════════════════════════════════════
  const MAT_MAX = 99;   // el mismo tope que usa el motor para cada material de la bolsa
  const MAT_NAMES = Object.freeze({ fibra: ['fibra de pasto', 'fibras de pasto'], semilla: ['semilla silvestre', 'semillas silvestres'], cana: ['caña', 'cañas'] });
  const RECETAS = Object.freeze([
    Object.freeze({
      id: 'venda', name: 'Vendas de fibra', short: 'VENDA', glyph: '✚', key: 'KeyV', keyName: 'V',
      cost: Object.freeze({ fibra: 3 }), heal: 0.3, dur: 4, cd: 15, ticks: 8,
      desc: 'Te vendas con fibra de pasto y recuperas el 30 % de tu vida en 4 segundos.'
    })
  ]);
  const BY_ID = Object.freeze(Object.fromEntries(RECETAS.map(r => [r.id, r])));

  /** Cantidad válida de un material (entero entre 0 y el tope); cualquier otra cosa cuenta como 0. */
  function cuenta(mats, k) {
    const v = mats && typeof mats === 'object' ? mats[k] : 0;
    return Number.isInteger(v) && v > 0 ? Math.min(MAT_MAX, v) : 0;
  }
  /** Cuántas veces alcanza la bolsa para la receta. */
  function alcanza(mats, r) {
    if (!r || !r.cost) return 0;
    let n = Infinity;
    for (const [k, q] of Object.entries(r.cost)) n = Math.min(n, Math.floor(cuenta(mats, k) / q));
    return Number.isFinite(n) ? n : 0;
  }
  /** Descuenta el costo de la bolsa solo si alcanza completo (nunca deja números negativos). */
  function gastar(mats, r) {
    if (!mats || typeof mats !== 'object' || alcanza(mats, r) < 1) return false;
    for (const [k, q] of Object.entries(r.cost)) mats[k] = cuenta(mats, k) - q;
    return true;
  }
  const nombreMat = (k, n) => { const x = MAT_NAMES[k]; return x ? (n === 1 ? x[0] : x[1]) : k; };
  /** Texto del costo: «3 fibras de pasto». */
  const costoTxt = r => Object.entries(r.cost).map(([k, q]) => q + ' ' + nombreMat(k, q)).join(' + ');
  /**
   * Por qué no se puede usar ahora (texto para el jugador), o null si se puede.
   * e: { enJuego, prueba, abajo, vivo, hp, maxHp, enfriando, curando, invitado, anfitrionAcepta, mats }
   */
  function motivo(e, r) {
    if (!r) return 'Esa receta no existe';
    if (!e || !e.enJuego) return 'Solo puedes vendarte durante la partida';
    if (e.prueba) return 'En la partida de prueba no hay bolsa';
    if (e.abajo || e.vivo === false) return 'No puedes vendarte mientras estás enredado o derribado';
    if (e.curando) return 'Ya te estás vendando';
    if (e.enfriando > 0.05) return 'Espera ' + Math.ceil(e.enfriando) + ' s para otra venda';
    if (!(e.maxHp > 0)) return 'No se pudo leer tu vida: inténtalo de nuevo';
    if (e.hp >= e.maxHp) return 'Tu vida ya está llena';
    if (alcanza(e.mats, r) < 1) {
      const [k, q] = Object.entries(r.cost)[0], n = cuenta(e.mats, k);
      return 'Necesitas ' + q + ' ' + nombreMat(k, q) + ' (tienes ' + n + '). Corta pasto con tu arma para conseguir más';
    }
    if (e.invitado && !e.anfitrionAcepta) return 'El anfitrión de la sala no puede aplicar curaciones (necesita la beta al día)';
    return null;
  }
  /** Cuánto cura en total y por segundo, según tu vida máxima. */
  function plan(r, maxHp) {
    const total = Math.max(0, (+maxHp || 0) * r.heal);
    return { total, porSeg: total / r.dur, tramo: total / r.ticks, dur: r.dur };
  }

  const API = { MAT_MAX, RECETAS, BY_ID, cuenta, alcanza, gastar, costoTxt, motivo, plan, nombreMat };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  // ════════════════════════════════════════════════════════════════════
  // 2. Controlador (en el juego)
  // ════════════════════════════════════════════════════════════════════
  const AVISO_KEY = 'tm.beta.v1.oficio.conocido';
  const STYLE = `
  #tm-oficio{position:fixed;z-index:30;display:grid;gap:8px;pointer-events:none}
  #tm-oficio[hidden]{display:none}
  #tm-oficio .tm-of{pointer-events:auto;position:relative;width:48px;height:48px;border-color:var(--edge,#050608);touch-action:none}
  #tm-oficio .tm-of .glyph{font-size:19px;color:#8ce1ca}
  #tm-oficio .tm-of small{font-size:7px}
  #tm-oficio .tm-of i.cd{position:absolute;inset:3px;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(5,6,10,.72) var(--p,0%),transparent 0)}
  #tm-oficio .tm-of b.n{position:absolute;right:-5px;bottom:-4px;min-width:17px;height:17px;padding:0 3px;border-radius:9px;background:#8ce1ca;color:#0e1118;font:9px/17px var(--font-label,monospace);box-shadow:0 0 0 2px var(--slate-3,#161b26)}
  #tm-oficio .tm-of em.key{position:absolute;left:-3px;top:-3px;font:8px/12px var(--font-label,monospace);color:var(--dim,#a6a08f);font-style:normal}
  #tm-oficio .tm-of.is-zero{opacity:.55}
  #tm-oficio .tm-of.is-zero b.n{background:#5a5a5a;color:#e8e8e8}
  #tm-oficio .tm-of.is-ready{box-shadow:inset 0 0 0 2px #8ce1ca,0 0 9px rgba(140,225,202,.45),0 3px 0 rgba(0,0,0,.5)}
  #tm-oficio .tm-of.is-heal{animation:tmOfHeal .5s ease-in-out infinite alternate}
  #tm-oficio .tm-of.is-bad{animation:tmOfNo .25s linear 1}
  #vital.tm-of-cura .vt-bar{box-shadow:0 0 0 1px #8ce1ca,0 0 8px rgba(140,225,202,.8)}
  #vital.tm-of-cura .vt-heart{color:#8ce1ca}
  @keyframes tmOfHeal{from{box-shadow:inset 0 0 0 2px #8ce1ca,0 0 4px rgba(140,225,202,.4)}to{box-shadow:inset 0 0 0 2px #e8fff8,0 0 14px rgba(140,225,202,.9)}}
  @keyframes tmOfNo{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
  @media (prefers-reduced-motion:reduce){#tm-oficio .tm-of.is-heal,#tm-oficio .tm-of.is-bad{animation:none}}`;

  class Oficio {
    constructor(app) {
      this.app = app; this.cd = 0; this.cura = null; this.acc = 0; this._s = null; this._bad = { txt: '', t: 0 };
      this.stats = { usos: 0, rechazos: 0, curado: 0, gastado: 0 };
      this.conocido = leer(AVISO_KEY) === '1';
      root.__TM_OFICIO__ = this;
      this.hook();
      if (root.document && root.document.body) this.ui();
    }
    fail(e) { if (this._f) return; this._f = true; try { console.error('Oficio beta:', e); } catch (_) { /* nada */ } setTimeout(() => { this._f = false; }, 4000); }
    // ── Lectura del juego ──
    sesion() { try { return this.app.session || null; } catch (_) { return null; } }
    mats() {
      try { const p = this.app.data && this.app.data.progress; return p && p.materials && typeof p.materials === 'object' ? p.materials : null; } catch (_) { return null; }
    }
    combate() { const c = root.__TM_COMBAT__; return c && c.app === this.app && typeof c.heal === 'function' ? c : null; }
    vital(s) { try { return s && typeof s.selfVital === 'function' ? s.selfVital() : null; } catch (_) { return null; } }
    abajo(s) {
      try {
        const pid = s && s.self && s.self.pid;
        return !!((s.isDown && s.isDown(pid)) || (s.statusOf && (s.statusOf(pid) & 3)));
      } catch (_) { return false; }
    }
    /** ¿Esta partida puede aplicar la curación? Solitario/anfitrión siempre; invitado solo si el anfitrión la acepta. */
    puedeCurar(s) {
      if (!s) return false;
      if (s.isHost && s.world) return true;
      const c = this.combate();
      try { return !!(c && c.session === s && typeof c.hostOk === 'function' && c.hostOk()); } catch (_) { return false; }
    }
    estado(r) {
      const a = this.app, s = this.sesion(), v = this.vital(s);
      return {
        enJuego: !!(a && a.mode === 'game' && s && s.avatar), prueba: !!(a && a.trial), abajo: s ? this.abajo(s) : false,
        vivo: v ? v.hp > 0 : undefined, hp: v ? +v.hp : NaN, maxHp: v ? +v.maxHp : NaN,
        enfriando: this.cd, curando: !!this.cura, invitado: !!(s && !(s.isHost && s.world)), anfitrionAcepta: this.puedeCurar(s), mats: this.mats(), r
      };
    }
    /** Aplica una curación por el camino que corresponde (devuelve si se pudo). */
    curar(n) {
      const s = this.sesion(); if (!s || !(n > 0)) return false;
      const c = this.combate();
      if (c && c.session === s) { try { c.heal(n, false); return true; } catch (e) { this.fail(e); } }
      if (s.isHost && s.world) {
        const v = this.vital(s); if (!v || !(v.maxHp > 0) || !(v.hp > 0)) return false;
        v.hp = Math.min(v.maxHp, v.hp + n); return true;
      }
      return false;
    }

    // ── Usar una receta ──
    usar(id) {
      const r = BY_ID[id || 'venda'], e = this.estado(r), m = motivo(e, r);
      if (m) { this.rechazo(m); return false; }
      const mats = this.mats();
      if (!gastar(mats, r)) { this.rechazo(motivo(Object.assign({}, e, { mats: {} }), r)); return false; }
      try { this.app.saves && this.app.saves.markDirty && this.app.saves.markDirty(); } catch (er) { this.fail(er); }
      const p = plan(r, e.maxHp);
      this.cura = { id: r.id, left: r.dur, porSeg: p.porSeg, tramo: p.tramo }; this.acc = 0; this.cd = r.cd; this._s = this.sesion();
      this.stats.usos++; for (const q of Object.values(r.cost)) this.stats.gastado += q;
      this.toast(r.name + ': −' + costoTxt(r) + ' · recuperas ' + Math.round(r.heal * 100) + ' % de tu vida', 'good', 2600);
      this.sonido('revive', 1.25);
      try { this.app.gearScreen && this.app.gearScreen.refresh && this.app.gearScreen.refresh(); } catch (er) { this.fail(er); }
      this.render(true);
      return true;
    }
    rechazo(txt) {
      this.stats.rechazos++;
      const now = Date.now();
      if (txt !== this._bad.txt || now - this._bad.t > 1500) { this.toast(txt, '', 2400); this._bad = { txt, t: now }; }
      this.sonido('error', 1);
      if (this.btn) { this.btn.classList.remove('is-bad'); void this.btn.offsetWidth; this.btn.classList.add('is-bad'); }
    }
    toast(txt, kind, ms, keep) { try { this.app.ui && this.app.ui.toast && this.app.ui.toast(txt, kind || '', ms || 3200, !!keep); } catch (e) { this.fail(e); } }
    sonido(name, pitch) { try { this.app.audio && this.app.audio.play && this.app.audio.play(name, { pitch }); } catch (_) { /* sin sonido */ } }

    // ── Paso de juego (tiempo del juego: se detiene con la pausa) ──
    tick(dt) {
      dt = Number.isFinite(dt) ? Math.max(0, Math.min(1, dt)) : 0;
      const s = this.sesion();
      if (s !== this._s) { this._s = s; this.cura = null; this.acc = 0; this.cd = 0; }   // otra partida: nada queda pendiente
      if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
      const c = this.cura;
      if (c) {
        const v = this.vital(s);
        if (!s || this.abajo(s) || (v && !(v.hp > 0))) { this.cura = null; this.acc = 0; }   // derribado: la venda se cae
        else {
          const k = Math.min(dt, c.left); c.left -= k; this.acc += k * c.porSeg;
          const lleno = !!(v && v.maxHp > 0 && v.hp >= v.maxHp);
          if (lleno) { this.cura = null; this.acc = 0; }
          else if (this.acc >= c.tramo - 1e-9 || c.left <= 1e-9) {
            if (this.curar(this.acc)) this.stats.curado += this.acc;
            this.acc = 0;
            if (c.left <= 1e-9) this.cura = null;
          }
        }
      }
      this.renderCd();
    }

    // ── Enganches con el motor ──
    hook() {
      const a = this.app, self = this;
      if (a && typeof a._step === 'function' && !a._step.__tmOficio) {
        const step = a._step;
        const w = function (dt) { const r = step.apply(this, arguments); try { self.tick(dt); } catch (e) { self.fail(e); } return r; };
        w.__tmOficio = true; a._step = w;
      }
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('keydown', e => {
          if (e.repeat || !this.app || this.app.mode !== 'game') return;
          const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
          if (e.code === BY_ID.venda.key && !e.ctrlKey && !e.metaKey && !e.altKey) { this.usar('venda'); e.preventDefault(); }
        });
      }
    }

    // ── Interfaz ──
    ui() {
      const d = root.document, r = BY_ID.venda;
      const st = d.createElement('style'); st.id = 'tm-oficio-style'; st.textContent = STYLE; d.head.appendChild(st);
      const bar = this.bar = d.createElement('div'); bar.id = 'tm-oficio'; bar.hidden = true;
      bar.innerHTML = `<button type="button" class="act-btn tm-of" data-receta="${r.id}"><span><span class="glyph">${r.glyph}</span><small>${r.short}</small></span><i class="cd"></i><b class="n">0</b><em class="key">${r.keyName}</em></button>`;
      d.body.appendChild(bar);
      const b = this.btn = bar.querySelector('.tm-of');
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('is-down'); });
      const up = e => { e.preventDefault(); e.stopPropagation(); const was = b.classList.contains('is-down'); b.classList.remove('is-down'); if (was && e.type === 'pointerup') this.usar(r.id); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', () => b.classList.remove('is-down'));
      b.addEventListener('click', e => { if (e.detail === 0) this.usar(r.id); });   // teclado (Enter/Espacio) y lectores de pantalla
      b.addEventListener('contextmenu', e => e.preventDefault());
      setInterval(() => { try { this.layout(); } catch (e) { this.fail(e); } }, 400);
      if (typeof root.addEventListener === 'function') root.addEventListener('resize', () => { try { this.layout(); } catch (e) { this.fail(e); } });
    }
    /** Debajo de la columna de habilidades; si no cabe (pantalla horizontal), a su izquierda. */
    layout() {
      if (!this.bar) return;
      const a = this.app, d = root.document, hud = d.getElementById('hud-actions'), main = d.getElementById('hud');
      const mats = this.mats(), fibra = cuenta(mats, 'fibra');
      const enJuego = !!(a.mode === 'game' && a.session && hud && !hud.hidden && hud.offsetParent !== null && !(main && main.hidden));
      if (enJuego && !a.trial && !this.conocido && alcanza(mats, BY_ID.venda) >= 1) this.descubrir();
      const on = enJuego && !a.trial && (fibra > 0 || this.conocido || !!this.cura || this.cd > 0);
      this.bar.hidden = !on;
      if (!on) return;
      const W = root.innerWidth || 412, H = root.innerHeight || 860, S = 48, gap = 10;
      const sk = d.querySelectorAll('#tm-skills:not([hidden]) .tm-sk'), last = sk.length ? sk[sk.length - 1].getBoundingClientRect() : null;
      let left, top;
      if (last && last.width > 0) {
        left = last.left + (last.width - S) / 2; top = last.bottom + gap;
        if (top + S > H - 6) { left = last.left - S - gap; top = last.top + (last.height - S) / 2; }
      } else {
        const atk = d.getElementById('btn-attack'), ra = atk && !atk.hidden ? atk.getBoundingClientRect() : hud.getBoundingClientRect();
        left = ra.left - S - 16; top = ra.top + (ra.height - S) / 2;
      }
      Object.assign(this.bar.style, { left: Math.round(Math.max(4, Math.min(W - S - 4, left))) + 'px', top: Math.round(Math.max(60, Math.min(H - S - 4, top))) + 'px' });
      this.render();
    }
    /** La primera vez que alcanza para una venda: se explica una sola vez (por dispositivo). */
    descubrir() {
      this.conocido = true; escribir(AVISO_KEY, '1');
      const r = BY_ID.venda;
      this.toast('Nueva receta: ' + r.name + '. Con ' + costoTxt(r) + ' te curas el ' + Math.round(r.heal * 100) + ' % de la vida. Toca ' + r.glyph + ' (tecla ' + r.keyName + ')', 'gold', 7000, true);
      this.sonido('discover', 1);
    }
    listo() { return this.cd <= 0.05 && !this.cura && alcanza(this.mats(), BY_ID.venda) >= 1; }
    render(force) {
      if (!this.btn) return;
      const r = BY_ID.venda, n = alcanza(this.mats(), r), fib = cuenta(this.mats(), 'fibra'), ready = this.listo();
      const key = n + '|' + fib + '|' + !!this.cura + '|' + ready;
      if (!force && key === this._rk) return; this._rk = key;
      const b = this.btn;
      this._wasHeal = !!this.cura; this._ready = ready;
      b.querySelector('b.n').textContent = String(n);
      b.classList.toggle('is-zero', n < 1);
      b.classList.toggle('is-heal', !!this.cura);
      b.classList.toggle('is-ready', ready);
      const txt = r.name + ' (tecla ' + r.keyName + '): ' + costoTxt(r) + ', recuperas el ' + Math.round(r.heal * 100) + ' % de tu vida en ' + r.dur + ' s. Llevas ' + fib + ' ' + nombreMat('fibra', fib) + ': alcanza para ' + n + (n === 1 ? ' venda.' : ' vendas.');
      b.title = txt; b.setAttribute('aria-label', txt);
      try { const v = root.document.getElementById('vital'); if (v) v.classList.toggle('tm-of-cura', !!this.cura); } catch (_) { /* nada */ }
    }
    renderCd() {
      if (!this.btn || !this.bar || this.bar.hidden) return;
      const r = BY_ID.venda, p = this.cd > 0 ? Math.round(this.cd / r.cd * 100) : 0;
      if (this.btn._p !== p) { this.btn._p = p; this.btn.querySelector('i.cd').style.setProperty('--p', p + '%'); }
      if (!!this.cura !== this._wasHeal || this.listo() !== this._ready) this.render(true);
    }
  }

  function leer(k) { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (_) { return null; } }
  function escribir(k, v) { try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (_) { /* sin almacenamiento: se volverá a explicar */ } }

  // ════════════════════════════════════════════════════════════════════
  // 3. Instalación: junto a los módulos de la beta que instala el motor
  // ════════════════════════════════════════════════════════════════════
  const apagado = () => { try { return new URLSearchParams(root.location.search).get('oficio') === '0'; } catch (_) { return false; } };
  function instalar(app) {
    if (root.__TM_OFICIO__ || !app || apagado()) return;
    try { new Oficio(app); } catch (e) { try { console.error('Oficio beta:', e); } catch (_) { /* nada */ } }
  }
  const HOOKS = ['__TM_REY_INSTALL__', '__TM_GLITCH_INSTALL__', '__TM_VEG_INSTALL__', '__TM_COMBAT_INSTALL__'];
  for (const h of HOOKS) {
    const prev = root[h];
    if (typeof prev !== 'function' || prev.__tmOficio) continue;
    const w = function (app) { try { return prev.apply(this, arguments); } finally { instalar(app); } };
    w.__tmOficio = true; root[h] = w;
  }
  root.__TM_OFICIO_API__ = API;
  root.__TM_OFICIO_INSTALL__ = instalar;
})(typeof window !== 'undefined' ? window : globalThis);
