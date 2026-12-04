'use strict';
// Pruebas de las Definitivas (Zenith del mago) y del motor de efectos.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const B = p => path.join(__dirname, '../../beta', p);
require(B('efectos.js'));
require(B('definitivas.js'));
const FXA = globalThis.__TM_FX_API__, D = globalThis.__TM_DEFINITIVA_API__;
const GAME = fs.readFileSync(B('game.js'), 'utf8');
const ZEN = D.ULTS.zenith;

test('la primera Definitiva es el Zenith: la puede usar cualquier rol y el mago tiene afinidad', () => {
  assert.deepEqual(Object.keys(D.ULTS), ['zenith']);
  assert.equal(ZEN.id, 'zenith'); assert.equal(D.BY_ID.zenith, ZEN); assert.deepEqual([...D.ORDER], ['zenith']);
  for (const r of ['espadachin', 'tirador', 'mago', 'curandero', 'defensor', 'asesino', 'vinculador']) assert.equal(D.ultFor(r), ZEN, r);
  assert.equal(D.ultFor(null), null);
  assert.ok(D.hasAffinity(ZEN, 'mago')); assert.ok(!D.hasAffinity(ZEN, 'espadachin')); assert.ok(!D.hasAffinity(null, 'mago'));
  for (const k of ['r', 'range', 'dmg', 'stun', 'burnDps', 'burnDur']) assert.ok(ZEN[k] > 0, k);
  assert.ok(ZEN.r < ZEN.range, 'el círculo cabe dentro del alcance');
});

test('la carga se gana peleando y se detiene en 100', () => {
  let c = 0; for (let i = 0; i < 10; i++) c = D.gain(c, 'hit');
  assert.equal(Math.round(c * 100) / 100, 6);
  assert.equal(Math.round(D.gain(c, 'elite') * 100) / 100, 16);
  assert.equal(D.gain(99, 'kill'), 100);
  assert.ok(D.ready(100)); assert.ok(!D.ready(99.99));
  assert.equal(D.gain(50, 'otra-cosa'), 50, 'lo desconocido no suma');
  assert.equal(D.gain(50, 'hit', -3), 50, 'nunca resta');
  assert.equal(D.gain(NaN, 'cast'), 2.5);
  assert.equal(D.gain(0, 'kill', 1, true), 3.125, 'con afinidad se carga un 25 % más rápido');
  assert.equal(D.gain(99, 'kill', 1, true), 100);
});

test('ritmo: peleando sin parar se llena en alrededor de un minuto', () => {
  // 1,5 golpes por segundo, una habilidad cada 8 s (con 2 golpes de habilidad), una baja cada 5 s
  let c = 0, t = 0;
  while (!D.ready(c) && t < 600) { t++; c = D.gain(c, 'hit', 1.5); if (t % 8 === 0) { c = D.gain(c, 'cast'); c = D.gain(c, 'skillHit', 2); } if (t % 5 === 0) c = D.gain(c, 'kill'); }
  assert.ok(t >= 50 && t <= 90, 'segundos: ' + t);
  // Solo golpeando (sin habilidades ni bajas) tarda bastante más: la Definitiva premia pelear bien.
  let c2 = 0, t2 = 0; while (!D.ready(c2) && t2 < 600) { t2++; c2 = D.gain(c2, 'hit', 1.5); }
  assert.ok(t2 > 100, 'solo golpes: ' + t2);
  // Con afinidad (el mago con el Zenith) se llena antes, pero no al instante.
  let c3 = 0, t3 = 0;
  while (!D.ready(c3) && t3 < 600) { t3++; c3 = D.gain(c3, 'hit', 1.5, true); if (t3 % 8 === 0) { c3 = D.gain(c3, 'cast', 1, true); c3 = D.gain(c3, 'skillHit', 2, true); } if (t3 % 5 === 0) c3 = D.gain(c3, 'kill', 1, true); }
  assert.ok(t3 < t && t3 >= 40, 'con afinidad: ' + t3 + ' s (sin afinidad: ' + t + ' s)');
});

test('daño: escala con el poder y el nivel, y nunca pasa el tope que acepta el anfitrión', () => {
  assert.equal(D.dmgFor(ZEN, 1, 1), 120);
  assert.equal(D.dmgFor(ZEN, 2, 1), 240);
  assert.equal(D.dmgFor(ZEN, 3, 1), 260, 'tope del anfitrión en nivel 1');
  assert.equal(D.dmgFor(ZEN, 1, 11), Math.round(120 * 1.2));
  assert.equal(D.dmgFor(ZEN, 5, 30), Math.ceil(260 * (1 + 0.02 * 29)));
  assert.equal(D.dmgFor(ZEN, 0, 0), 120, 'valores raros vuelven a lo normal');
  assert.equal(D.dmgFor(ZEN, -2, 'x'), 120);
  assert.equal(D.dmgFor(ZEN, 1, 1, true), 144, 'afinidad: +20 %');
  assert.equal(D.dmgFor(ZEN, 2, 1, true), 260, 'la afinidad tampoco pasa el tope del anfitrión');
});

test('el centro del círculo recibe el daño completo y el borde el 72 %', () => {
  assert.equal(D.falloff(ZEN, 0), 1);
  assert.equal(D.falloff(ZEN, ZEN.r * ZEN.core), 1);
  assert.equal(D.falloff(ZEN, ZEN.r * ZEN.core + 0.01), 0.72);
  assert.equal(D.falloff(ZEN, ZEN.r), 0.72);
});

test('mensaje de red: ida y vuelta, y rechaza lo inválido', () => {
  const m = D.encode(ZEN, 10.04, 20.06, 13.5, 21.2, 77, 123456789);
  assert.deepEqual(m, ['xu', 0, 100, 201, 135, 212, 77, 123456789]);
  const o = D.decode(JSON.parse(JSON.stringify(m)));
  assert.equal(o.u, ZEN); assert.equal(o.tid, 77); assert.equal(o.seed, 123456789);
  assert.deepEqual([o.x0, o.y0, o.tx, o.ty], [10, 20.1, 13.5, 21.2]);
  assert.equal(D.decode(['xu', 0, 0, 0, 0, Math.round((ZEN.range + 2.5) * 10), 0, 1]), null, 'objetivo demasiado lejos');
  assert.equal(D.decode(['xu', 5, 0, 0, 10, 10, 0, 1]), null, 'Definitiva desconocida');
  assert.equal(D.decode(['xu', 0.5, 0, 0, 10, 10, 0, 1]), null);
  assert.equal(D.decode(['xu', 0, 'a', 0, 10, 10, 0, 1]), null);
  assert.equal(D.decode(['xu', 0, 0, 0, 10, 10, 0, -1]), null, 'semilla inválida');
  assert.equal(D.decode(['xu', 0, 0, 0, 10, 10, 0, 1.5]), null);
  assert.equal(D.decode(['xs', 0, 0, 0, 10, 10, 0, 1]), null);
  assert.equal(D.decode(['xu', 0, 0]), null);
  assert.equal(D.decode(null), null);
  assert.ok(D.encode(ZEN, 0, 0, 1, 1, 0, 2 ** 40)[7] < 2147483647, 'la semilla viaja como entero de 31 bits');
});

test('tiempos del Zenith en orden: eclipse, silencio, el sol se enciende, impacto y fin del cine', () => {
  const T = D.ZT;
  assert.ok(0 < T.sky && T.sky < T.lock && T.lock < T.ignite && T.ignite < T.impact && T.impact < T.cineOff && T.cineOff < T.end);
  assert.ok(T.impact >= 1.5 && T.impact <= 2.2, 'aviso suficiente para leerlo, sin que se haga largo');
  assert.ok(T.end <= 3.5, 'el cine no dura más de 3,5 s');
});

test('azar con semilla: el mismo dibujo en todos los celulares de la sala', () => {
  const a = FXA.rngOf(42), b = FXA.rngOf(42), c = FXA.rngOf(43);
  const sa = Array.from({ length: 20 }, a), sb = Array.from({ length: 20 }, b), sc = Array.from({ length: 20 }, c);
  assert.deepEqual(sa, sb); assert.notDeepEqual(sa, sc);
  for (const v of sa) assert.ok(v >= 0 && v < 1);
  assert.ok(Array.from({ length: 5 }, FXA.rngOf(0)).every(v => v >= 0 && v < 1), 'semilla 0 también sirve');
});

test('el motor del juego tiene los puntos donde se engancha el motor de efectos', () => {
  // Filtro final (tinte, destello y onda): si el motor cambia estas líneas, el motor de efectos se desactiva solo.
  for (const s of ['vec3 c = texture2D(tDiffuse, (p + 0.5) / uSize).rgb;', 'gl_FragColor = vec4(c, 1.0);', 'uniform float uDark;', 'bayer4'])
    assert.ok(GAME.includes(s), 'falta en game.js: ' + s);
  // Luz del mundo: ambiente, sol y 8 luces de color.
  for (const s of ['uAmbient', 'uSunColor', 'uLightPos[8]', 'uLightCol[8]', 'uLightCount']) assert.ok(GAME.includes(s), s);
});

test('sombreadores: cada uno declara lo que el motor de efectos le pasa', () => {
  const G = FXA._glsl, need = {
    RUNE_FS: ['uSize', 'uR', 'uT', 'uReveal', 'uAlpha', 'uSpin', 'uSeed', 'uPulse', 'uStyle', 'uC0', 'uC1', 'uC2'],
    SKY_FS: ['uSize', 'uR', 'uT', 'uMode', 'uAlpha', 'uSeed'], BEAM_FS: ['uSize', 'uT', 'uAlpha', 'uSeed', 'uC'],
    BLAST_FS: ['uSize', 'uR', 'uLife', 'uSeed', 'uT'], SHOCK_FS: ['uSize', 'uRad', 'uW', 'uAlpha', 'uC1', 'uC2'],
    CRATER_FS: ['uSize', 'uR', 'uHeat', 'uAlpha', 'uSeed', 'uT']
  };
  for (const [k, list] of Object.entries(need)) {
    const src = G[k]; assert.ok(src, k);
    for (const u of list) assert.ok(new RegExp('uniform [a-z0-9]+ [^;]*\\b' + u + '\\b').test(src), k + ' declara ' + u);
    assert.equal((src.match(/\{/g) || []).length, (src.match(/\}/g) || []).length, k + ': llaves balanceadas');
    assert.ok(src.includes('void main()'), k);
    assert.ok(!/#version|texture\(/.test(src), k + ': GLSL compatible con el motor');
  }
});

test('orden de carga en la beta: combate → crafteo → expedición → efectos → definitivas → motor', () => {
  const html = fs.readFileSync(B('index.html'), 'utf8'), at = f => html.indexOf('<script src="' + f + '?v=');
  const order = ['combate.js', 'crafteo.js', 'expedicion.js', 'efectos.js', 'definitivas.js', 'game.js'].map(at);
  assert.ok(order.every(i => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const root = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  assert.ok(!root.includes('efectos.js') && !root.includes('definitivas.js'), 'el juego oficial no cambia');
});

test('instalación: se encadenan al combate sin tocar el motor, una sola vez, y los interruptores los apagan', () => {
  const srcF = fs.readFileSync(B('efectos.js'), 'utf8'), srcD = fs.readFileSync(B('definitivas.js'), 'utf8');
  const run = (search, twice) => {
    const calls = []; const win = { location: { search }, console: { error() {} } };
    win.window = win; win.URLSearchParams = URLSearchParams;
    win.__TM_COMBAT_INSTALL__ = function (app) { calls.push(app); win.__TM_COMBAT__ = {}; return 'ok'; };
    vm.createContext(win);
    for (let i = 0; i < (twice ? 2 : 1); i++) { vm.runInContext(srcF, win); vm.runInContext(srcD, win); }
    const r = win.__TM_COMBAT_INSTALL__({ app: 1 });
    return { r, calls, fx: !!win.__TM_FX__, ult: !!win.__TM_DEFINITIVA__, api: !!win.__TM_FX_API__ && !!win.__TM_DEFINITIVA_API__ };
  };
  const a = run('?test=1', true);
  assert.equal(a.r, 'ok'); assert.equal(a.calls.length, 1, 'el combate se instala una sola vez'); assert.ok(a.api);
  assert.ok(!a.fx && !a.ult, 'sin THREE ni pantalla no se instala nada (y no rompe)');
  const b = run('?efectos=0&definitiva=0');
  assert.equal(b.calls.length, 1); assert.ok(!b.fx && !b.ult);
  assert.ok(!GAME.includes('efectos.js') && !GAME.includes('__TM_FX'), 'el motor no se toca');
});

test('el Meteoro del mago usa el motor de efectos solo si está; sin él, vuelve a sus efectos de antes', () => {
  const src = fs.readFileSync(B('combate.js'), 'utf8');
  assert.ok(/meteorFx\(x, y, z, sk, zd, \(\) =>/.test(src), 'el meteoro propio pasa por meteorFx');
  assert.ok(/case 'meteoro': this\.meteorFx\(tx, ty, Z, sk, sk\.zone \|\| 3, null\)/.test(src), 'el de un compañero también');
  assert.ok(/const F = root\.__TM_FX__, col = sk\.col;\s*if \(!F\) \{/.test(src), 'con ?efectos=0 usa los efectos anteriores');
  const C = require(B('combate.js'));
  const m = C.SKILLS ? C.SKILLS.find(s => s.id === 'meteoro') : null;
  if (m) { assert.equal(m.dmg, 46); assert.equal(m.cd, 14); assert.equal(m.r, 1.9); }
});
