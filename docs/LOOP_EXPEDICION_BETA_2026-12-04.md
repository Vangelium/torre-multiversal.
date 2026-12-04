# Torre Multiversal · Loop de expedición (beta)

**Fecha:** 4-12-2026 · **Diseñó, programó y probó:** Claude · **Pidió:** Yonnah (director), el 29-11
**Archivos:** `beta/expedicion.js` (nuevo), cambios pequeños en `beta/game.js`, `beta/index.html` y `beta/character-sync.js`.
**Interruptor:** viene encendido en `/beta/`; `?exp=0` lo apaga. El juego oficial (raíz) no cambia.
**Base:** commit `3f8585e` (vendas de fibra publicadas el 1-12).

> Pedido: «ya tenemos bastante construido; ahora hay que crear los loops del juego (batallas, recolección, crafteo, granja) y afinarlos para que sean entretenidos y den ganas de jugar todo el día». Empezamos por el loop de expedición.

---

## 1. La idea en una frase

**Sales con una meta, peleas y recolectas, vuelves a tu refugio, preparas y refuerzas, cosechas, y sales de nuevo más fuerte y más lejos.** Cada pieza le da a la siguiente lo que necesita:

```
pelear ──► botín de criaturas ──┐
                                 ├─► mesa de trabajo ─► consumibles y refuerzos ─► llegas más lejos
recolectar ─► fibra, caña, semillas ┘                                                    │
     │                                                                                   ▼
     └─► semillas de especies ─► huerto ─► pétalos, fibra, caña ─► recetas mejores   criaturas nuevas
```

## 2. Ritmo que buscamos (y cómo se cumple)

| Cada… | Qué pasa | De dónde sale |
|---|---|---|
| 20–40 segundos | Algo cae al suelo y vuela a tu bolsa | 55 % por criatura (70 % de noche), nunca más de 4 vencidas seguidas sin nada |
| 3–6 minutos | Algo nuevo se puede hacer | Receta descubierta, refuerzo alcanzable, cosecha lista |
| 15–30 minutos | Un salto que se nota | Refuerzo de nivel nuevo, especie nueva en el herbario, surco nuevo |

**Tres metas siempre a la vista:** cercana (la mesa dice «te faltan 2 quitinas»), mediana (el siguiente refuerzo) y lejana (herbario completo, refuerzos V, el Rey Slime).

**Ganas sanas, sin trampas:** nada castiga por no entrar. Las plantas crecen solo mientras el juego está abierto y sin pausa (cuenta el tiempo de juego, no el reloj del celular).

## 3. Botín de criaturas (personal)

- Al vencer una criatura en la que participaste (le pegaste o estabas a menos de 7 pasos), **tu** celular decide tu botín. En cooperativo cada jugador recibe el suyo: nadie le quita nada a nadie.
- Cae con un pequeño salto y un brillo del color de su rareza, y vuela solo a tu bolsa.
- Los élites sueltan 3 de su material, además de su fragmento.
- Tope de 99 por material (el del motor). En la bolsa aparecen en un grupo nuevo: «Botín de criaturas».

| Material | Rareza | Quién lo suelta | Dónde |
|---|---|---|---|
| Rocío | Común | Gotita | Valle del Alba |
| Vellón | Común | Lanudo | Valle del Alba |
| Quitina | Común | Escarabajo | Valle del Alba |
| Cera | Común | Avispa | Valle del Alba |
| Pluma | Común | Búho, halcón, buitre | Valle (de noche), Pradera, Dunas |
| Pelaje | Poco común | Liebre, tejón | Pradera (Torre) |
| Savia | Poco común | Retoño | Pradera (Torre) |
| Colmillo | Poco común | Jabalí, zorro | Bosque de Ámbar (Torre) |
| Espora | Poco común | Seta | Bosque de Ámbar (Torre) |
| Bellota de ámbar | Poco común | Bellotero | Bosque de Ámbar (Torre) |
| Piel de escarcha | Rara | Lobo, armiño | Tundra (Torre) |
| Cristal de escarcha | Rara | Gólem, espíritu | Tundra (Torre) |
| Púa de ceniza | Rara | Escorpión, gusano | Dunas (Torre) |
| Brasa viva | Rara | Salamandra | Dunas (Torre) |

El limo no suelta material propio: ya suelta el gel del ritual del Rey. El conejo sigue sin soltar nada (es parte de su misterio).

Cada material lleva sus cinco propiedades de 0 a 5 (Energía, Reactividad, Cohesión, Magia, Conservación), como pidió la auditoría económica, para usarlas cuando llegue la economía.

## 4. El refugio

A unos 10 pasos del campamento del Valle del Alba, en un lugar elegido siempre igual a partir del mapa:
- **Cabaña** de madera con techo de paja, ventana que se enciende de noche y humo en la chimenea. Es sólida: no se atraviesa.
- **Mesa de trabajo** (USAR): preparar, reforzar y ver tu bolsa.
- **Huerto** (USAR): surcos para plantar.
- Marca en el mapa. La primera vez que te acercas, un cartel te presenta el refugio.

En cooperativo cada uno ve y usa su propio refugio en el mismo lugar (su mesa, su huerto).

## 5. Mesa de trabajo

### Preparar (consumibles, hasta 9 de cada uno)

| Consumible | Receta | Efecto |
|---|---|---|
| Ungüento de savia | 1 savia + 2 pétalos + 2 fibra | Cura el 55 % de tu vida en 3 s y luego 1,5 de vida por segundo durante 20 s |
| Tónico de furia | 2 cera + 1 rocío + 1 semilla silvestre | +15 % de daño durante 2 min |
| Tónico de coraza | 2 quitina + 1 rocío + 1 caña | Recibes un 15 % menos de daño durante 2 min |
| Tónico del cazador | 1 pluma + 2 pétalos + 1 rocío | +20 % de probabilidad de botín durante 3 min |

La **venda de fibra** no está en la mesa: es del Oficio publicado el 1-12 (`beta/crafteo.js`) y sigue exactamente igual (3 fibras, cura el 30 % en 4 s, 15 s de espera, se hace al momento).

Una receta se descubre la primera vez que consigues alguno de sus ingredientes. Se puede preparar de a uno, de a tres o el máximo.

### Refuerzos (6 ranuras, niveles I a V)

Refuerzan la **ranura**, no la pieza: puedes cambiar de arma o de rol sin perder lo ganado. Solo funcionan si llevas algo puesto en esa ranura.

| Ranura | Por nivel | Material I–II | III | IV–V |
|---|---|---|---|---|
| Arma | +5 % de daño | Quitina | Colmillo | Púa de ceniza |
| Torso | −4 % de daño recibido | Vellón | Pelaje | Piel de escarcha |
| Cabeza | +2 % de crítico | Pluma | Espora | Cristal de escarcha |
| Manos | +10 % de daño crítico | Cera | Bellota de ámbar | Brasa viva |
| Pies | +0,3 de vida por segundo | Rocío | Savia | Cristal de escarcha |
| Capa | +4 % de esencias | Pluma | Pelaje | Brasa viva |

| Nivel | Costo (A = material I–II, B = III, C = IV–V) |
|---|---|
| I | 4 A + 3 fibra |
| II | 8 A + 3 caña |
| III | 5 B + 4 A |
| IV | 5 C + 3 B + 1 fragmento de élite |
| V | 8 C + 5 B + 2 fragmentos de élite |

Los niveles I y II se logran en el valle; el III pide subir a la Torre; el IV y el V piden biomas lejanos y élites. Todos los bonos respetan los topes del combate.

## 6. Huerto

- Empieza con **6 surcos**. Cada 5 especies nuevas en el **herbario** se abre otro surco (hasta 12).
- Se planta cualquiera de las 31 especies con su semilla. Crece mientras juegas: pasto 4 min, flor 7 min, matorral 10 min (+30 % las de biomas lejanos).
- Etapas visibles: sembrado, brote, crecida y madura (con brillo).
- Cosecha: pasto → 4 fibra + 2 semillas; flor → 3 pétalos + 2 semillas; matorral → 3 caña + 1 fibra + 1 semilla.
- Los **pétalos** solo salen del huerto: son la llave de las recetas buenas. Así el huerto alimenta a las expediciones.

## 7. Un solo botón ✚ para curarse y usar consumibles

Usa el botón ✚ del Oficio (el de la venda). No se agrega un segundo botón.

- **Tocar:** usa lo elegido. Si no has elegido nada, es la venda, como hoy.
- **Mantener pulsado:** se abre una lista con la venda y tus consumibles. Lo que eliges queda en el botón con su ícono, su nombre corto y cuántos te quedan.
- **Teclado:** **V** usa lo elegido, **X** pasa al siguiente.
- Cuando se acaba un consumible, el botón vuelve solo a la venda.
- La primera vez que preparas algo, un aviso te enseña a mantener pulsado.
- Los efectos activos (furia, coraza, cazador, ungüento) se ven como íconos pequeños con su tiempo, a la izquierda del botón.
- Si el Oficio está apagado (`?oficio=0`), la expedición muestra su propio botón con las mismas reglas.

## 8. Cooperativo y guardado

- Botín personal en cada celular (igual que las esencias).
- Las curas del invitado pasan por el anfitrión (el mismo camino de las curas de habilidades).
- La coraza y el refuerzo de torso llegan al anfitrión con el mismo aviso que ya usa el árbol de habilidades.
- El refugio y sus obstáculos se calculan igual en todos los celulares. La huella del mundo no cambia (se calcula antes de poner la cabaña).
- Guardado en `progress.expedicion` (validado por el motor) y los materiales en `progress.materials`.
- **Nube:** el reloj del huerto cuenta igual que el reloj del juego. No marca la partida como cambiada; viaja con los guardados que el motor ya hace cada 10 s. La nube lo ignora al comparar versiones, igual que el reloj del motor, así un celular encendido sin jugar no sube versiones nuevas ni crea conflictos falsos.

## 9. Pruebas

| Suite | Resultado |
|---|---|
| `node --test tests/*/*.test.cjs` | 145 de 145 (21 nuevas de la expedición) |
| `tests/expedicion/test_navegador.py` | 28 de 28 (solo, botón ✚ compartido, nube, segundo celular, `?exp=0`, `?oficio=0`, cooperativo) |
| `tests/crafteo/test_oficio_navegador.py` | 29 de 29 (la venda sigue igual) |
| `tests/beta-sync/test_dos_celulares.py` | 28 de 28 (guardado en la nube entre dos celulares) |

Costo por cuadro: unos 0,04 ms en un computador normal.

## 10. Lo que queda para después

Cofre de almacenaje, piedra de regreso, comida cocinada para compañeras, decoración del refugio y la economía (Vivas, mostrador y encargos). Las siguientes etapas del Oficio (cebo de semillas y flechas de caña) se pueden sumar a la misma mesa y al mismo botón ✚.
