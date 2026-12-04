"""Avisos limpios y versión al día en el juego real (Chromium del tamaño de un celular).

    pip install playwright && python -m playwright install chromium
    cd tests/avisos && python test_navegador.py 8795

Solitario: avisos repetidos, máximo 2, textos rotos, esencia al máximo, metas terminadas,
recolecciones y «hay una versión nueva». Cooperativo (?net=fake): misma versión (sin aviso),
compañero con otra versión y compañero con una versión anterior (sin anuncio).
"""
import json, os, re, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'beta-sync'))
import harness, srv
from harness import FakeSupabase, Phone, UID, ARGS, fingerprint_in, sync_playwright

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8795
SHOTS = os.environ.get('CAPTURAS') or tempfile.mkdtemp(prefix='avisos-'); os.makedirs(SHOTS, exist_ok=True)
print('Capturas en', SHOTS)
results = []
def check(name, ok, info=''):
    results.append((name, bool(ok))); print(('PASA ' if ok else 'FALLA') + ' | ' + name + (' | ' + str(info)[:260] if info else ''), flush=True)
def errors(ph): return [e for e in ph.errs if 'supabase.co' not in e and 'ERR_TUNNEL' not in e and '[invariant]' not in e]
def page(query): harness.BASE = 'http://localhost:%d/beta/%s' % (PORT, query)
TOASTS = "()=>[...document.getElementById('toasts').children].map(n=>n.textContent)"
PILL = "()=>{const v=document.getElementById('tm-version');return v&&!v.hidden?v.querySelector('span').textContent+(v.querySelector('.go').hidden?'':' [Actualizar]'):null}"
def guest(H, query):
    G = Phone.__new__(Phone); G.name = 'G'; G.sb = H.sb; G.errs = []; G.ctx = H.ctx; G.pg = H.ctx.new_page()
    G.pg.on('pageerror', lambda e: G.errs.append('pageerror: ' + str(e))); G.pg.on('console', lambda m: G.errs.append('console: ' + m.text) if m.type == 'error' else None); G.pg.on('dialog', lambda d: d.accept())
    page(query); G.open(); G.pg.get_by_text('Jugar sin cuenta (local)').click(); G.pg.wait_for_function("!document.getElementById('hud').hidden", timeout=40000); G.pg.wait_for_timeout(1000)
    return G

srv.start(PORT, ROOT)
sb = FakeSupabase(); session = sb.add_user(UID, 'yonnah@prueba.cl')
raw = open(os.path.join(ROOT, 'tests', 'beta-sync', 'seed_raw.json')).read(); pid = json.loads(raw)['data']['profile']['id']

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    page('?test=1')
    A = Phone(b, sb, 'A', session)
    A.pg.goto('http://localhost:%d/beta/README.md' % PORT); fp = fingerprint_in(A.pg, raw)
    sb.tables['tm_character_saves'].append({'user_id': UID, 'profile_id': pid, 'revision': 1, 'payload': {'raw': raw}, 'fingerprint': fp, 'save_version': 19, 'verified': False, 'updated_at': '2026-11-12T10:00:00.000Z'})
    A.open(); A.play_first(); A.pg.wait_for_timeout(1500)
    ev = A.pg.evaluate
    inst = ev("({ok:!!window.__TM_AVISOS__,tag:window.__TM_AVISOS__&&window.__TM_AVISOS__.tag})")
    check('1. Se instala y calcula la versión de la página', inst['ok'] and re.match(r'^[0-9a-z]+-\d+$', inst['tag'] or ''), inst)
    ev("()=>{document.getElementById('toasts').innerHTML='';}")
    ev("()=>{const u=window.__TM.app.ui;for(let i=0;i<3;i++)u.toast('No hay enemigos cerca para Mordisco de enjambre','gold',2400);}")
    t = ev(TOASTS)
    check('2. Un aviso repetido no se apila: queda uno con «×3»', len(t) == 1 and t[0].endswith('×3') and t[0].startswith('No hay enemigos cerca'), t)
    ev("()=>{const u=window.__TM.app.ui;['Aviso uno','Aviso dos','Aviso tres','Aviso cuatro'].forEach(x=>u.toast(x,'gold',2400));}")
    t = ev(TOASTS)
    check('3. Hay 2 avisos a la vez como máximo (quedan los más nuevos)', t == ['Aviso tres', 'Aviso cuatro'], t)
    ev("()=>{document.getElementById('toasts').innerHTML='';window.__TM.app.ui.toast('Esencia de limo · 124/null para Salto pegajoso undefined','gold',2600);}")
    t = ev(TOASTS); br = ev("window.__TM_AVISOS__.stats.broken")
    check('4. Un aviso con «null» o «undefined» no se muestra (queda anotado en la consola)', t == [] and br == 1, (t, br))
    A.pg.wait_for_timeout(3300)
    check('5. Los avisos se van solos en 3 s como máximo', ev(TOASTS) == [], ev(TOASTS))
    # Esencia: al máximo no avisa; la primera de una especie sí; en medio no.
    res = ev("""async()=>{const C=window.__TM_COMBAT__,sv=C.save();sv.ess.limo=140;sv.lv[C.constructor&&'x'||'x']=0;C.store(sv);
      const sk=window.__TM_COMBAT_API__.BY_SPECIES.limo;const s2=C.save();s2.lv[sk.id]=5;C.store(s2);
      document.getElementById('toasts').innerHTML='';C.addEss('limo',1);const a=[...document.getElementById('toasts').children].map(n=>n.textContent);
      const s3=C.save();s3.ess.lanudo=0;delete s3.lv[window.__TM_COMBAT_API__.BY_SPECIES.lanudo.id];C.store(s3);
      document.getElementById('toasts').innerHTML='';C.addEss('lanudo',1);const b=[...document.getElementById('toasts').children].map(n=>n.textContent);
      document.getElementById('toasts').innerHTML='';C.addEss('lanudo',1);const c=[...document.getElementById('toasts').children].map(n=>n.textContent);
      const s4=C.save();s4.ess.gotita=3;s4.lv[window.__TM_COMBAT_API__.BY_SPECIES.gotita.id]=1;C.store(s4);
      document.getElementById('toasts').innerHTML='';C.addEss('gotita',1);const d=[...document.getElementById('toasts').children].map(n=>n.textContent);
      return {a,b,c,d,broken:window.__TM_AVISOS__.stats.broken}}""")
    check('6. Esencia con la habilidad al máximo: ningún aviso (antes salía «/null … undefined»)', res['a'] == [] and res['broken'] == 1, res)
    check('7. Primera esencia de una especie: «junta 3 para aprender…»; la que falta 1: «Falta 1…»; en medio: nada', len(res['b']) == 1 and 'junta 3 para aprender' in res['b'][0] and len(res['c']) == 1 and res['c'][0].startswith('Falta 1 esencia de lanudo') and res['d'] == [], res)
    # Metas terminadas
    g = ev("""async()=>{const s=document.getElementById('goal-summary'),b=document.getElementById('btn-goals'),old=s.textContent;
      s.textContent='Metas iniciales completadas';await new Promise(r=>setTimeout(r,60));const hid=getComputedStyle(b).display==='none';
      s.textContent=old;await new Promise(r=>setTimeout(r,60));const back=getComputedStyle(b).display!=='none';return {hid,back,old}}""")
    check('8. Con las metas terminadas el recuadro «Tu siguiente meta» se oculta, y vuelve si hay una meta nueva', g['hid'] and g['back'], g)
    # Recolecciones: «(en tu bolsa)» solo las 3 primeras veces
    ev("()=>{const X=window.__TM_EXP__;X.credit('rocio',1,true);X.checkNew();}"); A.pg.wait_for_timeout(400)   # las recetas nuevas se avisan antes
    seen = []
    for i in range(4):
        ev("()=>{document.getElementById('toasts').innerHTML='';window.__TM_EXP__.credit('rocio',1);}"); A.pg.wait_for_timeout(900); seen.append(ev(TOASTS))
    r9 = [[x for x in s if 'rocío' in x] for s in seen]
    check('9. Las recolecciones dicen «(en tu bolsa)» las 3 primeras veces; después, solo «+1 rocío»', all(len(r) == 1 and r[0] == '+1 rocío (en tu bolsa)' for r in r9[:3]) and r9[3] == ['+1 rocío'], seen)
    A.pg.screenshot(path=os.path.join(SHOTS, '01_solo.png'))
    # Versión nueva publicada mientras juegas
    def newer(route):
        r = route.fetch(); body = r.text().replace('game.js?v=', 'game.js?v=nueva-')
        route.fulfill(response=r, body=body)
    A.pg.route(re.compile(r'.*/beta/\?.*tmv=.*'), newer)
    ev("()=>window.__TM_AVISOS__.poll()"); A.pg.wait_for_timeout(700)
    pill = ev(PILL)
    check('10. Si se publica otra versión aparece «Hay una versión nueva del juego» con el botón Actualizar', pill == 'Hay una versión nueva del juego [Actualizar]', pill)
    A.pg.screenshot(path=os.path.join(SHOTS, '02_version_nueva.png'))
    A.pg.unroute(re.compile(r'.*/beta/\?.*tmv=.*'))
    with A.pg.expect_navigation(timeout=15000):
        A.pg.click('#tm-version .go')
    A.pg.wait_for_timeout(1200)
    check('11. «Actualizar» guarda y recarga la página', A.pg.url.startswith('http://localhost:%d/beta/' % PORT), A.pg.url)
    check('12. Sin errores de JavaScript en solitario', not errors(A), errors(A)[-4:])
    A.ctx.close()

    # ── Cooperativo ──
    page('?test=1&net=fake&chan=tm-avisos-prueba')
    H = Phone(b, sb, 'H', session); H.open(); H.play_first(); H.pg.wait_for_timeout(1000)
    h = H.pg.evaluate
    h("()=>{window.__TM.app.leaveGame();return window.__TM.app.createGame()}"); H.pg.wait_for_timeout(3500)
    code = h("window.__TM.app.code"); h("()=>{window.__TM_AVISOS__.grace=4;}")
    G = guest(H, '?test=1&net=fake&chan=tm-avisos-prueba'); g = G.pg.evaluate
    g("()=>window.__TM.app.leaveGame()"); G.pg.wait_for_timeout(600); g("(c)=>window.__TM.app.joinGame(c)", code); G.pg.wait_for_timeout(9000)
    n = (h("window.__TM.app.session.roster.length"), g("window.__TM.app.session&&window.__TM.app.session.roster.length"))
    st = (h("JSON.stringify(window.__TM_AVISOS__.stats)"), g("JSON.stringify(window.__TM_AVISOS__.stats)"))
    check('13. Cooperativo con la misma versión: se anuncian y no aparece ningún aviso', n == (2, 2) and json.loads(st[0])['got'] >= 1 and json.loads(st[1])['got'] >= 1 and h(PILL) is None and g(PILL) is None, (n, st))
    # El invitado con otra versión
    g("()=>{const A=window.__TM_AVISOS__;A.tag='otra-version';A._sig='';}"); H.pg.wait_for_timeout(2500)
    hp = h(PILL)
    check('14. Si el compañero tiene otra versión, el anfitrión ve «… tiene otra versión del juego» con su nombre', hp and 'tiene otra versión del juego' in hp and hp.split(' tiene')[0] in [r['name'] for r in h("window.__TM.app.session.roster")], hp)
    H.pg.screenshot(path=os.path.join(SHOTS, '03_coop_otra_version.png'))
    h("()=>{document.getElementById('tm-version').hidden=true;}")
    G.pg.close(); H.pg.wait_for_timeout(2500)
    # Un compañero con una versión anterior (no anuncia nada): se simula con ?avisos=0
    O = guest(H, '?test=1&net=fake&chan=tm-avisos-prueba&avisos=0'); o = O.pg.evaluate
    o("()=>window.__TM.app.leaveGame()"); O.pg.wait_for_timeout(600); o("(c)=>window.__TM.app.joinGame(c)", code); O.pg.wait_for_timeout(9000)
    H.pg.wait_for_timeout(5000)
    op = h(PILL)
    check('15. Si el compañero tiene una versión anterior (no se anuncia), el anfitrión ve «… tiene una versión anterior del juego»', op and 'tiene una versión anterior del juego' in op, op)
    H.pg.screenshot(path=os.path.join(SHOTS, '04_coop_version_anterior.png'))
    check('16. Sin errores de JavaScript en el cooperativo', not errors(H) and not errors(G) and not errors(O), errors(H)[-3:] + errors(G)[-3:] + errors(O)[-3:])
    b.close()

passed = sum(1 for _, ok in results if ok)
print('RESULTADO: %d de %d' % (passed, len(results)))
sys.exit(0 if passed == len(results) else 1)
