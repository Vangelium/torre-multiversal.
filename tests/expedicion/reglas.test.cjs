'use strict';
// Pruebas del loop de expedición: botín, recetas, refuerzos, huerto, guardado y lugar del refugio.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../../beta/expedicion.js');
const V = require('../../beta/vegetacion.js');
const BY = Object.fromEntries(V.FLORA.map(sp => [sp.id, sp]));
const GAME = fs.readFileSync(path.join(__dirname, '../../beta/game.js'), 'utf8');
const seq = arr => { let i = 0; return () => arr[i++ % arr.length]; };

test('cada criatura con botín suelta un material conocido; el limo y el conejo no', () => {
  for (const [sp, m] of Object.entries(E.DROP_OF)) assert.ok(E.MATS[m], sp + ' → ' + m);
  assert.equal(E.DROP_OF.limo, undefined);
  assert.equal(E.DROP_OF.conejo, undefined);
  for (const sp of ['gotita', 'lanudo', 'escarabajo', 'avispa', 'buho', 'liebre', 'retono', 'jabali', 'seta', 'bellotero', 'lobo', 'golem', 'escorpion', 'salamandra']) assert.ok(E.DROP_OF[sp], sp);
});
test('probabilidad de botín: 55 % de día, 70 % de noche y el tónico del cazador suma', () => {
  assert.equal(E.rollDrop('escarabajo', { rng: () => 0.54 }).mat, 'quitina');
  assert.equal(E.rollDrop('escarabajo', { rng: () => 0.56 }).mat, null);
  assert.equal(E.rollDrop('escarabajo', { rng: () => 0.69, night: true }).mat, 'quitina');
  assert.equal(E.rollDrop('escarabajo', { rng: () => 0.7, bonus: 0.2 }).mat, 'quitina');
  assert.equal(E.rollDrop('limo', { rng: () => 0 }).mat, null);
});
test('nunca más de 4 criaturas seguidas sin botín', () => {
  let pity = 0, got = 0;
  for (let i = 0; i < 20; i++) { const r = E.rollDrop('lanudo', { rng: () => 0.99, pity }); pity = r.pity; if (r.mat) got++; }
  assert.equal(got, 4);
  const r = E.rollDrop('lanudo', { rng: () => 0.99, pity: 4 });
  assert.deepEqual([r.mat, r.n, r.pity], ['vellon', 1, 0]);
});
test('la venda no está en la mesa: la hace crafteo.js al momento con 3 fibras', () => {
  assert.equal(E.RECIPE.venda, undefined);
  assert.deepEqual(E.RECIPES.map(r => r.id), ['unguento', 'furia', 'coraza', 'cazador']);
  const sv = E.normalize(null); E.discover(sv, { fibra: 50 });
  assert.deepEqual(sv.known, ['unguento'], 'la fibra solo descubre el ungüento');
});
test('preparar consume exactamente los ingredientes, respeta el máximo de 9 y no cambia lo que usa el botón', () => {
  const sv = E.normalize(null), bag = { cera: 40, rocio: 20, semilla: 20 };
  E.discover(sv, bag);
  const r = E.craft(bag, sv, 'furia', 3);
  assert.ok(r.ok); assert.equal(r.n, 3); assert.deepEqual([r.mats.cera, r.mats.rocio, r.mats.semilla], [34, 17, 17]);
  assert.equal(bag.cera, 40, 'no modifica la bolsa original');
  assert.equal(sv.inv.furia, 3); assert.equal(sv.sel, null, 'el botón ✚ sigue con la venda hasta que el jugador elija');
  const r2 = E.craft(r.mats, sv, 'furia', 99); assert.equal(r2.n, 6); assert.equal(sv.inv.furia, 9);
  const r3 = E.craft(r2.mats, sv, 'furia', 1); assert.equal(r3.ok, false); assert.equal(r3.why, 'lleno');
});
test('una receta se descubre al tener alguno de sus ingredientes; sin descubrir no se prepara', () => {
  const sv = E.normalize(null), bag = { cera: 2, rocio: 1, semilla: 1 };
  assert.equal(E.craft(bag, sv, 'furia', 1).why, 'desconocida');
  assert.deepEqual(E.discover(sv, bag).sort(), ['cazador', 'coraza', 'furia'].sort());
  const r = E.craft(bag, sv, 'furia', 1); assert.ok(r.ok);
  assert.deepEqual([r.mats.cera, r.mats.rocio, r.mats.semilla], [0, 0, 0]);
  assert.equal(E.craft(r.mats, sv, 'furia', 1).why, 'faltan');
});
test('costos de refuerzo por nivel y línea de materiales', () => {
  assert.deepEqual(E.refCost('main', 1), { quitina: 4, fibra: 3 });
  assert.deepEqual(E.refCost('main', 2), { quitina: 8, cana: 3 });
  assert.deepEqual(E.refCost('main', 3), { colmillo: 5, quitina: 4 });
  assert.deepEqual(E.refCost('main', 4), { 'pua-ceniza': 5, colmillo: 3, frag: 1 });
  assert.deepEqual(E.refCost('body', 5), { 'piel-escarcha': 8, pelaje: 5, frag: 2 });
  assert.equal(E.refCost('main', 6), null);
  for (const r of E.REF) for (let lv = 1; lv <= 5; lv++) for (const k of Object.keys(E.refCost(r.slot, lv))) assert.ok(k === 'frag' || E.MATS[k] || ['fibra', 'cana'].includes(k), r.slot + lv + k);
});
test('reforzar gasta los fragmentos de élite de los que más tienes y no pasa de V', () => {
  const sv = E.normalize({ ref: { main: 3 } });
  const bag = { 'pua-ceniza': 20, colmillo: 20, furioso: 1, veloz: 3 };
  const r = E.upgrade(bag, sv, 'main'); assert.ok(r.ok); assert.equal(r.lv, 4);
  assert.deepEqual([r.mats.veloz, r.mats.furioso], [2, 1]);
  const r5 = E.upgrade(r.mats, sv, 'main'); assert.ok(r5.ok); assert.equal(r5.lv, 5);
  assert.deepEqual([r5.mats.veloz, r5.mats.furioso, r5.mats['pua-ceniza'], r5.mats.colmillo], [0, 1, 7, 12]);
  assert.equal(E.upgrade(r5.mats, sv, 'main').why, 'max');
  const poor = E.upgrade({}, E.normalize(null), 'head'); assert.equal(poor.ok, false); assert.equal(poor.why, 'faltan');
  assert.ok(poor.miss.some(m => m.id === 'pluma'));
});
test('efectos: los refuerzos solo cuentan con algo puesto y los tónicos vencen', () => {
  const sv = E.normalize({ ref: { main: 2, body: 3, feet: 5, cape: 1 } });
  const all = { main: true, body: true, head: true, hands: true, feet: true, cape: true };
  let m = E.modsOf(sv, all, [], 0);
  assert.deepEqual([m.dmg, m.armor, m.regen, m.essence], [0.1, 0.12, 1.5, 0.04]);
  m = E.modsOf(sv, Object.assign({}, all, { body: false }), [], 0); assert.equal(m.armor, 0);
  m = E.modsOf(sv, all, [{ until: 10, dmg: 0.15 }, { until: 5, armor: 0.15 }], 6);
  assert.deepEqual([m.dmg, m.armor], [0.25, 0.12]);
  assert.equal(E.lootBonus([{ until: 10, loot: 0.2 }], 3), 0.2);
  assert.equal(E.lootBonus([{ until: 10, loot: 0.2 }], 11), 0);
});
test('huerto: tiempos, etapas y cosechas por tipo de planta', () => {
  assert.equal(E.growSec(BY['pasto-alba']), 240);
  assert.equal(E.growSec(BY['clavelina']), 420);
  assert.equal(E.growSec(BY['zarzal']), 600);
  assert.equal(E.growSec(BY['enebro-nevado']), 780, 'biomas lejanos tardan un 30 % más');
  const c = { sp: 'clavelina', t: 100 };
  assert.equal(E.stageOf(c, BY.clavelina, 100).stage, 0);
  assert.equal(E.stageOf(c, BY.clavelina, 100 + 0.2 * 420).stage, 1);
  assert.equal(E.stageOf(c, BY.clavelina, 100 + 0.6 * 420).stage, 2);
  assert.equal(E.stageOf(c, BY.clavelina, 520).stage, 3);
  assert.deepEqual(E.yieldOf(BY['pasto-alba']), { fibra: 4, 'sem-pasto-alba': 2 });
  assert.deepEqual(E.yieldOf(BY.clavelina), { petalo: 3, 'sem-clavelina': 2 });
  assert.deepEqual(E.yieldOf(BY.zarzal), { cana: 3, fibra: 1, 'sem-zarzal': 1 });
});
test('plantar gasta una semilla; cosechar antes de tiempo no se puede; madura suma al herbario', () => {
  const sv = E.normalize(null); let bag = { 'sem-clavelina': 1 };
  sv.clock = 50;
  const p = E.plant(sv, bag, 0, 'clavelina', BY); assert.ok(p.ok); bag = p.mats; assert.equal(bag['sem-clavelina'], 0);
  assert.equal(E.plant(sv, { 'sem-clavelina': 5 }, 0, 'clavelina', BY).why, 'ocupado');
  assert.equal(E.plant(sv, bag, 1, 'clavelina', BY).why, 'semilla');
  assert.equal(E.plant(sv, { 'sem-clavelina': 5 }, 6, 'clavelina', BY).why, 'cerrado', 'el séptimo surco empieza cerrado');
  assert.equal(E.harvest(sv, bag, 0, BY).why, 'verde');
  sv.clock = 50 + 420;
  const h = E.harvest(sv, bag, 0, BY); assert.ok(h.ok);
  assert.deepEqual([h.mats.petalo, h.mats['sem-clavelina']], [3, 2]);
  assert.equal(h.newSpecies, true); assert.deepEqual(sv.herb, ['clavelina']); assert.equal(sv.plot[0], null);
});
test('el herbario abre un surco cada 5 especies, hasta 12', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 29, 30, 31].map(E.plotSlots), [6, 6, 7, 7, 8, 11, 12, 12]);
});
test('el guardado se normaliza igual en el módulo y en beta/game.js', () => {
  const m = GAME.match(/function __tmExpSave\(s\)\{[\s\S]*?ups:num\(st\.ups,0,1e9\)\}\}\}/);
  assert.ok(m, 'beta/game.js define __tmExpSave');
  const engine = new Function(m[0] + '; return __tmExpSave;')();
  const cases = [null, 7, [], 'x', {}, { inv: { venda: 99, furia: 99, coraza: -3, nada: 4 }, sel: 'furia', ref: { main: 9, body: 2.7, ojo: 3 }, plot: [{ sp: 'clavelina', t: 12.9 }, { sp: 'MAL', t: 1 }, 5, null], herb: ['a', 'a', 'B', 'b'], known: ['venda', 'x', 'furia'], pity: 77, intro: 'si', clock: -5, stats: { drops: 3.9, crafted: 'x' } }, { sel: 'venda', inv: { unguento: 2 } }];
  for (const c of cases) assert.deepEqual(E.normalize(c), engine(c), JSON.stringify(c));
  const n = E.normalize(cases[5]);
  assert.deepEqual(n.inv, { furia: 9 }); assert.equal(n.sel, 'furia'); assert.deepEqual(n.ref, { main: 5, body: 2 }); assert.equal(n.plot.length, 12);
  assert.deepEqual(n.plot.slice(0, 3), [{ sp: 'clavelina', t: 12 }, null, null]);
  assert.deepEqual(n.herb, ['a', 'b']); assert.deepEqual(n.known, ['furia']); assert.equal(n.pity, 9); assert.equal(n.clock, 0);
  assert.equal(E.normalize(cases[6]).sel, null, 'elegir la venda se guarda como «nada elegido»');
  assert.deepEqual(E.normalize(E.normalize(cases[5])), n, 'normalizar dos veces no cambia nada');
});
test('beta/game.js registra cada material nuevo en la bolsa (botín de criaturas o recolección)', () => {
  for (const [id, m] of Object.entries(E.MATS)) {
    const key = /^[a-z]+$/.test(id) ? id : JSON.stringify(id);
    const i = GAME.indexOf(key + ':Object.freeze({name:' + JSON.stringify(m.name));
    assert.ok(i > 0, 'falta ' + id);
    const entry = GAME.slice(i, GAME.indexOf('})', i));
    assert.ok(m.campo ? /campo:!0/.test(entry) : /bot:!0/.test(entry), id);
  }
  assert.ok(GAME.includes('["Botín de criaturas",l=>!!l.bot]'));
  assert.ok(GAME.includes('expedicion:__tmExpSave(null)') && GAME.includes('expedicion:__tmExpSave(o.expedicion)'));
  assert.ok(GAME.includes('get("exp")!=="0"&&typeof window.__TM_EXP_INSTALL__==="function"'));
});

// ── Terreno de prueba para el lugar del refugio ──
function fakeTerrain(w, h, opts = {}) {
  const kind = new Uint8Array(w * h), level = new Uint8Array(w * h), dirt = new Set(opts.dirt || []);
  for (const [x, y] of opts.water || []) kind[y * w + x] = 1;
  return { w, h, kind, level, idx: (x, y) => y * w + x, inBounds: (x, y) => x >= 0 && y >= 0 && x < w && y < h, dirtAt: (x, y) => dirt.has(x + ',' + y) ? 1 : 0,
    obstacles: opts.obstacles || [], spawns: [{ x: 40, y: 40 }], portals: opts.portals || [], lamps: [] };
}
test('el refugio va al este del campamento, a unos 10 pasos, si hay sitio', () => {
  const s = E.findSite(fakeTerrain(80, 80));
  assert.ok(s); assert.ok(s.x > 40, 'al este'); assert.ok(Math.hypot(s.x - 40, s.y - 40) >= 8.5 && Math.hypot(s.x - 40, s.y - 40) <= 16);
  assert.deepEqual(E.findSite(fakeTerrain(80, 80)), s, 'siempre el mismo lugar');
});
test('el refugio evita árboles, agua y portales; sin sitio no se coloca', () => {
  const free = E.findSite(fakeTerrain(80, 80));
  const blocked = E.findSite(fakeTerrain(80, 80, { obstacles: [{ x: free.x, y: free.y, r: 0.4 }] }));
  assert.ok(blocked && (blocked.x !== free.x || blocked.y !== free.y));
  const B = E.LAYOUT.box;
  const ok = blocked, inBox = o => o.x > ok.x + B.x0 - 0.4 && o.x < ok.x + B.x1 + 0.4 && o.y > ok.y + B.y0 - 0.4 && o.y < ok.y + B.y1 + 0.4;
  assert.ok(!inBox({ x: free.x, y: free.y }));
  const water = []; for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) if (Math.hypot(x - 40, y - 40) > 3) water.push([x, y]);
  assert.equal(E.findSite(fakeTerrain(80, 80, { water })), null);
  const nearPortal = E.findSite(fakeTerrain(80, 80, { portals: [{ x: free.x, y: free.y }] }));
  assert.ok(nearPortal && Math.hypot(nearPortal.x - free.x, nearPortal.y - free.y) > 10);
});
test('la cabaña y la mesa son obstáculos dentro del recuadro del refugio', () => {
  const A = { x: 50, y: 50 }, B = E.LAYOUT.box;
  const obs = E.cabinObstacles(A); assert.equal(obs.length, 19);
  for (const o of obs) assert.ok(o.x - o.r >= A.x + B.x0 && o.x + o.r <= A.x + B.x1 && o.y - o.r >= A.y + B.y0 && o.y + o.r <= A.y + B.y1);
  const cells = E.plotCells(A); assert.equal(cells.length, 12);
  for (const c of cells) assert.ok(!obs.some(o => Math.hypot(o.x - c.x, o.y - c.y) < o.r + 0.3), 'los surcos se pueden pisar');
});
test('arte: íconos para cada material y consumible, y sprites con su tamaño', () => {
  for (const id of [...Object.keys(E.MATS), ...E.RECIPES.map(r => r.id)]) { const px = E.ART.iconPx(id); assert.ok(px, id); assert.equal(px.w, 14); let n = 0; for (let i = 3; i < px.d.length; i += 4) if (px.d[i]) n++; assert.ok(n > 30, id + ' tiene dibujo'); }
  const c = E.ART.cabinPx(); assert.deepEqual([c.w, c.h], [84, 80]);
  const b = E.ART.benchPx(); assert.deepEqual([b.w, b.h], [36, 28]);
});
test('beta/index.html carga expedicion.js después de combate.js y crafteo.js, y antes del motor', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../beta/index.html'), 'utf8');
  const c = html.indexOf('src="combate.js'), o = html.indexOf('src="crafteo.js'), e = html.indexOf('src="expedicion.js'), g = html.indexOf('src="game.js');
  assert.ok(c > 0 && o > c && e > o && g > e);
  assert.ok(/src="expedicion\.js\?v=[^"]+"/.test(html), 'con versión para renovar la caché');
});
test('el motor instala la expedición solo en la beta y ?exp=0 la apaga', () => {
  const vm = require('node:vm');
  const line = 'window.__TM_BETA_STORAGE__&&new URLSearchParams(window.location.search).get("exp")!=="0"&&typeof window.__TM_EXP_INSTALL__==="function"&&window.__TM_EXP_INSTALL__(o,{ds:ds});';
  const i = GAME.indexOf(line); assert.ok(i > 0); assert.equal(GAME.indexOf(line, i + 1), -1);
  assert.ok(i > GAME.indexOf('window.__TM_COMBAT_INSTALL__(o,{ds:ds});'), 'después del combate (para sumar a sus efectos)');
  const run = (search, storage = true, defined = true) => { let got = null; const win = { location: { search }, __TM_BETA_STORAGE__: storage ? {} : null }; if (defined) win.__TM_EXP_INSTALL__ = (app, kit) => { got = { app, kit }; }; vm.runInNewContext(line, { window: win, URLSearchParams, o: { a: 1 }, ds: 'ds' }); return got; };
  assert.equal(JSON.stringify(run('')), JSON.stringify({ app: { a: 1 }, kit: { ds: 'ds' } }));
  assert.equal(run('?exp=0'), null); assert.equal(run('?exp=1').kit.ds, 'ds');
  assert.equal(run('', false), null, 'sin el almacenamiento de la beta (partida oficial) no se instala');
  assert.doesNotThrow(() => run('', true, false), 'si el módulo no cargó, el motor sigue');
  assert.ok(!fs.readFileSync(path.join(__dirname, '../../game.js'), 'utf8').includes('__TM_EXP_INSTALL__'), 'la versión estable no lo menciona');
});

test('la nube ignora el reloj del huerto: un celular quieto no sube versiones nuevas', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../../beta/character-sync.js'), 'utf8');
  const m = src.match(/async function progressSig\(data\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'progressSig existe en character-sync.js');
  const progressSig = new Function('sha', 'return (' + m[0] + ')')(async d => JSON.stringify(d));
  const base = { profile: { id: 'p' }, progress: { clock: 5, expedicion: E.normalize({ clock: 100, inv: { unguento: 2 } }) } };
  const tick = JSON.parse(JSON.stringify(base)); tick.progress.clock = 9; tick.progress.expedicion.clock = 160;
  assert.equal(await progressSig(tick), await progressSig(base), 'solo pasó el tiempo: misma firma');
  const real = JSON.parse(JSON.stringify(base)); real.progress.expedicion.inv.unguento = 1;
  assert.notEqual(await progressSig(real), await progressSig(base), 'usar un ungüento sí es progreso');
  assert.equal(base.progress.expedicion.clock, 100, 'la firma no toca la partida');
  const html = fs.readFileSync(path.join(__dirname, '../../beta/index.html'), 'utf8');
  assert.match(html, /character-sync\.js\?v=expedicion-20261204-v1/, 'el navegador baja la versión nueva');
});
