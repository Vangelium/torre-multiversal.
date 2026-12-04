# Oficio · crafteo mínimo en la beta (`beta/crafteo.js`)

> **Estado (1-12-2026): etapa 1 de 3 en beta, encendida por defecto. Se apaga con `?oficio=0`. No está en la versión estable.**

## Para qué

Hasta hoy la vegetación soltaba fibra, semillas y caña, pero no servían para nada. La ruta del prototipo (`ESTADO_Y_RUTA_PROTOTIPO_2026-11-16.md`, etapa 3.1) pide un crafteo mínimo de tres recetas para que recolectar tenga sentido:

| Etapa | Receta | Costo | Efecto | Estado |
|---|---|---|---|---|
| 1 | **Vendas de fibra** | 3 fibras de pasto | Recuperas el 30 % de tu vida en 4 s. Recarga de 15 s. | ✅ en beta (1-12) |
| 2 | Cebo de semillas | semillas silvestres | Ayuda a domar | ⚪ por hacer |
| 3 | Flechas de caña | caña de matorral | Ataque a distancia | ⚪ por hacer |

## Cómo se juega (etapa 1)

- Corta pasto con tu arma: la fibra cae al suelo y se recoge al pasar.
- Cuando llevas fibra, aparece un botón redondo **✚ VENDA** debajo de las dos ranuras de habilidad. El número verde dice **cuántas vendas alcanzan** con tu fibra (3 fibras = 1 venda).
- Tócalo (o la tecla **V**): gastas 3 fibras y recuperas el 30 % de tu vida en 4 segundos, en ocho tramos (salen números verdes). El corazón de la barra de vida se pone verde mientras te curas.
- La primera vez que te alcanza para una venda, un aviso explica la receta.
- No se gasta nada si: tu vida está llena, te estás vendando, la venda está en recarga, estás enredado o derribado, o te falta fibra. En cada caso un aviso corto dice por qué.
- Si te derriban mientras te vendas, la venda se cae (lo que faltaba no se aplica).
- **Por qué sirve:** la vida del jugador solo se regenera sola después de 6 s sin recibir daño (4 por segundo). Las vendas son para curarse **en plena pelea**.

## Decisiones de diseño

- **La receta se usa en el momento.** No se fabrica un objeto «venda» que haya que guardar: se gasta la fibra y se aplica el efecto. Así no hubo que tocar `beta/game.js` (1,17 MB, minificado), porque el motor solo conserva al cargar los materiales de su propia lista. La fibra ya está en esa lista: lo gastado queda guardado en el celular y en la nube como cualquier otro cambio de la bolsa.
- **Cooperativo:** la curación entra por el mismo camino que las curas de las habilidades del combate «Esencias». En solitario o como anfitrión se aplica directo; como invitado se le pide al anfitrión, que la limita (máximo 25 % de la vida por segundo, entre todas las curas). Si el anfitrión tiene una beta vieja que no acepta curas, el invitado no gasta fibra. Sin el módulo de combate (`?combate=0`) el invitado no puede vendarse; en solitario sí.
- **Instalación:** `crafteo.js` se carga después de `combate.js` y antes de `game.js`. Se engancha al mismo punto donde el motor instala los demás módulos de la beta, así que **solo existe con el almacenamiento aislado de la beta**: nunca toca la partida oficial.
- **Botón:** 48 px, alineado con las ranuras de habilidad (R, G). En pantalla horizontal, si no cabe abajo, va a la izquierda. Se esconde mientras no hayas tenido fibra nunca; una vez conocida la receta queda visible (atenuado en 0) para que se entienda que más fibra son más vendas.

## Números (fáciles de ajustar en `RECETAS`)

`cost: { fibra: 3 }`, `heal: 0.3`, `dur: 4`, `cd: 15`, `ticks: 8`. Comparación: la habilidad «Canto del alba» cura 20 % en 3 s con 18 s de recarga y no gasta materiales.

## Pruebas

- `node --test tests/crafteo/oficio.test.cjs` (16): reglas de la receta, bolsa con valores raros, motivos en orden, que el motor conserve la fibra al guardar, que la vegetación la suelte, orden de carga en `beta/index.html`, instalación única, `?oficio=0`, curación en solitario, recarga, casos sin gasto, cortes (derribo, vida llena, otra partida), camino del combate como anfitrión e invitado, pausa y tecla V.
- `python tests/crafteo/test_oficio_navegador.py 8790` (29, Chromium 412×860 táctil y 860×412): el botón aparece solo con fibra, no tapa otros botones, tocarlo cura 30 de 100 en 4 s, recarga, aviso de la primera vez, la fibra gastada llega a la nube imitada y sigue tras recargar, `?oficio=0`, partida oficial intacta, cooperativo real con la red de prueba del motor (dos pestañas: el invitado gasta su fibra y el anfitrión le aplica 8 tramos de cura) y sin errores de JavaScript.
- **Falta:** probarlo en un Android real y en una sala cooperativa real con dos celulares.

## Etapas siguientes

2. **Cebo de semillas:** dejar un cebo en el suelo que atraiga y calme a las criaturas cercanas para facilitar la doma. Requiere estudiar la doma del motor (cada especie tiene su propio comportamiento).
3. **Flechas de caña:** munición para un ataque a distancia, conectada con el rol «tirador» del combate.
4. Cuando haya varias recetas: un panel «Oficio» con todas, y quizás fabricar por adelantado (esto sí requeriría que el motor guarde objetos nuevos).
