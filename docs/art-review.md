# Revisión del arte — Tabby Lane

Este documento es para ti: guía la revisión del arte de la fase P1 (FR-30). Hasta que no lo apruebes,
el proyecto **no empieza P2** (el agente que lo intente escribirá `docs/specs/STOP.md` y se parará).

## Cómo abrir la vista previa

1. En la carpeta del proyecto: `npm ci` (solo la primera vez) y después `npm run dev`.
2. Abre en el navegador la dirección que imprime Vite, normalmente:
   - **http://localhost:5173/tabby-lane/art.html** — todas las hojas de sprites, animaciones,
     tilesets, fondos y rigs, animados a ×1 y ×4, con el informe del validador arriba (debe estar en
     verde: «Validator: no problems»).
   - **http://localhost:5173/tabby-lane/art.html?scene=lobby** — el vestíbulo en movimiento: la
     gata cruza de un lado a otro, la vecina y el mensajero también, y el conserje se gira tras el
     mostrador. El fondo tiene paralaje y las columnas y la planta del primer plano pasan por
     delante de los personajes.
   - Atajos de la página: `?only=cat` (o `human`, `concierge`, `lobby`, `desk`…) filtra;
     `?frame=3` congela todas las animaciones en el fotograma 3. Teclas: Espacio pausa, `,` y `.`
     avanzan o retroceden un fotograma, `1` `2` `3` cambian el fondo (claro, oscuro, escena).
3. Si no puedes ejecutar nada, mira las capturas de `docs/art-review/` (lista más abajo).

## Qué juzgar

1. **La gata (identidad y animación).** ¿Es *esta* gata: atigrada naranja, pecho crema, la oreja
   con muesca? ¿Se lee bien a tamaño real (×1)? ¿Es la misma en todos los fotogramas, sin
   parpadeos de tamaño o color? ¿Se entiende hacia dónde mira, también a la izquierda? ¿El ciclo de
   caminar, sigilo, salto, caída, caja, zarpazo, fallo y celebración tienen buena pinta?
2. **Las personas.** Un cuerpo base y tres vigilantes: el conserje (gorra con visera alta y trenza
   dorada), la vecina (moño gris, rebeca) y el mensajero (gorra baja, paquete). ¿Se distinguen a
   ×1 por la silueta y no solo por el color? ¿Las proporciones (cabeza grande, piernas cortas)
   te gustan junto a la gata?
3. **El vestíbulo.** ¿La gata y las personas destacan sobre el fondo? ¿El primer plano (columnas,
   planta grande) pasa *por delante* de la gata? ¿Los escondites (caja de cartón, planta, cesto de
   la colada, cochecito) se leen como sitios donde cabe la gata, con una abertura clara? ¿El
   ascensor, el mostrador, los buzones, el tablón y las lámparas se entienden a primera vista?
4. **El estilo en conjunto.** Paleta cálida de 32 colores, contornos de 1 px en personajes y
   objetos, luz desde arriba a la izquierda, sin ruido. ¿Te parece acogedor y coherente? Los
   fondos son oscuros a propósito (para que el pelaje naranja y los personajes destaquen); la luz
   viene de los personajes, las lámparas y las ventanas.

## Capturas (en `docs/art-review/`)

| Qué | Archivos |
|---|---|
| Gata, un fotograma de cada animación (×4) | `cat-idle.png`, `cat-walk-0.png` … `cat-walk-5.png`, `cat-sneak.png`, `cat-jumpUp.png`, `cat-fall.png`, `cat-land.png`, `cat-crouch.png`, `cat-hideBox.png`, `cat-paw.png`, `cat-fail.png`, `cat-cheer.png` |
| Persona base | `human-human-<animación>.png` (`idle`, `walk-0` … `walk-3`, `turn`, `notice`, `carry`) |
| Los tres vigilantes | `human-concierge-*.png`, `human-neighbour-*.png`, `human-courier-*.png`; en tamaño real: `human-<variante>-idle-x1.png` |
| Fondo del vestíbulo (960 × 272, todas las capas) | `lobby-background.png` |
| Escena de demostración (dos capturas 30 pasos aparte, la gata detrás de la columna, la gata junto al ascensor) | `lobby-demo-1.png`, `lobby-demo-2.png`, `lobby-demo-column.png`, `lobby-demo-lift.png` |
| Objetos del vestíbulo (×4) | `prop-desk-still.png`, `prop-lift-closed.png`, `prop-lift-opening.png`, `prop-lift-open.png`, `prop-plant-still.png`, `prop-laundryBasket-still.png`, `prop-pram-still.png`, `prop-cardboardBox-still.png`, `prop-trolley-still.png`, `prop-can-shine.png`, `prop-mailboxes-still.png`, `prop-lamp-glow.png` |

Las capturas las genera `npm run e2e` (solo Chromium de escritorio las guarda aquí).

## Cómo decidir

- **Aprobar.** Añade a `docs/specs/DECISIONS.md` una entrada con un encabezado `###` que contenga
  «Art spike approved», por ejemplo:

  ```markdown
  ### #NN — Art spike approved
  - **Date:** AAAA-MM-DD · **Who:** user
  - **Decision:** el arte de P1 está aprobado; se puede empezar P2.
  ```

  Después lanza `python tools/orchestrate.py` para seguir con P2–P5.
- **Pedir cambios.** Dime qué cambiar (por ejemplo «la gata más rechoncha», «el fondo más claro»).
  Cada cambio se añade como una subtarea nueva `P1.S7`, `P1.S8`… con su entrada en `DECISIONS.md`, y
  se vuelve a revisar. No hace falta cambiar nada más: la entrada de aprobación solo se escribe
  cuando estés conforme.
