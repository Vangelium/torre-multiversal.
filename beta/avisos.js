/*
 * Torre Multiversal · beta/avisos.js — Avisos limpios y versión al día (v1, 04-12-2026)
 *
 * Pedido de Yonnah (04-12, después de jugar en cooperativo con su hijo): «tiene mucho texto, aparecen
 * algunos null, y él no tiene actualizado el HUD ni la nueva ulti».
 *
 *  1. Avisos: un aviso repetido no se apila (se renueva y muestra «×3»), hay 2 a la vez como máximo
 *     (regla 7 del mapa del HUD), duran 3 s como máximo, y un texto roto («null», «undefined», «NaN»)
 *     no se muestra (queda anotado en la consola para arreglarlo).
 *  2. Metas: cuando ya no quedan metas («Metas iniciales completadas»), el recuadro se oculta.
 *  3. Versión nueva: si se publica otra versión mientras juegas, aparece «Nueva versión · Actualizar».
 *  4. Cooperativo: cada celular anuncia su versión ['xw', versión]. Si la de tu compañero es distinta,
 *     o si no anuncia ninguna (tiene una versión anterior o abrió el juego oficial), se avisa a quien
 *     sí la tiene, con su nombre: así nadie juega con un compañero desactualizado sin saberlo.
 *
 * No cambia reglas de juego ni el guardado. Se apaga con ?avisos=0.
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════════════════════════════════
  // 1. Reglas (funciones puras)
  // ════════════════════════════════════════════════════════════════════
  const MAX_VISIBLE = 2, MAX_MS = 3000, MIN_MS = 1200;
  const BROKEN = /(^|[^A-Za-zÁÉÍÓÚáéíóúñÑ])(null|undefined|NaN|\[object Object\])([^A-Za-zÁÉÍÓÚáéíóúñÑ]|$)/;
  const GRACE = 20;        // segundos que se espera el anuncio de versión de un compañero
  const POLL = 300;        // cada cuántos segundos se revisa si hay una versión publicada más nueva

  /** ¿El texto de un aviso viene roto (un valor que no se llenó)? */
  function broken(text) { return BROKEN.test(String(text == null ? 'null' : text)); }
  /** Duración razonable de un aviso. */
  function clampMs(ms) { const n = +ms; return Math.max(MIN_MS, Math.min(MAX_MS, Number.isFinite(n) && n > 0 ? n : MAX_MS)); }
  /**
   * Versión de la página: las versiones (?v=) de todos sus scripts, en orden. Cada paquete renueva al menos
   * una, así que cambia con cada publicación sin que nadie tenga que acordarse de nada.
   */
  function buildTag(html) {
    const out = [], re = /<script[^>]+src="([^"?]+)\?v=([^"&]+)"/g; let m;
    while ((m = re.exec(String(html || '')))) out.push(m[1].replace(/^.*\//, '') + '@' + m[2]);
    if (!out.length) return '';
    let h = 2166136261; const s = out.join('|');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36) + '-' + out.length;
  }
  /** Qué decir del compañero según su anuncio de versión. */
  function peerNote(name, mine, theirs) {
    const who = String(name || 'Tu compañero').slice(0, 16);
    if (theirs === undefined) return who + ' tiene una versión anterior del juego: que cierre la pestaña y abra la beta de nuevo';
    if (theirs && mine && theirs !== mine) return who + ' tiene otra versión del juego: los dos deben cerrar la pestaña y abrir la beta de nuevo';
    return null;
  }
  const API = Object.freeze({ MAX_VISIBLE, MAX_MS, MIN_MS, GRACE, POLL, broken, clampMs, buildTag, peerNote });

  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  root.__TM_AVISOS_API__ = API;
  if (!root.document) return;

  // ════════════════════════════════════════════════════════════════════
  // 2. Controlador
  // ════════════════════════════════════════════════════════════════════
  const STYLE = `
  .toast .tm-x{display:inline-block;margin-left:6px;padding:0 5px;border-radius:6px;background:rgba(255,215,106,.22);color:#ffd76a;font-weight:700}
  #btn-goals.tm-goals-done{display:none !important}
  #tm-version{position:fixed;left:4vw;right:4vw;margin:0 auto;width:fit-content;top:max(8px,env(safe-area-inset-top));z-index:45;display:flex;gap:8px;align-items:center;
    max-width:520px;padding:7px 8px 7px 12px;border:2px solid #ffd76a;border-radius:10px;background:rgba(14,10,24,.94);color:#fff2c8;
    font:700 12px/1.3 var(--font-label,monospace);box-shadow:0 4px 0 rgba(0,0,0,.5)}
  #tm-version[hidden]{display:none}
  #tm-version span{flex:1;min-width:0}
  #tm-version button{flex:none;min-height:36px;padding:0 12px;border:2px solid #2a1a0a;border-radius:8px;background:#ffd76a;color:#2a1606;font:700 12px var(--font-label,monospace);cursor:pointer}
  #tm-version button.x{background:transparent;border-color:transparent;color:#d8c8a0;padding:0 6px}
  `;
  class Avisos {
    constructor(app) {
      // La versión se lee con la página completa: al instalarse, el navegador aún no lee los scripts que vienen después del motor.
      this.app = app; this.tag = '';
      const read = () => { this.tag = buildTag(document.documentElement.outerHTML); };
      if (document.readyState === 'complete') read(); else root.addEventListener('load', read, { once: true });
      this.peers = new Map();    // pid → { tag, since, told }
      this.stats = { merged: 0, dropped: 0, trimmed: 0, broken: 0, polls: 0, newer: false, sent: 0, got: 0, told: 0 };
      this.grace = GRACE; this.dismissed = new Set();
      this.css(); this.wrapToast(); this.goals(); this.versionUi(); this.watchVersion(); this.netHook();
      // El motor crea su interfaz (avisos, metas) después de instalar los módulos: se reintenta hasta que exista.
      this._late = setInterval(() => { this.wrapToast(); if (!this._goals) this.goals(); if (this.app.ui && this.app.ui.__tmAvisos && this._goals) clearInterval(this._late); }, 250);
      root.__TM_AVISOS__ = this;
    }
    fail(e) { if (this._f) return; this._f = true; console.error('Avisos beta:', e); setTimeout(() => { this._f = false; }, 4000); }
    now() { return (root.performance ? root.performance.now() : Date.now()) / 1000; }
    css() { if (document.getElementById('tm-avisos-style')) return; const st = document.createElement('style'); st.id = 'tm-avisos-style'; st.textContent = STYLE; document.head.appendChild(st); }

    // ── Avisos sin repetidos, máximo 2 ──
    wrapToast() {
      const ui = this.app.ui; if (!ui || typeof ui.toast !== 'function' || ui.__tmAvisos) return;
      ui.__tmAvisos = true;
      const orig = ui.toast, self = this;
      ui.toast = function (text, kind, ms, keep) {
        const box = ui.toastsEl, plain = typeof text === 'string' || typeof text === 'number';
        try {
          if (plain && broken(text)) { self.stats.broken++; console.warn('Aviso con un valor vacío (no se muestra):', text); return undefined; }
          // Repetido: se quita el anterior y el nuevo lleva la cuenta («×3»). Así dura lo mismo que uno nuevo.
          let n = 1; const key = plain ? String(text) : null;
          if (box && key) {
            const same = [...box.children].find(q => q.dataset.tmKey === key);
            if (same) { n = (+same.dataset.tmN || 1) + 1; same.remove(); self.stats.merged++; }
          }
          const before = box ? box.childElementCount : 0;
          const r = orig.call(ui, text, kind, keep ? ms : clampMs(ms), keep);
          if (box && box.childElementCount > before) {
            const el = box.lastElementChild;
            if (key) el.dataset.tmKey = key;
            if (n > 1) { el.dataset.tmN = n; const x = document.createElement('span'); x.className = 'tm-x'; x.textContent = '×' + n; el.appendChild(x); }
          }
          if (box) while (box.childElementCount > MAX_VISIBLE) {
            const old = [...box.children].find(q => !q.dataset.keep) || box.firstElementChild;
            old.remove(); self.stats.trimmed++;
          }
          return r;
        } catch (e) { self.fail(e); return orig.apply(ui, arguments); }
      };
    }
    // ── Metas terminadas: el recuadro se oculta ──
    goals() {
      const btn = document.getElementById('btn-goals'), sum = document.getElementById('goal-summary'); if (!btn || !sum || this._goals) return;
      this._goals = true;
      const upd = () => btn.classList.toggle('tm-goals-done', /^\s*Metas iniciales completadas\s*$/.test(sum.textContent || ''));
      upd(); new MutationObserver(upd).observe(sum, { childList: true, characterData: true, subtree: true });
    }

    // ── Versión ──
    versionUi() {
      const v = this.vEl = document.createElement('div'); v.id = 'tm-version'; v.hidden = true; v.setAttribute('role', 'status'); v.setAttribute('aria-live', 'polite');
      v.innerHTML = '<span></span><button type="button" class="go">Actualizar</button><button type="button" class="x" aria-label="Cerrar aviso">✕</button>';
      document.body.appendChild(v);
      v.querySelector('.go').addEventListener('click', () => this.reload());
      v.querySelector('.x').addEventListener('click', () => { if (this.vKey) this.dismissed.add(this.vKey); v.hidden = true; });
    }
    show(key, text, canUpdate) {
      if (this.dismissed.has(key)) return;
      this.vKey = key; this.vEl.querySelector('span').textContent = text;
      this.vEl.querySelector('.go').hidden = !canUpdate; this.vEl.hidden = false;
    }
    reload() {
      try { const a = this.app; if (a.saves && a.saves.markDirty) a.saves.markDirty(); if (typeof a._saveNow === 'function') a._saveNow(); } catch (_) { /* se guarda igual al salir */ }
      setTimeout(() => root.location.reload(), 350);
    }
    async poll() {
      if (!root.fetch || this.stats.newer || !this.tag) return;
      this.stats.polls++;
      try {
        const u = new URL(root.location.href); u.hash = ''; u.searchParams.set('tmv', Date.now().toString(36));
        const r = await root.fetch(u.toString(), { cache: 'no-store', credentials: 'same-origin' }); if (!r.ok) return;
        const tag = buildTag(await r.text());
        if (tag && this.tag && tag !== this.tag) { this.stats.newer = true; this.show('newer', 'Hay una versión nueva del juego', true); }
      } catch (_) { /* sin internet: se revisa después */ }
    }
    watchVersion() {
      setTimeout(() => this.poll(), 20000);
      setInterval(() => this.poll(), POLL * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.now() - (this._lp || 0) > 60) { this._lp = this.now(); this.poll(); } });
    }

    // ── Cooperativo: cada uno anuncia su versión ──
    netHook() {
      const N = root.__TM_NET__; if (!N) return;
      N.on('xw', (e, t, s) => { try { this.onPeer(e, t, s); } catch (er) { this.fail(er); } });
      setInterval(() => { try { this.tick(); } catch (e) { this.fail(e); } }, 1000);
    }
    tick() {
      const s = this.app.session, N = root.__TM_NET__;
      if (!s || !s.roster || !s.self || this.app.mode !== 'game' || !this.tag) { this.peers.clear(); this._sig = ''; return; }
      const others = s.roster.filter(r => r && r.pid && r.pid !== s.self.pid), sig = others.map(r => r.pid).sort().join(',');
      if (sig !== this._sig || this.now() - (this._sent || 0) > 30) {   // alguien entró, o cada 30 s
        this._sig = sig; this._sent = this.now();
        if (others.length && N && N.send(s, ['xw', this.tag])) this.stats.sent++;
      }
      const t = this.now();
      for (const r of others) {
        let p = this.peers.get(r.pid); if (!p) { p = { tag: undefined, since: t, told: false }; this.peers.set(r.pid, p); }
        if (!p.told && p.tag === undefined && t - p.since > this.grace) this.tell(r, p);
      }
      for (const pid of [...this.peers.keys()]) if (!others.some(r => r.pid === pid)) this.peers.delete(pid);
    }
    onPeer(e, t, s) {
      if (!e || !e.pid || !Array.isArray(t) || typeof t[1] !== 'string' || t[1].length > 40) return;
      this.stats.got++;
      const r = (s.roster || []).find(q => q.pid === e.pid) || { pid: e.pid, name: null };
      let p = this.peers.get(e.pid); if (!p) { p = { tag: undefined, since: this.now(), told: false }; this.peers.set(e.pid, p); }
      const first = p.tag === undefined; p.tag = t[1];
      if (first && this.tag) { const N = root.__TM_NET__; if (N && N.send(s, ['xw', this.tag])) this.stats.sent++; }   // respondo para que él también sepa
      if (!this.tag) return;
      if (p.tag !== this.tag && !p.told) this.tell(r, p);
    }
    tell(r, p) {
      const note = peerNote(r.name, this.tag, p.tag); if (!note) return;
      p.told = true; this.stats.told++;
      this.show('peer:' + r.pid + ':' + (p.tag || 'none'), note, false);
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // 3. Instalación (después del combate, que trae la red compartida)
  // ════════════════════════════════════════════════════════════════════
  const apagado = () => { try { return new URLSearchParams(root.location.search).get('avisos') === '0'; } catch (_) { return false; } };
  function instalar(app) {
    if (root.__TM_AVISOS__ || !app || apagado()) return;
    try { new Avisos(app); } catch (e) { try { console.error('Avisos beta:', e); } catch (_) { /* nada */ } }
  }
  const prev = root.__TM_COMBAT_INSTALL__;
  if (typeof prev === 'function' && !prev.__tmAvisos) {
    const w = function (app) { const r = prev.apply(this, arguments); instalar(app); return r; };
    w.__tmAvisos = true; root.__TM_COMBAT_INSTALL__ = w;
  }
})(typeof window !== 'undefined' ? window : globalThis);
