# Pruebas del loop de expedición (beta)

Reglas puras (botín, recetas, refuerzos, huerto, guardado, lugar del refugio y comparación de la nube):

    node --test tests/expedicion/reglas.test.cjs

Juego real en Chromium del tamaño de un celular, solitario y cooperativo (`?net=fake`):

    pip install playwright && python -m playwright install chromium
    cd tests/expedicion && python test_navegador.py 8780

Usa la nube simulada de `tests/beta-sync` (no toca el Supabase real). Las capturas quedan en una
carpeta temporal, o en la que indiques con la variable `CAPTURAS`. Limitación: no reemplaza la
prueba en dos celulares reales.
