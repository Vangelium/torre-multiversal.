# Pruebas de los avisos limpios y del aviso de versión (beta)

Reglas (texto roto, duración, aviso de esencia, versión de la página, aviso del compañero, orden de carga):

    node --test tests/avisos/reglas.test.cjs

Juego real en Chromium del tamaño de un celular: avisos repetidos y máximo 2, esencia al máximo,
metas terminadas, recolecciones, «hay una versión nueva» y cooperativo con `?net=fake`
(misma versión, otra versión y un compañero con una versión anterior):

    pip install playwright && python -m playwright install chromium
    cd tests/avisos && python test_navegador.py 8795

Usa la nube simulada de `tests/beta-sync` (no toca el Supabase real). Las capturas quedan en una
carpeta temporal, o en la que indiques con la variable `CAPTURAS`.
