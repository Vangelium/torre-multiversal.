'use strict';
// Interruptores de la beta (decisión del 28-11): Rey Slime, glitch, vegetación y combate
// vienen encendidos en /beta/ y cada uno se apaga solo con su propio "=0".
// Ejecuta el bloque real de beta/game.js que decide qué módulos instalar, con dobles de prueba.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '../..');
const GAME = fs.readFileSync(path.join(ROOT, 'beta/game.js'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'beta/index.html'), 'utf8');

const MODS = { rey: '__TM_REY_INSTALL__', glitch: '__TM_GLITCH_INSTALL__', veg: '__TM_VEG_INSTALL__', combate: '__TM_COMBAT_INSTALL__' };
const START = 'window.__TM_BETA_STORAGE__&&new URLSearchParams(window.location.search).get("rey")';
const END = 'window.__TM_COMBAT_INSTALL__(o,{ds:ds});';

function block() {
  const a = GAME.indexOf(START);
  assert.ok(a > 0, 'no encontré en beta/game.js el bloque que instala los módulos de la beta');
  assert.equal(GAME.indexOf(START, a + 1), -1, 'el bloque de instalación aparece dos veces');
  const b = GAME.indexOf(END, a);
  assert.ok(b > a, 'el bloque no termina con la instalación del combate');
  return GAME.slice(a, b + END.length);
}

/** Corre el bloque con una URL y dice qué módulos se instalaron (y con qué argumentos). */
function installed(search, { storage = true } = {}) {
  const calls = {};
  const win = { location: { search }, __TM_BETA_STORAGE__: storage ? {} : null };
  for (const [k, fn] of Object.entries(MODS)) win[fn] = (app, kit) => { calls[k] = { app, kit }; };
  const app = { soy: 'app' }, ds = { soy: 'ds' };
  vm.runInNewContext(block(), { window: win, URLSearchParams, o: app, ds });
  return { names: Object.keys(calls).sort(), calls, app, ds };
}

test('sin parámetros se encienden los cuatro módulos y reciben la app y el kit', () => {
  const r = installed('');
  assert.deepEqual(r.names, ['combate', 'glitch', 'rey', 'veg']);
  for (const k of r.names) { assert.equal(r.calls[k].app, r.app); assert.equal(r.calls[k].kit.ds, r.ds); }
});

test('cada "=0" apaga solo su módulo', () => {
  for (const k of Object.keys(MODS)) {
    const r = installed('?' + k + '=0');
    assert.ok(!r.names.includes(k), k + '=0 no lo apagó');
    assert.equal(r.names.length, 3, k + '=0 apagó también otros: ' + r.names.join(','));
  }
  assert.deepEqual(installed('?rey=0&glitch=0&veg=0&combate=0').names, []);
});

test('los enlaces viejos con "=1" siguen funcionando', () => {
  assert.deepEqual(installed('?rey=1&glitch=1&veg=1&combate=1&hud=1').names, ['combate', 'glitch', 'rey', 'veg']);
});

test('la telemetría (?tel=1) sigue cargando el módulo de vegetación aunque esté apagada, para comparar FPS', () => {
  assert.ok(installed('?veg=0&tel=1').names.includes('veg'));
});

test('sin el almacenamiento aislado de la beta no se instala nada (protege la partida oficial)', () => {
  assert.deepEqual(installed('', { storage: false }).names, []);
});

test('la página carga cada módulo antes que el motor, con versión para renovar la caché', () => {
  const src = [...HTML.matchAll(/<script src="([^"?]+)(\?v=[^"]+)?"><\/script>/g)].map(m => [m[1], m[2]]);
  const at = f => src.findIndex(s => s[0] === f);
  const g = at('game.js');
  assert.ok(g > 0, 'falta game.js en beta/index.html');
  for (const f of ['rey-art.js', 'rey-audio.js', 'rey-formas.js', 'rey-combate.js', 'rey-ritual.js', 'rey-slime.js', 'glitch.js', 'vegetacion.js', 'combate.js', 'hud-compacto.js']) {
    assert.ok(at(f) >= 0 && at(f) < g, f + ' debe cargarse antes que game.js');
  }
  for (const [f, v] of src) assert.ok(v && v.length > 3, f + ' no lleva ?v= (el celular podría quedarse con una copia vieja)');
});

test('la versión estable de la raíz no instala ningún módulo de la beta', () => {
  const root = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
  for (const fn of Object.values(MODS)) assert.ok(!root.includes(fn), 'game.js de la raíz menciona ' + fn);
});
