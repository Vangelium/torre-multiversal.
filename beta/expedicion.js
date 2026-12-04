/* Torre Multiversal · Loop de expedición (beta) · 29-11-2026
 *
 * Pedido del director: «ya tenemos bastante construido; ahora hay que crear los loops del
 * juego (batallas, recolección, crafteo, granja) y hacer que sean entretenidos».
 *
 * Sales con una meta, peleas y recolectas, vuelves a tu refugio, preparas y refuerzas,
 * cosechas y sales de nuevo más fuerte y más lejos:
 *  - BOTÍN DE CRIATURAS: cada criatura en la que participaste puede soltar su material
 *    (personal: en cooperativo cada celular decide el suyo, como las esencias).
 *  - REFUGIO en el Valle del Alba, junto al campamento: cabaña, mesa de trabajo y huerto.
 *  - MESA DE TRABAJO: consumibles (vendas, ungüento, tónicos) y refuerzos por ranura (I–V).
 *  - HUERTO: las 31 especies de la vegetación crecen mientras juegas y dan pétalos, fibra,
 *    caña y más semillas. El herbario abre surcos nuevos.
 *  - UN SOLO BOTÓN ✚ (el de las vendas de crafteo.js): tocar usa lo elegido, mantener elige
 *    entre la venda de fibra y los consumibles de la mesa. V usa · X cambia. Sin crafteo.js
 *    (?oficio=0) el módulo trae su propio botón.
 *
 * Integración sin reescribir el motor (igual que combate.js):
 *  - Los materiales viven en `progress.materials` (registrados en beta/game.js) y el resto en
 *    `progress.expedicion` (normalizado por `__tmExpSave` en beta/game.js).
 *  - Los efectos (refuerzos y tónicos) se suman a los del árbol de habilidades envolviendo
 *    `__TM_COMBAT__.mods()`: así viajan por los mismos caminos del cooperativo.
 *  - Las curas usan `__TM_COMBAT__.heal()`, que para un invitado pasa por el anfitrión.
 *  - La cabaña es un obstáculo real del terreno; la huella del mundo se calcula antes de
 *    ponerla, así el cooperativo y el ritual del Rey no cambian.
 * Activación por defecto en /beta/; desactivar con ?exp=0.
 */
(function (root) {
  'use strict';

  // ════════════════════════════════════════════════════════════════════
  // 1. Reglas puras (probadas con node --test)
  // ════════════════════════════════════════════════════════════════════
  const okKey = k => typeof k === 'string' && /^[a-z0-9-]{1,32}$/.test(k);
  const num = (x, a, b) => Number.isFinite(+x) ? Math.min(b, Math.max(a, Math.floor(+x))) : a;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  /** Rarezas (mismos nombres y colores que el equipo del motor). */
  const RARITY = Object.freeze([
    Object.freeze({ name: 'Común', color: '#d8d2c2' }),
    Object.freeze({ name: 'Poco común', color: '#79c46c' }),
    Object.freeze({ name: 'Rara', color: '#5c9cff' })
  ]);
  /**
   * Materiales nuevos. p: propiedades 0–5 [Energía, Reactividad, Cohesión, Magia, Conservación]
   * (auditoría económica, para la economía futura). col: color del rombo en la bolsa.
   */
  const M = (name, tier, from, where, p, col, desc, extra) => Object.freeze(Object.assign({ name, tier, from: Object.freeze(from), where, p: Object.freeze(p), col, desc }, extra || {}));
  const MATS = Object.freeze({
    rocio: M('Rocío', 0, ['gotita'], 'Valle del Alba', [1, 2, 1, 1, 2], '#72b0ee', 'Gotas que guardan las gotitas. Sirven para tónicos.'),
    vellon: M('Vellón', 0, ['lanudo'], 'Valle del Alba', [0, 0, 4, 0, 3], '#efe4cc', 'Lana tibia de lanudo. Refuerza el torso.'),
    quitina: M('Quitina', 0, ['escarabajo'], 'Valle del Alba', [0, 1, 4, 0, 4], '#c8864a', 'Placa de caparazón de escarabajo. Refuerza el arma.'),
    cera: M('Cera', 0, ['avispa'], 'Valle del Alba', [2, 2, 2, 0, 3], '#efc44a', 'Cera de colmena, aún tibia. Para tónicos y manos.'),
    pluma: M('Pluma', 0, ['buho', 'halcon', 'buitre'], 'Valle del Alba de noche, Pradera y Dunas', [1, 3, 0, 1, 2], '#e8e2d4', 'Pluma de ave de presa. Para la cabeza y la capa.'),
    pelaje: M('Pelaje', 1, ['liebre', 'tejon'], 'Pradera del Alba (Torre)', [0, 1, 3, 0, 3], '#c8a060', 'Pelaje corto y fuerte. Refuerza torso y capa.'),
    savia: M('Savia', 1, ['retono'], 'Pradera del Alba (Torre)', [2, 1, 2, 2, 2], '#a8d85a', 'Savia de retoño. Cura y da vigor.'),
    colmillo: M('Colmillo', 1, ['jabali', 'zorro'], 'Bosque de Ámbar (Torre)', [2, 3, 3, 0, 4], '#f4ead2', 'Colmillo afilado. Refuerza el arma.'),
    espora: M('Espora', 1, ['seta'], 'Bosque de Ámbar (Torre)', [1, 4, 0, 3, 1], '#b07ad0', 'Polvo de seta que pica en la nariz. Para la cabeza.'),
    bellota: M('Bellota de ámbar', 1, ['bellotero'], 'Bosque de Ámbar (Torre)', [3, 1, 3, 1, 4], '#d08a3a', 'Bellota dura como piedra. Para las manos.'),
    'piel-escarcha': M('Piel de escarcha', 2, ['lobo', 'armino'], 'Tundra Helada (Torre)', [0, 1, 4, 1, 5], '#cfe6f2', 'Piel que nunca se moja. Refuerza el torso.'),
    'cristal-escarcha': M('Cristal de escarcha', 2, ['golem', 'espiritu'], 'Tundra Helada (Torre)', [1, 2, 3, 4, 5], '#8ee0ff', 'Hielo que no se derrite. Para la cabeza y los pies.'),
    'pua-ceniza': M('Púa de ceniza', 2, ['escorpion', 'gusano'], 'Dunas de Ceniza (Torre)', [3, 4, 3, 1, 4], '#8a7a78', 'Púa ennegrecida y venenosa. Refuerza el arma.'),
    brasa: M('Brasa viva', 2, ['salamandra'], 'Dunas de Ceniza (Torre)', [5, 4, 1, 3, 1], '#ff7a3a', 'Brasa que late como un corazón. Para manos y capa.'),
    petalo: M('Pétalos', 0, [], 'Tu huerto (cosecha de flores)', [1, 1, 0, 3, 1], '#f08cc0', 'Pétalos frescos de tu huerto. Para ungüentos y tónicos.', { campo: true })
  });
  const MAT_IDS = Object.freeze(Object.keys(MATS));
  /** Qué suelta cada especie (el limo ya suelta el gel del ritual; el conejo, nada). */
  const DROP_OF = Object.freeze(Object.fromEntries(MAT_IDS.flatMap(id => MATS[id].from.map(sp => [sp, id]))));
  const DROP = Object.freeze({ chance: 0.55, night: 0.7, pity: 4, elite: 3, assist: 7, max: 99 });
  /** Materiales del motor que también usan las recetas. */
  const BASE_NAMES = Object.freeze({ fibra: 'Fibra de pasto', cana: 'Caña de matorral', semilla: 'Semillas silvestres',
    furioso: 'Fragmento furioso', acorazado: 'Fragmento acorazado', veloz: 'Fragmento veloz', vampirico: 'Fragmento vampírico' });
  const FRAGS = Object.freeze(['furioso', 'acorazado', 'veloz', 'vampirico']);
  const matName = id => (MATS[id] && MATS[id].name) || BASE_NAMES[id] || (/^sem-/.test(id) ? 'Semillas' : id);

  /**
   * Botín de una criatura. opts: { rng, night, bonus, pity } → { mat, n, pity }.
   * Nunca más de DROP.pity vencidas seguidas sin nada (el ritmo no se corta).
   */
  function rollDrop(species, opts) {
    const o = opts || {}, mat = DROP_OF[species], pity = num(o.pity, 0, 99);
    if (!mat) return { mat: null, n: 0, pity };
    const p = Math.min(0.95, (o.night ? DROP.night : DROP.chance) + (+o.bonus || 0));
    const r = typeof o.rng === 'function' ? o.rng() : Math.random();
    if (r < p || pity >= DROP.pity) return { mat, n: 1, pity: 0 };
    return { mat: null, n: 0, pity: pity + 1 };
  }

  /** Consumibles. in: ingredientes; eff: efecto. */
  const R = (id, name, glyph, ins, eff, desc) => Object.freeze({ id, name, glyph, in: Object.freeze(ins), eff: Object.freeze(eff), desc });
  const RECIPES = Object.freeze([
    R('unguento', 'Ungüento de savia', '❤', { savia: 1, petalo: 2, fibra: 2 }, { heal: 0.55, over: 3, regen: 1.5, regenDur: 20 }, 'Cura el 55 % de tu vida en 3 segundos y después 1,5 por segundo durante 20 segundos.'),
    R('furia', 'Tónico de furia', '⚔', { cera: 2, rocio: 1, semilla: 1 }, { buff: 'furia', dmg: 0.15, dur: 120 }, '+15 % de daño durante 2 minutos.'),
    R('coraza', 'Tónico de coraza', '⬡', { quitina: 2, rocio: 1, cana: 1 }, { buff: 'coraza', armor: 0.15, dur: 120 }, 'Recibes un 15 % menos de daño durante 2 minutos.'),
    R('cazador', 'Tónico del cazador', '◈', { pluma: 1, petalo: 2, rocio: 1 }, { buff: 'cazador', loot: 0.2, dur: 180 }, '+20 % de probabilidad de botín durante 3 minutos.')
  ]);
  const RECIPE = Object.freeze(Object.fromEntries(RECIPES.map(r => [r.id, r])));
  const INV_MAX = 9;

  /** Refuerzos por ranura: material A (niveles I–II), B (III) y C (IV–V). */
  const S = (slot, name, glyph, eff, v, line, txt) => Object.freeze({ slot, name, glyph, eff, v, line: Object.freeze(line), txt });
  const REF = Object.freeze([
    S('main', 'Arma', '⚔', 'dmg', 0.05, ['quitina', 'colmillo', 'pua-ceniza'], v => `+${pc(v)} de daño`),
    S('body', 'Torso', '⬡', 'armor', 0.04, ['vellon', 'pelaje', 'piel-escarcha'], v => `−${pc(v)} de daño recibido`),
    S('head', 'Cabeza', '◎', 'critC', 0.02, ['pluma', 'espora', 'cristal-escarcha'], v => `+${pc(v)} de probabilidad de crítico`),
    S('hands', 'Manos', '✸', 'critD', 0.1, ['cera', 'bellota', 'brasa'], v => `+${pc(v)} de daño crítico`),
    S('feet', 'Pies', '✚', 'regen', 0.3, ['rocio', 'savia', 'cristal-escarcha'], v => `+${fx1(v)} de vida por segundo`),
    S('cape', 'Capa', '◈', 'essence', 0.04, ['pluma', 'pelaje', 'brasa'], v => `+${pc(v)} de probabilidad de esencia`)
  ]);
  const REF_BY = Object.freeze(Object.fromEntries(REF.map(r => [r.slot, r])));
  const REF_MAX = 5;
  /** Costo de subir a cada nivel (A, B, C según la línea; frag = fragmentos de élite). */
  const REF_COST = Object.freeze([null,
    Object.freeze({ A: 4, fibra: 3 }), Object.freeze({ A: 8, cana: 3 }), Object.freeze({ B: 5, A: 4 }),
    Object.freeze({ C: 5, B: 3, frag: 1 }), Object.freeze({ C: 8, B: 5, frag: 2 })]);
  function pc(v) { return (Math.round(v * 1000) / 10).toString().replace('.', ',') + ' %'; }
  function fx1(v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); }
  /** Lista de materiales para subir `slot` al nivel `lv` (los fragmentos se piden como 'frag'). */
  function refCost(slot, lv) {
    const r = REF_BY[slot], c = REF_COST[lv]; if (!r || !c) return null;
    const out = {};
    for (const [k, n] of Object.entries(c)) {
      const id = k === 'A' ? r.line[0] : k === 'B' ? r.line[1] : k === 'C' ? r.line[2] : k;
      out[id] = (out[id] || 0) + n;
    }
    return out;
  }
  /** Qué fragmentos se gastan: primero los que más tienes (determinista). */
  function pickFrags(mats, n) {
    const out = {}; let left = n;
    const have = FRAGS.map(id => [id, (mats && mats[id]) | 0]).sort((a, b) => b[1] - a[1] || FRAGS.indexOf(a[0]) - FRAGS.indexOf(b[0]));
    for (const [id, h] of have) { if (left <= 0) break; const k = Math.min(h, left); if (k > 0) { out[id] = k; left -= k; } }
    return left > 0 ? null : out;
  }
  /** ¿Alcanza para la lista? → { ok, miss: [{ id, have, need }] } (frag cuenta todos los fragmentos). */
  function check(mats, need, times = 1) {
    const miss = [];
    for (const [id, n] of Object.entries(need)) {
      const have = id === 'frag' ? FRAGS.reduce((a, f) => a + ((mats && mats[f]) | 0), 0) : (mats && mats[id]) | 0;
      if (have < n * times) miss.push({ id, have, need: n * times });
    }
    return { ok: !miss.length, miss };
  }
  /** Resta la lista de la bolsa (copia). Devuelve null si no alcanza. */
  function spend(mats, need, times = 1) {
    if (!check(mats, need, times).ok) return null;
    const m = Object.assign({}, mats);
    for (const [id, n] of Object.entries(need)) {
      if (id === 'frag') { const f = pickFrags(m, n * times); if (!f) return null; for (const [k, q] of Object.entries(f)) m[k] -= q; }
      else m[id] -= n * times;
    }
    return m;
  }

  // ── Guardado: progress.expedicion (debe coincidir con __tmExpSave de beta/game.js) ──
  const SLOTS = Object.freeze(REF.map(r => r.slot));
  const PLOT = Object.freeze({ base: 6, max: 12, per: 5 });
  function normalize(s) {
    const o = s && typeof s === 'object' && !Array.isArray(s) ? s : {}, inv = {}, ref = {};
    for (const r of RECIPES) { const n = num(o.inv && o.inv[r.id], 0, INV_MAX); if (n > 0) inv[r.id] = n; }
    for (const k of SLOTS) { const n = num(o.ref && o.ref[k], 0, REF_MAX); if (n > 0) ref[k] = n; }
    const plot = [];
    for (let i = 0; i < PLOT.max; i++) {
      const c = Array.isArray(o.plot) ? o.plot[i] : null;
      plot.push(c && typeof c === 'object' && okKey(c.sp) ? { sp: c.sp, t: num(c.t, 0, 1e9) } : null);
    }
    const uniq = (a, max) => [...new Set((Array.isArray(a) ? a : []).filter(okKey))].slice(0, max);
    const st = o.stats && typeof o.stats === 'object' ? o.stats : {};
    return {
      v: 1, clock: num(o.clock, 0, 1e9), inv, sel: okKey(o.sel) && RECIPE[o.sel] ? o.sel : null, ref, plot,
      herb: uniq(o.herb, 64), known: uniq(o.known, 16).filter(k => RECIPE[k]), pity: num(o.pity, 0, 9), intro: o.intro ? 1 : 0,
      stats: { drops: num(st.drops, 0, 1e9), crafted: num(st.crafted, 0, 1e9), harvests: num(st.harvests, 0, 1e9), ups: num(st.ups, 0, 1e9) }
    };
  }

  /** Recetas que ya conoces (se descubren al tener alguno de sus ingredientes). */
  function discover(sv, mats) {
    const out = [];
    for (const r of RECIPES) {
      if (sv.known.includes(r.id)) continue;
      if (Object.keys(r.in).some(id => ((mats && mats[id]) | 0) > 0)) { sv.known.push(r.id); out.push(r.id); }
    }
    return out;
  }
  /** Cuántas veces se puede preparar (también limitado por el máximo que se carga). */
  function craftMax(mats, sv, id) {
    const r = RECIPE[id]; if (!r) return 0;
    let n = INV_MAX - ((sv.inv[id]) | 0);
    for (const [k, q] of Object.entries(r.in)) n = Math.min(n, Math.floor(((mats && mats[k]) | 0) / q));
    return Math.max(0, n);
  }
  /** Prepara n consumibles en una sola operación. → { ok, mats, n } o { ok:false, why }. */
  function craft(mats, sv, id, n) {
    const r = RECIPE[id]; if (!r) return { ok: false, why: 'receta' };
    if (!sv.known.includes(id)) return { ok: false, why: 'desconocida' };
    const k = Math.min(num(n, 1, INV_MAX), craftMax(mats, sv, id));
    if (k < 1) return { ok: false, why: ((sv.inv[id]) | 0) >= INV_MAX ? 'lleno' : 'faltan', miss: check(mats, r.in).miss };
    const m = spend(mats, r.in, k); if (!m) return { ok: false, why: 'faltan', miss: check(mats, r.in, k).miss };
    sv.inv[id] = ((sv.inv[id]) | 0) + k; sv.stats.crafted += k;
    return { ok: true, mats: m, n: k };
  }
  /** Sube una ranura un nivel. → { ok, mats, lv } o { ok:false, why, miss }. */
  function upgrade(mats, sv, slot) {
    const r = REF_BY[slot]; if (!r) return { ok: false, why: 'ranura' };
    const lv = (sv.ref[slot] | 0) + 1; if (lv > REF_MAX) return { ok: false, why: 'max' };
    const need = refCost(slot, lv), c = check(mats, need);
    if (!c.ok) return { ok: false, why: 'faltan', miss: c.miss };
    const m = spend(mats, need); if (!m) return { ok: false, why: 'faltan', miss: c.miss };
    sv.ref[slot] = lv; sv.stats.ups++;
    return { ok: true, mats: m, lv };
  }
  /** Efectos de los refuerzos (solo ranuras con algo puesto) y de los tónicos activos. */
  function modsOf(sv, worn, buffs, now) {
    const m = { dmg: 0, armor: 0, critC: 0, critD: 0, regen: 0, essence: 0 };
    for (const r of REF) { const lv = sv && sv.ref ? sv.ref[r.slot] | 0 : 0; if (lv && (!worn || worn[r.slot])) m[r.eff] += r.v * lv; }
    for (const b of buffs || []) if (b.until > now) { if (b.dmg) m.dmg += b.dmg; if (b.armor) m.armor += b.armor; }
    for (const k of Object.keys(m)) m[k] = Math.round(m[k] * 1000) / 1000;
    return m;
  }
  const lootBonus = (buffs, now) => (buffs || []).reduce((a, b) => a + (b.until > now && b.loot ? b.loot : 0), 0);

  // ── Huerto ──
  const CROP = Object.freeze({ sec: Object.freeze({ pasto: 240, flor: 420, matorral: 600 }), far: Object.freeze(['tundra', 'dunas', 'cienaga', 'cristal']), farMul: 1.3 });
  const kindOf = sp => sp && (sp.kind === 'pasto' || sp.kind === 'flor') ? sp.kind : 'matorral';
  function growSec(sp) { if (!sp) return 0; return Math.round(CROP.sec[kindOf(sp)] * (CROP.far.includes(sp.biome) ? CROP.farMul : 1)); }
  /** Lo que da una cosecha. */
  function yieldOf(sp) {
    if (!sp) return {};
    const k = kindOf(sp), seed = sp.seedKey;
    if (k === 'pasto') return { fibra: 4, [seed]: 2 };
    if (k === 'flor') return { petalo: 3, [seed]: 2 };
    return { cana: 3, fibra: 1, [seed]: 1 };
  }
  /** Etapa de un surco: 0 sembrado, 1 brote, 2 crecida, 3 madura. */
  function stageOf(cell, sp, clock) {
    if (!cell || !sp) return null;
    const need = growSec(sp), k = Math.max(0, Math.min(1, (clock - cell.t) / need));
    return { stage: k >= 1 ? 3 : k >= 0.6 ? 2 : k >= 0.2 ? 1 : 0, k, left: Math.max(0, Math.ceil(need - (clock - cell.t))) };
  }
  const plotSlots = herbCount => Math.min(PLOT.max, PLOT.base + Math.floor((herbCount | 0) / PLOT.per));
  /** Planta en el surco i. byId: especies por id; mats: bolsa. → { ok, mats } */
  function plant(sv, mats, i, spId, byId) {
    const sp = byId && byId[spId]; if (!sp) return { ok: false, why: 'especie' };
    if (i < 0 || i >= plotSlots(sv.herb.length)) return { ok: false, why: 'cerrado' };
    if (sv.plot[i]) return { ok: false, why: 'ocupado' };
    if (((mats && mats[sp.seedKey]) | 0) < 1) return { ok: false, why: 'semilla' };
    const m = Object.assign({}, mats); m[sp.seedKey]--;
    sv.plot[i] = { sp: sp.id, t: sv.clock };
    return { ok: true, mats: m };
  }
  /** Cosecha el surco i si está maduro. → { ok, mats, got, newSpecies, slotsBefore, slotsAfter } */
  function harvest(sv, mats, i, byId) {
    const c = sv.plot[i], sp = c && byId && byId[c.sp]; if (!sp) return { ok: false, why: 'vacio' };
    const st = stageOf(c, sp, sv.clock); if (!st || st.stage < 3) return { ok: false, why: 'verde', left: st ? st.left : 0 };
    const got = yieldOf(sp), m = Object.assign({}, mats);
    for (const [k, n] of Object.entries(got)) m[k] = Math.min(DROP.max, ((m[k]) | 0) + n);
    const before = plotSlots(sv.herb.length), isNew = !sv.herb.includes(sp.id);
    if (isNew) sv.herb.push(sp.id);
    sv.plot[i] = null; sv.stats.harvests++;
    return { ok: true, mats: m, got, sp: sp.id, newSpecies: isNew, slotsBefore: before, slotsAfter: plotSlots(sv.herb.length) };
  }

  // ── Lugar del refugio: determinista a partir del terreno ──
  /**
   * Distribución alrededor del ancla A (centro del frente de la cabaña):
   * cabaña detrás (y < A.y), mesa adelante a la izquierda, huerto adelante a la derecha.
   */
  const LAYOUT = Object.freeze({
    box: Object.freeze({ x0: -4.4, x1: 5.6, y0: -3.1, y1: 4.9 }),
    cabin: Object.freeze({ x0: -2.6, x1: 2.6, y0: -2.7, y1: 0 }),
    bench: Object.freeze({ dx: -2.7, dy: 1.6 }),
    plot: Object.freeze({ dx: 0.6, dy: 1.3, cols: 4, rows: 3 })
  });
  /** Círculos de colisión de la cabaña (como los muros de las ruinas). */
  function cabinObstacles(A) {
    const out = [];
    for (let x = -2.2; x <= 2.21; x += 0.88) for (const y of [-0.45, -1.35, -2.25]) out.push({ x: A.x + x, y: A.y + y, r: 0.5 });
    out.push({ x: A.x + LAYOUT.bench.dx, y: A.y + LAYOUT.bench.dy - 0.05, r: 0.55 });
    return out;
  }
  function plotCells(A) {
    const P = LAYOUT.plot, out = [];
    for (let j = 0; j < P.rows; j++) for (let i = 0; i < P.cols; i++) out.push({ x: A.x + P.dx + i + 0.5, y: A.y + P.dy + j + 0.5 });
    return out;
  }
  /**
   * T: terreno del motor (w, h, kind, level, idx, inBounds, dirtAt, obstacles, spawns, portals, lamps).
   * avoid: círculos que respetar (santuario, charca…). → { x, y, z, level } o null.
   */
  function findSite(T, avoid) {
    if (!T || !T.spawns || !T.spawns.length) return null;
    const sp = T.spawns.reduce((a, s) => ({ x: a.x + s.x / T.spawns.length, y: a.y + s.y / T.spawns.length }), { x: 0, y: 0 });
    const ci = Math.floor(sp.x), cj = Math.floor(sp.y);
    if (!T.inBounds(ci, cj)) return null;
    const lv0 = T.level[T.idx(ci, cj)], B = LAYOUT.box, cands = [];
    for (let dy = -10; dy <= 10; dy++) for (let dx = -16; dx <= 16; dx++) {
      const d = Math.hypot(dx, dy); if (d < 8.5 || d > 16) continue;
      // Preferencias: al este del campamento, a la misma altura que él y cerca (pero no encima).
      cands.push({ x: Math.floor(sp.x) + dx + 0.5, y: Math.floor(sp.y) + dy + 0.5, score: Math.abs(d - 10.5) + (dx < 0 ? 6 : 0) + Math.abs(dy) * 0.25 });
    }
    cands.sort((a, b) => a.score - b.score || a.y - b.y || a.x - b.x);
    const obs = T.obstacles || [], far = (x, y, list, r) => (list || []).every(p => Math.hypot(p.x - x, p.y - y) > r);
    for (const c of cands) {
      let ok = true, dirt = 0, cells = 0;
      for (let y = Math.floor(c.y + B.y0); ok && y <= Math.floor(c.y + B.y1); y++) for (let x = Math.floor(c.x + B.x0); x <= Math.floor(c.x + B.x1); x++) {
        if (!T.inBounds(x, y)) { ok = false; break; }
        const k = T.idx(x, y); if (T.kind[k] !== 0 || T.level[k] !== lv0) { ok = false; break; }
        cells++; if (T.dirtAt && (T.dirtAt(x, y) || T.dirtAt(x + 1, y + 1))) dirt++;
      }
      if (!ok || dirt > cells * 0.12) continue;
      const x0 = c.x + B.x0 - 0.4, x1 = c.x + B.x1 + 0.4, y0 = c.y + B.y0 - 0.4, y1 = c.y + B.y1 + 0.4;
      if (obs.some(o => o.x + o.r > x0 && o.x - o.r < x1 && o.y + o.r > y0 && o.y - o.r < y1)) continue;
      if (!far(c.x, c.y, T.portals, 10) || !far(c.x, c.y, T.lamps, 5) || !far(c.x, c.y, avoid, 0)) continue;
      if ((avoid || []).some(a => Math.hypot(a.x - c.x, a.y - c.y) < a.r + 6)) continue;
      return { x: c.x, y: c.y, z: lv0 * 3, level: lv0 };
    }
    return null;
  }

  // ════════════════════════════════════════════════════════════════════
  // 2. Pixel art (dibujado por código; mismo estilo y paleta que el juego)
  // ════════════════════════════════════════════════════════════════════
  const OUT = '#1d1712';
  const P = Object.freeze({
    wood: ['#2a1a10', '#3f2716', '#56361e', '#704628', '#8b5a33', '#a87244', '#c48f59', '#ddb07a'],
    thatch: ['#2e200c', '#4a3412', '#6a4c1a', '#8a6824', '#a8842e', '#c4a03e', '#dcbc5a', '#eed68a'],
    stone: ['#22232a', '#353843', '#4b505d', '#656c7b', '#838b9b', '#a6adbb', '#cbd1dc', '#eef1f5'],
    soil: ['#24160c', '#3a2414', '#53351e', '#6c4628', '#865a34', '#a07246'],
    grass: ['#16391f', '#1f5229', '#2b6e30', '#3d8c38', '#59aa42', '#82c552', '#b2df70', '#dcf29a'],
    glow: ['#ff9a2a', '#ffc54d', '#ffe39a', '#fff6d6'],
    metal: ['#2a2d36', '#4a4f5c', '#727a8a', '#a3abba', '#d6dce6'],
    flower: ['#d4589a', '#f08cc0', '#efb43a', '#ffe17a', '#9bd0ff']
  });
  const rgbCache = new Map();
  function rgb(hex) {
    let c = rgbCache.get(hex);
    if (!c) { const n = parseInt(hex.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; rgbCache.set(hex, c); }
    return c;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const hash = (x, y, k = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  /** Elige un tono de la rampa con tramado (v entre 0 y 1). */
  const tone = (ramp, v, x, y) => { const f = Math.max(0, Math.min(0.999, v)) * (ramp.length - 1), i = Math.floor(f); return ramp[Math.min(ramp.length - 1, i + (f - i > bayer(x, y) ? 1 : 0))]; };

  class Px {
    constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
    set(x, y, hex, a = 255) {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h || !hex) return;
      const c = rgb(hex), i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a;
    }
    alpha(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
    rect(x, y, w, h, hex, a) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, hex, a); }
    /** Pinta píxel a píxel donde inside(x, y) es verdad; col(x, y) decide el color. */
    fill(x0, y0, x1, y1, inside, col, a) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x + 0.5, y + 0.5)) this.set(x, y, col(x, y), a); }
    /** Contorno exterior de 1 píxel (como el resto del juego). */
    outline(hex = OUT, only) {
      const mark = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y)) continue;
        if (this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1)) if (!only || only(x, y)) mark.push([x, y]);
      }
      for (const [x, y] of mark) this.set(x, y, hex);
      return this;
    }
    rows(x0, y0, rows, pal, a) { rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) this.set(x0 + x, y0 + y, pal[ch], ch === ch.toUpperCase() && ch !== ch.toLowerCase() && pal.__emit ? 192 : a); })); return this; }
    canvas() {
      const c = root.document.createElement('canvas'); c.width = this.w; c.height = this.h;
      c.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0); return c;
    }
  }
  /** Volumen con luz desde arriba a la izquierda (como el resto del juego). */
  function shadeBlob(px, inside, cx, cy, rx, ry, ramp, k = {}) {
    const lx = -0.55, ly = -0.83, x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1), y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
    px.fill(x0, y0, x1, y1, inside, (x, y) => {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, rim = !inside(x - 0.5, y + 0.5) || !inside(x + 1.5, y + 0.5) || !inside(x + 0.5, y - 0.5) || !inside(x + 0.5, y + 1.5);
      let v = 0.56 - 0.42 * (nx * lx + ny * ly) * -1 - 0.15 * Math.hypot(nx, ny) - (rim ? 0.12 : 0) + (k.bias || 0);
      if (k.spec && nx * lx + ny * ly > 0.55 && Math.hypot(nx, ny) < 0.75) v = 1;
      return tone(ramp, v, x, y);
    }, k.alpha);
  }
  const ell = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

  /** Íconos de 12×12 (materiales y consumibles). */
  const ICON = 12;
  const ICONS = {
    rocio(px) { const ins = (x, y) => (ell(6, 7.6, 3.6, 3.4)(x, y) || (y < 7.6 && y > 1.2 && Math.abs(x - 6) < (y - 1.2) * 0.62)); shadeBlob(px, ins, 6, 6.2, 3.6, 4.6, ['#14254f', '#1f3f80', '#2d5fb3', '#4485d6', '#72b0ee', '#b7dcfb', '#f1fbff'], { spec: true }); },
    vellon(px) { const ins = (x, y) => ell(3.8, 7, 2.9, 2.6)(x, y) || ell(8.2, 7, 2.9, 2.6)(x, y) || ell(6, 4.6, 3, 2.6)(x, y) || ell(6, 8.4, 3.6, 2)(x, y); shadeBlob(px, ins, 6, 6.5, 5, 4, ['#6b5a44', '#a8956e', '#d9c9a6', '#efe4cc', '#fffaf0']); },
    quitina(px) {
      shadeBlob(px, ell(6, 6.4, 4.6, 4.2), 6, 6.4, 4.6, 4.2, ['#2a160a', '#5e3418', '#9a5a2a', '#c8864a', '#f2c08a', '#fff0d0'], { spec: true });
      for (let y = 3; y < 11; y++) px.set(6, y, '#3a200c'); px.set(4, 5, '#f2c08a'); px.set(8, 8, '#5e3418');
    },
    cera(px) {
      const ins = (x, y) => x > 1 && x < 11 && y > 2 && y < 11 && Math.abs(x - 6) + Math.abs(y - 6.5) * 0.55 < 6.3;
      shadeBlob(px, ins, 6, 6.5, 5, 4.5, ['#5a3a08', '#9a6a10', '#d49a1e', '#efc44a', '#ffe17a', '#fff4c4']);
      for (let y = 2; y < 11; y++) for (let x = 1; x < 11; x++) {
        if (!px.alpha(x, y)) continue;
        const r = Math.floor((y - 2) / 3), cx = (x + (r % 2) * 2) % 4;
        if ((y - 2) % 3 === 0 && cx !== 0) px.set(x, y, '#9a6a10'); else if (cx === 0) px.set(x, y, '#b07a12');
      }
      px.set(4, 4, '#fff4c4'); px.set(8, 7, '#fff4c4');
    },
    pluma(px) {
      for (let t = 0; t < 1; t += 0.02) {
        const x = 2.5 + t * 7.5, y = 10 - t * 8.5, w = Math.sin(t * Math.PI) * 2.4 + 0.4;
        for (let s = -w; s <= w; s += 0.5) px.set(Math.round(x + s * 0.7), Math.round(y + s * 0.6), s < 0 ? '#fffdf4' : (s > w * 0.6 ? '#9a9286' : '#d8d0c0'));
      }
      for (let t = 0; t < 1; t += 0.04) px.set(Math.round(1.5 + t * 8.5), Math.round(11 - t * 9.5), t < 0.2 ? '#6b5a44' : '#4a4036');
    },
    pelaje(px) {
      const ins = (x, y) => x > 1.4 && x < 10.6 && y > 2.6 && y < 10 + Math.sin(x * 2.1) * 0.9 && !(y < 3.8 && (x | 0) % 3 === 0);
      shadeBlob(px, ins, 6, 6.4, 4.8, 4, ['#3a2414', '#6a4a24', '#9a7038', '#c8a060', '#e8c890', '#fff0c8']);
      for (let x = 3; x < 10; x += 2) px.set(x, 6 + (x % 3), '#9a7038');
    },
    savia(px) {
      const ins = (x, y) => (ell(6, 7.5, 3.4, 3.3)(x, y) || (y < 7.5 && y > 1.6 && Math.abs(x - 6) < (y - 1.6) * 0.6));
      shadeBlob(px, ins, 6, 6.4, 3.4, 4.6, ['#1f3d1a', '#3a6a1e', '#5a8a2e', '#88b83a', '#b6e070', '#e8ffb0'], { spec: true });
      px.set(5, 7, '#f2d45e', 192); px.set(6, 8, '#f2d45e', 192);
    },
    colmillo(px) {
      for (let t = 0; t <= 1; t += 0.03) {
        const a = Math.PI * (0.15 + t * 0.7), x = 6 + Math.cos(a) * 4.6, y = 10.5 - Math.sin(a) * 7.5 * (0.35 + 0.65 * t), w = (1 - t) * 1.9 + 0.5;
        for (let s = -w; s <= w; s += 0.5) px.set(Math.round(x + s * 0.5), Math.round(y + s), s < -w * 0.3 ? '#fffdf4' : s > w * 0.5 ? '#bfae8a' : '#f4ead2');
      }
      px.set(8, 10, '#8a7a60'); px.set(9, 10, '#8a7a60');
    },
    espora(px) {
      [[4.2, 7, 2.6], [8, 6.4, 2.8], [6, 3.8, 2.3]].forEach(([cx, cy, r]) => shadeBlob(px, ell(cx, cy, r, r), cx, cy, r, r, ['#3a1a4a', '#6a3a8a', '#9a5ab8', '#c89ae0', '#ecd8ff']));
      [[4, 7], [8, 6], [6, 4], [9, 8]].forEach(([x, y]) => px.set(x, y, '#d8f0a0', 192));
    },
    bellota(px) {
      shadeBlob(px, ell(6, 7.4, 3.6, 3.6), 6, 7.4, 3.6, 3.6, ['#4a2a10', '#7a4418', '#b0661e', '#d08a3a', '#f0b868', '#fff0c8'], { spec: true });
      for (let x = 2; x <= 9; x++) for (let y = 2; y <= 4; y++) if (Math.abs(x - 5.5) + (4 - y) * 1.2 < 4.6) px.set(x, y, (x + y) % 2 ? '#5a3a1a' : '#7a5228');
      px.set(6, 1, '#3a2410'); px.set(6, 0, '#3a2410');
    },
    'piel-escarcha'(px) {
      const ins = (x, y) => x > 1.4 && x < 10.6 && y > 2.6 && y < 10 + Math.sin(x * 2.1) * 0.9 && !(y < 3.8 && (x | 0) % 3 === 0);
      shadeBlob(px, ins, 6, 6.4, 4.8, 4, ['#2a3a5a', '#5a7a9a', '#8aa8c8', '#cfe6f2', '#f1fbff', '#ffffff']);
      for (let x = 3; x < 10; x += 2) px.set(x, 6 + (x % 3), '#8aa8c8');
    },
    'cristal-escarcha'(px) {
      const ins = (x, y) => Math.abs(x - 6) * 1.5 + Math.abs(y - 6.5) * 0.75 < 5.2;
      px.fill(0, 0, 11, 11, ins, (x, y) => x < 6 ? (y < 6 ? '#f1ffff' : '#b5edff') : (y < 6 ? '#66bfe4' : '#32679e'));
      for (let y = 2; y < 11; y++) px.set(6, y, '#ffffff', 192);
    },
    'pua-ceniza'(px) {
      const ins = (x, y) => y > 1 && y < 11 && Math.abs(x - 6 - (y - 6) * 0.25) < (y - 1) * 0.36;
      px.fill(0, 0, 11, 11, ins, (x, y) => y < 4 ? '#e0585c' : x < 6 + (y - 6) * 0.25 ? '#a8a0a0' : '#5a5050');
      px.set(6, 2, '#ffb3b8', 192);
    },
    brasa(px) {
      shadeBlob(px, ell(6, 6.5, 4.2, 4), 6, 6.5, 4.2, 4, ['#3a1010', '#7a2014', '#c43a1a', '#ec5b25', '#ffb44b']);
      px.fill(3, 4, 9, 9, ell(6, 6.6, 2.2, 2), (x, y) => (x + y) % 2 ? '#ffd27a' : '#fff2bd', 192);
    },
    petalo(px) {
      [[4, 7, -0.5, '#d4589a'], [8, 7, 0.5, '#ad3474'], [6, 4.4, 0, '#f08cc0']].forEach(([cx, cy, , c]) => shadeBlob(px, ell(cx, cy, 2.4, 2.8), cx, cy, 2.4, 2.8, ['#4a1430', '#7a2150', '#ad3474', '#d4589a', '#f08cc0', '#ffc6e2']));
      px.set(6, 7, '#efb43a'); px.set(6, 6, '#ffe17a');
    },
    venda(px) {
      // Rollo de venda: cuerpo y cara del rollo con la espiral, y la tira suelta.
      px.fill(0, 0, 11, 11, (x, y) => x > 3 && x < 10.5 && y > 3 && y < 10.2, (x, y) => tone(['#8a7a5a', '#c9b98e', '#efe4cc', '#fffaf0'], 0.95 - (y - 3) / 8, x, y));
      px.fill(0, 0, 11, 11, ell(4, 6.6, 2.6, 3.6), (x, y) => { const d = Math.hypot((x + 0.5 - 4) / 2.6, (y + 0.5 - 6.6) / 3.6); return d < 0.35 ? '#6b5a44' : d < 0.7 ? '#d9c9a6' : '#fffaf0'; });
      for (let x = 5; x < 10; x += 2) { px.set(x, 5, '#6fb14b'); px.set(x + 1, 8, '#4b9440'); }
      px.set(9, 10, '#efe4cc'); px.set(10, 10, '#efe4cc'); px.set(10, 11, '#d9c9a6'); px.set(11, 11, '#c9b98e');
    },
    unguento(px) {
      px.fill(1, 4, 10, 11, (x, y) => x > 1.5 && x < 10.5 && y > 4.5 && y < 11, (x, y) => tone(['#3a4a5a', '#6a8aa0', '#a8c8d8', '#e0f0f8'], 0.85 - (x - 1.5) / 11, x, y));
      px.fill(2, 6, 9, 10, (x, y) => x > 2.5 && x < 9.5 && y > 6.5 && y < 10.5, (x, y) => tone(['#1f3d1a', '#3a6a1e', '#5a8a2e', '#88b83a', '#b6e070'], 0.8 - (x - 2) / 9 - (y - 6) / 14, x, y));
      px.rect(1, 2, 10, 3, '#8b5a33'); px.rect(2, 2, 8, 1, '#c48f59'); px.set(4, 7, '#e8ffb0', 192);
    },
    furia(px) { vial(px, ['#3a0a10', '#7a1420', '#c42a2a', '#ec5b25', '#ffb44b']); },
    coraza(px) { vial(px, ['#14254f', '#1f3f80', '#4a7ac0', '#8ab8e8', '#d8f0ff']); },
    cazador(px) { vial(px, ['#2a3a08', '#5a7a10', '#9ab82a', '#d8e05a', '#fff8b0']); }
  };
  function vial(px, liq) {
    const glass = (x, y) => ell(6, 7.6, 4, 3.6)(x, y) || (x > 4.3 && x < 7.7 && y > 2 && y < 6);
    px.fill(0, 0, 11, 11, glass, (x, y) => tone(['#4a5868', '#8ea4b8', '#c8dcec'], 0.9 - (x - 1) / 11, x, y), 255);
    px.fill(0, 5, 11, 11, (x, y) => ell(6, 7.8, 3.2, 2.9)(x, y) && y > 6, (x, y) => tone(liq, 0.95 - (x - 2) / 10 - (y - 6) / 10, x, y), 255);
    px.rect(4, 1, 4, 2, '#8b5a33'); px.set(5, 1, '#c48f59'); px.set(4, 7, '#ffffff', 192); px.set(5, 8, liq[4], 192);
  }
  /** Ícono como lienzo de píxeles (con contorno). */
  function iconPx(id) {
    const px = new Px(ICON + 2, ICON + 2), f = ICONS[id];
    if (!f) return null;
    const inner = new Px(ICON, ICON); f(inner);
    for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) { const i = (y * ICON + x) * 4; if (inner.d[i + 3]) { const o = ((y + 1) * px.w + x + 1) * 4; for (let k = 0; k < 4; k++) px.d[o + k] = inner.d[i + k]; } }
    return px.outline(OUT);
  }

  // ── Cabaña (84 × 80) ──
  function cabinPx() {
    const W = 84, H = 80, px = new Px(W, H), Wd = P.wood, Th = P.thatch, St = P.stone;
    // Leña apilada (izquierda) y barril (derecha), detrás de las paredes.
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - (r === 2 ? 1 : 0); c++) {
      const cx = 4.5 + c * 3.4 + (r % 2) * 1.6, cy = 74.5 - r * 3.3;
      px.fill(0, 60, 14, 79, ell(cx, cy, 1.9, 1.7), (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 0.9 ? Wd[4] : (x + y) % 3 ? Wd[6] : Wd[5]);
    }
    px.fill(72, 62, 83, 79, (x, y) => x > 73 && x < 83 && y > 63 && y < 79, (x, y) => {
      if (y === 67 || y === 75) return P.metal[1];
      const v = 0.75 - Math.abs(x - 77.5) / 6 - (y > 76 ? 0.2 : 0); return tone(Wd, v, x, y);
    });
    px.fill(72, 62, 83, 66, ell(78, 64.5, 4.6, 1.6), (x, y) => (x + y) % 2 ? Wd[5] : Wd[6]);
    // Paredes de troncos.
    const wx0 = 10, wx1 = 73, wy0 = 40, wy1 = 74;
    for (let y = wy0; y <= wy1; y++) for (let x = wx0; x <= wx1; x++) {
      const r = (y - wy0) % 5, grain = hash(Math.floor(x / 3), Math.floor((y - wy0) / 5), 3) > 0.62 && r === 2;
      const v = r === 0 ? 0.85 : r === 1 ? 0.72 : r === 2 ? (grain ? 0.5 : 0.62) : r === 3 ? 0.45 : 0.18;
      px.set(x, y, tone(Wd, v - (x > 64 ? 0.08 : 0) + (x < 18 ? 0.04 : 0), x, y));
    }
    // Puntas de los troncos en las esquinas.
    for (let k = 0; k < 7; k++) for (const cx of [9.5, 74.5]) {
      const cy = wy0 + 2.5 + k * 5;
      px.fill(cx - 3, cy - 3, cx + 3, cy + 3, ell(cx, cy, 2.6, 2.4), (x, y) => { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); return d < 0.9 ? Wd[3] : d < 1.6 ? Wd[5] : d < 2.1 ? Wd[6] : Wd[2]; });
    }
    // Sombra del alero sobre las paredes.
    for (let y = 47; y <= 51; y++) for (let x = wx0; x <= wx1; x++) if (px.alpha(x, y)) { const i = (y * W + x) * 4, k = 0.55 + (y - 47) * 0.09; px.d[i] *= k; px.d[i + 1] *= k; px.d[i + 2] *= k; }
    // Zócalo de piedra.
    for (let x = 8; x <= 76; x++) for (let y = 74; y <= 78; y++) {
      const s = Math.floor((x + (y > 76 ? 3 : 0)) / 6), v = y === 74 ? 0.75 : y > 76 ? 0.3 : 0.55 - (hash(s, y > 76 ? 1 : 0, 9) * 0.2);
      px.set(x, y, (x + (y > 76 ? 3 : 0)) % 6 === 0 ? St[1] : tone(St, v, x, y));
    }
    // Puerta con dintel, tablas y tirador.
    px.rect(23, 49, 17, 2, Wd[2]); px.rect(24, 49, 15, 1, Wd[5]);
    for (let y = 51; y <= 73; y++) for (let x = 25; x <= 37; x++) {
      const plank = (x - 25) % 4 === 3, brace = Math.abs((y - 51) - (x - 25) * 1.6) < 1.2 || y === 55 || y === 69;
      px.set(x, y, plank ? Wd[1] : brace ? Wd[5] : tone(Wd, 0.42 - (x > 34 ? 0.08 : 0), x, y));
    }
    for (let y = 51; y <= 73; y++) { px.set(24, y, Wd[1]); px.set(38, y, Wd[1]); }
    px.set(35, 62, P.glow[1]); px.set(35, 63, '#a8661c');
    // Ventana encendida (brilla de noche: alfa 192), alféizar y jardinera con flores.
    px.rect(47, 49, 17, 15, Wd[1]);
    for (let y = 50; y <= 62; y++) for (let x = 48; x <= 62; x++) {
      const bar = x === 55 || y === 56, edge = x === 48 || x === 62 || y === 50 || y === 62;
      if (edge) px.set(x, y, Wd[5]); else if (bar) px.set(x, y, Wd[3]);
      else px.set(x, y, y < 53 ? P.glow[3] : y < 57 ? P.glow[2] : P.glow[1], 192);
    }
    px.set(50, 52, '#ffffff', 192); px.set(57, 52, '#ffffff', 192);
    px.rect(46, 63, 19, 2, Wd[6]); px.rect(46, 64, 19, 1, Wd[3]);
    px.rect(47, 65, 17, 4, Wd[2]); px.rect(48, 65, 15, 1, Wd[4]);
    for (let x = 48; x <= 62; x += 2) { const c = P.flower[(x / 2) % 5 | 0]; px.set(x, 63, c); px.set(x + 1, 62, P.grass[5]); px.set(x, 64, P.grass[3]); }
    // Farol junto a la puerta.
    px.rect(41, 52, 1, 3, P.metal[1]); px.rect(40, 54, 4, 1, P.metal[1]);
    px.rect(40, 55, 4, 5, P.metal[0]); px.rect(41, 56, 2, 3, P.glow[2], 192); px.set(41, 56, P.glow[3], 192);
    // Chimenea de piedra (antes del techo: el techo la tapa abajo).
    for (let y = 2; y <= 30; y++) for (let x = 58; x <= 67; x++) {
      const row = Math.floor((y - 2) / 3), brick = (x + (row % 2) * 2) % 5 === 0 || (y - 2) % 3 === 2;
      px.set(x, y, brick ? St[1] : tone(St, 0.62 - (x - 58) * 0.03 - (y > 24 ? 0.1 : 0), x, y));
    }
    px.rect(57, 0, 12, 3, St[4]); px.rect(57, 0, 12, 1, St[6]); px.rect(59, 1, 8, 1, '#1a1410');
    // Techo de paja: trapecio con hileras, puntas sueltas en el alero y caballete.
    const ry0 = 9, ry1 = 46, top0 = 18, top1 = 65, bot0 = 3, bot1 = 80;
    for (let y = ry0; y <= ry1; y++) {
      const k = (y - ry0) / (ry1 - ry0), xa = Math.round(top0 + (bot0 - top0) * k), xb = Math.round(top1 + (bot1 - top1) * k);
      for (let x = xa; x <= xb; x++) {
        const band = (y - ry0) % 6, strand = hash(x, Math.floor((y - ry0) / 6), 5);
        let v = 0.9 - band * 0.1 - k * 0.3 + (strand - 0.5) * 0.22 - (x - xa < 3 || xb - x < 3 ? 0.14 : 0) - (x > (xa + xb) / 2 + 14 ? 0.06 : 0);
        if (band === 5) v = 0.1 + strand * 0.1;
        if (x - xa < 1 || xb - x < 1) v = 0.06;
        const moss = hash(Math.floor(x / 2), Math.floor(y / 2), 11) > 0.965 && band > 0 && band < 4 && k > 0.35;
        px.set(x, y, moss ? (band < 2 ? P.grass[4] : P.grass[3]) : tone(Th, v, x, y));
      }
    }
    for (let x = bot0 + 1; x < bot1; x++) { const d = (x * 7) % 3; for (let j = 0; j <= d; j++) px.set(x, ry1 + 1 + j, j === d ? Th[1] : Th[3]); }
    for (let x = top0 - 1; x <= top1 + 1; x++) for (let y = ry0 - 3; y <= ry0; y++) px.set(x, y, y === ry0 - 3 ? Th[5] : (x % 7 === 0 ? Wd[1] : tone(Th, 0.45 - (y - ry0 + 3) * 0.08, x, y)));
    // La chimenea asoma sobre el techo.
    for (let y = 0; y <= 11; y++) for (let x = 58; x <= 67; x++) if (y < ry0 - 3 || px.alpha(x, y) === 0 || y < 9) {
      const row = Math.floor((y + 1) / 3), brick = (x + (row % 2) * 2) % 5 === 0 || (y + 1) % 3 === 2;
      if (y >= 3) px.set(x, y, brick ? St[1] : tone(St, 0.6 - (x - 58) * 0.035, x, y));
    }
    return px.outline(OUT);
  }
  // ── Mesa de trabajo (36 × 28) ──
  function benchPx() {
    const px = new Px(36, 28), Wd = P.wood, Mt = P.metal, St = P.stone;
    for (let y = 18; y <= 27; y++) for (const x0 of [4, 28]) for (let x = x0; x < x0 + 3; x++) px.set(x, y, tone(Wd, 0.5 - (x - x0) * 0.12 - (y - 18) * 0.02, x, y));
    px.rect(6, 23, 23, 2, Wd[3]); px.rect(6, 23, 23, 1, Wd[4]);
    for (let y = 9; y <= 17; y++) for (let x = 1; x <= 34; x++) {
      if (y >= 15) { px.set(x, y, y === 15 ? Wd[6] : tone(Wd, 0.38 - (y - 15) * 0.1, x, y)); continue; }
      const seam = (y - 9) % 3 === 2, v = 0.78 - (y - 9) * 0.03 + (hash(Math.floor(x / 5), y, 2) - 0.5) * 0.12;
      px.set(x, y, seam ? Wd[4] : tone(Wd, v, x, y));
    }
    // Herramientas: sierra, martillo, mortero y un frasco verde.
    for (let x = 4; x <= 13; x++) { px.set(x, 8, Mt[3]); px.set(x, 9, Mt[2]); if (x % 2 === 0) px.set(x, 10, Mt[1]); }
    px.rect(2, 7, 3, 3, Wd[5]); px.set(2, 7, Wd[6]);
    px.rect(16, 7, 6, 2, Mt[2]); px.rect(16, 7, 6, 1, Mt[3]); px.rect(18, 9, 2, 4, Wd[5]);
    px.fill(24, 3, 33, 10, ell(28.5, 7.4, 4, 3), (x, y) => tone(St, 0.75 - (x - 24) * 0.06 - (y - 4) * 0.03, x, y));
    px.rect(26, 5, 5, 1, St[1]); px.rect(29, 1, 2, 5, Wd[6]); px.set(29, 1, Wd[7]);
    px.fill(12, 2, 16, 8, (x, y) => (x > 12.5 && x < 15.5 && y > 4 && y < 8) || (x > 13.5 && x < 14.5 && y > 2), (x, y) => y < 5 ? '#c8dcec' : '#88b83a', 255);
    px.set(13, 5, '#e8ffb0', 192);
    return px.outline(OUT);
  }
  // ── Surco (16 × 16, plano) ──
  function soilPx(v) {
    const px = new Px(16, 16), S = P.soil;
    for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
      const edge = x === 1 || x === 14 || y === 1 || y === 14, corner = (x === 1 || x === 14) && (y === 1 || y === 14);
      if (corner) continue;
      const fur = (y + v) % 4, val = edge ? 0.15 : fur === 0 ? 0.25 : fur === 1 ? 0.75 : 0.5 + (hash(x, y, v + 4) - 0.5) * 0.2;
      px.set(x, y, tone(S, val, x, y));
    }
    return px;
  }
  // ── Etapas del cultivo (brote y crecida) con los colores de la especie ──
  function sproutPx(col, big) {
    const W = big ? 13 : 8, H = big ? 13 : 8, px = new Px(W, H), L = [col.D || '#19472a', col.k || '#337838', col.l || '#6fb14b', col.h || '#a3d064'];
    if (!big) {
      for (let y = 3; y < H; y++) px.set(4, y, L[1]);
      [[2, 3], [3, 2], [1, 2], [5, 2], [6, 1], [6, 2], [2, 4], [6, 3]].forEach(([x, y], i) => px.set(x, y, L[2 + (i % 2)]));
      return px.outline(OUT);
    }
    for (let y = 4; y < H; y++) px.set(6, y, L[1]);
    const leaves = [[3, 6, 2.4, 1.4], [9, 5, 2.4, 1.4], [4, 3, 2, 1.3], [8, 2.5, 2, 1.2], [6, 8.5, 2.2, 1.3]];
    for (const [cx, cy, rx, ry] of leaves) px.fill(0, 0, W - 1, H - 1, ell(cx, cy, rx, ry), (x, y) => (x + y) % 3 ? L[2] : L[3]);
    if (col.a) { px.set(6, 1, col.a); px.set(6, 2, col.b || col.a); px.set(5, 2, col.b || col.a); }
    return px.outline(OUT);
  }
  /** Planta madura: el mismo sprite de la especie que usa la vegetación. */
  function maturePx(rows, col) {
    const H = rows.length, W = rows[0].length, px = new Px(W, H);
    rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = col[ch]; if (c) px.set(x, y, c); }));
    return px;
  }
  // ── Valla del huerto (16 × 12) y cartel ──
  function fencePx() {
    const px = new Px(16, 12), Wd = P.wood;
    for (const x0 of [1, 13]) for (let y = 0; y < 12; y++) { px.set(x0, y, Wd[y === 0 ? 7 : 5]); px.set(x0 + 1, y, Wd[y === 0 ? 6 : 3]); }
    for (const y0 of [3, 7]) for (let x = 0; x < 16; x++) { px.set(x, y0, Wd[6]); px.set(x, y0 + 1, Wd[3]); }
    return px.outline(OUT);
  }
  function signPx() {
    const px = new Px(16, 20), Wd = P.wood;
    for (let y = 8; y < 20; y++) { px.set(7, y, Wd[5]); px.set(8, y, Wd[3]); }
    for (let y = 1; y < 10; y++) for (let x = 1; x < 15; x++) px.set(x, y, y === 1 ? Wd[7] : y === 9 ? Wd[2] : tone(Wd, 0.62 - (x / 30), x, y));
    // Brote dibujado en el cartel.
    [[7, 7], [7, 6], [7, 5], [6, 4], [5, 4], [8, 3], [9, 3], [10, 4]].forEach(([x, y]) => px.set(x, y, y > 4 ? '#235e31' : '#6fb14b'));
    return px.outline(OUT);
  }
  // ── Efectos: brillo del botín y destello de cosecha ──
  function ringPx(hex) {
    const px = new Px(20, 10);
    px.fill(0, 0, 19, 9, (x, y) => { const d = ((x - 10) / 9.5) ** 2 + ((y - 5) / 4.6) ** 2; return d <= 1 && d > 0.45; }, () => hex);
    return px;
  }
  function sparklePx() {
    const px = new Px(7, 7);
    [[3, 0], [3, 1], [3, 2], [3, 4], [3, 5], [3, 6], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3]].forEach(([x, y]) => px.set(x, y, Math.abs(x - 3) + Math.abs(y - 3) < 2 ? '#ffffff' : '#ffe17a'));
    px.set(3, 3, '#ffffff');
    return px;
  }
  function shadowPx(w, h) {
    const px = new Px(w, h);
    px.fill(0, 0, w - 1, h - 1, ell(w / 2, h / 2, w / 2 - 0.5, h / 2 - 0.5), (x, y) => '#000000', 255);
    return px;
  }
  function smokePx() {
    const px = new Px(8, 8);
    px.fill(0, 0, 7, 7, ell(4, 4, 3.4, 3.2), (x, y) => (x + y) % 3 ? '#cfcac0' : '#a8a298');
    return px;
  }
  const ART = { Px, P, OUT, ICONS, iconPx, cabinPx, benchPx, soilPx, sproutPx, maturePx, fencePx, signPx, ringPx, sparklePx, shadowPx, smokePx, tone, ICON };

  const API = {
    RARITY, MATS, MAT_IDS, DROP_OF, DROP, BASE_NAMES, FRAGS, matName, rollDrop, RECIPES, RECIPE, INV_MAX, REF, REF_BY, REF_MAX, REF_COST, refCost, pickFrags, check, spend,
    SLOTS, PLOT, normalize, discover, craftMax, craft, upgrade, modsOf, lootBonus, CROP, kindOf, growSec, yieldOf, stageOf, plotSlots, plant, harvest,
    LAYOUT, cabinObstacles, plotCells, findSite, ART
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  if (!root.document) return;
  root.__TM_EXP_API__ = API;

  // ════════════════════════════════════════════════════════════════════
  // 3. En el juego
  // ════════════════════════════════════════════════════════════════════
  const SQ = Math.SQRT1_2, BIAS = 0.35, TAU = Math.PI * 2;
  const nowS = () => (root.performance ? root.performance.now() : Date.now()) / 1000;
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function geoUp(w, h, off = 0) { const g = new THREE.PlaneGeometry(w / 16, h / 16); g.translate(0, h / 32 - off / 16, 0); return g; }
  function geoFlat(w, h) { const g = new THREE.PlaneGeometry(w / 16, h / 16); g.rotateX(-Math.PI / 2); return g; }
  function placeUp(m, x, z, y, b = BIAS) { const o = Math.round(x * 16) / 16, r = Math.round((z - y) * 16) / 16; m.position.set(o, z + b * SQ, z - r + b * SQ); }
  function placeFlat(m, x, z, y, lift = 0.03) { const n = z + lift; m.position.set(Math.round(x * 16) / 16, n, n - Math.round((n - y) * 16) / 16); }
  function canvasTex(c, flip) {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.flipY = !!flip; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
  }
  function basicMat(tex, opacity = 1, additive = false) {
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.05, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  }
  const ICON_URL = new Map();
  /** Ícono como imagen para la interfaz (escalado sin suavizar por CSS). */
  function iconUrl(id) {
    if (ICON_URL.has(id)) return ICON_URL.get(id);
    let url = '';
    try { const px = ART.iconPx(id); if (px) url = px.canvas().toDataURL(); } catch (_) { url = ''; }
    ICON_URL.set(id, url); return url;
  }
  const BASE_ICON = { fibra: '#6fb14b', cana: '#a3d064', semilla: '#e9c25e', furioso: '#ff4729', acorazado: '#8cc7ff', veloz: '#9eff5c', vampirico: '#c75cff' };
  function chipIcon(id) {
    const u = iconUrl(id);
    if (u) return `<img class="tex-ic" src="${u}" alt="">`;
    const c = BASE_ICON[id] || (/^sem-/.test(id) ? '#e9c25e' : '#d8d2c2');
    return `<i class="tex-gem" style="color:${c}" aria-hidden="true">◆</i>`;
  }

  const STYLE = `
  #tm-exp-quick{position:fixed;z-index:11;display:grid;justify-items:center;gap:4px;pointer-events:none}
  #tm-exp-quick[hidden]{display:none}
  #tm-exp-quick .tex-q{pointer-events:auto;position:relative;width:52px;height:52px}
  #tm-exp-quick .tex-q img{width:28px;height:28px;image-rendering:pixelated}
  #tm-exp-quick .tex-q b.n{position:absolute;right:-4px;bottom:-4px;min-width:18px;height:18px;padding:0 3px;border-radius:9px;background:var(--gold);color:#24170a;font:10px/18px var(--font-label);box-shadow:0 0 0 2px var(--slate-3)}
  #tm-exp-quick .tex-q em.key{position:absolute;left:-3px;top:-3px;font:8px/12px var(--font-label);color:var(--dim);font-style:normal}
  #tm-exp-quick .tex-q i.cd{position:absolute;inset:3px;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(5,6,10,.72) var(--p,0%),transparent 0)}
  #tm-exp-quick .tex-q.is-empty{filter:saturate(.2) brightness(.75)}
  #tm-exp-buffs{position:fixed;z-index:11;display:flex;flex-direction:row-reverse;gap:3px;pointer-events:none}
  #tm-exp-buffs[hidden]{display:none}
  #tm-exp-buffs .tex-buff{position:relative;width:22px;height:22px;border:2px solid var(--edge);background:rgba(14,17,24,.86);display:grid;place-items:center}
  #tm-exp-buffs .tex-buff img{width:14px;height:14px;image-rendering:pixelated}
  #tm-exp-buffs .tex-buff small{position:absolute;bottom:-11px;left:50%;transform:translateX(-50%);font:8px/10px var(--font-label);color:var(--parchment);text-shadow:0 1px 0 #000}
  #tm-oficio .tm-of img.tex-ofic{width:22px;height:22px;image-rendering:pixelated;display:block;margin:0 auto 1px}
  #tm-oficio .tm-of.tex-mine b.n{background:var(--gold);color:#24170a}
  #tm-exp-pick{position:fixed;z-index:62;display:grid;gap:4px;padding:6px;background:rgba(14,17,24,.96);border:2px solid var(--edge);box-shadow:inset 0 0 0 2px var(--gold-deep);min-width:190px}
  #tm-exp-pick[hidden]{display:none}
  #tm-exp-pick button{display:flex;align-items:center;gap:8px;min-height:44px;text-align:left;font-family:var(--font-ui);font-size:13px;text-transform:none;letter-spacing:0}
  #tm-exp-pick button img{width:24px;height:24px;image-rendering:pixelated}
  #tm-exp-pick button.is-sel{box-shadow:inset 0 0 0 2px var(--gold)}
  #tm-exp-panel{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(5,6,10,.55);padding:10px}
  #tm-exp-panel[hidden]{display:none}
  #tm-exp-panel .window{width:min(96vw,540px);max-height:min(90vh,780px);display:flex;flex-direction:column;gap:8px;overflow:hidden;padding:14px}
  #tm-exp-panel .tex-head{display:flex;align-items:center;gap:8px}
  #tm-exp-panel .tex-head b{flex:1;font-family:var(--font-label);color:var(--gold);letter-spacing:.12em;font-size:13px}
  #tm-exp-panel .tex-tabs{display:flex;gap:6px}
  #tm-exp-panel .tex-tabs .btn{flex:1;min-height:40px;font-size:11px;padding:6px 4px}
  #tm-exp-panel .tex-tabs .btn[aria-selected=true]{background:var(--gold);color:#24170a}
  #tm-exp-panel .tex-goal{border:2px solid var(--edge);background:rgba(232,176,74,.12);padding:6px 8px;font-size:12px;line-height:1.35}
  #tm-exp-panel .tex-goal b{font-family:var(--font-label);font-size:9px;letter-spacing:.12em;color:var(--gold);display:block}
  #tm-exp-panel .tex-body{overflow:auto;display:grid;gap:8px;padding-right:2px;overscroll-behavior:contain}
  #tm-exp-panel .tex-card{border:2px solid var(--edge);background:var(--night);padding:8px;display:grid;grid-template-columns:40px 1fr;gap:4px 10px;align-items:start}
  #tm-exp-panel .tex-card.is-locked{opacity:.6}
  #tm-exp-panel .tex-card .big{width:40px;height:40px;image-rendering:pixelated;border:2px solid var(--edge);background:var(--slate-3);display:grid;place-items:center;font-size:20px;color:var(--gold)}
  #tm-exp-panel .tex-card .big img{width:32px;height:32px;image-rendering:pixelated}
  #tm-exp-panel .tex-card h4{margin:0;font:13px/1.2 var(--font-ui);color:var(--parchment)}
  #tm-exp-panel .tex-card h4 em{font-style:normal;color:var(--gold);font-family:var(--font-label);font-size:10px;margin-left:6px}
  #tm-exp-panel .tex-card p{margin:2px 0 0;font-size:12px;line-height:1.35;color:var(--dim)}
  #tm-exp-panel .tex-need{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px}
  #tm-exp-panel .tex-chip{display:inline-flex;align-items:center;gap:4px;border:2px solid var(--edge);background:var(--slate-3);padding:2px 6px;font-size:11px;line-height:16px}
  #tm-exp-panel .tex-chip.ok{border-color:#2c5a2a;color:#c8f0b8}
  #tm-exp-panel .tex-chip.no{border-color:#5a2226;color:#ffb3b8}
  #tm-exp-panel .tex-ic{width:16px;height:16px;image-rendering:pixelated}
  #tm-exp-panel .tex-gem{font-style:normal;font-size:11px}
  #tm-exp-panel .tex-acts{grid-column:1/-1;display:flex;gap:6px}
  #tm-exp-panel .tex-acts .btn{flex:1;min-height:42px;font-size:11px;padding:6px 4px}
  #tm-exp-panel .tex-lv{font-family:var(--font-label);font-size:10px;letter-spacing:.1em;color:var(--gold)}
  #tm-exp-panel .tex-lv i{font-style:normal;color:var(--slate-3)}
  #tm-exp-panel .tex-note{font-size:11px;color:#ffcf8a}
  #tm-exp-panel .tex-bag{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
  #tm-exp-panel .tex-mat{border:2px solid var(--edge);background:var(--night);padding:6px;display:grid;grid-template-columns:28px 1fr;gap:2px 8px;font-size:12px}
  #tm-exp-panel .tex-mat img{width:28px;height:28px;image-rendering:pixelated;grid-row:span 2}
  #tm-exp-panel .tex-mat b{font-weight:normal}
  #tm-exp-panel .tex-mat small{color:var(--dim);font-size:10px;line-height:1.25}
  #tm-exp-panel .tex-sub{font-family:var(--font-label);font-size:9px;letter-spacing:.12em;color:var(--dim);margin-top:4px}
  #tm-exp-panel .tex-plot{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  #tm-exp-panel .tex-cell{position:relative;min-height:84px;border:2px solid var(--edge);background:#3a2414;display:grid;place-items:center;align-content:center;gap:2px;padding:4px;color:var(--parchment);font-family:var(--font-ui);font-size:11px;line-height:1.2;text-align:center;cursor:pointer;touch-action:manipulation}
  #tm-exp-panel .tex-cell.is-locked{background:#1f3a22;color:var(--dim);cursor:default}
  #tm-exp-panel .tex-cell.is-ready{box-shadow:inset 0 0 0 2px var(--gold),0 0 10px rgba(242,212,94,.4)}
  #tm-exp-panel .tex-cell.is-sel{outline:2px solid var(--crystal);outline-offset:1px}
  #tm-exp-panel .tex-cell img{height:30px;width:auto;max-width:44px;image-rendering:pixelated}
  #tm-exp-panel .tex-cell .bar{width:86%;height:6px;background:#1a0f08;border:1px solid var(--edge)}
  #tm-exp-panel .tex-cell .bar i{display:block;height:100%;background:var(--moss)}
  #tm-exp-panel .tex-seeds{display:grid;gap:6px}
  #tm-exp-panel .tex-seed{display:grid;grid-template-columns:28px 1fr auto;gap:8px;align-items:center;border:2px solid var(--edge);background:var(--night);padding:4px 6px;min-height:44px;text-align:left;font-family:var(--font-ui);font-size:12px;color:var(--parchment);cursor:pointer}
  #tm-exp-panel .tex-seed img{height:26px;width:auto;max-width:28px;image-rendering:pixelated;justify-self:center}
  #tm-exp-panel .tex-seed small{display:block;color:var(--dim);font-size:10px}
  #tm-exp-panel .tex-herb{font-size:12px;color:var(--dim)}
  #tm-exp-panel .tex-herb b{color:var(--moss);font-family:var(--font-label);font-size:11px}
  `;

  /** Lugares para interactuar: mesa y huerto. */
  const STATION = Object.freeze({ bench: Object.freeze({ r: 1.7, name: 'Mesa de trabajo' }), plot: Object.freeze({ r: 1.25, name: 'Huerto' }) });
  const BUFF_ICON = Object.freeze({ furia: 'furia', coraza: 'coraza', cazador: 'cazador' });

  class Expedicion {
    constructor(app, kit) {
      this.app = app; this.kit = kit || {}; this.session = null; this.view = null; this.terrain = null; this.site = null;
      this.group = null; this.meshes = null; this.mats = []; this.geos = []; this.texs = []; this.cropTex = new Map();
      this.drops = []; this.smoke = []; this.buffs = []; this.hot = []; this.kpos = new Map(); this.gain = {}; this.cdT = 0;
      this.rng = Math.random; this.panel = null; this.tab = 'preparar'; this.cellSel = -1; this._modsT = 0; this._mods = null;
      this.hinted = new Set(); this._affordKey = ''; this._lt = 0; this._t = 0;
      this.stats = { drops: 0, picked: 0, kills: 0, crafted: 0, harvests: 0, ups: 0, used: 0, rejected: 0, opens: 0 };
      this.ui(); this.hook(); this.wrapCombat(); this.wrapVeg(); this.wrapOficio();
      root.__TM_EXP__ = this;
    }
    fail(e) { if (this._f) return; this._f = true; console.error('Expedición beta:', e); setTimeout(() => { this._f = false; }, 4000); }
    // ── Datos guardados ──
    data() { try { return this.app.data; } catch (_) { return null; } }
    active() { const a = this.app; return !!(a && !a.trial && a.data && a.data.progress); }
    bag() { const d = this.data(); if (!d || !d.progress) return null; return d.progress.materials || (d.progress.materials = {}); }
    sv() {
      const d = this.data(); if (!d || !d.progress) return null;
      let s = d.progress.expedicion;
      if (!s || s.v !== 1 || !Array.isArray(s.plot) || !s.stats) s = d.progress.expedicion = normalize(s);
      return s;
    }
    /** Escribe en la misma bolsa del motor (no la reemplaza). */
    setBag(m) { const b = this.bag(); if (!b) return; for (const k of Object.keys(m)) if ((b[k] | 0) !== (m[k] | 0)) b[k] = Math.max(0, Math.min(DROP.max, m[k] | 0)); }
    save(now) {
      try { this.app.saves && this.app.saves.markDirty && this.app.saves.markDirty(); } catch (_) { /* nada */ }
      if (now) try { this.app._saveNow && this.app._saveNow(); } catch (_) { /* nada */ }
      try { if (this.app.gearScreen && this.app.gearScreen.refresh) this.app.gearScreen.refresh(); } catch (_) { /* nada */ }
    }
    toast(t, kind = 'gold', ms = 2600) { try { this.app.ui && this.app.ui.toast && this.app.ui.toast(t, kind, ms); } catch (_) { /* nada */ } }
    sfx(n, o) { try { this.app.audio && this.app.audio.play(n, o); } catch (_) { /* nada */ } }
    banner(glyph, title, text, col) {
      const C = root.__TM_COMBAT__;
      if (C && C.banner) C.banner(glyph, title, text, col || ['#7a5a1a', '#f2d45e', '#fff8d0']); else this.toast(title + ': ' + text, 'gold', 4200);
    }
    float(p, text, color) { const C = root.__TM_COMBAT__; if (C && C.float && p) C.float(p.x, p.y, p.z || 0, text, color, 12, 1, 1); }
    worn() { const d = this.data(), g = d && d.profile && d.profile.gear, eq = g && g.eq; if (!eq) return null; const w = {}; for (const k of SLOTS) w[k] = eq[k] !== null && eq[k] !== undefined; return w; }
    isNight() { const s = this.app.session; try { const t = s && s.timeState && s.timeState(); return !!(t && t.night > 0.5); } catch (_) { return false; } }
    inValley() { const T = this.app.terrain; return !!(T && T.id === 'valle-alba'); }
    byId() { const V = root.__TM_VEG_API__; if (!this._byId && V && V.FLORA) this._byId = Object.fromEntries(V.FLORA.map(sp => [sp.id, sp])); return this._byId || {}; }

    // ── Enganches con el motor ──
    hook() {
      const a = this.app, self = this;
      const step = a._step;
      a._step = function (dt) { const r = step.apply(a, arguments); try { self.tick(dt); } catch (e) { self.fail(e); } return r; };
      const render = a._render;
      a._render = function () { const r = render.apply(a, arguments); try { self.frame(); } catch (e) { self.fail(e); } return r; };
      if (a.bus && a.bus.on) {
        a.bus.on('combat:kill', e => { try { self.onKill(e); } catch (er) { self.fail(er); } });
        a.bus.on('elite:down', e => { try { if (e && e.self) self.onElite(e); } catch (er) { self.fail(er); } });
      }
      const near = a._nearArmory;
      if (typeof near === 'function') a._nearArmory = function () { return near.apply(a, arguments) || !!self.nearStation(); };
      const interact = a.interact;
      if (typeof interact === 'function') a.interact = function () {
        const s = a.session;
        if (a.mode === 'game' && s && !a._overlayOpen() && !(s.nearPortal && s.nearPortal()) && !(near && near.call(a))) {
          const st = self.nearStation(); if (st) { self.open(st); return; }
        }
        return interact.apply(a, arguments);
      };
      const ov = a._overlayOpen;
      if (typeof ov === 'function') a._overlayOpen = function () { return ov.apply(a, arguments) || self.isOpen(); };
      if (a.mapView && a.mapView.draw) {
        const mv = a.mapView, draw = mv.draw;
        mv.draw = function () { const r = draw.apply(mv, arguments); try { self.drawMap(mv); } catch (_) { /* opcional */ } return r; };
      }
      root.addEventListener('keydown', e => {
        if (e.repeat || this.app.mode !== 'game' || !this.active()) return;
        const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (this.isOpen()) { if (e.code === 'Escape') { this.close(); e.preventDefault(); e.stopPropagation(); } return; }
        if (e.code === 'KeyV') { if (this.of) return; this.use(); e.preventDefault(); }
        else if (e.code === 'KeyX') { this.cycle(); e.preventDefault(); }
      }, true);
    }
    /** Refuerzos y tónicos se suman a los efectos del árbol de habilidades. */
    wrapCombat() {
      const C = root.__TM_COMBAT__; if (!C || C.__tmExp || typeof C.mods !== 'function') return;
      C.__tmExp = true;
      const self = this, orig = C.mods, CAP = (root.__TM_COMBAT_API__ && root.__TM_COMBAT_API__.CAP) || {};
      C.mods = function () {
        const base = orig.apply(C, arguments), add = self.modsAdd(); if (!add) return base;
        if (self._mb === base && self._mk === add.key) return self._mm;
        const m = Object.assign({}, base);
        for (const k of ['dmg', 'armor', 'critC', 'critD', 'regen', 'essence']) m[k] = (m[k] || 0) + add[k];
        for (const [k, c] of Object.entries(CAP)) if (k in m) m[k] = Math.min(c, m[k]);
        self._mb = base; self._mk = add.key; self._mm = m; return m;
      };
    }
    modsAdd() {
      const t = nowS(); if (this._mods && t < this._modsT) return this._mods;
      this._modsT = t + 0.25;
      const sv = this.active() ? this.sv() : null; if (!sv) { this._mods = null; return null; }
      const m = modsOf(sv, this.worn(), this.buffs, t), key = Object.values(m).join('|');
      this._mods = Object.values(m).some(v => v) ? Object.assign(m, { key }) : null;
      return this._mods;
    }
    /**
     * Un solo botón ✚: el de las vendas de crafteo.js. Tocar usa lo elegido (la venda, si no eliges
     * nada) y mantener abre el selector con la venda y los consumibles de la mesa. La V pasa por
     * el mismo camino. Si crafteo.js no está (?oficio=0), este módulo usa su propio botón.
     */
    wrapOficio() {
      const O = root.__TM_OFICIO__;
      if (this.of || !O || O.__tmExp || O.app !== this.app || typeof O.usar !== 'function' || !O.btn || !O.bar) return false;
      O.__tmExp = true; this.of = O;
      const self = this, b = O.btn, usar = O.usar, render = O.render, renderCd = O.renderCd, layout = O.layout;
      const g = b.querySelector('.glyph'), sm = b.querySelector('small');
      this._ofOrig = { glyph: g ? g.innerHTML : '', small: sm ? sm.textContent : '' };
      O.usar = function (id) {
        if (self._eat) { self._eat = false; return false; }   // el dedo que abrió el selector no usa nada
        const mine = self.selMine();
        if (mine && (!id || id === 'venda')) return self.use(mine);
        return usar.apply(O, arguments);
      };
      if (typeof render === 'function') O.render = function () { const r = render.apply(O, arguments); try { self.paintOficio(); } catch (e) { self.fail(e); } return r; };
      if (typeof renderCd === 'function') O.renderCd = function () { const r = renderCd.apply(O, arguments); try { self.paintOficioCd(); } catch (e) { self.fail(e); } return r; };
      if (typeof layout === 'function') O.layout = function () { try { if (self.owned().length) O.conocido = true; } catch (_) { /* nada */ } return layout.apply(O, arguments); };
      let t = null;
      const clear = () => { clearTimeout(t); t = null; };
      b.addEventListener('pointerdown', () => { clear(); self._eat = false; t = setTimeout(() => { t = null; if (self.pickList().length > 1) { self._eat = true; setTimeout(() => { self._eat = false; }, 2500); self.openPick(b); } }, 480); });
      b.addEventListener('pointerup', clear); b.addEventListener('pointercancel', clear); b.addEventListener('pointerleave', clear);
      if (this.quick) this.quick.hidden = true;
      return true;
    }
    /** El consumible de la mesa elegido (null = la venda de fibra). */
    selMine() { const sv = this.active() ? this.sv() : null; return sv && sv.sel && RECIPE[sv.sel] && (sv.inv[sv.sel] | 0) > 0 ? sv.sel : null; }
    pickList() { return (this.of ? [{ id: 'venda' }] : []).concat(this.owned().map(r => ({ id: r.id }))); }
    paintOficio() {
      const O = this.of; if (!O || !O.btn) return;
      const b = O.btn, mine = this.selMine(), g = b.querySelector('.glyph'), sm = b.querySelector('small'), n = b.querySelector('b.n');
      if (!mine) {
        if (this._ofMine) { this._ofMine = null; if (g) g.innerHTML = this._ofOrig.glyph; if (sm) sm.textContent = this._ofOrig.small; b.classList.remove('tex-mine'); b._p = -1; }
        return;
      }
      const r = RECIPE[mine], k = this.sv().inv[mine] | 0;
      if (this._ofMine !== mine) { this._ofMine = mine; if (g) g.innerHTML = `<img class="tex-ofic" src="${iconUrl(mine)}" alt="">`; if (sm) sm.textContent = SHORT[mine] || r.name; b.classList.add('tex-mine'); }
      if (n) n.textContent = String(k);
      b.classList.toggle('is-zero', k < 1); b.classList.toggle('is-ready', k > 0 && this.cdT <= 0);
      const txt = `${r.name} (tecla V): ${r.desc} Te quedan ${k}. Mantén pulsado para elegir otro.`;
      b.title = txt; b.setAttribute('aria-label', txt);
    }
    paintOficioCd() {
      if (!this.of || !this.selMine()) return;
      const b = this.of.btn, p = this.cdT > 0 ? Math.round(this.cdT / 1.2 * 100) : 0;
      if (b._p !== p) { b._p = p; const i = b.querySelector('i.cd'); if (i) i.style.setProperty('--p', p + '%'); }
      b.classList.toggle('is-ready', this.cdT <= 0);
    }
    repaint() { if (this.of && this.of.render) this.of.render(true); else this.renderQuick(true); }
    /** La vegetación no crece dentro del refugio. */
    wrapVeg() {
      const V = root.__TM_VEG__; if (!V || V.__tmExp || typeof V.exclusions !== 'function') return;
      V.__tmExp = true; const self = this, orig = V.exclusions;
      V.exclusions = function (T) {
        const out = orig.apply(V, arguments);
        try { const s = self.siteFor(T); if (s) out.push({ x: s.x, y: s.y - 1.3, r: 3.6 }, { x: s.x + LAYOUT.bench.dx, y: s.y + LAYOUT.bench.dy, r: 1.8 }, { x: s.x + 2.6, y: s.y + 2.8, r: 2.9 }); } catch (_) { /* opcional */ }
        return out;
      };
    }
    siteFor(T) {
      if (!T || T.id !== 'valle-alba') return null;
      if (T.__tmExpSite !== undefined) return T.__tmExpSite;
      T.__tmExpSite = findSite(T, []) || null;
      return T.__tmExpSite;
    }
    /** Cada terreno nuevo: si es el valle, la cabaña y la mesa pasan a ser obstáculos reales. */
    onTerrain(T) {
      this.terrain = T; this.site = this.siteFor(T);
      if (!this.site || T.__tmExpObs) return;
      try { if (T.fingerprint) T.fingerprint(); } catch (_) { /* la huella queda calculada antes */ }
      for (const o of cabinObstacles(this.site)) if (T.addObstacle) T.addObstacle(o.x, o.y, o.r, 4);
      T.__tmExpObs = true;
    }
    attach(s) {
      // Lo que quedó en el suelo de la sesión anterior no se pierde.
      for (const d of this.drops) { this.credit(d.mat, d.n, true); this.killMesh(d); }
      this.drops = []; this.kpos.clear(); this.hot = []; this.session = s; this.close();
      if (this.panelPick) this.panelPick.hidden = true;
    }

    // ── Paso lógico ──
    tick(dt) {
      const a = this.app, s = a.session;
      if (s !== this.session) this.attach(s);
      if (a.terrain !== this.terrain) this.onTerrain(a.terrain);
      if (!this.active() || a.mode !== 'game' || !s || !s.avatar) return;
      const sv = this.sv(), av = s.avatar, paused = !!(a.loop && a.loop.paused);
      if (!this._affordInit) this.checkNew(true);
      // El huerto crece mientras el juego corre (igual que el reloj del motor). No marcamos la partida
      // como cambiada: el motor ya la guarda cada 10 s y la nube ignora este reloj (character-sync.js,
      // progressSig), así un celular encendido sin jugar no sube versiones nuevas.
      if (!paused) sv.clock = Math.min(1e9, sv.clock + dt);
      this.cdT = Math.max(0, this.cdT - dt);
      // Posiciones recientes de las criaturas (para soltar el botín donde cayeron).
      if (!this._posT || (this._posT -= dt) <= 0) {
        this._posT = 0.2; const t = nowS();
        try { for (const e of s._enemies()) if (!e.dead) this.kpos.set(e.id, { x: e.x, y: e.y, z: e.z || 0, sp: e.species, t }); } catch (_) { /* nada */ }
        if (this.kpos.size > 600) for (const [k, v] of this.kpos) if (v.t < t - 30) this.kpos.delete(k);
      }
      // Curación en el tiempo (vendas y ungüento).
      const C = root.__TM_COMBAT__;
      for (let i = this.hot.length - 1; i >= 0; i--) {
        const h = this.hot[i];
        if (h.wait > 0) { h.wait -= dt; continue; }
        const k = Math.min(dt, h.left); h.left -= k;
        if (C && C.heal && k > 0) C.heal(h.perSec * k, true);
        if (h.left <= 0) this.hot.splice(i, 1);
      }
      const t = nowS(); this.buffs = this.buffs.filter(b => b.until > t);
      // Primera visita al refugio y avisos al acercarse a cada estación.
      if (this.site && this.inValley()) {
        const d = Math.hypot(av.x - this.site.x, av.y - (this.site.y + 1));
        if (!sv.intro && d < 7) { sv.intro = 1; this.save(); this.sfx('discover'); this.banner('⌂', 'Tu refugio', 'Aquí preparas consumibles, refuerzas tu equipo y cultivas semillas. Acércate a la mesa o al huerto y toca USAR.'); }
        const st = this.nearStation();
        if (st && !this.hinted.has(st)) { this.hinted.add(st); this.toast(STATION[st].name + ': ' + (a.isTouch ? 'toca USAR' : 'pulsa F'), 'gold', 2400); }
        if (this.isOpen() && this.panelKind && !st) this.close();
      } else if (this.isOpen()) this.close();
    }
    nearStation() {
      const s = this.app.session, av = s && s.avatar, A = this.site;
      if (!A || !av || !this.inValley() || !this.active() || this.app.mode !== 'game') return null;
      if (Math.hypot(av.x - (A.x + LAYOUT.bench.dx), av.y - (A.y + LAYOUT.bench.dy + 0.4)) < STATION.bench.r) return 'bench';
      const n = plotSlots(this.sv().herb.length), cells = plotCells(A).slice(0, n);
      if (cells.some(c => Math.hypot(av.x - c.x, av.y - c.y) < STATION.plot.r)) return 'plot';
      return null;
    }

    // ── Botín ──
    onKill(e) {
      if (!e || e.clone || !this.active()) return;
      const s = this.app.session, av = s && s.avatar; if (!av) return;
      const p = this.kpos.get(e.id), sp = e.species || (p && p.sp); if (!DROP_OF[sp]) return;
      let mine = !!e.mine;
      if (!mine && p && s.channel && Math.hypot(p.x - av.x, p.y - av.y) < DROP.assist) mine = true;   // ayudar también cuenta
      if (!mine) return;
      this.stats.kills++;
      const sv = this.sv(), r = rollDrop(sp, { rng: this.rng, night: this.isNight(), bonus: lootBonus(this.buffs, nowS()), pity: sv.pity });
      sv.pity = r.pity;
      if (r.mat) this.spawnDrop(r.mat, r.n, p || av);
    }
    onElite(e) {
      const mat = DROP_OF[e.species]; if (!mat || !this.active()) return;
      const av = this.app.session && this.app.session.avatar; if (!av) return;
      for (let i = 0; i < DROP.elite; i++) this.spawnDrop(mat, 1, { x: av.x + (i - 1) * 0.6, y: av.y - 0.8, z: av.z });
    }
    spawnDrop(mat, n, p) {
      this.stats.drops += n;
      const v = this.app.view, T = this.app.terrain;
      if (!v || !v.scene || !T || this.drops.length > 40) { this.credit(mat, n); return; }
      const a = this.rng() * TAU, sp = 0.8 + this.rng() * 0.9, d = { mat, n, x: p.x, y: p.y, z: p.z || 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, h: 0.3, vh: 3.2, t: 0, state: 'cae', m: null, ring: null };
      const tier = MATS[mat] ? MATS[mat].tier : 0, col = RARITY[tier].color;
      d.m = new THREE.Mesh(this.sharedGeo('icon', () => geoUp(14, 14, 0)), this.iconMat(mat)); d.m.renderOrder = 5; d.m.frustumCulled = false;
      d.ring = new THREE.Mesh(this.sharedGeo('ring', () => geoFlat(20, 10)), this.ringMat(col)); d.ring.renderOrder = 2; d.ring.frustumCulled = false;
      v.scene.add(d.m); v.scene.add(d.ring);
      this.drops.push(d);
    }
    sharedGeo(k, make) { this._geo = this._geo || {}; return this._geo[k] || (this._geo[k] = make()); }
    iconMat(mat) {
      this._imat = this._imat || {};
      if (!this._imat[mat]) { const px = ART.iconPx(mat); this._imat[mat] = new THREE.MeshBasicMaterial({ map: canvasTex(px.canvas(), true), transparent: false, alphaTest: 0.5 }); }
      return this._imat[mat];
    }
    ringMat(col) {
      this._rmat = this._rmat || {};
      if (!this._rmat[col]) this._rmat[col] = basicMat(canvasTex(ART.ringPx(col).canvas(), true), 0.85, true);
      return this._rmat[col];
    }
    killMesh(d) { for (const k of ['m', 'ring']) if (d[k]) { if (d[k].parent) d[k].parent.remove(d[k]); d[k] = null; } }
    updateDrops(dt) {
      const s = this.app.session, av = s && s.avatar, T = this.app.terrain;
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i]; d.t += dt;
        if (!av || !T) continue;
        if (d.state === 'cae') {
          d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.92; d.vy *= 0.92; d.vh -= 11 * dt; d.h += d.vh * dt;
          if (d.h <= 0) { d.h = 0; d.vh = -d.vh * 0.32; if (Math.abs(d.vh) < 0.5) { d.vh = 0; if (d.t > 0.5) d.state = 'suelo'; } }
          const z = T.surfaceAt(d.x, d.y); if (z === z) d.z = z;
        } else if (d.state === 'suelo') {
          d.h = 0.06 + Math.sin(d.t * 4) * 0.05;
          const dist = Math.hypot(av.x - d.x, av.y - d.y);
          if ((d.t > 0.9 && dist < 9) || dist < 1.4) d.state = 'va';
          if (d.t > 60) { this.credit(d.mat, d.n, true); this.killMesh(d); this.drops.splice(i, 1); continue; }
        } else {
          const k = Math.min(1, dt * 10); d.x += (av.x - d.x) * k; d.y += (av.y - d.y) * k; d.z += ((av.z || 0) - d.z) * k; d.h += (0.7 - d.h) * k;
          if (Math.hypot(av.x - d.x, av.y - d.y) < 0.25) { this.credit(d.mat, d.n); this.float({ x: d.x, y: d.y, z: d.z }, '+' + d.n + ' ' + matName(d.mat), RARITY[MATS[d.mat] ? MATS[d.mat].tier : 0].color); this.killMesh(d); this.drops.splice(i, 1); continue; }
        }
        if (d.m) { placeUp(d.m, d.x, d.z + d.h, d.y, 0.45); }
        if (d.ring) { placeFlat(d.ring, d.x, d.z, d.y, 0.035); const pulse = 0.8 + 0.2 * Math.sin(d.t * 5); d.ring.scale.set(pulse, 1, pulse); d.ring.visible = d.state !== 'va'; }
      }
    }
    /** Suma a la bolsa y avisa (una vez por tanda). */
    credit(mat, n, quiet) {
      if (!this.active()) return;
      const b = this.bag(); if (!b) return;
      b[mat] = Math.min(DROP.max, (b[mat] | 0) + n);
      this.stats.picked += n;
      if (quiet) { this.save(); return; }
      this.gain[mat] = (this.gain[mat] || 0) + n; this.sfx('pick');
      clearTimeout(this._gainT);
      this._gainT = setTimeout(() => {
        const txt = Object.entries(this.gain).map(([k, q]) => '+' + q + ' ' + matName(k).toLowerCase()).join(' · '); this.gain = {};
        this._bagHint = (this._bagHint | 0) + 1;   // las 3 primeras veces explica dónde quedó; después, solo «+1 vellón»
        this.toast(txt + (this._bagHint <= 3 ? ' (en tu bolsa)' : ''), 'gold', 2400); this.save(); this.checkNew();
      }, 650);
    }
    /** Recetas nuevas y cosas que ya alcanza para hacer en el refugio. */
    checkNew(initial) {
      const sv = this.sv(), b = this.bag(); if (!sv || !b) return;
      const found = initial ? [] : discover(sv, b);   // al cargar no se cambia nada del guardado
      for (const id of found) { this.sfx('discover'); this.toast('Receta nueva: ' + RECIPE[id].name + ' (mesa del refugio)', 'good', 3600); }
      const can = [];
      for (const r of RECIPES) if (sv.known.includes(r.id) && craftMax(b, sv, r.id) > 0) can.push(r.name);
      for (const r of REF) { const lv = (sv.ref[r.slot] | 0) + 1; if (lv <= REF_MAX && check(b, refCost(r.slot, lv)).ok) can.push(r.name + ' ' + ROMAN[lv]); }
      const key = can.join('|'), prev = new Set(this._affordKey ? this._affordKey.split('|') : []);
      const fresh = can.filter(x => !prev.has(x));
      this._affordKey = key;
      if (fresh.length && this._affordInit) this.toast('En tu refugio ya puedes: ' + fresh.slice(0, 2).join(', ') + (fresh.length > 2 ? '…' : ''), 'good', 3400);
      this._affordInit = true;
    }

    // ── Consumibles ──
    owned() { const sv = this.sv(); return sv ? RECIPES.filter(r => (sv.inv[r.id] | 0) > 0) : []; }
    cycle() {
      const sv = this.sv(), list = this.pickList(); if (!sv || list.length < 2) return;
      const cur = this.of ? (this.selMine() || 'venda') : (this.selMine() || list[0].id);
      const next = list[(Math.max(0, list.findIndex(x => x.id === cur)) + 1) % list.length].id;
      sv.sel = next === 'venda' ? null : next; this.sfx('click'); this.repaint();
      this.toast('Botón ✚: ' + (next === 'venda' ? 'Vendas de fibra' : RECIPE[next].name), 'gold', 1400);
    }
    use(id) {
      const sv = this.sv(), s = this.app.session; if (!sv || !s || this.app.mode !== 'game') return false;
      id = id || sv.sel || (this.owned()[0] || {}).id;
      const r = RECIPE[id]; if (!r || !((sv.inv[id] | 0) > 0)) { if (sv.stats.crafted) this.toast('No te quedan consumibles. Prepáralos en la mesa del refugio.', 'bad'); return false; }
      if (this.cdT > 0) return false;
      const C = root.__TM_COMBAT__, f = r.eff;
      let v = null; try { v = s.selfVital && s.selfVital(); } catch (_) { v = null; }
      if (v && v.hp <= 0) { this.toast('Estás abatido: alguien tiene que levantarte.', 'bad'); return false; }
      if (f.heal) {
        if (!C || !C.heal) { this.toast('Las curas necesitan el combate nuevo (quita ?combate=0).', 'bad'); return false; }
        if (v && v.maxHp && v.hp >= v.maxHp - 0.5 && !f.regen) { this.toast('Tienes la vida llena.', 'gold', 1600); return false; }
        const max = (v && v.maxHp) || 100;
        this.hot.push({ left: f.over, perSec: max * f.heal / f.over, wait: 0 });
        if (f.regen) this.hot.push({ left: f.regenDur, perSec: f.regen, wait: f.over });
        this.sfx('eat');
      }
      if (f.buff) {
        this.buffs = this.buffs.filter(b => b.id !== f.buff);
        this.buffs.push({ id: f.buff, until: nowS() + f.dur, dur: f.dur, dmg: f.dmg || 0, armor: f.armor || 0, loot: f.loot || 0 });
        this._modsT = 0; this.sfx('levelup', { pitch: 1.25 });
      }
      sv.inv[id]--; if (!sv.inv[id]) { delete sv.inv[id]; const o = this.owned(); if (sv.sel === id) sv.sel = this.of ? null : o.length ? o[0].id : null; }
      this.stats.used++; this.cdT = 1.2;
      this.float(s.avatar, r.name, f.heal ? '#8ce1ca' : '#f2d45e');
      this.save(); this.repaint();
      return true;
    }

    // ── Dibujo ──
    frame() {
      const t = nowS(), dt = Math.min(0.05, t - (this._lt || t)); this._lt = t; this._t += dt;
      const v = this.app.view;
      if (v !== this.view) this.rebuild(v);
      this.updateDrops(dt);
      this.drawSite(dt);
      this.layoutQuick(); this.renderQuick(false);
    }
    rebuild(v) {
      if (this.group && this.group.parent) this.group.parent.remove(this.group);
      for (const m of this.mats) m.dispose(); for (const g of this.geos) g.dispose(); for (const x of this.texs) x.dispose();
      this.mats = []; this.geos = []; this.texs = []; this.cropTex.clear(); this.meshes = null; this.group = null;
      for (const d of this.drops) { this.credit(d.mat, d.n, true); this.killMesh(d); } this.drops = [];
      this.view = v;
      if (!v || !v.scene) return;
      this.group = new THREE.Group(); this.group.name = 'expedicion'; v.scene.add(this.group);
    }
    tex(px, flip) { const t = canvasTex(px.canvas(), flip); this.texs.push(t); return t; }
    lit(tex) {
      const m = this.kit.ds && this.view && this.view.rig ? this.kit.ds(tex, this.view.rig, { lit: true }) : new THREE.MeshBasicMaterial({ map: tex, transparent: false, alphaTest: 0.5 });
      this.mats.push(m); return m;
    }
    mesh(geo, mat, order) { this.geos.push(geo); const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; this.group.add(m); return m; }
    build() {
      const A = this.site, cab = ART.cabinPx(), ben = ART.benchPx();
      const M = this.meshes = {};
      M.shadow = this.mesh(geoFlat(100, 44), basicMat(this.tex(ART.shadowPx(100, 44), true), 0.22), 1); this.mats.push(M.shadow.material);
      M.cabin = this.mesh(geoUp(cab.w, cab.h, 2), this.lit(this.tex(cab, false)), 4);
      M.bench = this.mesh(geoUp(ben.w, ben.h, 1), this.lit(this.tex(ben, false)), 4);
      M.benchShadow = this.mesh(geoFlat(40, 12), basicMat(this.tex(ART.shadowPx(40, 12), true), 0.2), 1); this.mats.push(M.benchShadow.material);
      const soil = [0, 1, 2].map(v => this.lit(this.tex(ART.soilPx(v), false)));
      M.soil = plotCells(A).map((c, i) => this.mesh(geoFlat(16, 16), soil[i % 3], 1));
      const fence = this.lit(this.tex(ART.fencePx(), false));
      M.fence = [0, 1, 2, 3].map(() => this.mesh(geoUp(16, 12, 1), fence, 4));
      M.sign = this.mesh(geoUp(16, 20, 1), this.lit(this.tex(ART.signPx(), false)), 4);
      M.crops = plotCells(A).map(() => { const m = this.mesh(geoUp(8, 8, 1), this.lit(this.tex(ART.sproutPx({}, false), false)), 4); m.visible = false; m.userData.key = ''; return m; });
      const spk = basicMat(this.tex(ART.sparklePx(), true), 1, true); this.mats.push(spk);
      M.sparks = plotCells(A).map(() => { const m = this.mesh(geoUp(7, 7, 0), spk, 6); m.visible = false; return m; });
      const smoke = basicMat(this.tex(ART.smokePx(), true), 0.55); this.mats.push(smoke);
      M.smoke = [0, 1, 2, 3, 4, 5].map(i => { const m = this.mesh(geoUp(8, 8, 0), smoke.clone(), 6); this.mats.push(m.material); m.userData.t = i / 6; return m; });
    }
    /** Textura de cultivo por especie y etapa (en caché). */
    cropMat(spId, stage) {
      const key = spId + ':' + stage; if (this.cropTex.has(key)) return this.cropTex.get(key);
      const V = root.__TM_VEG_API__, sp = this.byId()[spId];
      let px;
      if (stage === 0) { px = new ART.Px(8, 4); px.rect(1, 2, 6, 2, P.soil[4]); px.rect(2, 1, 4, 1, P.soil[5]); px.set(3, 1, '#e9c25e'); px.set(5, 2, '#e9c25e'); px.outline(OUT); }
      else if (stage === 3 && V && sp) {
        const list = this._spr || (this._spr = new Map(V.spriteList().map(e => [e[0], e])));
        const e = list.get(V.spriteId(sp, 0)); px = e ? ART.maturePx(e[1], e[2]) : ART.sproutPx(V.colorsOf(sp), true);
      } else px = ART.sproutPx(V && sp ? V.colorsOf(sp) : {}, stage === 2);
      const r = { mat: this.lit(this.tex(px, false)), w: px.w, h: px.h, geo: null };
      r.geo = geoUp(px.w, px.h, 1); this.geos.push(r.geo);
      this.cropTex.set(key, r); return r;
    }
    drawSite(dt) {
      const A = this.site, show = !!(A && this.inValley() && this.group && this.active() && this.app.mode === 'game');
      if (this.group) this.group.visible = show;
      if (!show) return;
      if (!this.meshes) this.build();
      const M = this.meshes, z = A.z, sv = this.sv(), slots = plotSlots(sv.herb.length), cells = plotCells(A), by = this.byId();
      placeFlat(M.shadow, A.x + 0.5, z, A.y - 0.9, 0.012);
      placeUp(M.cabin, A.x, z, A.y, 0.02);
      const bx = A.x + LAYOUT.bench.dx, by2 = A.y + LAYOUT.bench.dy;
      placeUp(M.bench, bx, z, by2, 0.05); placeFlat(M.benchShadow, bx + 0.2, z, by2 - 0.15, 0.012);
      M.soil.forEach((m, i) => { m.visible = i < slots; placeFlat(m, cells[i].x, z, cells[i].y, 0.02); });
      M.fence.forEach((m, i) => placeUp(m, A.x + LAYOUT.plot.dx + 0.5 + i, z, A.y + LAYOUT.plot.dy - 0.05, 0.02));
      placeUp(M.sign, A.x + LAYOUT.plot.dx + 4.45, z, A.y + LAYOUT.plot.dy + 3.15, 0.05);
      for (let i = 0; i < cells.length; i++) {
        const m = M.crops[i], sp = M.sparks[i], c = i < slots ? sv.plot[i] : null, st = c && stageOf(c, by[c.sp], sv.clock);
        if (!st) { m.visible = false; sp.visible = false; continue; }
        const key = c.sp + ':' + st.stage;
        if (m.userData.key !== key) { const r = this.cropMat(c.sp, st.stage); m.geometry = r.geo; m.material = r.mat; m.userData.key = key; }
        m.visible = true;
        const sway = st.stage === 3 ? Math.sin(this._t * 1.6 + i) * 0.012 : 0;
        placeUp(m, cells[i].x + sway, z, cells[i].y + 0.15, 0.04);
        sp.visible = st.stage === 3 && (this._t * 1.3 + i * 0.37) % 2.2 < 0.5;
        if (sp.visible) placeUp(sp, cells[i].x + 0.3 * Math.sin(i * 7.1), z + 0.5 + 0.2 * Math.sin(this._t * 3 + i), cells[i].y + 0.3, 0.1);
      }
      // Humo de la chimenea.
      M.smoke.forEach(m => {
        m.userData.t = (m.userData.t + dt * 0.22) % 1; const k = m.userData.t;
        placeUp(m, A.x + 1.55 + Math.sin(k * 5 + this._t) * 0.25 + k * 0.6, z + 4.9 + k * 2.2, A.y - 1.2, 0.3);
        const sc = 0.6 + k * 1.1; m.scale.set(sc, sc, 1); m.material.opacity = 0.5 * (1 - k) * Math.min(1, k * 6);
      });
    }
    drawMap(mv) {
      const A = this.site; if (!A || !this.inValley() || !mv.ctx) return;
      const g = mv.ctx, x = Math.floor(A.x), y = Math.floor(A.y - 1);
      g.fillStyle = OUT; g.fillRect(x - 3, y - 3, 7, 6);
      g.fillStyle = '#d9b04a'; g.fillRect(x - 2, y - 2, 5, 1); g.fillRect(x - 1, y - 3, 3, 1);
      g.fillStyle = '#a87244'; g.fillRect(x - 2, y - 1, 5, 3);
      g.fillStyle = '#ffe39a'; g.fillRect(x + 1, y, 1, 1);
    }

    // ── Interfaz: botón de consumible ──
    ui() {
      const st = document.createElement('style'); st.id = 'tm-exp-style'; st.textContent = STYLE; document.head.appendChild(st);
      const host = document.getElementById('app') || document.body;
      const q = this.quick = document.createElement('div'); q.id = 'tm-exp-quick'; q.hidden = true;
      q.innerHTML = '<button type="button" class="act-btn tex-q" aria-label="Usar consumible (V)"><img alt=""><b class="n"></b><em class="key">V</em><i class="cd"></i></button>';
      host.appendChild(q);
      const bf = this.buffEl = document.createElement('div'); bf.id = 'tm-exp-buffs'; bf.hidden = true; bf.setAttribute('aria-hidden', 'true');
      host.appendChild(bf);
      const btn = q.querySelector('.tex-q'); let lp = null, long = false;
      btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); long = false; btn.classList.add('is-down'); lp = setTimeout(() => { long = true; this.openPick(); }, 480); });
      const up = e => { e.preventDefault(); e.stopPropagation(); btn.classList.remove('is-down'); clearTimeout(lp); if (!long && e.type === 'pointerup') this.use(); long = false; };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', () => { btn.classList.remove('is-down'); clearTimeout(lp); });
      btn.addEventListener('contextmenu', e => e.preventDefault());
      const pk = this.panelPick = document.createElement('div'); pk.id = 'tm-exp-pick'; pk.hidden = true; pk.setAttribute('role', 'menu');
      document.body.appendChild(pk);
      pk.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; const sv = this.sv(); if (sv) { sv.sel = b.dataset.pick === 'venda' ? null : b.dataset.pick; this.save(); } pk.hidden = true; this.sfx('click'); this.repaint(); });
      document.addEventListener('pointerdown', e => { if (!pk.hidden && !pk.contains(e.target) && !q.contains(e.target)) pk.hidden = true; }, true);
      const p = this.panel = document.createElement('div'); p.id = 'tm-exp-panel'; p.hidden = true;
      p.innerHTML = '<div class="window" role="dialog" aria-modal="true" aria-labelledby="tex-title"><div class="tex-head"><b id="tex-title"></b><button type="button" class="btn tex-close">Cerrar</button></div><div class="tex-tabs" role="tablist"></div><div class="tex-goal" hidden></div><div class="tex-body"></div></div>';
      document.body.appendChild(p);
      p.addEventListener('click', e => this.onPanelClick(e));
      p.addEventListener('pointerdown', e => { if (e.target === p) this.close(); });
      p.addEventListener('keydown', e => e.stopPropagation()); p.addEventListener('keyup', e => e.stopPropagation());
    }
    layoutQuick() {
      const t = nowS(); if (t < (this._lqT || 0)) return; this._lqT = t + 0.3;   // sin medir la pantalla en cada cuadro
      const a = this.app, sv = this.active() ? this.sv() : null, hud = document.getElementById('hud');
      if (!this.of) this.wrapOficio();
      const play = !!(sv && a.mode === 'game' && a.session && hud && !hud.hidden && !a.trial);
      this.layoutBuffs(play);
      const on = play && !this.of && (sv.stats.crafted > 0 || this.owned().length);
      if (this.quick.hidden === on) this.quick.hidden = !on;
      if (!on) { if (!this.of || !play) this.panelPick.hidden = true; return; }
      const bar = document.getElementById('tm-skills'), acts = document.getElementById('hud-actions');
      let x, y;
      if (bar && !bar.hidden && bar.offsetParent !== null) { const r = bar.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top - 22; }
      else if (acts) { const r = acts.getBoundingClientRect(); x = r.left - 40; y = r.top + 10; }
      else return;
      const k = Math.round(x) + ',' + Math.round(y) + ',' + innerHeight; if (k === this._qk) return; this._qk = k;
      // Anclado por abajo: si aparecen los iconos de los tónicos, crece hacia arriba sin tapar las habilidades.
      const w = this.quick.offsetWidth || 52;
      Object.assign(this.quick.style, { left: Math.max(4, Math.round(x - w / 2)) + 'px', top: 'auto', bottom: Math.max(0, Math.round(innerHeight - y)) + 'px' });
    }
    renderQuick(force) {
      if (this.quick.hidden) return;
      const sv = this.sv(); if (!sv) return;
      const t = nowS(), id = sv.sel && (sv.inv[sv.sel] | 0) > 0 ? sv.sel : (this.owned()[0] || {}).id || sv.sel || 'venda';
      const n = sv.inv[id] | 0, key = id + ':' + n + ':' + this.buffs.map(b => b.id + Math.ceil(b.until - t)).join(',');
      const btn = this.quick.querySelector('.tex-q');
      btn.querySelector('i.cd').style.setProperty('--p', this.cdT > 0 ? Math.round(this.cdT / 1.2 * 100) + '%' : '0%');
      if (!force && key === this._rq) return; this._rq = key;
      btn.querySelector('img').src = iconUrl(id); btn.querySelector('b.n').textContent = n ? String(n) : '0';
      btn.classList.toggle('is-empty', !n);
      const r = RECIPE[id]; btn.setAttribute('aria-label', n ? `Usar ${r.name} (te quedan ${n}). Mantén pulsado para cambiar.` : 'No te quedan consumibles');
      btn.title = r ? `${r.name}: ${r.desc} · V usar · X cambiar` : '';
    }
    /** Tónicos activos: iconos con sus segundos, a la izquierda del botón que se esté usando. */
    layoutBuffs(play) {
      const el = this.buffEl, t = nowS(); if (!el) return;
      const anchor = this.of ? this.of.btn : this.quick.querySelector('.tex-q');
      const show = play && this.buffs.length > 0 && anchor && !(this.of ? this.of.bar.hidden : this.quick.hidden);
      if (el.hidden === show) el.hidden = !show;
      if (!show) return;
      const key = this.buffs.map(b => b.id + Math.ceil(b.until - t)).join(',');
      if (key !== this._bk) { this._bk = key; el.innerHTML = this.buffs.map(b => `<span class="tex-buff" title="${esc(RECIPE[b.id] ? RECIPE[b.id].name : b.id)}"><img src="${iconUrl(BUFF_ICON[b.id] || b.id)}" alt=""><small>${Math.ceil(b.until - t)}</small></span>`).join(''); }
      const r = anchor.getBoundingClientRect();
      Object.assign(el.style, { left: Math.max(4, Math.round(r.left - 8 - el.offsetWidth)) + 'px', top: Math.round(r.top + (r.height - 22) / 2) + 'px' });
    }
    openPick(anchor) {
      const list = this.owned(), sv = this.sv(); if (!sv || (!list.length && !this.of)) return;
      const pk = this.panelPick, cur = this.selMine();
      let html = '';
      if (this.of) {
        const OA = root.__TM_OFICIO_API__, n = OA && OA.alcanza ? OA.alcanza(this.bag(), OA.BY_ID.venda) : 0;
        html += `<button type="button" class="btn${!cur ? ' is-sel' : ''}" data-pick="venda"><span class="glyph" style="color:#8ce1ca;font-size:20px;width:24px;text-align:center">✚</span>Vendas de fibra ×${n}</button>`;
      }
      html += list.map(r => `<button type="button" class="btn${r.id === cur ? ' is-sel' : ''}" data-pick="${r.id}"><img src="${iconUrl(r.id)}" alt="">${esc(r.name)} ×${sv.inv[r.id]}</button>`).join('');
      pk.innerHTML = html; pk.hidden = false;
      const rb = (anchor || this.quick).getBoundingClientRect();
      pk.style.left = Math.max(4, Math.min(innerWidth - pk.offsetWidth - 4, rb.left + rb.width / 2 - pk.offsetWidth / 2)) + 'px';
      pk.style.top = Math.max(4, rb.top - pk.offsetHeight - 6) + 'px';
      this.sfx('click');
    }

    // ── Paneles: mesa de trabajo y huerto ──
    isOpen() { return !!(this.panel && !this.panel.hidden); }
    open(kind) {
      if (!this.active()) return;
      this.panelKind = kind; this.cellSel = -1; this.seedFor = -1; if (kind === 'bench' && !this.tab) this.tab = 'preparar';
      const sv = this.sv(), b = this.bag(); discover(sv, b);
      this.panel.hidden = false; this.stats.opens++; this.sfx('click');
      clearInterval(this._pi); this._pi = setInterval(() => { try { if (this.panelKind === 'plot') this.renderPanel(); } catch (e) { this.fail(e); } }, 1000);
      try { this.app._syncOverlayState && this.app._syncOverlayState(); } catch (_) { /* nada */ }
      this.renderPanel();
      setTimeout(() => { const c = this.panel.querySelector('.tex-close'); if (c) c.focus({ preventScroll: true }); }, 0);
    }
    close() {
      if (!this.panel || this.panel.hidden) return;
      this.panel.hidden = true; this.panelKind = null; clearInterval(this._pi);
      try { this.app._syncOverlayState && this.app._syncOverlayState(); } catch (_) { /* nada */ }
    }
    onPanelClick(e) {
      const el = e.target.closest('button,[data-cell]'); if (!el) return;
      const d = el.dataset, sv = this.sv(), b = this.bag(); if (!sv || !b) return;
      if (el.classList.contains('tex-close')) { this.close(); return; }
      if (d.tab) { this.tab = d.tab; this.sfx('click'); this.renderPanel(); return; }
      if (d.craft) {
        const n = d.n === 'max' ? INV_MAX : +d.n || 1, res = craft(b, sv, d.craft, n);
        if (!res.ok) { this.sfx('error'); this.toast(res.why === 'lleno' ? 'Ya llevas el máximo (' + INV_MAX + ').' : 'Te faltan materiales.', 'bad'); return; }
        this.setBag(res.mats); this.stats.crafted += res.n; this.sfx('levelup', { pitch: 1.4 });
        const first = sv.stats.crafted === res.n;
        this.toast('Preparaste ' + res.n + ' × ' + RECIPE[d.craft].name + (first && this.of ? '. Mantén pulsado ✚ para elegirlo (tecla X).' : ''), 'good', first ? 5200 : 2000);
        this.save(true); this.checkNew(); this.renderPanel(); this.renderQuick(true); return;
      }
      if (d.up) {
        const res = upgrade(b, sv, d.up);
        if (!res.ok) { this.sfx('error'); this.toast(res.why === 'max' ? 'Ya está al máximo.' : 'Te faltan materiales.', 'bad'); return; }
        this.setBag(res.mats); this.stats.ups++; this._modsT = 0; this.sfx('levelup');
        const r = REF_BY[d.up]; this.banner(r.glyph, r.name + ' ' + ROMAN[res.lv], r.txt(r.v * res.lv) + (this.worn() && !this.worn()[d.up] ? ' (ponte algo en esa ranura para que funcione)' : ''));
        this.save(true); this.checkNew(); this.renderPanel(); return;
      }
      if (d.cell !== undefined) {
        const i = +d.cell, by = this.byId(), c = sv.plot[i];
        if (i >= plotSlots(sv.herb.length)) return;
        if (c) {
          const res = harvest(sv, b, i, by);
          if (!res.ok) { const st = stageOf(c, by[c.sp], sv.clock); this.toast((by[c.sp] ? by[c.sp].name : 'Planta') + ': faltan ' + fmtTime(st ? st.left : 0), 'gold', 1800); return; }
          this.onHarvest(res); this.setBag(res.mats); this.save(true); this.renderPanel(); return;
        }
        this.seedFor = i; this.sfx('click'); this.renderPanel(); return;
      }
      if (d.seed) {
        const by = this.byId(), targets = d.all ? sv.plot.map((c, i) => i).filter(i => i < plotSlots(sv.herb.length) && !sv.plot[i]) : [this.seedFor];
        let mats = b, n = 0;
        for (const i of targets) { const r = plant(sv, mats, i, d.seed, by); if (!r.ok) break; mats = r.mats; n++; }
        if (!n) { this.sfx('error'); this.toast('No te quedan semillas de esa especie.', 'bad'); return; }
        this.setBag(mats); this.seedFor = -1; this.sfx('pick'); this.toast('Plantaste ' + n + ' × ' + by[d.seed].name, 'good', 1800);
        this.save(true); this.renderPanel(); return;
      }
      if (d.harvestAll !== undefined) {
        const by = this.byId(); let mats = b, n = 0;
        for (let i = 0; i < plotSlots(sv.herb.length); i++) { if (!sv.plot[i]) continue; const r = harvest(sv, mats, i, by); if (r.ok) { mats = r.mats; n++; this.onHarvest(r); } }
        if (n) { this.setBag(mats); this.save(true); } this.renderPanel(); return;
      }
      if (d.back !== undefined) { this.seedFor = -1; this.renderPanel(); }
    }
    onHarvest(res) {
      const by = this.byId(), sp = by[res.sp];
      this.stats.harvests++; this.sfx('pick');
      this.toast('Cosecha de ' + (sp ? sp.name.toLowerCase() : 'planta') + ': ' + Object.entries(res.got).map(([k, n]) => '+' + n + ' ' + (/^sem-/.test(k) ? 'semillas' : matName(k).toLowerCase())).join(' · '), 'good', 2600);
      if (res.newSpecies) {
        const sv = this.sv();
        this.sfx('discover');
        if (res.slotsAfter > res.slotsBefore) this.banner('❀', 'Herbario ' + sv.herb.length + '/' + this.byIdCount(), '¡Se abre un surco nuevo en tu huerto! Ya tienes ' + res.slotsAfter + '.');
        else this.toast('Herbario: ' + sv.herb.length + '/' + this.byIdCount() + ' especies', 'gold', 2200);
      }
      this.checkNew();
    }
    byIdCount() { return Object.keys(this.byId()).length || 31; }
    /** Dibujo de la especie madura para la interfaz (el mismo de la vegetación). */
    plantUrl(spId) {
      this._pu = this._pu || new Map(); if (this._pu.has(spId)) return this._pu.get(spId);
      let url = '';
      try {
        const V = root.__TM_VEG_API__, sp = this.byId()[spId], list = this._spr || (this._spr = new Map(V.spriteList().map(e => [e[0], e])));
        const e = sp && list.get(V.spriteId(sp, 0)); if (e) url = ART.maturePx(e[1], e[2]).outline(OUT).canvas().toDataURL();
      } catch (_) { url = ''; }
      this._pu.set(spId, url); return url;
    }
    renderPanel() {
      if (!this.isOpen()) return;
      const P2 = this.panel, kind = this.panelKind, sv = this.sv(), b = this.bag(); if (!sv || !b) return;
      const title = P2.querySelector('#tex-title'), tabs = P2.querySelector('.tex-tabs'), goal = P2.querySelector('.tex-goal'), body = P2.querySelector('.tex-body');
      const keep = body.scrollTop;
      if (kind === 'plot') {
        title.textContent = 'HUERTO'; tabs.innerHTML = ''; tabs.hidden = true; goal.hidden = true;
        body.innerHTML = this.seedFor >= 0 ? this.htmlSeeds(sv, b) : this.htmlPlot(sv, b);
      } else {
        title.textContent = 'MESA DE TRABAJO'; tabs.hidden = false;
        tabs.innerHTML = [['preparar', 'Preparar'], ['refuerzos', 'Refuerzos'], ['bolsa', 'Bolsa']].map(([k, n]) => `<button type="button" class="btn" role="tab" data-tab="${k}" aria-selected="${this.tab === k}">${n}</button>`).join('');
        const g = this.nextGoal(sv, b); goal.hidden = !g; if (g) goal.innerHTML = `<b>SIGUIENTE META</b>${g}`;
        body.innerHTML = this.tab === 'refuerzos' ? this.htmlRef(sv, b) : this.tab === 'bolsa' ? this.htmlBag(b) : this.htmlCraft(sv, b);
      }
      body.scrollTop = keep;
    }
    need(b, need, times = 1) {
      return Object.entries(need).map(([id, n]) => {
        const have = id === 'frag' ? FRAGS.reduce((a, f) => a + (b[f] | 0), 0) : b[id] | 0, ok = have >= n * times;
        const name = id === 'frag' ? 'Fragmento de élite' : matName(id);
        return `<span class="tex-chip ${ok ? 'ok' : 'no'}" title="${esc(name)}">${id === 'frag' ? chipIcon('furioso') : chipIcon(id)}${esc(name)} ${Math.min(have, 99)}/${n * times}</span>`;
      }).join('');
    }
    htmlCraft(sv, b) {
      return RECIPES.map(r => {
        const known = sv.known.includes(r.id), have = sv.inv[r.id] | 0, max = craftMax(b, sv, r.id);
        if (!known) return `<div class="tex-card is-locked"><div class="big">?</div><div><h4>Receta por descubrir</h4><p>Consigue alguno de sus ingredientes para descubrirla.</p></div></div>`;
        return `<div class="tex-card"><div class="big"><img src="${iconUrl(r.id)}" alt=""></div><div><h4>${esc(r.name)}<em>TIENES ${have}/${INV_MAX}</em></h4><p>${esc(r.desc)}</p></div>
          <div class="tex-need">${this.need(b, r.in)}</div>
          <div class="tex-acts"><button type="button" class="btn btn-gold" data-craft="${r.id}" data-n="1" ${max >= 1 ? '' : 'disabled'}>Preparar</button><button type="button" class="btn" data-craft="${r.id}" data-n="3" ${max >= 3 ? '' : 'disabled'}>× 3</button><button type="button" class="btn" data-craft="${r.id}" data-n="max" ${max >= 2 ? '' : 'disabled'}>Máx${max > 1 ? ' (' + max + ')' : ''}</button></div></div>`;
      }).join('');
    }
    htmlRef(sv, b) {
      const worn = this.worn() || {}, noCombat = !root.__TM_COMBAT__;
      return (noCombat ? '<p class="tex-note">Los refuerzos necesitan el combate nuevo (quita ?combate=0).</p>' : '') + REF.map(r => {
        const lv = sv.ref[r.slot] | 0, next = lv + 1, need = next <= REF_MAX ? refCost(r.slot, next) : null, ok = need && check(b, need).ok;
        const stars = Array.from({ length: REF_MAX }, (_, i) => i < lv ? '◆' : '<i>◆</i>').join('');
        return `<div class="tex-card"><div class="big">${r.glyph}</div><div><h4>${esc(r.name)} <span class="tex-lv">${stars} ${lv ? ROMAN[lv] : ''}</span></h4>
          <p>${lv ? 'Ahora: ' + esc(r.txt(r.v * lv)) + '. ' : ''}${need ? 'Nivel ' + ROMAN[next] + ': ' + esc(r.txt(r.v * next)) + '.' : 'Nivel máximo.'}</p>
          ${!worn[r.slot] && lv ? '<p class="tex-note">No llevas nada en esta ranura: el refuerzo está en pausa.</p>' : ''}</div>
          ${need ? `<div class="tex-need">${this.need(b, need)}</div><div class="tex-acts"><button type="button" class="btn btn-gold" data-up="${r.slot}" ${ok ? '' : 'disabled'}>Reforzar a ${ROMAN[next]}</button></div>` : ''}</div>`;
      }).join('');
    }
    htmlBag(b) {
      const dex = (this.data().progress.bestiary) || {}, seen = sp => !!(dex[sp] && dex[sp].s);
      const tiers = [['Del valle', 0], ['De la Torre', 1], ['De los biomas lejanos', 2]];
      let out = '';
      for (const [label, tier] of tiers) {
        out += `<div class="tex-sub">${label.toUpperCase()}</div><div class="tex-bag">` + MAT_IDS.filter(id => MATS[id].tier === tier).map(id => {
          const m = MATS[id], known = !m.from.length || m.from.some(seen) || (b[id] | 0) > 0;
          const from = m.from.length ? (known ? m.from.filter(seen).map(sp => this.speciesName(sp)).join(', ') || 'criaturas' : '???') : 'huerto';
          return `<div class="tex-mat" title="${esc(m.desc)}"><img src="${iconUrl(id)}" alt=""><b style="color:${RARITY[m.tier].color}">${esc(m.name)} ×${b[id] | 0}</b><small>${known ? esc(m.where) + ' · ' + esc(from) : 'Aún no sabes de dónde sale.'}</small></div>`;
        }).join('') + '</div>';
      }
      out += '<div class="tex-sub">BÁSICOS</div><div class="tex-bag">' + ['fibra', 'cana', 'semilla', ...FRAGS].map(id => `<div class="tex-mat"><span>${chipIcon(id)}</span><b>${esc(matName(id))} ×${b[id] | 0}</b><small>${id === 'fibra' || id === 'cana' || id === 'semilla' ? 'Corta plantas con tu arma.' : 'Lo sueltan los élites.'}</small></div>`).join('') + '</div>';
      return out;
    }
    speciesName(sp) { const N = { gotita: 'gotita', lanudo: 'lanudo', escarabajo: 'escarabajo', avispa: 'avispa', buho: 'búho', halcon: 'halcón', buitre: 'buitre', liebre: 'liebre', tejon: 'tejón', retono: 'retoño', jabali: 'jabalí', zorro: 'zorro', seta: 'seta', bellotero: 'bellotero', lobo: 'lobo', armino: 'armiño', golem: 'gólem', espiritu: 'espíritu', escorpion: 'escorpión', gusano: 'gusano', salamandra: 'salamandra' }; return N[sp] || sp; }
    /** La meta más cercana: lo que menos materiales le falta (recetas conocidas y refuerzos). */
    nextGoal(sv, b) {
      let best = null;
      const consider = (label, need) => {
        const c = check(b, need); if (c.ok) return;
        const missing = c.miss.reduce((a, m) => a + (m.need - m.have), 0);
        if (!best || missing < best.missing) best = { label, miss: c.miss, missing };
      };
      for (const r of RECIPES) if (sv.known.includes(r.id) && (sv.inv[r.id] | 0) < INV_MAX) consider(r.name, r.in);
      for (const r of REF) { const lv = (sv.ref[r.slot] | 0) + 1; if (lv <= REF_MAX) consider(r.name + ' ' + ROMAN[lv], refCost(r.slot, lv)); }
      if (!best) return '';
      const parts = best.miss.slice(0, 2).map(m => {
        const n = m.need - m.have, mat = MATS[m.id], from = mat && mat.from.length ? ' (' + mat.from.slice(0, 2).map(sp => this.speciesName(sp)).join(' o ') + ')' : m.id === 'frag' ? ' (élites)' : m.id === 'petalo' ? ' (flores del huerto)' : '';
        return n + ' ' + (m.id === 'frag' ? 'fragmento' + (n > 1 ? 's' : '') + ' de élite' : matName(m.id).toLowerCase()) + from;
      });
      return `${esc(best.label)}: te ${best.missing === 1 ? 'falta' : 'faltan'} ${esc(parts.join(' y '))}${best.miss.length > 2 ? '…' : ''}.`;
    }
    htmlPlot(sv, b) {
      const by = this.byId(), slots = plotSlots(sv.herb.length), total = this.byIdCount();
      let ready = 0;
      const cells = Array.from({ length: PLOT.max }, (_, i) => {
        if (i >= slots) { const need = (i - PLOT.base + 1) * PLOT.per; return `<div class="tex-cell is-locked" aria-disabled="true">🔒<small>Herbario ${need}</small></div>`; }
        const c = sv.plot[i], sp = c && by[c.sp];
        if (!c || !sp) return `<button type="button" class="tex-cell" data-cell="${i}">＋<small>Plantar</small></button>`;
        const st = stageOf(c, sp, sv.clock), done = st.stage === 3; if (done) ready++;
        return `<button type="button" class="tex-cell ${done ? 'is-ready' : ''}" data-cell="${i}"><img src="${this.plantUrl(sp.id)}" alt=""><span>${esc(sp.name)}</span>${done ? '<b>¡Cosechar!</b>' : `<span class="bar"><i style="width:${Math.round(st.k * 100)}%"></i></span><small>${fmtTime(st.left)}</small>`}</button>`;
      }).join('');
      const nextAt = slots < PLOT.max ? (slots - PLOT.base + 1) * PLOT.per : 0;
      return `<p class="tex-herb">Herbario <b>${sv.herb.length}/${total}</b> especies cosechadas${nextAt ? ` · con ${nextAt} se abre otro surco` : ' · huerto completo'}. Las plantas crecen mientras juegas.</p>
        <div class="tex-plot">${cells}</div>
        ${ready ? `<div class="tex-acts"><button type="button" class="btn btn-gold" data-harvest-all="1">Cosechar todo (${ready})</button></div>` : ''}`;
    }
    htmlSeeds(sv, b) {
      const V = root.__TM_VEG_API__, list = (V && V.FLORA ? V.FLORA : []).filter(sp => (b[sp.seedKey] | 0) > 0);
      const free = sv.plot.filter((c, i) => i < plotSlots(sv.herb.length) && !c).length;
      if (!list.length) return `<p class="tex-herb">No tienes semillas de especies. Corta flores, pastos y matorrales con tu arma: a veces sueltan la semilla de su especie.</p><div class="tex-acts"><button type="button" class="btn" data-back="1">Volver</button></div>`;
      return `<p class="tex-herb">Elige qué plantar en el surco ${this.seedFor + 1}.</p><div class="tex-seeds">` + list.map(sp => {
        const y = yieldOf(sp), txt = Object.entries(y).map(([k, n]) => n + ' ' + (/^sem-/.test(k) ? 'semillas' : matName(k).toLowerCase())).join(', ');
        const isNew = !sv.herb.includes(sp.id);
        return `<button type="button" class="tex-seed" data-seed="${sp.id}"><img src="${this.plantUrl(sp.id)}" alt=""><span>${esc(sp.name)}${isNew ? ' <b style="color:var(--moss)">· nueva</b>' : ''}<small>${fmtTime(growSec(sp))} · da ${esc(txt)}</small></span><b>×${b[sp.seedKey] | 0}</b></button>`;
      }).join('') + `</div><div class="tex-acts">${free > 1 ? `<button type="button" class="btn" data-seed="${list[0].id}" data-all="1">Sembrar ${esc(list[0].name.toLowerCase())} en todo</button>` : ''}<button type="button" class="btn" data-back="1">Volver</button></div>`;
    }
  }
  const ROMAN = Object.freeze(['', 'I', 'II', 'III', 'IV', 'V']);
  const SHORT = Object.freeze({ unguento: 'UNGÜENTO', furia: 'FURIA', coraza: 'CORAZA', cazador: 'CAZADOR' });
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60), r = s % 60; return m ? m + ' min' + (r ? ' ' + r + ' s' : '') : r + ' s'; }

  root.__TM_EXP_INSTALL__ = function (app, kit) {
    try { if (!root.__TM_EXP__) new Expedicion(app, kit); } catch (e) { console.error('Expedición beta:', e); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
