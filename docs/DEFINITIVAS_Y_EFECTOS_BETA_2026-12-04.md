# Torre Multiversal · Definitivas y motor de efectos (beta)

**Fecha:** 4-12-2026 · **Diseñó, programó y probó:** Claude · **Pidió:** Yonnah (director)
**Archivos:** `beta/efectos.js` (nuevo), `beta/definitivas.js` (nuevo), `beta/combate.js` (Meteoro), `beta/index.html` (carga y versiones).
**Interruptores:** vienen encendidos en `/beta/`. `?efectos=0` apaga el motor de efectos (todo vuelve a como estaba). `?definitiva=0` apaga las Definitivas. El juego oficial (raíz) no cambia y `beta/game.js` no se toca.

> Pedido (4-12, con un video de referencia): «Así es como quiero que se vean los poderes y las habilidades de nuestro juego». Y después: «Él tiene que ver exactamente lo mismo que yo, igual de exagerado, porque si no pierde potencia e impacto. Que se note que alguien utilizó una habilidad especial o una última».

---

## 1. Qué hace que la magia del video se sienta así

1. **Un círculo de runas avisa que viene algo grande.** Rojo sobre la pantalla, rosado en el cielo o dorado en el suelo.
2. **Pausa y después el golpe.** El mago levanta el bastón, todo se detiene medio segundo y recién ahí cae el sol.
3. **Tamaño exagerado.** Un eclipse, una esfera de rocas o un sol que tapa el cielo.
4. **La luz se adueña de la pantalla.** Todo se tiñe de un color, con rayos de luz y un destello al impactar.
5. **El mundo queda marcado.** El suelo se parte, el pasto se quema, el fuego se esparce y queda un cráter.

Nada de eso depende de que el juego sea 3D: todo se llevó a nuestro pixel art.

## 2. Decisiones de Yonnah (4-12)

- **Definitivas:** se cargan peleando y salen cada uno o dos minutos, con todo el cine. La primera es **Zenith**.
- **Se pueden combinar roles (12:07):** cualquier personaje puede usar cualquier Definitiva; el rol que tiene afinidad con ella la potencia (+20 % de daño y se carga un 25 % más rápido). Hoy todos llevan el Zenith y el mago tiene la afinidad.
- **Rumbo del árbol (12:02, por definir el detalle):** las Definitivas se desbloquean con puntos en el árbol de habilidades, en escuelas de magia (fuego, trueno, agua, tierra, aire, divino…). Ver la sección 9.
- **El compañero ve exactamente lo mismo**, igual de exagerado (tinte, cine, título, temblor, destello). Si hace falta, se aleja.
- **Las habilidades normales** (como el Meteoro, cada 14 s) se ven mejor, pero **sin tomar la pantalla**. Así la Definitiva sigue siendo especial.

## 3. Zenith (Definitiva de fuego · afinidad: mago)

> Apagas el sol, lo encierras en un círculo de runas y lo dejas caer.

| Momento | Qué pasa |
|---|---|
| 0 s | Barras de cine, título **ZENITH**, HUD atenuado. Bajo el objetivo se dibuja un círculo de runas dorado (anillos, runas que giran, hexagrama) y otro pequeño bajo el mago. El mundo se apaga y se tiñe de morado. La cámara se mueve para que entren el círculo y el cielo. Zumbido grave que crece y temblor suave. |
| 0,2 s | En el cielo aparece un eclipse (disco negro, corona y destellos) con haces de luz que bajan al círculo. El círculo sigue al objetivo. |
| 0,95 s | **Silencio:** el zumbido se corta y todo se detiene un instante (en solitario el mundo se congela 0,3 s). El círculo queda fijo. |
| 1,25 s | El eclipse se enciende y se vuelve un sol. Destello corto, la luz pasa a naranja y el sol empieza a caer, cada vez más grande, soltando brasas. |
| 1,85 s | **Impacto:** destello blanco, onda que deforma la pantalla, temblor fuerte, bola de fuego, dos ondas en el suelo, 30 escombros con pasto, humo, brasas, cráter con grietas de lava y un campo de llamas que se esparce. Luz naranja que ilumina todo alrededor. |
| 2,65 s | Termina el cine. El tinte se va en 1,5 s. El fuego sigue ardiendo unos 6 s y el cráter se enfría durante 11 s (dura 22 s en total). |

**Reglas:**
- **Para todos los roles.** El mago tiene afinidad: +20 % de daño y carga un 25 % más rápida (★ en el botón).
- **Daño:** 120 × el poder del personaje, +2 % por nivel (+20 % con afinidad). Nunca pasa el tope que acepta el anfitrión: 260, +2 % por nivel.
- **Área:** círculo de 3,4 de radio, centrado en tu objetivo (alcance 9). Si no hay objetivo, cae 5 pasos adelante.
- **Daño por distancia:** completo en el centro (hasta el 55 % del radio) y 72 % en el borde.
- **Efecto:** aturde 1,2 s y deja el suelo ardiendo 6 s (9 × poder por segundo).
- **Carga:** de 0 a 100, se gana peleando y vuelve a 0 al lanzarla. Peleando sin parar se llena en alrededor de un minuto. Con caminatas y pausas, cada uno o dos minutos. Solo golpeando tarda casi el doble: premia pelear bien.

| Acción | Carga |
|---|---|
| Golpe del arma | +0,6 |
| Golpe de habilidad | +0,25 |
| Lanzar habilidad | +2,5 |
| Vencer | +2,5 |
| Élite | +10 |

La carga **no se guarda** al cerrar el juego (empieza en 0 en cada sesión), así no cambia el formato del guardado.

## 4. Meteoro (habilidad del mago, cada 14 s)

Mismo daño, área y tiempos de antes. Ahora trae:
- un círculo de runas de fuego,
- una luz naranja que baja con el meteoro y brasas,
- explosión, onda, 10 escombros, humo, un cráter pequeño y llamas mientras arde el suelo.

**Sin tinte ni cine:** eso queda para las Definitivas.

## 5. Cooperativo

- **Mensaje nuevo** `['xu', definitiva, x0, y0, xObjetivo, yObjetivo, idObjetivo, semilla]`. Los demás jugadores del mismo mapa reproducen **la misma coreografía**. Con la misma semilla, los escombros, las llamas y las runas caen igual en todos los celulares.
- **Aviso en el título:** quien la lanza ve «DEFINITIVA»; los demás ven «YONNAH USÓ SU DEFINITIVA».
- **Daño:** solo lo aplica quien la lanza, por el mismo camino de las habilidades. Si es el invitado, el anfitrión valida cada golpe (tope de daño, distancia y ritmo).
- **Anti-abuso:** si el mismo jugador manda otra antes de 4 s, los demás no repiten el cine. Mientras se ve una Definitiva (propia o ajena) no se carga ni se lanza otra encima.

## 6. Motor de efectos (`beta/efectos.js`)

Herramientas que cualquier habilidad puede usar. Todo se dibuja por código, en la rejilla de 16 px por unidad y con el tramado 4×4 del motor:

| Pieza | Para qué |
|---|---|
| Círculo de runas | Aviso de área: se dibuja solo, gira y late. Dos estilos: completo (Definitivas) y sencillo (habilidades). |
| Cielo | Eclipse que se enciende y se vuelve sol, con corona, destellos y llamas en el borde. |
| Haces de luz | Columnas de luz del cielo al suelo. |
| Bola de fuego | Crece, sube y termina en humo que se deshace. |
| Onda en el suelo | Anillo que se expande. |
| Cráter | Suelo quemado con grietas de lava que se enfrían. |
| Campo de llamas | Llamas animadas (4 cuadros) que se encienden desde el centro hacia fuera. |
| Escombros, brasas y humo | Trozos de suelo con pasto que saltan y rebotan, chispas que suben y nubes que se deshacen. |
| Luz | Oscurece el ambiente (eclipse) y suma luces de color que iluminan el mundo de verdad (las mismas 8 luces del motor). |
| Filtro final | Tinte de 3 colores que se adueña del mundo, destello y onda que deforma la pantalla, dentro del filtro del motor (se agrega a su sombreador al iniciar). Si el motor cambiara ese sombreador, el filtro se desactiva solo y lo demás sigue funcionando. |
| Cámara | Temblor por «trauma» y paneo hacia el impacto, siempre en múltiplos de 1 px. |
| Cine | Barras negras, título grande y HUD atenuado. |
| Sonido | Sintetizado con el audio del motor y su volumen de efectos: acorde al lanzar, zumbido, encendido, caída, explosión y crepitar. |

**Cuidado con el celular:**
- Los sombreadores se precompilan al entrar, así el primer Zenith no se traba.
- Hay un máximo de 360 piezas a la vez.
- Con «reducir movimiento» activado en el celular, el temblor baja a la cuarta parte y el destello a menos de la mitad.

## 7. Fichas para el mapa del HUD

| Elemento | Zona | Qué abre o hace | Cuándo aparece | Anfitrión / invitado / solitario |
|---|---|---|---|---|
| Botón de Definitiva (`#tm-ult`, 66 px) | F, a la izquierda de las dos habilidades | Tocar: lanzar (tecla Y). Anillo que se llena con la carga; brilla y dice LISTA cuando está llena; ★ si tu rol tiene afinidad | Siempre en juego (todos los roles) | Cada uno tiene la suya |
| Aviso «¡DEFINITIVA LISTA!» | D (el aviso de habilidades) | Nada | Al llenarse la carga | Igual para todos |
| Barras de cine (`#tm-cine`) | Arriba y abajo | Nada; el HUD queda atenuado | Durante una Definitiva (unos 2,7 s) | Igual para todos en el mismo mapa |
| Título (`#tm-cine-title`) | Centro abajo (70 %) | Nombre de la Definitiva y quién la usó | Durante una Definitiva | Igual para todos |

## 8. Pruebas

| Suite | Resultado |
|---|---|
| `node --test tests/*/*.test.cjs` | 158 de 158 (13 nuevas en `tests/definitivas/reglas.test.cjs`) |
| `tests/definitivas/test_navegador.py` | 27 de 27 en Chromium del tamaño de un celular |
| `tests/expedicion/test_navegador.py` | 28 de 28 |
| `tests/crafteo/test_oficio_navegador.py` | 29 de 29 |
| `tests/beta-sync/test_dos_celulares.py` | 28 de 28 |

La prueba del navegador cubre:
- **Botón y carga:** el espadachín también lo tiene (sin afinidad), no tapa otros botones, la carga sube al vencer una criatura propia y con el mago sube un 25 % más rápido.
- **Zenith completo:** no se lanza sin carga; luz, tinte, encuadre, destello, daño a las 3 criaturas del círculo, cráter, fuego y vuelta a la normalidad.
- **Meteoro** sin cine.
- **Interruptores** `?efectos=0` y `?definitiva=0`.
- **Cooperativo:** el anfitrión ve lo mismo, el daño del invitado llega validado y el cine no se repite en 4 s.
- **Rendimiento:** 0,15 ms por cuadro en promedio en el procesador, con un máximo de 152 piezas a la vez.

**Pendiente:** probarlo en un Android real y en una sala cooperativa real.

## 9. Lo que sigue (propuestas, por decidir con Yonnah)

**Árbol de escuelas (idea de Yonnah):** un tronco común por rol (lo de hoy: daño, defensa, recarga) y escuelas que terminan en su Definitiva (unos 12 puntos cada una; con los 49 puntos del nivel 50 se completan 3 o 4). Se pueden desbloquear varias y se equipa una. Cada elemento potencia las habilidades de su elemento. Las escuelas son de todos: el rol principal las potencia (afinidad) pero no impide usar las de otros.

**Mago, maestro de los elementos:** Fuego (Zenith) · Trueno (Juicio del cielo) · Agua (Diluvio) · Tierra (Fractura) · Viento (Ojo del huracán) · Luz (Juicio divino) · Sombra (Luna roja).

Afinidades propuestas para los otros roles (una escuela propia y dos elementos; cualquiera puede usarlas, el rol las potencia):

| Rol | Escuela propia | Elemento 1 | Elemento 2 |
|---|---|---|---|
| Espadachín | Acero: Corte del horizonte | Fuego: Hoja del fénix | Trueno: Mil relámpagos |
| Arquero / pistolero | Precisión: un disparo que cruza la pantalla | Viento: Lluvia de estrellas | Agua: Invierno eterno |
| Curandero | Naturaleza: Jardín sagrado | Luz: Amanecer (levanta a los abatidos) | Agua: Fuente de vida |
| Defensor | Bastión: Fortaleza inmortal | Tierra: Muralla del mundo | Luz: Égida para el grupo |
| Asesino | Veneno: Plaga | Sombra: Luna roja | Viento: Danza del vendaval |
| Invocador / domador | Bestias: Estampida | Tierra: Despertar del bosque | Sombra: Hueste espectral |

Colores fijos por elemento en todo el juego: fuego naranja, trueno celeste, agua azul, tierra ocre, viento verde claro, luz dorado y sombra rojo.

También el **fuego que quema el pasto de verdad** (con la vegetación) y que vuelve a crecer después.
