// Come la stanza sta nella pagina: accanto al palazzo, intera da sola, o in due metà una sotto l'altra. Funzioni pure.
import { HEIGHT, WIDTH } from './plan.mjs'

/** Dove si taglia la stanza: lì passa il muro fra due zone, e più in basso il varco fra due scrivanie. */
export const CUT = 352
const GAP = 6,
  /** Il palazzo, e l'intestazione, della pagina larga; sotto 1,5 lì la stanza non si rimpicciolisce più. */
  TOWER = 292,
  BAR = 41,
  LEAST = 1.5,
  /** Quanti pixel del bordo si possono perdere, fra destra e sinistra, per non rimpicciolire: lì non c'è niente da leggere. */
  TRIM = 10
/**
 * Che pagina ci vuole: `wide`, palazzo e stanza affiancati; `small`, uno schermo basso e largo dove si vede tutta la stanza e
 * niente scorre; `phone`, una cosa per volta e la pagina scorre. Un telefono girato (`touch`) resta com'è se la stanza ci sta
 * già in larghezza: lì servono i pulsanti grandi e l'elenco.
 */
export function viewOf({ width, height, touch = false }) {
  const beside = width >= TOWER + WIDTH * LEAST && height >= BAR + HEIGHT * LEAST,
    turned = touch && width > 700 && width <= 1000 && height <= 480
  if (!beside && !turned && height <= 620 && width >= height * 1.2) return 'small'
  return width <= 700 || (width <= 1000 && height <= 480) ? 'phone' : 'wide'
}
/**
 * La stanza intera, la più grande che ci sta. Se manca un soffio a una misura intera si tolgono pochi pixel ai lati, meno a
 * destra dove finiscono le cifre dei crediti; se la si passa di poco ci si ferma lì: i disegni restano netti. Se no `smooth`: i
 * pixel si mescolano, invece di saltarne qualcuno.
 */
function wholeRoom(width, height, dpr) {
  const w = Math.floor(width * dpr + 1e-6),
    h = Math.floor(height * dpr + 1e-6),
    fit = Math.max(0.1, Math.min(w / WIDTH, h / HEIGHT)),
    up = Math.ceil(fit),
    down = Math.floor(fit),
    sharp = up * HEIGHT <= h && up * (WIDTH - TRIM) <= w ? up : down && fit < down * 1.04 ? down : 0,
    wide = Math.min(w, Math.floor(WIDTH * (sharp || fit) + 1e-6)),
    scale = (sharp || wide / WIDTH) / dpr
  return {
    split: false,
    smooth: !sharp,
    width: wide / dpr,
    height: Math.round(HEIGHT * scale * dpr) / dpr,
    blocks: [{ x: 0, w: WIDTH, left: sharp ? -Math.floor((WIDTH * sharp - wide) * 0.7) / dpr : 0, top: 0, scale }],
  }
}
/** Metà dello spazio che un dito vuole attorno a quello che tocca, in pixel della pagina. */
const FINGER = 22

/**
 * I pezzi della stanza: `x` e `w` sulla tela, `left`, `top` e `scale` nella pagina. Il fattore va di quarto in quarto di pixel
 * dello schermo; su schermo largo, sotto una certa misura, si scorre invece di rimpicciolire ancora.
 */
export function blocksOf({ width, height, dpr = 1, phone = false, small = false }) {
  if (small) return wholeRoom(width, height, dpr)
  const fit = (room, least) => Math.max(least, Math.floor(room * dpr * 4) / 4) / dpr
  if (!phone || width >= WIDTH) {
    const scale = fit(Math.min(width / WIDTH, height / HEIGHT), phone ? 0.25 : Math.ceil(LEAST * 4 * dpr) / 4)
    return { split: false, width: WIDTH * scale, height: HEIGHT * scale, blocks: [{ x: 0, w: WIDTH, left: 0, top: 0, scale }] }
  }
  let top = 0
  const blocks = [
    [0, CUT],
    [CUT, WIDTH - CUT],
  ].map(([x, w]) => {
    const scale = fit(width / w, 0.25),
      block = { x, w, left: Math.floor((width - w * scale) / 2), top, scale }
    top += HEIGHT * scale + GAP
    return block
  })
  return { split: true, width, height: top - GAP, blocks }
}
/**
 * I piani in fila sotto la stanza, in `height` pixel: quante colonne, quante righe e alte quanto. `tall` ha due righe di testo
 * per piano. Se non ci stanno tutti la fila scorre; `rows` zero vuol dire che non c'è posto.
 */
export function stripOf({ width, height, count }) {
  const columns = Math.max(2, Math.min(count, Math.floor(width / 150))),
    lines = Math.ceil(count / columns),
    tall = lines * 42 <= height,
    row = tall ? 42 : Math.max(21, Math.min(26, Math.floor(height / lines)))
  return { columns, tall, row, rows: Math.max(0, Math.min(lines, Math.floor(height / row))) }
}
const blockAt = (layout, x) => layout.blocks.findLast(b => x >= b.x) ?? layout.blocks[0]
/** Da un punto della tela alla pagina. */
export function toPage(layout, { x, y }) {
  const b = blockAt(layout, x)
  return { x: b.left + (x - b.x) * b.scale, y: b.top + y * b.scale }
}
/** Un rettangolo della tela nella pagina; la misura è quella del pezzo dove sta il suo centro. */
export function boxToPage(layout, { x, y, w, h }) {
  const b = blockAt(layout, x + w / 2)
  return { x: b.left + (x - b.x) * b.scale, y: b.top + y * b.scale, w: w * b.scale, h: h * b.scale }
}
/** Il punto della tela toccato sul pezzo `index`, a `px`, `py` dal suo angolo. */
export const toRoom = ({ blocks }, index, px, py) => ({
  x: blocks[index].x + px / blocks[index].scale,
  y: py / blocks[index].scale,
  scale: blocks[index].scale,
})
/** L'elemento più vicino al dito, se è abbastanza vicino: quelli piccoli si prendono anche toccando lì accanto. */
export function nearest(targets, { x, y, scale }) {
  let best = null
  for (const { id, box } of targets) {
    const reach = Math.max(0, FINGER - (Math.min(box.w, box.h) * scale) / 2),
      dx = Math.max(box.x - x, 0, x - box.x - box.w) * scale,
      dy = Math.max(box.y - y, 0, y - box.y - box.h) * scale,
      far = Math.hypot(dx, dy)
    if (far <= reach && (!best || far < best.far)) best = { id, far }
  }
  return best?.id ?? null
}
