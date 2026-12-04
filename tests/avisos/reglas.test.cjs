'use strict';
// Pruebas de los avisos limpios, del aviso de esencia y del aviso de versión.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const B = p => path.join(__dirname, '../../beta', p);
const A = require(B('avisos.js'));
const C = require(B('combate.js'));
const HTML = fs.readFileSync(B('index.html'), 'utf8');

test('texto roto: «null», «undefined» o «NaN» sueltos no se muestran; palabras normales sí', () => {
  for (const t of ['Esencia de limo · 124/null para Salto pegajoso undefined', 'Daño NaN', 'null', 'x undefined', '[object Object]', null, undefined])
    assert.ok(A.broken(t), String(t));
  for (const t of ['Ya llevas 9 hongos: no te caben más.', 'Anulado', 'Nulidad', '+1 rocío (en tu bolsa)', '¡DEFINITIVA LISTA!', 'Esencia de limo: junta 3 para aprender Salto pegajoso'])
    assert.ok(!A.broken(t), t);
});

test('los avisos duran entre 1,2 y 3 segundos', () => {
  assert.equal(A.clampMs(2400), 2400); assert.equal(A.clampMs(9000), 3000); assert.equal(A.clampMs(100), 1200);
  assert.equal(A.clampMs(undefined), 3000); assert.equal(A.clampMs('x'), 3000); assert.equal(A.MAX_VISIBLE, 2, 'regla 7 del mapa del HUD');
});

test('aviso de esencia: solo la primera y cuando falta 1; con la habilidad al máximo, ninguno', () => {
  const sk = C.BY_SPECIES.limo, N = C.NEED;
  const note = (before, after, o = {}) => {
    const l1 = C.levelOf(after);
    return C.essenceNote(Object.assign({ skill: sk, before, after, next: l1 < C.MAX_LV ? N[l1 + 1] : null, learned: false, levelUp: 0 }, o), 'limo');
  };
  assert.equal(note(0, 1), 'Esencia de limo: junta 3 para aprender ' + sk.name);
  assert.equal(note(1, 2), 'Falta 1 esencia de limo para aprender ' + sk.name);
  assert.equal(note(3, 4), null, 'en medio no se avisa: el orbe que vuela ya lo muestra');
  assert.equal(note(6, 7), 'Falta 1 esencia de limo para ' + sk.name + ' II');
  assert.equal(note(N[5] + 78, N[5] + 79), null, 'al máximo no hay aviso (antes: «124/null … undefined»)');
  assert.equal(note(2, 3, { learned: true }), null, 'aprender lo anuncia el cartel grande');
  assert.equal(note(7, 8, { levelUp: 2 }), null, 'subir de nivel lo anuncia el cartel grande');
  // Ningún aviso posible queda roto, en ninguna especie ni cantidad.
  for (const [sp, s2] of Object.entries(C.BY_SPECIES)) for (let a = 0; a < N[5] + 5; a++) {
    const l1 = C.levelOf(a + 1), t = C.essenceNote({ skill: s2, before: a, after: a + 1, next: l1 < C.MAX_LV ? N[l1 + 1] : null, learned: C.levelOf(a) === 0 && l1 > 0, levelUp: l1 > C.levelOf(a) ? l1 : 0 }, sp);
    if (t !== null) assert.ok(!A.broken(t), t);
  }
});

test('la esencia real (addEssence) al máximo ya no produce un aviso', () => {
  let s = C.normalize({}); for (let i = 0; i < C.NEED[5] + 3; i++) s = C.addEssence(s, 'limo', 1).save;
  const r = C.addEssence(s, 'limo', 1);
  assert.equal(r.next, null); assert.equal(C.essenceNote(r, 'limo'), null);
});

test('versión de la página: cambia si cambia cualquier ?v= y no depende del resto del texto', () => {
  const t = A.buildTag(HTML);
  assert.match(t, /^[0-9a-z]+-\d+$/);
  assert.equal(A.buildTag(HTML + '<p>texto</p>'), t);
  assert.notEqual(A.buildTag(HTML.replace('game.js?v=', 'game.js?v=otra-')), t);
  assert.notEqual(A.buildTag(HTML.replace(/<script src="avisos\.js[^>]*><\/script>\n?/, '')), t, 'quitar un script también cuenta');
  assert.equal(A.buildTag('<html></html>'), '');
});

test('compañero: sin anuncio = versión anterior; anuncio distinto = otra versión; igual = nada', () => {
  assert.match(A.peerNote('Eithan', 'a', undefined), /^Eithan tiene una versión anterior/);
  assert.match(A.peerNote('Eithan', 'a', 'b'), /^Eithan tiene otra versión/);
  assert.equal(A.peerNote('Eithan', 'a', 'a'), null);
  assert.match(A.peerNote(null, 'a', undefined), /^Tu compañero/);
  assert.equal(A.peerNote('Un nombre larguísimo de más', 'a', undefined).split(' tiene')[0].length, 16);
  assert.ok(A.GRACE >= 10 && A.GRACE <= 30);
});

test('orden de carga: avisos después de definitivas y antes del motor; versiones renovadas', () => {
  const at = f => HTML.indexOf('<script src="' + f + '?v=');
  assert.ok(at('definitivas.js') > 0 && at('definitivas.js') < at('avisos.js') && at('avisos.js') < at('game.js'));
  for (const f of ['avisos.js', 'combate.js', 'expedicion.js', 'vegetacion.js']) assert.ok(HTML.includes(f + '?v=avisos-20261204-v1'), f);
  const root = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  assert.ok(!root.includes('avisos.js'), 'el juego oficial no cambia');
});

test('instalación: se encadena después del combate, una vez, y ?avisos=0 lo apaga', () => {
  const src = fs.readFileSync(B('avisos.js'), 'utf8');
  const run = search => {
    const calls = [], win = { location: { search }, console: { error() {}, warn() {} }, URLSearchParams };
    win.window = win; win.__TM_COMBAT_INSTALL__ = app => { calls.push(app); return 'ok'; };
    vm.createContext(win); vm.runInContext(src, win); vm.runInContext(src, win);
    return { r: win.__TM_COMBAT_INSTALL__({}), calls, api: !!win.__TM_AVISOS_API__ };
  };
  const a = run('?test=1'); assert.equal(a.r, 'ok'); assert.equal(a.calls.length, 1); assert.ok(a.api);
  const b = run('?avisos=0'); assert.equal(b.calls.length, 1);
});

test('las recolecciones explican «(en tu bolsa)» solo las 3 primeras veces', () => {
  for (const f of ['expedicion.js', 'vegetacion.js']) {
    const s = fs.readFileSync(B(f), 'utf8');
    assert.ok(/this\._bagHint <= 3 \? ' \(en tu bolsa\)' : ''/.test(s), f);
  }
});
