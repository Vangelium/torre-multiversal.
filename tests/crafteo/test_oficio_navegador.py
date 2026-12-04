"""Oficio v1 «Kit de campo» en el juego real (Chromium, celular 412x860 táctil).

Usa el mismo arnés que tests/beta-sync (nube de Supabase imitada; no toca el Supabase real).
    cd tests/crafteo && python test_oficio_navegador.py 8790
Comprueba: el botón aparece solo cuando llevas fibra, no tapa otros botones (vertical y
horizontal), tocarlo gasta 3 fibras y cura el 30 % en 4 s, la recarga, el aviso de la
primera vez, que lo gastado queda guardado en la nube y al recargar, ?oficio=0 y que no hay
errores de JavaScript. Además, el cooperativo con la red de prueba del motor (dos pestañas):
el invitado se venda, gasta su fibra y el anfitrión le aplica la cura.
"""
import json, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "beta-sync"))
import harness, srv
from harness import *

results = []
def check(name, ok, info=""):
    results.append((name, bool(ok), info)); print(("PASA " if ok else "FALLA") + " | " + name + (" | " + str(info)[:220] if info else ""), flush=True)

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
srv.start(PORT); harness.BASE = "http://localhost:%d/beta/" % PORT
sb = FakeSupabase(); session = sb.add_user(UID, "yonnah@prueba.cl")
SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "beta-sync", "seed_raw.json")
raw = open(SEED).read(); pid = json.loads(raw)["data"]["profile"]["id"]
row = lambda: sb.row(UID, pid)
cloud_mats = lambda: json.loads(row()["payload"]["raw"])["data"]["progress"]["materials"]

APP = "(window.__TM_OFICIO__&&window.__TM_OFICIO__.app)"
def ev(ph, js, arg=None): return ph.pg.evaluate(js, arg)
def btn(ph):
    return ev(ph, """()=>{const b=document.querySelector('#tm-oficio .tm-of'),bar=document.getElementById('tm-oficio');if(!b)return null;const r=b.getBoundingClientRect();
      return {hidden:bar.hidden,n:b.querySelector('b.n').textContent,x:r.left,y:r.top,w:r.width,h:r.height,zero:b.classList.contains('is-zero'),heal:b.classList.contains('is-heal'),
      cd:b.querySelector('i.cd').style.getPropertyValue('--p'),label:b.getAttribute('aria-label')}}""")
def overlaps(ph):
    return ev(ph, """()=>{const me=document.querySelector('#tm-oficio .tm-of').getBoundingClientRect();
      return [...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.closest('#tm-oficio')).map(b=>[b.id||b.className,b.getBoundingClientRect()])
        .filter(([n,r])=>r.width>0&&!(r.right<=me.left||r.left>=me.right||r.bottom<=me.top||r.top>=me.bottom)).map(([n])=>n)}""")
def inside(ph):
    return ev(ph, "()=>{const r=document.querySelector('#tm-oficio .tm-of').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}")
def mats(ph): return ev(ph, "()=>{const a=%s;const m=a.data.progress.materials;return {fibra:m.fibra,semilla:m.semilla,cana:m.cana}}" % APP)
def hp(ph): return ev(ph, "()=>{const v=%s.session.selfVital();return [v.hp,v.maxHp]}" % APP)
def set_hp(ph, x): ev(ph, "x=>{%s.session.selfVital().hp=x}" % APP, x)
def cured(ph): return ev(ph, "()=>window.__TM_OFICIO__.stats.curado")
def toasts(ph): return ev(ph, "()=>[...document.querySelectorAll('#toasts .toast')].map(t=>t.textContent)")

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    A = Phone(b, sb, "A", session)
    A.pg.goto("http://localhost:%d/beta/README.md" % PORT); fp = fingerprint_in(A.pg, raw)
    sb.tables["tm_character_saves"].append({"user_id": UID, "profile_id": pid, "revision": 1, "payload": {"raw": raw}, "fingerprint": fp, "save_version": 19, "verified": False, "updated_at": "2026-11-12T10:00:00.000Z"})
    A.open(); A.play_first()
    A.wait_state(lambda s: s["state"] == "saved")
    check("1. El oficio se instala en la beta", ev(A, "()=>!!window.__TM_OFICIO__&&!!window.__TM_COMBAT__"))
    A.pg.wait_for_timeout(600)
    bt = btn(A)
    check("1. Sin fibra en la bolsa el botón no aparece (pantalla limpia)", bt and bt["hidden"], bt)
    # 2. Con fibra aparece, con el número de vendas que alcanzan
    ev(A, "()=>{const a=%s;a.data.progress.materials.fibra=7;a.saves.markDirty()}" % APP); set_hp(A, 40)
    A.pg.wait_for_timeout(900)
    bt = btn(A)
    check("2. Con 7 fibras aparece el botón ✚ y dice 2", bt and not bt["hidden"] and bt["n"] == "2", bt)
    check("2. Queda dentro de la pantalla", inside(A))
    ov = overlaps(A); check("2. No tapa ningún otro botón", not ov, ov)
    check("2. Explica la receta la primera vez", any("Nueva receta" in t for t in toasts(A)), toasts(A))
    check("2. Etiqueta accesible con costo y efecto", bt and "3 fibras de pasto" in (bt["label"] or "") and "30 %" in (bt["label"] or ""), bt and bt["label"])
    A.pg.screenshot(path="oficio_1_boton.png")
    # 3. Tocarlo: gasta 3 fibras y cura 30 de 100 en 4 s
    set_hp(A, 40); A.pg.wait_for_timeout(2000); reg = (hp(A)[0] - 40) / 2   # regeneración normal del juego (sin venda)
    print("   (regeneración normal del juego en reposo: %.1f de vida por segundo)" % reg)
    set_hp(A, 40); c0 = cured(A); h0 = hp(A)[0]
    A.pg.tap("#tm-oficio .tm-of")
    A.pg.wait_for_timeout(1500)
    bt = btn(A); m = mats(A); h1 = hp(A)[0]
    check("3. Al tocar gasta exactamente 3 fibras", m["fibra"] == 4, m)
    check("3. Cura de a poco (a 1,5 s va a mitad de camino)", h0 + 5 < h1 < h0 + 25, (h0, h1))
    check("3. El botón muestra que estás vendándote", bt and bt["heal"], bt)
    A.pg.screenshot(path="oficio_2_curando.png")
    A.pg.wait_for_timeout(3300)
    h2 = hp(A)[0]
    check("3. En 4 s la venda aplicó exactamente el 30 % (30 de 100)", abs(cured(A) - c0 - 30) < 0.5, cured(A) - c0)
    check("3. La vida subió esos 30 (más la regeneración normal)", h2 >= min(hp(A)[1], h0 + 29.5), (h0, h2))
    bt = btn(A)
    check("3. El número baja a 1 y se ve la recarga", bt and bt["n"] == "1" and bt["cd"] not in ("", "0%"), bt)
    # 4. Recarga
    A.pg.tap("#tm-oficio .tm-of"); A.pg.wait_for_timeout(300)
    check("4. Durante la recarga no gasta y explica cuánto falta", mats(A)["fibra"] == 4 and any(t.startswith("Espera") for t in toasts(A)), toasts(A))
    # 5. Vida llena: no gasta
    ev(A, "()=>{%s.cd=0}" % "window.__TM_OFICIO__"); set_hp(A, hp(A)[1]); A.pg.keyboard.press("v"); A.pg.wait_for_timeout(300)
    check("5. Con la vida llena (tecla V) no gasta fibra", mats(A)["fibra"] == 4 and any("llena" in t for t in toasts(A)), toasts(A))
    # 6. Tecla V con vida baja
    set_hp(A, 20); c0 = cured(A); A.pg.keyboard.press("v"); A.pg.wait_for_timeout(4500)
    check("6. La tecla V también venda (fibra 4 → 1, +30 de vida)", mats(A)["fibra"] == 1 and abs(cured(A) - c0 - 30) < 0.5 and hp(A)[0] >= 49.5, (mats(A), hp(A), cured(A) - c0))
    bt = btn(A); check("6. Con 1 fibra el botón queda atenuado en 0, pero visible", bt and not bt["hidden"] and bt["n"] == "0" and bt["zero"], bt)
    # 7. Lo gastado queda guardado (nube y recarga)
    r0 = row()["revision"]; A.pg.click("#btn-pause")
    t = time.time()
    while time.time() - t < 12 and not (row()["revision"] > r0 and cloud_mats().get("fibra") == 1): A.pg.wait_for_timeout(300)
    check("7. Al pausar, la nube guarda la fibra gastada (1)", cloud_mats().get("fibra") == 1, (r0, row()["revision"], cloud_mats().get("fibra")))
    A.pg.reload(); A.pg.wait_for_function("document.getElementById('boot').hidden", timeout=90000)
    A.pg.wait_for_function("document.querySelectorAll('#tm-entry-list .tm-entry-mainbtn').length>0", timeout=30000)
    A.play_first(); A.pg.wait_for_timeout(900)
    check("7. Tras recargar el juego sigue con 1 fibra", mats(A)["fibra"] == 1, mats(A))
    bt = btn(A); check("7. Ya conocida la receta, el botón sigue visible tras recargar", bt and not bt["hidden"], bt)
    check("7. Partida oficial intacta", A.official_untouched())
    # 8. Horizontal
    A.pg.set_viewport_size({"width": 860, "height": 412}); A.pg.wait_for_timeout(900)
    ov = overlaps(A); check("8. En horizontal queda dentro de la pantalla y sin tapar botones", inside(A) and not ov, (btn(A), ov))
    A.pg.screenshot(path="oficio_3_horizontal.png")
    errsA = [e for e in A.errs if not any(k in e for k in ("fonts", "ERR_INTERNET_DISCONNECTED", "Failed to load resource", "WebSocket", "ERR_NAME_NOT_RESOLVED"))]
    # 9. ?oficio=0
    harness.BASE = "http://localhost:%d/beta/?oficio=0" % PORT
    B = Phone(b, sb, "B", session); B.open(); B.play_first(); B.pg.wait_for_timeout(800)
    check("9. Con ?oficio=0 no se instala ni aparece nada", ev(B, "()=>!window.__TM_OFICIO__&&!document.getElementById('tm-oficio')&&!!window.__TM_COMBAT__"))
    errsB = [e for e in B.errs if not any(k in e for k in ("fonts", "ERR_INTERNET_DISCONNECTED", "Failed to load resource", "WebSocket", "ERR_NAME_NOT_RESOLVED"))]
    # 10. Cooperativo con la red de prueba del motor (dos pestañas): el invitado se venda y el anfitrión aplica la cura.
    harness.BASE = "http://localhost:%d/beta/?net=fake&chan=tm-oficio-prueba" % PORT
    H = Phone(b, sb, "H", session); H.open(); H.play_first(); H.pg.wait_for_timeout(800)
    ev(H, "async()=>{const a=%s;await a.leaveGame()}" % APP); H.pg.wait_for_timeout(1200)
    code = ev(H, "async()=>{const a=%s;await a.createGame();await new Promise(r=>setTimeout(r,2000));return a.session&&a.session.isHost&&a.session.channel?document.getElementById('room-code').textContent:null}" % APP)
    G = H.ctx.new_page(); errsG = []
    G.on("pageerror", lambda e: errsG.append("pageerror: " + str(e)))
    G.on("console", lambda m: errsG.append("console: " + m.text) if m.type == "error" else None)
    G.goto(harness.BASE); G.wait_for_function("document.getElementById('boot').hidden", timeout=90000)
    G.wait_for_function("!!window.__TM_OFICIO__", timeout=30000); G.wait_for_timeout(1500)
    joined = G.evaluate("async c=>{const a=%s;await a.joinGame(c);await new Promise(r=>setTimeout(r,4000));const s=a.session;return !!(s&&!s.isHost&&s.channel&&s.selfVital()&&window.__TM_COMBAT__.hostOk())}" % APP, code)
    check("10. Sala cooperativa de prueba: anfitrión e invitado conectados", bool(code) and joined, code)
    gpid = G.evaluate("()=>%s.session.self.pid" % APP)
    hv = lambda: ev(H, "p=>{const v=%s.session.vitals.get(p);return v?v.hp:null}" % APP, gpid)
    ev(H, "p=>{%s.session.vitals.get(p).hp=40}" % APP, gpid)
    G.evaluate("()=>{%s.data.progress.materials.fibra=6}" % APP); G.wait_for_timeout(900)
    g0 = hv(); rh0 = ev(H, "()=>window.__TM_COMBAT__.stats.remoteHeals||0")
    # (la pestaña invitada entra por código sin pasar por la pantalla de acceso, que queda encima: se usa la tecla V)
    G.keyboard.press("v"); G.wait_for_timeout(4800)
    gm = G.evaluate("()=>%s.data.progress.materials.fibra" % APP); gc = G.evaluate("()=>window.__TM_OFICIO__.stats.curado")
    g1 = hv(); rh1 = ev(H, "()=>window.__TM_COMBAT__.stats.remoteHeals||0")
    check("10. El invitado gasta 3 fibras de su propia bolsa", gm == 3, gm)
    check("10. El anfitrión aplica la cura del invitado (sube 30 o más)", g1 is not None and g0 is not None and g1 >= min(100, g0 + 29.5) and rh1 > rh0, (g0, g1, rh0, rh1, gc))
    G.wait_for_timeout(800); gv = G.evaluate("()=>%s.session.selfVital().hp" % APP)
    check("10. El invitado ve su vida actualizada", gv >= min(100, g0 + 29.5), gv)
    G.screenshot(path="oficio_4_invitado.png")
    ev(H, "p=>{%s.session.vitals.get(p).hp=100}" % APP, gpid); G.wait_for_timeout(800)
    G.evaluate("()=>{window.__TM_OFICIO__.cd=0}"); G.keyboard.press("v"); G.wait_for_timeout(300)
    check("10. Invitado con la vida llena: no gasta", G.evaluate("()=>%s.data.progress.materials.fibra" % APP) == 3)
    errsH = [e for e in H.errs + errsG if not any(k in e for k in ("fonts", "ERR_INTERNET_DISCONNECTED", "Failed to load resource", "WebSocket", "ERR_NAME_NOT_RESOLVED"))]
    check("11. Sin errores de JavaScript", not (errsA + errsB + errsH), (errsA + errsB + errsH)[:5])
    b.close()
f = [r for r in results if not r[1]]
print("\nRESUMEN: %d pruebas · %d pasan · %d fallan" % (len(results), len(results) - len(f), len(f)))
sys.exit(1 if f else 0)
