"""Loop de expedición en el juego real (Chromium del tamaño de un celular).

    pip install playwright && python -m playwright install chromium
    cd tests/expedicion && python test_navegador.py 8780

Solitario: refugio, mesa, refuerzos, huerto, botín real, venda, guardado en la nube
y ?exp=0. Cooperativo (anfitrión + invitado con ?net=fake): mismo refugio, botín
personal, curas por el anfitrión y defensa del invitado.
"""
import json, os, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'beta-sync'))
import harness, srv
from harness import FakeSupabase, Phone, UID, ARGS, fingerprint_in, sync_playwright

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8780
SHOTS = os.environ.get('CAPTURAS') or tempfile.mkdtemp(prefix='expedicion-'); os.makedirs(SHOTS, exist_ok=True)
print('Capturas en', SHOTS)
def shot(ph, name): ph.pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
results = []
def check(name, ok, info=''):
    results.append((name, bool(ok))); print(('PASA ' if ok else 'FALLA') + ' | ' + name + (' | ' + str(info)[:240] if info else ''), flush=True)
def errors(ph): return [e for e in ph.errs if 'supabase.co' not in e and 'ERR_TUNNEL' not in e and '[invariant]' not in e]
def page(query):
    harness.BASE = 'http://localhost:%d/beta/%s' % (PORT, query)

srv.start(PORT, ROOT)
sb = FakeSupabase(); session = sb.add_user(UID, 'yonnah@prueba.cl')
raw = open(os.path.join(ROOT, 'tests', 'beta-sync', 'seed_raw.json')).read(); pid = json.loads(raw)['data']['profile']['id']
row = lambda: sb.row(UID, pid)

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    # ── Solitario ──
    page('?test=1')
    A = Phone(b, sb, 'A', session)
    A.pg.goto('http://localhost:%d/beta/README.md' % PORT); fp = fingerprint_in(A.pg, raw)
    sb.tables['tm_character_saves'].append({'user_id': UID, 'profile_id': pid, 'revision': 1, 'payload': {'raw': raw}, 'fingerprint': fp, 'save_version': 19, 'verified': False, 'updated_at': '2026-11-12T10:00:00.000Z'})
    A.open(); A.play_first(); A.pg.wait_for_timeout(1500)
    ev = A.pg.evaluate
    info = ev("""()=>{const X=window.__TM_EXP__,a=window.__TM.app,T=a.terrain,sp=T.spawns[0];return {site:X.site,d:Math.hypot(X.site.x-sp.x,X.site.y-sp.y),fp:T.fingerprint(),of:!!X.of}}""")
    check('1. El refugio aparece junto al campamento del valle', info['site'] and 8 <= info['d'] <= 17, info)
    check('2. El loop comparte el botón ✚ de las vendas (crafteo.js)', info['of'] and ev("window.__TM_OFICIO__.__tmExp===true"))
    ev("""()=>{const X=window.__TM_EXP__,s=window.__TM.app.session;s.avatar.x=X.site.x-1;s.avatar.y=X.site.y+5;}""")
    A.pg.wait_for_timeout(900)
    check('3. Al llegar por primera vez se presenta el refugio', ev("window.__TM_EXP__.sv().intro===1&&!document.getElementById('tm-banner').hidden"))
    A.pg.wait_for_timeout(4500); shot(A, '01_refugio')
    ev("""()=>{const X=window.__TM_EXP__,s=window.__TM.app.session;s.avatar.x=X.site.x-2.7;s.avatar.y=X.site.y+2.7;
         Object.assign(window.__TM.app.data.progress.materials,{fibra:20,quitina:12,cera:4,rocio:3,semilla:2,cana:5,savia:1,'sem-clavelina':2,'sem-pasto-alba':1});}""")
    A.pg.wait_for_timeout(700)
    check('4. Junto a la mesa aparece USAR', ev("window.__TM_EXP__.nearStation()==='bench'&&!document.getElementById('btn-use').hidden"))
    A.pg.click('#btn-use'); A.pg.wait_for_timeout(400)
    check('5. USAR abre la mesa de trabajo y bloquea el movimiento', ev("window.__TM_EXP__.isOpen()&&window.__TM_EXP__.panelKind==='bench'&&!window.__TM.app.input.enabled"))
    shot(A, '02_mesa')
    A.pg.click('#tm-exp-panel [data-craft=furia][data-n="max"]'); A.pg.wait_for_timeout(300)
    st = ev("({inv:window.__TM_EXP__.sv().inv,sel:window.__TM_EXP__.sv().sel,b:(m=>[m.cera,m.rocio,m.semilla])(window.__TM.app.data.progress.materials)})")
    check('6. Preparar 2 tónicos de furia gasta 4 ceras, 2 rocíos y 2 semillas, sin cambiar el botón', st['inv'].get('furia') == 2 and st['b'] == [0, 1, 0] and st['sel'] is None, st)
    A.pg.click('#tm-exp-panel [data-tab=refuerzos]'); A.pg.wait_for_timeout(200)
    A.pg.click('#tm-exp-panel [data-up=main]'); A.pg.wait_for_timeout(300)
    shot(A, '03_refuerzos')
    m = ev("({ref:window.__TM_EXP__.sv().ref,dmg:window.__TM_COMBAT__.mods().dmg,q:window.__TM.app.data.progress.materials.quitina,f:window.__TM.app.data.progress.materials.fibra})")
    check('7. Reforzar el arma a I suma 5 % de daño y gasta 4 quitinas y 3 fibras', m['ref'].get('main') == 1 and abs(m['dmg'] - 0.05) < 1e-6 and m['q'] == 8 and m['f'] == 17, m)
    A.pg.click('#tm-exp-panel .tex-close'); A.pg.wait_for_timeout(900)
    vis = ev("({of:!document.getElementById('tm-oficio').hidden,q:document.getElementById('tm-exp-quick').hidden,n:document.querySelector('#tm-oficio b.n').textContent})")
    check('8. Hay un solo botón ✚ (el de las vendas) y el propio del loop no aparece', vis['of'] and vis['q'] and vis['n'] == '5', vis)
    bb = A.pg.locator('#tm-oficio .tm-of').bounding_box()
    A.pg.mouse.move(bb['x'] + 24, bb['y'] + 24); A.pg.mouse.down(); A.pg.wait_for_timeout(700); A.pg.mouse.up(); A.pg.wait_for_timeout(300)
    pick = ev("({open:!document.getElementById('tm-exp-pick').hidden,ids:[...document.querySelectorAll('#tm-exp-pick [data-pick]')].map(b=>b.dataset.pick),fib:window.__TM.app.data.progress.materials.fibra})")
    check('9. Mantener ✚ abre el selector (venda y furia) sin gastar fibra', pick['open'] and pick['ids'] == ['venda', 'furia'] and pick['fib'] == 17, pick)
    shot(A, '04_selector')
    A.pg.click('#tm-exp-pick [data-pick=furia]'); A.pg.wait_for_timeout(400)
    sel = ev("({sel:window.__TM_EXP__.sv().sel,mine:document.querySelector('#tm-oficio .tm-of').classList.contains('tex-mine'),n:document.querySelector('#tm-oficio b.n').textContent,img:!!document.querySelector('#tm-oficio img.tex-ofic')})")
    check('10. Al elegir furia, el botón muestra el tónico y cuántos quedan', sel['sel'] == 'furia' and sel['mine'] and sel['n'] == '2' and sel['img'], sel)
    A.pg.mouse.click(bb['x'] + 24, bb['y'] + 24); A.pg.wait_for_timeout(1000)
    fu = ev("({buff:window.__TM_EXP__.buffs.map(b=>b.id),inv:window.__TM_EXP__.sv().inv.furia,dmg:window.__TM_COMBAT__.mods().dmg,chip:!document.getElementById('tm-exp-buffs').hidden,fib:window.__TM.app.data.progress.materials.fibra})")
    check('11. Tocar ✚ toma la furia: +15 % de daño, icono con su tiempo y la fibra intacta', fu['buff'] == ['furia'] and fu['inv'] == 1 and abs(fu['dmg'] - 0.2) < 1e-6 and fu['chip'] and fu['fib'] == 17, fu)
    shot(A, '05_tonico')
    # Huerto
    ev("""()=>{const X=window.__TM_EXP__,s=window.__TM.app.session;s.avatar.x=X.site.x+1.1;s.avatar.y=X.site.y+3.7;}"""); A.pg.wait_for_timeout(600)
    ev("window.__TM.app.interact()"); A.pg.wait_for_timeout(300)
    check('12. Junto al huerto, USAR abre el huerto', ev("window.__TM_EXP__.panelKind==='plot'"))
    A.pg.click('#tm-exp-panel [data-cell="0"]'); A.pg.wait_for_timeout(200)
    shot(A, '06_semillas')
    A.pg.click('#tm-exp-panel [data-seed="clavelina"]:not([data-all])'); A.pg.wait_for_timeout(200)
    A.pg.click('#tm-exp-panel [data-cell="1"]'); A.pg.wait_for_timeout(200)
    A.pg.click('#tm-exp-panel [data-seed="pasto-alba"]:not([data-all])'); A.pg.wait_for_timeout(200)
    ev("()=>{window.__TM_EXP__.sv().clock+=430}"); A.pg.wait_for_timeout(1300)
    shot(A, '07_huerto')
    A.pg.click('#tm-exp-panel [data-harvest-all]'); A.pg.wait_for_timeout(300)
    h = ev("({herb:window.__TM_EXP__.sv().herb,pet:window.__TM.app.data.progress.materials.petalo,fib:window.__TM.app.data.progress.materials.fibra,plot:window.__TM_EXP__.sv().plot.slice(0,2)})")
    check('13. Al madurar se cosecha: pétalos, fibra y dos especies al herbario', h['pet'] == 3 and h['fib'] == 21 and sorted(h['herb']) == ['clavelina', 'pasto-alba'] and h['plot'] == [None, None], h)
    A.pg.click('#tm-exp-panel .tex-close'); A.pg.wait_for_timeout(300)
    ev("""()=>{const X=window.__TM_EXP__,sv=X.sv();sv.plot[2]={sp:'zarzal',t:sv.clock-700};sv.plot[3]={sp:'clavelina',t:sv.clock-200};sv.plot[4]={sp:'pasto-alba',t:sv.clock-10};}""")
    A.pg.wait_for_timeout(1200); shot(A, '08_cultivos')
    # Botín real: vencer a una criatura con un golpe del jugador
    tgt = ev("""()=>{const s=window.__TM.app.session,D=window.__TM_EXP_API__.DROP_OF,av=s.avatar;let best=null;
      for(const e of s.world.entities){if(e.dead||e.ally||!D[e.species]||e.species==='buho')continue;const d=Math.hypot(e.x-av.x,e.y-av.y);if(!best||d<best.d)best={id:e.id,sp:e.species,d};}
      window.__TM_EXP__.rng=()=>0;return best}""")
    for i in range(60):
        ev("""(id)=>{const s=window.__TM.app.session,e=s.world.entities.find(q=>q.id===id);if(e&&!e.dead){e.hp=Math.min(e.hp,1);s.avatar.x=e.x-0.9;s.avatar.y=e.y;}}""", tgt['id'])
        A.pg.keyboard.down('Space'); A.pg.wait_for_timeout(110); A.pg.keyboard.up('Space'); A.pg.wait_for_timeout(110)
        if ev("(id)=>{const e=window.__TM.app.session.world.entities.find(q=>q.id===id);return !e||e.dead}", tgt['id']): break
    A.pg.wait_for_timeout(500); shot(A, '09_botin')
    A.pg.wait_for_timeout(2600)
    mat = ev("(sp)=>window.__TM_EXP_API__.DROP_OF[sp]", tgt['sp'])
    got = ev("(m)=>window.__TM.app.data.progress.materials[m]|0", mat)
    check('14. Vencer a una criatura suelta su material y vuela a la bolsa', got >= 1, (tgt, mat, got))
    # Ungüento: se prepara en la mesa, se elige con X y se usa con V
    ev("""()=>{const X=window.__TM_EXP__,s=window.__TM.app.session;s.avatar.x=X.site.x-2.7;s.avatar.y=X.site.y+2.7;}"""); A.pg.wait_for_timeout(600)
    f_pre = ev("window.__TM.app.data.progress.materials.fibra")   # al pelear también se corta pasto
    ev("window.__TM.app.interact()"); A.pg.wait_for_timeout(300)
    A.pg.click('#tm-exp-panel [data-tab=preparar]'); A.pg.wait_for_timeout(200)
    A.pg.click('#tm-exp-panel [data-craft=unguento][data-n="1"]'); A.pg.wait_for_timeout(300)
    A.pg.click('#tm-exp-panel .tex-close'); A.pg.wait_for_timeout(400)
    for _ in range(3):
        if ev("window.__TM_EXP__.sv().sel") == 'unguento': break
        A.pg.keyboard.press('KeyX'); A.pg.wait_for_timeout(250)
    ev("()=>{const v=window.__TM.app.session.selfVital();v.hp=Math.round(v.maxHp*0.3);}"); hp0 = ev("window.__TM.app.session.selfVital().hp")
    A.pg.keyboard.press('KeyV'); A.pg.wait_for_timeout(3600)
    hp1 = ev("window.__TM.app.session.selfVital().hp"); u = ev("({inv:window.__TM_EXP__.sv().inv,sel:window.__TM_EXP__.sv().sel,pet:window.__TM.app.data.progress.materials.petalo,fib:window.__TM.app.data.progress.materials.fibra})")
    check('15. X elige el ungüento y V lo usa: cura el 55 %; al acabarse, ✚ vuelve a la venda', hp1 >= hp0 + 50 and 'unguento' not in u['inv'] and u['sel'] is None and u['pet'] == 1 and u['fib'] == f_pre - 2, (hp0, hp1, u, f_pre))
    f1 = ev("window.__TM.app.data.progress.materials.fibra")
    ev("()=>{const v=window.__TM.app.session.selfVital();v.hp=Math.round(v.maxHp*0.3);}"); hp0 = ev("window.__TM.app.session.selfVital().hp")
    A.pg.keyboard.press('KeyV'); A.pg.wait_for_timeout(4600)
    hp1 = ev("window.__TM.app.session.selfVital().hp"); fib = ev("window.__TM.app.data.progress.materials.fibra")
    check('16. Con la venda elegida, V hace una venda de fibra como antes (−3 fibras, +30 %)', fib == f1 - 3 and hp1 >= hp0 + 25, (hp0, hp1, fib, f1))
    # Guardado en la nube y otro celular
    r0 = row()['revision']; A.pg.click('#btn-pause')
    t = time.time()
    while time.time() - t < 15 and row()['revision'] <= r0: A.pg.wait_for_timeout(300)
    cloud = json.loads(row()['payload']['raw'])['data']['progress']
    check('17. La nube recibe el refugio y los materiales', cloud.get('expedicion', {}).get('ref', {}).get('main') == 1 and cloud['materials'].get('petalo') == 1 and cloud['expedicion']['inv'].get('furia') == 1, cloud.get('expedicion'))
    B = Phone(b, sb, 'B', session); B.open(); B.play_first(); B.pg.wait_for_timeout(1500)
    sb2 = B.pg.evaluate("({sv:window.__TM_EXP__.sv(),pet:window.__TM.app.data.progress.materials.petalo,fib:window.__TM.app.data.progress.materials.fibra})")
    check('18. Otro celular abre el personaje con su refugio intacto', sb2['sv']['ref'].get('main') == 1 and sb2['sv']['inv'].get('furia') == 1 and sorted(sb2['sv']['herb']) == ['clavelina', 'pasto-alba'] and sb2['pet'] == 1 and sb2['fib'] == cloud['materials'].get('fibra'), sb2)
    check('19. Sin errores en el solitario', not errors(A) and not errors(B), errors(A)[-3:] + errors(B)[-3:])
    B.ctx.close(); A.ctx.close()
    # ── ?exp=0 ──
    page('?test=1&exp=0')
    C = Phone(b, sb, 'C', session); C.open(); C.play_first(); C.pg.wait_for_timeout(1500)
    off = C.pg.evaluate("({x:!!window.__TM_EXP__,fp:window.__TM.app.terrain.fingerprint(),ui:!!document.getElementById('tm-exp-quick'),of:!!window.__TM_OFICIO__&&!window.__TM_OFICIO__.__tmExp})")
    check('20. Con ?exp=0 no se instala nada, las vendas siguen y la huella del mundo es la misma', not off['x'] and not off['ui'] and off['of'] and off['fp'] == info['fp'], (off, info['fp']))
    C.ctx.close()
    # ── ?oficio=0: el loop trae su propio botón ──
    page('?test=1&oficio=0')
    D = Phone(b, sb, 'D', session); D.open(); D.play_first(); D.pg.wait_for_timeout(1500)
    dv = D.pg.evaluate("()=>{const X=window.__TM_EXP__;X._lqT=0;X.layoutQuick();return {of:!!X.of,q:!document.getElementById('tm-exp-quick').hidden,n:document.querySelector('#tm-exp-quick b.n').textContent}}")
    D.pg.keyboard.press('KeyV'); D.pg.wait_for_timeout(500)
    dv2 = D.pg.evaluate("({inv:window.__TM_EXP__.sv().inv.furia|0,buff:window.__TM_EXP__.buffs.map(b=>b.id)})")
    check('21. Sin las vendas (?oficio=0) el loop usa su propio botón y V', not dv['of'] and dv['q'] and dv['n'] == '1' and dv2['inv'] == 0 and dv2['buff'] == ['furia'], (dv, dv2))
    check('22. Sin errores con ?exp=0 ni con ?oficio=0', not errors(C) and not errors(D), errors(C)[-3:] + errors(D)[-3:])
    D.ctx.close()
    # ── Cooperativo ──
    page('?test=1&net=fake&chan=tm-exp-prueba')
    H = Phone(b, sb, 'H', session); H.open(); H.play_first(); H.pg.wait_for_timeout(1200)
    G = Phone.__new__(Phone); G.name = 'G'; G.sb = sb; G.errs = []; G.ctx = H.ctx; G.pg = H.ctx.new_page()
    G.pg.on('pageerror', lambda e: G.errs.append('pageerror: ' + str(e))); G.pg.on('console', lambda m: G.errs.append('console: ' + m.text) if m.type == 'error' else None); G.pg.on('dialog', lambda d: d.accept())
    G.open(); G.pg.get_by_text('Jugar sin cuenta (local)').click(); G.pg.wait_for_function("!document.getElementById('hud').hidden", timeout=40000); G.pg.wait_for_timeout(1200)
    h = H.pg.evaluate; g = G.pg.evaluate
    h("()=>{window.__TM.app.leaveGame();return window.__TM.app.createGame()}"); H.pg.wait_for_timeout(4000)
    code = h("window.__TM.app.code"); g("()=>window.__TM.app.leaveGame()"); G.pg.wait_for_timeout(800)
    g("(c)=>window.__TM.app.joinGame(c)", code); G.pg.wait_for_timeout(9000)
    n = (h("window.__TM.app.session.roster.length"), g("window.__TM.app.session&&window.__TM.app.session.roster.length"))
    check('23. Cooperativo: anfitrión e invitado en la misma sala', n == (2, 2), (code, n))
    q = "JSON.stringify({site:window.__TM_EXP__.site,fp:window.__TM.app.terrain.fingerprint(),n:window.__TM.app.terrain.obstacles.length})"
    check('24. El refugio y la huella del mundo coinciden en los dos celulares', h(q) == g(q), (h(q), g(q)))
    gp = g("(()=>{const a=window.__TM.app.session.avatar;return {x:a.x,y:a.y}})()"); g("()=>{window.__TM_EXP__.rng=()=>0}")
    kid = h("""(gp)=>{const s=window.__TM.app.session,D=window.__TM_EXP_API__.DROP_OF;const e=s.world.entities.find(q=>!q.dead&&!q.ally&&D[q.species]&&q.species!=='buho');
      if(!e)return null;e.x=gp.x+1.2;e.y=gp.y+0.4;e.homeX=e.x;e.homeY=e.y;return {id:e.id,sp:e.species}}""", gp)
    H.pg.wait_for_timeout(1200)
    h("(k)=>{const s=window.__TM.app.session,e=s.world.entities.find(q=>q.id===k.id);if(e)s.world.applyHit(e.id,e.gen,99999,s.self.pid,e.x-1,e.y,{});}", kid)
    G.pg.wait_for_timeout(5000)
    gb = g("(sp)=>window.__TM.app.data.progress.materials[window.__TM_EXP_API__.DROP_OF[sp]]|0", kid['sp'])
    check('25. El invitado recibe su propio botín por ayudar cerca', gb >= 1, (kid, gb))
    gpid = g("window.__TM.app.session.self.pid")
    h("(p)=>{const v=window.__TM.app.session.vitals.get(p);v.hp=Math.max(1,v.maxHp*0.4)}", gpid); G.pg.wait_for_timeout(800)
    g("()=>{const X=window.__TM_EXP__,sv=X.sv();sv.inv.unguento=1;sv.sel='unguento';X.cdT=0;X.repaint()}")
    hp0 = h("(p)=>window.__TM.app.session.vitals.get(p).hp", gpid); G.pg.keyboard.press('KeyV'); G.pg.wait_for_timeout(4500)
    hp1 = h("(p)=>window.__TM.app.session.vitals.get(p).hp", gpid); left = g("window.__TM_EXP__.sv().inv.unguento|0")
    check('26. El ungüento del invitado (botón ✚, tecla V) cura a través del anfitrión', left == 0 and hp1 > hp0 + 20, (hp0, hp1, left))
    g("()=>{const X=window.__TM_EXP__,sv=X.sv();sv.inv.coraza=1;X.cdT=0;X.use('coraza')}"); G.pg.wait_for_timeout(7000)
    want = g("window.__TM_COMBAT__.mods().armor"); arm = h("(p)=>{const r=window.__TM_COMBAT__.remote.get(p);return r&&r.armor}", gpid)
    check('27. La defensa del tónico de coraza del invitado llega al anfitrión', arm is not None and want >= 0.15 and abs(arm - want) < 0.011, (arm, want))
    shot(H, '10_coop_anfitrion'); shot(G, '11_coop_invitado')
    check('28. Sin errores en el cooperativo', not errors(H) and not errors(G), errors(H)[-3:] + errors(G)[-3:])
    b.close()
ok = sum(1 for r in results if r[1])
print('RESULTADO: %d de %d' % (ok, len(results)))
sys.exit(0 if ok == len(results) else 1)
