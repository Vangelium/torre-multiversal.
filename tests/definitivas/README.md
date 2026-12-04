# Pruebas de las Definitivas y del motor de efectos (beta)

Reglas (carga, daño, tope del anfitrión, mensaje de red, tiempos, semilla, ganchos del motor y orden de carga):

    node --test tests/definitivas/reglas.test.cjs

Juego real en Chromium del tamaño de un celular: Zenith completo, Meteoro, `?efectos=0`, `?definitiva=0`
y cooperativo con `?net=fake` (el compañero ve lo mismo y el daño del invitado pasa por el anfitrión):

    pip install playwright && python -m playwright install chromium
    cd tests/definitivas && python test_navegador.py 8790

Usa la nube simulada de `tests/beta-sync` (no toca el Supabase real). Las capturas quedan en una
carpeta temporal, o en la que indiques con la variable `CAPTURAS`. Limitación: no reemplaza la
prueba en dos celulares reales.
