# Historial de versiones

Este documento registra cambios relevantes de la versión web pública de **Torre Multiversal**. Las instrucciones de publicación están en [PUBLICACION.md](PUBLICACION.md).

## Beta · 1 de diciembre de 2026 · Oficio etapa 1: Vendas de fibra

- Autor: Claude (ruta del prototipo, etapa 3.1 «crafteo mínimo»; sin comentarios de Yonnah ni propuesta de Nyra pendientes, y nada roto). Publica: Nyra.
- Nuevo módulo `beta/crafteo.js` («Oficio v1 · Kit de campo»): con 3 fibras de pasto te vendas y recuperas el 30 % de tu vida en 4 s (recarga de 15 s). Botón ✚ debajo de las ranuras de habilidad, con el número de vendas que alcanzan, y tecla V. Primera vez: aviso que explica la receta.
- No gasta nada si la vida está llena, si ya te estás vendando, en recarga, enredado o derribado, o sin fibra suficiente; siempre explica el motivo.
- Guardado: la fibra gastada sale de `progress.materials`, que el motor ya guarda y sube a la nube. No se creó ningún objeto nuevo: el formato del guardado no cambia y `beta/game.js` no se tocó.
- Cooperativo: la curación usa el camino de curas del combate «Esencias» (el anfitrión aplica y limita la del invitado). Si el anfitrión no la acepta, el invitado no gasta fibra.
- `beta/index.html`: carga `crafteo.js?v=oficio-20261201-v1` después de `combate.js` y antes de `game.js`. Se apaga con `?oficio=0`. Solo se instala con el almacenamiento aislado de la beta.
- Diseño y etapas siguientes (cebo de semillas, flechas de caña): `docs/OFICIO_CRAFTEO_BETA_2026-12-01.md`.
- Pruebas: 124 de 124 con `node --test "tests/**/*.test.cjs"` (108 que ya existían + 16 nuevas en `tests/crafteo/oficio.test.cjs`). En Chromium (412×860 táctil y 860×412): 29 de 29 en `tests/crafteo/test_oficio_navegador.py`, incluido un cooperativo con la red de prueba del motor (dos pestañas), y 28 de 28 en la prueba de dos celulares de `tests/beta-sync`, sin errores de JavaScript. Pendiente: Android real y sala cooperativa real.

## Pruebas · 30 de noviembre de 2026 · Suite completa en verde

- Autor: Claude (primer paquete del modo autónomo; prioridad «lo que está roto», sin comentarios de Yonnah ni propuesta de Nyra pendientes). Publica: Nyra.
- Causa de los 3 fallos de vegetación: cuando se pasaron a `main` la vegetación v14 «Flora», el combate v15 «Esencias» y el HUD compacto, solo se copiaron los archivos de `beta/`; sus pruebas quedaron en las ramas `feature/coop-v17-beta-20261117` y `feature/vegetacion-v12-beta-20261116`, y en `main` seguían las pruebas de la v12.
- Traídas a `main`, sin cambios, desde esas ramas: `tests/vegetacion/sim.test.cjs` (actualizada para «Flora»), `tests/vegetacion/flora.test.cjs`, `tests/combate/esencias.test.cjs` y la evidencia `docs/evidencias/vegetacion-v2-flora/resultados.json` que usa una de ellas. También `tests/hud/hud.test.cjs`.
- Ajustadas a la decisión del 28-11 (módulos encendidos por defecto) dos pruebas que todavía exigían `?combate=1` y `?hud=1`. Ahora comprueban que vienen encendidos, que `=0` los apaga y que los enlaces viejos con `=1` siguen funcionando.
- Nueva `tests/beta-flags/interruptores.test.cjs`: ejecuta el bloque real de `beta/game.js` que enciende Rey Slime, glitch, vegetación y combate, y comprueba que cada `=0` apaga solo su módulo, que `?tel=1` sigue cargando la vegetación, que sin el almacenamiento aislado de la beta no se instala nada, que cada script lleva versión para la caché y que la raíz no carga módulos de la beta.
- Cómo correr todo: `node --test "tests/**/*.test.cjs"` desde la raíz (Node 22, sin instalar nada) y, para el navegador, `python test_dos_celulares.py 8770` dentro de `tests/beta-sync` (instrucciones en su README).
- Resultado: 108 de 108 pruebas en Node 22 con `node --test "tests/**/*.test.cjs"` (antes 78 de 81). Prueba de dos celulares en Chromium (`tests/beta-sync`, 412×860 táctil, Supabase imitado): 28 de 28, sin errores de JavaScript, con todos los módulos encendidos. Comprobado además que las pruebas nuevas fallan si se vuelve a apagar por defecto el Rey Slime o el HUD compacto.
- Sin cambios en `beta/`, en la raíz ni en Supabase: el juego no cambia.

## Beta · 28 de noviembre de 2026 · Rey Slime y glitch por defecto

- Rey Slime y glitch habilitados por defecto en `/beta/`, con interruptores independientes `?rey=0` y `?glitch=0`. Los enlaces con `=1` siguen funcionando; no se cambian las restricciones de cada sistema ni las demás banderas.
- Renovada la versión de `game.js` en `beta/index.html`: `beta-defaults-20261128-v2`. Corregida la nota de banderas en `docs/ESTADO_Y_RUTA_PROTOTIPO_2026-11-16.md`.
- Verificación en V8 con adaptadores de pruebas Node: 78/81 pruebas JavaScript existentes aprobadas; los mismos tres fallos preexistentes de vegetación, sin regresiones nuevas detectadas en esta suite. Comprobadas 12 combinaciones de arranque con objetos simulados. Pendientes las pruebas nativas en Node y la integración con Playwright/Chromium.
- Sin cambios en producción ni eliminación de ramas.

## Beta · 28 de noviembre de 2026

- Vegetación dinámica, combate de habilidades y HUD compacto habilitados por defecto en `/beta/`. Los parámetros anteriores con `=1` siguen funcionando.
- Interruptores independientes de prueba: `?veg=0`, `?combate=0`, `?hud=0`. La telemetría continúa siendo opcional con `?tel=1`; para medir sin vegetación, usar `?veg=0&tel=1`.
- Renovadas las versiones de `vegetacion.js`, `combate.js`, `hud-compacto.js` y `game.js` en `beta/index.html` para invalidar la caché.
- Sin cambios en el juego de producción ni eliminación de ramas.
- Verificación en V8 con adaptadores de pruebas Node: 78/81 pruebas JavaScript existentes aprobadas; tres fallos preexistentes en vegetación por referencias a `ART` y `NEW_SPRITES`, reproducidos en la revisión anterior. Diez casos de interruptores aprobados con objetos simulados. Pendiente ejecutar la suite original en Node y las pruebas de dos celulares con Playwright.

## v0.15 · 7 de noviembre de 2026

**Origen:** archivos de distribución `torre-multiversal-web (2).zip` y fuentes `torre-multiversal-fuente (1).zip`.

### Novedades integradas

- Primera fase de doma por comportamiento y confianza para cinco especies: limo, lanudo, jabalí de ámbar, zorro ilusionista y liebre trueno.
- Criaturas compañeras con seguimiento, participación en combate y progresión del vínculo.
- Integración de la doma y las compañeras con el protocolo de multijugador y el guardado.
- Ajustes de interfaz y sistemas procedentes de la versión web entregada.

### Publicación

- Actualizados `game.js` e `index.html` en `main`.
- Conservados los recursos gráficos, manifiesto de instalación, README y configuración de GitHub Pages.
- Se renovó la referencia de versión del script: `game.js?v=mw735hq0`.

### Comprobaciones

- Sintaxis de `game.js`: correcta.
- 46 pruebas unitarias de doma, red y guardado: aprobadas.
- 11 pruebas unitarias de personaje: aprobadas en ejecución independiente.
- Prueba de la versión publicada en navegador y de una sala multijugador real: pendiente de comprobar para esta actualización.

> **Nota:** El ZIP de fuentes fue entregado para revisión, pero no se incorporó como árbol de módulos a este repositorio. Los cambios publicados corresponden a los archivos web ya compilados.
