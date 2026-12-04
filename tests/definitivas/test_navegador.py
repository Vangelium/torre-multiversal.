"""Definitivas y motor de efectos en el juego real (Chromium del tamaño de un celular).

    pip install playwright && python -m playwright install chromium
    cd tests/definitivas && python test_navegador.py 8790

Solitario: botón, carga real, Zenith completo (luz, tinte, cine, daño, fuego) y Meteoro.
Interruptores: ?efectos=0 y ?definitiva=0. Cooperativo (?net=fake): el compañero ve lo mismo,
el daño del invitado pasa por el anfitrión y no se puede repetir la Definitiva ajena en 4 s.
"""
import json, os, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'beta-sync'))
import harness, srv
from harness import FakeSupabase, Phone, UID, ARGS, fingerprint_in, sync_playwright

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
SHOTS = os.environ.get('CAPTURAS') or tempfile.mkdtemp(prefix='definitivas-'); os.makedirs(SHOTS, exist_ok=True)
print('Capturas en', SHOTS)
results = []
def check(name, ok, info=''):
    results.append((name, bool(ok))); print(('PASA ' if ok else 'FALLA') + ' | ' + name + (' | ' + str(info)[:260] if info else ''), flush=True)
def errors(ph): return [e for e in ph.errs if 'supabase.co' not in e and 'ERR_TUNNEL' not in e and '[invariant]' not in e]
def shot(ph, name): ph.pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
def page(query): harness.BASE = 'http://localhost:%d/beta/%s' % (PORT, query)
def wait_until(t0, sec):
    while time.time() - t0 < sec: time.sleep(0.01)

# Junta 3 criaturas en un punto a «far» pasos del jugador (aleja a las demás) y devuelve sus id.
GROUP = """(far)=>{const s=window.__TM.app.session,av=s.avatar,out=[];
  for(const e of s.world.entities){if(e.dead||e.ally)continue;
    if(out.length<3&&!e.hidden&&!e.high){e.x=av.x+far+[0,1.1,-0.9][out.length];e.y=av.y+[0,0.8,-0.7][out.length];
      e.hp=Math.max(e.hp,50);e.maxHp=Math.max(e.maxHp||0,e.hp);out.push(e.id);}
    else if(Math.hypot(e.x-av.x,e.y-av.y)<20){e.x+=30;e.y+=30;}
    if('homeX' in e){e.homeX=e.x;e.homeY=e.y;}}
  const pins=out.map(id=>{const e=s.world.entities.find(q=>q.id===id);return [id,e.x,e.y];});
  clearInterval(window.__tmPin);window.__tmPin=setInterval(()=>{for(const [id,x,y] of pins){const e=s.world.entities.find(q=>q.id===id);if(e&&!e.dead){e.x=x;e.y=y;e.vx=0;e.vy=0;}}},40);
  return out}"""
HP = "(ids)=>ids.map(i=>{const e=window.__TM.app.session.world.entities.find(q=>q.id===i);return e?{hp:Math.round(e.hp),dead:!!e.dead}:null})"
STATE = """()=>{const F=window.__TM_FX__,D=window.__TM_DEFINITIVA__,v=window.__TM.app.view;return {
  cine:document.getElementById('tm-cine').classList.contains('on'),title:document.querySelector('#tm-cine-title b').textContent,
  sub:document.querySelector('#tm-cine-title small').textContent,dim:document.body.classList.contains('tm-cine-dim'),
  grade:F.post.grade,flash:F.post.flash,shock:!!F.post.shock,amb:F.amb.k,lights:F.lights.length,n:F.list.length,
  pan:[F.pan.tx,F.pan.ty],charge:D.charge,active:D.active,uGrade:window.__TM.app.pr.post.uniforms.uFxGrade&&window.__TM.app.pr.post.uniforms.uFxGrade.value}}"""

srv.start(PORT, ROOT)
sb = FakeSupabase(); session = sb.add_user(UID, 'yonnah@prueba.cl')
raw = open(os.path.join(ROOT, 'tests', 'beta-sync', 'seed_raw.json')).read(); pid = json.loads(raw)['data']['profile']['id']

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    # ── Solitario ──
    page('?test=1')
    A = Phone(b, sb, 'A', session)
    A.pg.goto('http://localhost:%d/beta/README.md' % PORT); fp = fingerprint_in(A.pg, raw)
    sb.tables['tm_character_saves'].append({'user_id': UID, 'profile_id': pid, 'revision': 1, 'payload': {'raw': raw}, 'fingerprint': fp, 'save_version': 19, 'verified': False, 'updated_at': '2026-11-12T10:00:00.000Z'})
    A.open(); A.play_first(); A.pg.wait_for_timeout(2000)
    ev = A.pg.evaluate
    inst = ev("({fx:!!window.__TM_FX__,post:!!(window.__TM_FX__&&window.__TM_FX__.postOk),warm:!!(window.__TM_FX__&&window.__TM_FX__.stats.warm),ult:!!window.__TM_DEFINITIVA__,role:window.__TM_COMBAT__.role()})")
    check('1. Se instalan el motor de efectos (con el filtro del motor y sombreadores precompilados) y las Definitivas', inst['fx'] and inst['post'] and inst['warm'] and inst['ult'], inst)
    A.pg.wait_for_timeout(700)
    esp = ev("({vis:!document.getElementById('tm-ult').hidden,af:document.getElementById('tm-ult').classList.contains('has-af'),t:document.getElementById('tm-ult').title})")
    check('2. Un personaje que no es mago (espadachín) también tiene el Zenith, sin afinidad', inst['role'] == 'espadachin' and esp['vis'] and not esp['af'] and 'afinidad' not in esp['t'], esp)
    lay = ev("""()=>{const r=e=>e&&!e.hidden&&e.getClientRects().length?e.getBoundingClientRect():null,u=r(document.getElementById('tm-ult'));
      const others=[...document.querySelectorAll('#tm-skills .tm-sk,#tm-skills .tm-sk-more,#tm-oficio .tm-of,#hud-actions button')].map(r).filter(Boolean);
      const hit=others.filter(o=>u&&!(o.right<=u.left||o.left>=u.right||o.bottom<=u.top||o.top>=u.bottom)).length;
      return {u:u&&[u.left,u.top,u.width,u.height],hit,vw:innerWidth,vh:innerHeight,txt:document.querySelector('#tm-ult b').textContent}}""")
    u = lay['u']
    check('3. El botón ☀ (66 px) queda dentro de la pantalla y sin tapar otros botones', u and u[2] >= 64 and u[0] >= 0 and u[0] + u[2] <= lay['vw'] and lay['hit'] == 0 and lay['txt'] == '0%', lay)
    # Carga real: vencer una criatura propia
    kid = ev(GROUP, 4.6)[0]
    c0 = ev("window.__TM_DEFINITIVA__.charge")
    # (el motor cuenta la baja como «tuya» si le pegaste en los últimos 2 s)
    ev("(id)=>{const s=window.__TM.app.session,e=s.world.entities.find(q=>q.id===id),b=s._seenFoes&&s._seenFoes.get(id);if(b)b.mineAt=s.now();s.world.applyHit(e.id,e.gen,99999,s.self.pid,e.x-1,e.y,{});}", kid)
    A.pg.wait_for_timeout(1200)
    c1 = ev("window.__TM_DEFINITIVA__.charge")
    check('4. Vencer una criatura carga la Definitiva (+2,5)', abs(c1 - c0 - 2.5) < 1e-6, (c0, c1))
    ev("()=>{window.__TM.app.data.profile.specialization='mago';}"); A.pg.wait_for_timeout(700)
    mg = ev("()=>{const D=window.__TM_DEFINITIVA__,b=document.getElementById('tm-ult'),c0=D.charge;D.add('kill');return {d:D.charge-c0,af:b.classList.contains('has-af'),t:b.title}}")
    check('4b. Con el mago (afinidad) la carga sube un 25 % más rápido y el botón lo muestra (★)', abs(mg['d'] - 3.125) < 1e-6 and mg['af'] and 'afinidad' in mg['t'], mg)
    nope = ev("()=>{const r=window.__TM_DEFINITIVA__.lanzar();return {r,cine:document.getElementById('tm-cine').classList.contains('on')}}")
    A.pg.keyboard.press('KeyY'); A.pg.wait_for_timeout(300)
    check('5. Sin carga completa no se lanza (ni con el botón ni con Y)', nope['r'] is False and not nope['cine'] and ev("window.__TM_DEFINITIVA__.stats.casts") == 0, nope)
    ev("()=>{const D=window.__TM_DEFINITIVA__;D.charge=99.6;D.add('hit');}"); A.pg.wait_for_timeout(900)
    rd = ev("({ready:document.getElementById('tm-ult').classList.contains('is-ready'),txt:document.querySelector('#tm-ult b').textContent,ban:!document.getElementById('tm-banner').hidden&&document.getElementById('tm-banner').textContent})")
    check('6. Con la carga llena el botón brilla, dice LISTA y avisa «¡DEFINITIVA LISTA!»', rd['ready'] and rd['txt'] == 'LISTA' and '¡DEFINITIVA LISTA!' in (rd['ban'] or ''), rd)
    shot(A, '01_lista')
    ids = ev(GROUP, 4.6); A.pg.wait_for_timeout(1000)
    hp0 = ev(HP, ids)
    bb = A.pg.locator('#tm-ult').bounding_box(); A.pg.mouse.click(bb['x'] + 33, bb['y'] + 33); t0 = time.time()
    wait_until(t0, 0.85); s1 = ev(STATE); shot(A, '02_eclipse')
    check('7. Al tocarlo: barras de cine, «ZENITH», HUD atenuado y la carga vuelve a 0', s1['cine'] and s1['title'] == 'ZENITH' and s1['sub'] == 'DEFINITIVA' and s1['dim'] and s1['charge'] == 0 and s1['active'], s1)
    check('8. El mundo se apaga (luz ambiente baja) y se tiñe de eclipse (filtro del motor)', s1['amb'] < 0.75 and s1['grade'] > 0.4 and s1['uGrade'] > 0.4 and s1['lights'] >= 1, s1)
    check('9. La cámara se mueve hacia el círculo y el sol (encuadre)', abs(s1['pan'][0]) > 0.5 or abs(s1['pan'][1]) > 0.5, s1['pan'])
    wait_until(t0, 1.55); s2 = ev(STATE); shot(A, '03_sol')
    wait_until(t0, 1.97); s3 = ev(STATE); shot(A, '04_impacto')
    check('10. El sol se enciende y cae; al impactar hay destello, onda y temblor', s2['grade'] > 0.3 and (s3['flash'] > 0.2 or s3['shock']), (s2, s3))
    A.pg.wait_for_timeout(900)
    hp1 = ev(HP, ids)
    dmg = [a['hp'] - (0 if b2['dead'] else b2['hp']) for a, b2 in zip(hp0, hp1)]
    check('11. Las 3 criaturas dentro del círculo reciben daño (aturdidas y ardiendo)', all(d > 0 for d in dmg), (hp0, hp1))
    after = ev("""()=>{const F=window.__TM_FX__,C=window.__TM_COMBAT__;return {zones:C.zones.filter(z=>z.element==='fuego').length,n:F.list.length,
      crater:F.list.some(o=>o.m&&o.m.material&&o.m.material.uniforms&&o.m.material.uniforms.uHeat)}}""")
    check('12. Queda un cráter con grietas de lava y el suelo ardiendo (zona de fuego que daña)', after['crater'] and after['zones'] >= 1 and after['n'] > 20, after)
    shot(A, '05_fuego')
    A.pg.wait_for_timeout(1500); s4 = ev(STATE)
    check('13. Al terminar todo vuelve a la normalidad: sin cine, sin tinte, luz normal, cámara en su lugar', not s4['cine'] and not s4['dim'] and s4['grade'] < 0.02 and abs(s4['amb'] - 1) < 0.02 and not s4['shock'] and s4['pan'] == [0, 0] and not s4['active'], s4)
    st = ev("JSON.stringify(window.__TM_FX__.stats)"); stj = json.loads(st)
    avg = stj['ms'] / max(1, stj['frames'])
    check('14. Rendimiento: el motor de efectos usa menos de 1 ms por cuadro en promedio y no se desborda', avg < 1 and stj['peak'] < 360, {'avg_ms': round(avg, 3), 'max_ms': stj['msMax'], 'peak': stj['peak']})
    # Meteoro (técnica del mago) con el motor de efectos: sin cine
    ev("""()=>{const C=window.__TM_COMBAT__,sv=C.save();sv.lv.meteoro=1;sv.slots[0]='meteoro';C.store(sv);C.cd[0]=0;C.render(true);}""")
    mids = ev(GROUP, 4); A.pg.wait_for_timeout(900); mh0 = ev(HP, mids)
    ok = ev("()=>window.__TM_COMBAT__.cast(0)"); A.pg.wait_for_timeout(450)
    ms = ev("""()=>{const F=window.__TM_FX__;return {cine:document.getElementById('tm-cine').classList.contains('on'),grade:F.post.grade,
      runes:F.list.filter(o=>o.m&&o.m.material.uniforms&&o.m.material.uniforms.uReveal).length}}""")
    A.pg.wait_for_timeout(1200); mh1 = ev(HP, mids)
    mdmg = [a['hp'] - (0 if b2['dead'] else b2['hp']) for a, b2 in zip(mh0, mh1)]
    check('15. El Meteoro usa runas de fuego, luz y cráter, pero sin tomar la pantalla, y sigue dañando', ok and ms['runes'] >= 1 and not ms['cine'] and ms['grade'] < 0.02 and mdmg[0] > 0, (ok, ms, mh0, mh1))
    shot(A, '06_meteoro')
    check('16. Sin errores de JavaScript en solitario', not errors(A), errors(A)[-4:])
    A.ctx.close()

    # ── Interruptores ──
    page('?test=1&efectos=0')
    E = Phone(b, sb, 'E', session); E.open(); E.play_first(); E.pg.wait_for_timeout(1500)
    e = E.pg.evaluate
    e("()=>{window.__TM.app.data.profile.specialization='mago';}"); E.pg.wait_for_timeout(500)
    eids = e(GROUP, 4.6); E.pg.wait_for_timeout(800); eh0 = e(HP, eids)
    e("()=>{window.__TM_DEFINITIVA__.charge=100;}"); r = e("()=>window.__TM_DEFINITIVA__.lanzar()")
    E.pg.wait_for_timeout(3000); eh1 = e(HP, eids)
    off = e("({fx:!!window.__TM_FX__,post:!!window.__TM.app.pr.post.uniforms.uFxGrade})")
    check('17. Con ?efectos=0 no hay motor de efectos, el filtro del motor queda igual y el Zenith igual daña', not off['fx'] and not off['post'] and r and any((a['hp'] - (0 if b2['dead'] else b2['hp'])) > 0 for a, b2 in zip(eh0, eh1)), (off, r, eh0, eh1))
    E.ctx.close()
    page('?test=1&definitiva=0')
    Q = Phone(b, sb, 'Q', session); Q.open(); Q.play_first(); Q.pg.wait_for_timeout(1500)
    q = Q.pg.evaluate
    q("()=>{window.__TM.app.data.profile.specialization='mago';}"); Q.pg.wait_for_timeout(700); Q.pg.keyboard.press('KeyY'); Q.pg.wait_for_timeout(300)
    qo = q("({ult:!!window.__TM_DEFINITIVA__,btn:!!document.getElementById('tm-ult'),fx:!!window.__TM_FX__,cine:!!document.querySelector('#tm-cine.on')})")
    check('18. Con ?definitiva=0 no hay botón ni tecla Y (los efectos del Meteoro siguen)', not qo['ult'] and not qo['btn'] and qo['fx'] and not qo['cine'], qo)
    check('19. Sin errores con ?efectos=0 ni con ?definitiva=0', not errors(E) and not errors(Q), errors(E)[-3:] + errors(Q)[-3:])
    Q.ctx.close()

    # ── Cooperativo: el invitado (mago) lanza y el anfitrión ve lo mismo ──
    page('?test=1&net=fake&chan=tm-def-prueba')
    H = Phone(b, sb, 'H', session); H.open(); H.play_first(); H.pg.wait_for_timeout(1200)
    G = Phone.__new__(Phone); G.name = 'G'; G.sb = sb; G.errs = []; G.ctx = H.ctx; G.pg = H.ctx.new_page()
    G.pg.on('pageerror', lambda e: G.errs.append('pageerror: ' + str(e))); G.pg.on('console', lambda m: G.errs.append('console: ' + m.text) if m.type == 'error' else None); G.pg.on('dialog', lambda d: d.accept())
    G.open(); G.pg.get_by_text('Jugar sin cuenta (local)').click(); G.pg.wait_for_function("!document.getElementById('hud').hidden", timeout=40000); G.pg.wait_for_timeout(1200)
    h = H.pg.evaluate; g = G.pg.evaluate
    h("()=>{window.__TM.app.leaveGame();return window.__TM.app.createGame()}"); H.pg.wait_for_timeout(4000)
    code = h("window.__TM.app.code"); g("()=>window.__TM.app.leaveGame()"); G.pg.wait_for_timeout(800)
    g("(c)=>window.__TM.app.joinGame(c)", code); G.pg.wait_for_timeout(9000)
    n = (h("window.__TM.app.session.roster.length"), g("window.__TM.app.session&&window.__TM.app.session.roster.length"))
    check('20. Cooperativo: anfitrión e invitado en la misma sala', n == (2, 2), (code, n))
    g("()=>{window.__TM.app.data.profile.specialization='mago';}")
    gp = g("(()=>{const a=window.__TM.app.session.avatar;return {x:a.x,y:a.y}})()")
    cids = h("""(gp)=>{const s=window.__TM.app.session,out=[];for(const e of s.world.entities){if(e.dead||e.ally)continue;
      if(out.length<3&&!e.hidden&&!e.high){e.x=gp.x+4.4+[0,1,-0.8][out.length];e.y=gp.y+[0,0.7,-0.6][out.length];e.hp=Math.max(e.hp,50);out.push(e.id);}
      else if(Math.hypot(e.x-gp.x,e.y-gp.y)<22){e.x+=30;e.y+=30;}
      if('homeX' in e){e.homeX=e.x;e.homeY=e.y;}}
      const pins=out.map(id=>{const e=s.world.entities.find(q=>q.id===id);return [id,e.x,e.y];});
      clearInterval(window.__tmPin);window.__tmPin=setInterval(()=>{for(const [id,x,y] of pins){const e=s.world.entities.find(q=>q.id===id);if(e&&!e.dead){e.x=x;e.y=y;e.vx=0;e.vy=0;}}},40);
      const a=s.avatar;a.x=gp.x-2.5;a.y=gp.y+2.5;return out}""", gp)
    H.pg.wait_for_timeout(1500); ch0 = h(HP, cids)
    hc0 = h("window.__TM_DEFINITIVA__.charge")
    g("()=>{window.__TM_DEFINITIVA__.charge=100;}"); gr = g("()=>window.__TM_DEFINITIVA__.lanzar()"); t0 = time.time()
    wait_until(t0, 0.9); hs = h(STATE); gs = g(STATE)
    H.pg.screenshot(path=os.path.join(SHOTS, '07_coop_anfitrion.png')); G.pg.screenshot(path=os.path.join(SHOTS, '08_coop_invitado.png'))
    sky = h("window.__TM_FX__.list.some(o=>o.m&&o.m.material.uniforms&&o.m.material.uniforms.uMode)")
    check('21. El anfitrión ve lo mismo: cine, «ZENITH», aviso de quién la usó, eclipse y tinte', gr and hs['cine'] and hs['title'] == 'ZENITH' and 'USÓ SU DEFINITIVA' in hs['sub'] and sky and hs['grade'] > 0.3 and hs['amb'] < 0.8, (hs, gs['sub']))
    # Otra Definitiva del mismo jugador apenas termina la primera (3,3 s): el anfitrión no repite el cine antes de 4 s.
    wait_until(t0, 3.3); g("()=>{window.__TM_DEFINITIVA__.charge=100;}"); g2 = g("()=>window.__TM_DEFINITIVA__.lanzar()")
    wait_until(t0, 4.6); ch1 = h(HP, cids)
    cd = [a['hp'] - (0 if b2['dead'] else b2['hp']) for a, b2 in zip(ch0, ch1)]
    check('22. El daño del invitado llega a las criaturas del anfitrión (validado por él)', all(d > 0 for d in cd), (ch0, ch1))
    check('23. Ver la Definitiva de otro no carga la propia ni gasta nada', abs(h("window.__TM_DEFINITIVA__.charge") - hc0) < 1e-6 and h("window.__TM_DEFINITIVA__.stats.casts") == 0)
    rs = h("({remote:window.__TM_DEFINITIVA__.stats.remote,rejected:window.__TM_DEFINITIVA__.stats.rejected,cine:document.getElementById('tm-cine').classList.contains('on')})")
    check('24. Si el mismo jugador lanza otra antes de 4 s, el anfitrión no repite el cine (anti-abuso)', g2 and rs['remote'] == 1 and rs['rejected'] >= 1 and not rs['cine'], (g2, rs))
    H.pg.wait_for_timeout(3500)
    end = h(STATE)
    check('25. En el anfitrión también todo vuelve a la normalidad', not end['cine'] and end['grade'] < 0.02 and abs(end['amb'] - 1) < 0.02, end)
    check('26. Sin errores de JavaScript en el cooperativo', not errors(H) and not errors(G), errors(H)[-3:] + errors(G)[-3:])
    b.close()

passed = sum(1 for _, ok in results if ok)
print('RESULTADO: %d de %d' % (passed, len(results)))
sys.exit(0 if passed == len(results) else 1)
