'use strict';
// Torre Multiversal · Oficio v1 «Kit de campo» (beta/crafteo.js): Vendas de fibra.
// Reglas puras, compatibilidad con el guardado del motor, instalación y el controlador real
// (con dobles de prueba de la app, la sesión y el combate; sin navegador).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '../..');
const SRC = fs.readFileSync(path.join(ROOT, 'beta/crafteo.js'), 'utf8');
const GAME = fs.readFileSync(path.join(ROOT, 'beta/game.js'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'beta/index.html'), 'utf8');
const O = require('../../beta/crafteo.js');
const V = require('../../beta/vegetacion.js');
const R = O.BY_ID.venda;
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

// ── 1. Reglas puras ──
test('la receta de vendas está completa y equilibrada (3 fibras, 30 % en 4 s, recarga 15 s)', () => {
  assert.deepEqual({ ...R.cost }, { fibra: 3 });
  assert.equal(R.heal, 0.3); assert.equal(R.dur, 4); assert.equal(R.cd, 15); assert.equal(R.key, 'KeyV');
  assert.ok(R.cd > R.dur, 'la recarga debe ser más larga que la curación');
  assert.ok(R.name && R.desc && R.glyph && R.short);
  assert.equal(O.costoTxt(R), '3 fibras de pasto');
  const p = O.plan(R, 100);
  assert.ok(near(p.total, 30)); assert.ok(near(p.porSeg, 7.5)); assert.ok(near(p.tramo * R.ticks, 30));
});

test('la bolsa: solo cuentan enteros válidos, alcanza redondea hacia abajo y gastar nunca deja negativos', () => {
  assert.equal(O.cuenta({ fibra: 7 }, 'fibra'), 7);
  for (const bad of ['9', -3, 3.5, NaN, null, undefined, {}]) assert.equal(O.cuenta({ fibra: bad }, 'fibra'), 0, 'valor raro: ' + String(bad));
  assert.equal(O.cuenta({ fibra: 500 }, 'fibra'), O.MAT_MAX);
  assert.equal(O.cuenta(null, 'fibra'), 0);
  assert.equal(O.alcanza({ fibra: 8 }, R), 2); assert.equal(O.alcanza({ fibra: 2 }, R), 0); assert.equal(O.alcanza({}, R), 0);
  const m = { fibra: 7, cana: 4 };
  assert.equal(O.gastar(m, R), true); assert.deepEqual(m, { fibra: 4, cana: 4 }, 'solo descuenta la fibra');
  assert.equal(O.gastar(m, R), true); assert.equal(m.fibra, 1);
  assert.equal(O.gastar(m, R), false); assert.equal(m.fibra, 1, 'si no alcanza, no toca nada');
  const raro = { fibra: '30' };
  assert.equal(O.gastar(raro, R), false); assert.equal(raro.fibra, '30');
  assert.equal(O.gastar(null, R), false);
});

test('motivos para no usarla, en orden y en español claro', () => {
  const ok = { enJuego: true, prueba: false, abajo: false, vivo: true, hp: 40, maxHp: 100, enfriando: 0, curando: false, invitado: false, anfitrionAcepta: true, mats: { fibra: 3 } };
  assert.equal(O.motivo(ok, R), null);
  const m = over => O.motivo({ ...ok, ...over }, R);
  assert.match(m({ enJuego: false }), /durante la partida/);
  assert.match(m({ prueba: true }), /prueba/);
  assert.match(m({ abajo: true }), /derribado/);
  assert.match(m({ vivo: false }), /derribado/);
  assert.match(m({ curando: true }), /Ya te estás vendando/);
  assert.equal(m({ enfriando: 9.2 }), 'Espera 10 s para otra venda');
  assert.match(m({ maxHp: NaN }), /No se pudo leer tu vida/);
  assert.match(m({ hp: 100 }), /vida ya está llena/);
  assert.equal(m({ mats: { fibra: 2 } }), 'Necesitas 3 fibras de pasto (tienes 2). Corta pasto con tu arma para conseguir más');
  assert.match(m({ invitado: true, anfitrionAcepta: false }), /anfitrión/);
  assert.equal(m({ invitado: true, anfitrionAcepta: true }), null);
  assert.match(O.motivo(ok, undefined), /no existe/);
});

// ── 2. Compatibilidad con el motor y la vegetación ──
test('la fibra es un material que el motor guarda: gastarla queda guardada y se sube a la nube', () => {
  assert.ok(GAME.includes('fibra:Object.freeze({name:"Fibra de pasto"'), 'la fibra ya no está en el catálogo de materiales del motor');
  assert.ok(GAME.includes('u3=Object.freeze([...c3,...Object.keys(sa)])'), 'cambió la lista de materiales que el motor conserva');
  assert.ok(GAME.includes('materials:jo(o.materials)'), 'el motor ya no normaliza progress.materials al cargar');
  assert.ok(/function jo\(s\)\{let e=\{\};for\(let t of u3\)/.test(GAME), 'cambió el normalizador de materiales');
  assert.ok(GAME.includes('matMax:99'), 'cambió el tope de cada material'); assert.equal(O.MAT_MAX, 99);
});

test('la vegetación sí suelta fibra al cortar pasto y matorrales (la receta se puede conseguir jugando)', () => {
  const sueltan = new Set();
  for (const sp of V.FLORA) for (const t of new Set(sp.art)) for (const [mat, p, n] of V.dropsOf(sp, t)) if (p > 0 && n > 0) sueltan.add(mat);
  assert.ok(sueltan.has('fibra'));
  const pasto = V.FLORA.filter(sp => sp.kind === 'pasto');
  assert.ok(pasto.length > 0 && pasto.every(sp => V.dropsOf(sp, sp.art[0]).some(([mat, p]) => mat === 'fibra' && p >= 0.5)), 'cada pasto suelta fibra al menos la mitad de las veces');
});

test('la página carga el oficio después del combate y antes del motor, con versión; la raíz no lo carga', () => {
  const src = [...HTML.matchAll(/<script src="([^"?]+)(\?v=[^"]+)?"><\/script>/g)].map(m => [m[1], m[2]]);
  const at = f => src.findIndex(s => s[0] === f);
  assert.ok(at('crafteo.js') > at('combate.js') && at('combate.js') >= 0, 'crafteo.js debe ir después de combate.js');
  assert.ok(at('crafteo.js') < at('game.js'), 'crafteo.js debe ir antes de game.js');
  assert.match(src[at('crafteo.js')][1] || '', /^\?v=oficio-/);
  const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), rootGame = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
  assert.ok(!rootHtml.includes('crafteo.js'), 'la versión estable no debe cargar el oficio');
  assert.ok(!rootGame.includes('__TM_OFICIO'), 'la versión estable no debe mencionar el oficio');
});

// ── 3. Instalación y controlador real ──
const HOOKS = ['__TM_REY_INSTALL__', '__TM_GLITCH_INSTALL__', '__TM_VEG_INSTALL__', '__TM_COMBAT_INSTALL__'];
/** Carga crafteo.js como en el navegador (sin documento: el controlador funciona sin interfaz). */
function cargar(search = '', { combat = null } = {}) {
  const calls = [], keys = [];
  const win = { location: { search }, console: { error() {} }, __TM_BETA_STORAGE__: {} };
  win.addEventListener = (type, fn) => { if (type === 'keydown') keys.push(fn); };
  for (const h of HOOKS) win[h] = function (app) { calls.push(h); if (h === '__TM_COMBAT_INSTALL__' && combat) { combat.app = app; win.__TM_COMBAT__ = combat; } return 'ok-' + h; };
  vm.runInNewContext(SRC, { window: win, URLSearchParams, setTimeout, setInterval, clearTimeout, console: { error() {} }, Date, Math, Object, Number, String });
  return { win, calls, keys };
}
/** App y sesión falsas: solitario con 40/100 de vida y 7 fibras. */
function mundo({ host = true, hp = 40, maxHp = 100, fibra = 7, trial = false } = {}) {
  const vital = { hp, maxHp };
  const s = { isHost: host, world: host ? {} : null, avatar: { x: 1, y: 2, z: 0 }, self: { pid: 'yo' }, down: false, status: 0 };
  s.selfVital = () => vital; s.isDown = () => s.down; s.statusOf = () => s.status;
  const app = { mode: 'game', trial, session: s, data: { progress: { materials: { fibra, semilla: 2 } } }, dirty: 0, toasts: [], sounds: [], steps: 0 };
  app.saves = { markDirty() { app.dirty++; } };
  app.ui = { toast(t, k) { app.toasts.push([t, k]); } };
  app.audio = { play(n) { app.sounds.push(n); } };
  app._step = function (dt) { app.steps++; return 'paso'; };
  return { app, s, vital };
}
const correr = (app, seg, dt = 1 / 60) => { for (let t = 0; t < seg - 1e-9; t += dt) app._step(dt); };

test('se instala una sola vez al instalar cualquier módulo de la beta, sin romper el instalador original', () => {
  const { win, calls } = cargar('');
  for (const h of HOOKS) assert.equal(win[h].__tmOficio, true, h + ' no quedó envuelto');
  const { app } = mundo();
  assert.equal(win.__TM_REY_INSTALL__(app, {}), 'ok-__TM_REY_INSTALL__', 'devuelve lo mismo que el instalador original');
  assert.ok(win.__TM_OFICIO__, 'no se instaló'); const first = win.__TM_OFICIO__;
  for (const h of HOOKS.slice(1)) win[h](app, {});
  assert.deepEqual(calls, HOOKS, 'cada instalador original se llamó una vez');
  assert.equal(win.__TM_OFICIO__, first, 'se instaló dos veces');
  assert.equal(app._step.__tmOficio, true, 'no se enganchó al paso del juego');
  assert.equal(app._step(0.016), 'paso', 'el paso original sigue corriendo y devuelve lo mismo');
});

test('?oficio=0 lo apaga y, si el motor no instala módulos de la beta (partida oficial), no hace nada', () => {
  const a = cargar('?oficio=0'); a.win.__TM_COMBAT_INSTALL__(mundo().app, {});
  assert.equal(a.win.__TM_OFICIO__, undefined);
  const b = cargar('');
  assert.equal(b.win.__TM_OFICIO__, undefined, 'solo se instala cuando el motor llama a un instalador de la beta');
});

test('solitario (sin módulo de combate): gasta 3 fibras, guarda y cura 30 de 100 en 4 s de juego', () => {
  const { win } = cargar(''); const { app, vital } = mundo();
  win.__TM_VEG_INSTALL__(app, {}); const of = win.__TM_OFICIO__;
  assert.equal(of.usar('venda'), true);
  assert.equal(app.data.progress.materials.fibra, 4); assert.equal(app.dirty, 1, 'marca la partida para guardar');
  assert.equal(app.data.progress.materials.semilla, 2, 'no toca otros materiales');
  correr(app, 2); assert.ok(vital.hp > 50 && vital.hp < 60, 'cura de a poco: ' + vital.hp);
  correr(app, 2.2); assert.ok(near(vital.hp, 70), 'total 30: ' + vital.hp);
  correr(app, 3); assert.ok(near(vital.hp, 70), 'no sigue curando');
  assert.ok(app.toasts.some(([t]) => /Vendas de fibra/.test(t))); assert.ok(app.sounds.includes('revive'));
});

test('recarga: no se apilan vendas; tras 15 s se puede otra vez', () => {
  const { win } = cargar(''); const { app, vital } = mundo({ hp: 10 });
  win.__TM_VEG_INSTALL__(app, {}); const of = win.__TM_OFICIO__;
  assert.equal(of.usar('venda'), true);
  assert.equal(of.usar('venda'), false); assert.match(app.toasts.at(-1)[0], /Ya te estás vendando/);
  correr(app, 5); assert.equal(of.usar('venda'), false); assert.match(app.toasts.at(-1)[0], /^Espera 1\d s/);
  assert.equal(app.data.progress.materials.fibra, 4, 'los intentos fallidos no gastan fibra');
  correr(app, 10.1); assert.equal(of.usar('venda'), true); assert.equal(app.data.progress.materials.fibra, 1);
  correr(app, 4.2); assert.ok(near(vital.hp, 70), String(vital.hp));
});

test('no gasta nada si la vida está llena, si falta fibra, en la prueba o si estás derribado', () => {
  for (const [over, re, setup] of [[{ hp: 100 }, /llena/], [{ fibra: 2 }, /tienes 2/], [{ trial: true }, /prueba/], [{}, /derribado/, s => { s.down = true; }], [{}, /enredado/, s => { s.status = 1; }]]) {
    const { win } = cargar(''); const { app, s } = mundo(over); if (setup) setup(s);
    win.__TM_GLITCH_INSTALL__(app, {});
    assert.equal(win.__TM_OFICIO__.usar('venda'), false);
    assert.match(app.toasts.at(-1)[0], re);
    assert.equal(app.data.progress.materials.fibra, over.fibra ?? 7); assert.equal(app.dirty, 0);
  }
});

test('se corta si te derriban, si se llena la vida o si cambias de partida (sin curar de más)', () => {
  let { win } = cargar(''); let w = mundo(); win.__TM_VEG_INSTALL__(w.app, {});
  win.__TM_OFICIO__.usar('venda'); correr(w.app, 1); const hp1 = w.vital.hp; w.s.down = true; correr(w.app, 4);
  assert.ok(w.vital.hp === hp1 && hp1 < 50, 'derribado: la venda se cae');
  ({ win } = cargar('')); w = mundo({ hp: 90 }); win.__TM_VEG_INSTALL__(w.app, {});
  win.__TM_OFICIO__.usar('venda'); correr(w.app, 5); assert.ok(w.vital.hp <= 100 && w.vital.hp >= 99.9, 'tope de vida: ' + w.vital.hp);
  ({ win } = cargar('')); w = mundo(); win.__TM_VEG_INSTALL__(w.app, {}); const of = win.__TM_OFICIO__;
  of.usar('venda'); correr(w.app, 1);
  const otra = mundo({ hp: 20 }); w.app.session = otra.s; correr(w.app, 4);
  assert.equal(otra.vital.hp, 20, 'la curación pendiente no pasa a otra partida'); assert.equal(of.cd, 0, 'otra partida empieza sin recarga');
  // Con el combate: si la vida se llena (otra cura, una poción), deja de pedir curación.
  const heals = [], combat = { session: null, heal(n) { heals.push(n); }, hostOk: () => true };
  ({ win } = cargar('', { combat })); w = mundo(); combat.session = w.s; win.__TM_COMBAT_INSTALL__(w.app, {});
  win.__TM_OFICIO__.usar('venda'); correr(w.app, 1.1); const antes = heals.length; w.vital.hp = 100; correr(w.app, 4);
  assert.ok(antes >= 2 && heals.length === antes, 'siguió curando con la vida llena: ' + antes + ' → ' + heals.length);
  assert.equal(win.__TM_OFICIO__.cura, null);
});

test('con el combate activo la curación entra por su camino (anfitrión e invitado)', () => {
  const heals = [], combat = { session: null, hostOkV: true, heal(n, quiet) { heals.push([n, quiet]); }, hostOk() { return this.hostOkV; } };
  let { win } = cargar('', { combat }); let w = mundo(); combat.session = w.s;
  win.__TM_COMBAT_INSTALL__(w.app, {});
  assert.equal(win.__TM_OFICIO__.usar('venda'), true); correr(w.app, 4.2);
  const total = heals.reduce((a, [n]) => a + n, 0);
  assert.ok(near(total, 30), 'total por el combate: ' + total); assert.equal(heals.length, R.ticks, 'en tramos (números verdes)');
  assert.ok(heals.every(([, q]) => q === false)); assert.equal(w.vital.hp, 40, 'no cura dos veces (el combate es quien aplica)');
  // Invitado con anfitrión al día: se lo pide al anfitrión por el combate.
  heals.length = 0; ({ win } = cargar('', { combat })); w = mundo({ host: false }); combat.session = w.s; combat.hostOkV = true;
  win.__TM_COMBAT_INSTALL__(w.app, {});
  assert.equal(win.__TM_OFICIO__.usar('venda'), true); correr(w.app, 4.2);
  assert.ok(near(heals.reduce((a, [n]) => a + n, 0), 30));
  // Invitado con anfitrión viejo: no gasta fibra.
  heals.length = 0; ({ win } = cargar('', { combat })); w = mundo({ host: false }); combat.session = w.s; combat.hostOkV = false;
  win.__TM_COMBAT_INSTALL__(w.app, {});
  assert.equal(win.__TM_OFICIO__.usar('venda'), false); assert.match(w.app.toasts.at(-1)[0], /anfitrión/);
  assert.equal(w.app.data.progress.materials.fibra, 7); assert.equal(heals.length, 0);
});

test('invitado sin el combate activo: no puede curarse y no pierde fibra', () => {
  const { win } = cargar(''); const w = mundo({ host: false });
  win.__TM_REY_INSTALL__(w.app, {});
  assert.equal(win.__TM_OFICIO__.usar('venda'), false); assert.equal(w.app.data.progress.materials.fibra, 7);
});

test('en pausa (sin pasos de juego) la curación y la recarga esperan', () => {
  const { win } = cargar(''); const w = mundo(); win.__TM_VEG_INSTALL__(w.app, {}); const of = win.__TM_OFICIO__;
  of.usar('venda'); correr(w.app, 1); const hp = w.vital.hp, cd = of.cd;
  // sin llamar a _step: nada avanza
  assert.equal(w.vital.hp, hp); assert.equal(of.cd, cd);
  w.app._step(5); assert.ok(w.vital.hp > hp, 'un paso largo se limita a 1 s, pero sigue');
  assert.ok(of.cd <= cd - 0.99 && of.cd >= cd - 1.01, 'un salto de tiempo no consume más de 1 s de recarga');
});

test('tecla V: usa la venda en el juego, pero no mientras escribes', () => {
  const { win, keys } = cargar(''); const w = mundo(); win.__TM_VEG_INSTALL__(w.app, {});
  assert.equal(keys.length, 1);
  const ev = (code, tag) => ({ code, repeat: false, target: tag ? { tagName: tag } : null, preventDefault() { this.prevented = true; } });
  const e1 = ev('KeyV', 'INPUT'); keys[0](e1); assert.equal(w.app.data.progress.materials.fibra, 7);
  const e2 = ev('KeyV'); keys[0](e2); assert.equal(w.app.data.progress.materials.fibra, 4); assert.equal(e2.prevented, true);
  w.app.mode = 'menu'; keys[0](ev('KeyV')); assert.equal(w.app.data.progress.materials.fibra, 4);
});
