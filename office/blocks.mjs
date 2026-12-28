// Come la stanza sta nella pagina: intera, o su uno schermo stretto in due metà una sotto l'altra. Funzioni pure.
import { HEIGHT, WIDTH } from './plan.mjs'

/** Dove si taglia la stanza: lì passa il muro fra due zone, e più in basso il varco fra due scrivanie. */
export const CUT = 352
const GAP = 6
/** Metà dello spazio che un dito vuole attorno a quello che tocca, in pixel della pagina. */
const FINGER = 22

/**
 * I pezzi della stanza: `x` e `w` sulla tela, `left`, `top` e `scale` nella pagina. Il fattore va di quarto in quarto di pixel
 * dello schermo; su schermo largo, sotto una certa misura, si scorre invece di rimpicciolire ancora.
 */
export function blocksOf({ width, height, dpr = 1, phone = false }) {
  const fit = (room, least) => Math.max(least, Math.floor(room * dpr * 4) / 4) / dpr
  if (!phone || width >= WIDTH) {
    const scale = fit(Math.min(width / WIDTH, height / HEIGHT), phone ? 0.25 : Math.ceil(6 * dpr) / 4)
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
