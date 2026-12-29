// I disegni di un piano che si mette via: serranda, scatolone e portinaio. Che cosa c'è a ogni istante lo dice resting.mjs.
import { MARGIN } from './crane.mjs'
import { C, box, frame, tintOfFloor } from './furniture.mjs'
import { boxAt, porterAt } from './resting.mjs'
import { FOOT, PORTER_LOOK, mix, sprite } from './sprites.mjs'

const BOARD = '#c08d52',
  DARK = '#8d6236',
  LIGHT = '#dcb27a'

/** La serranda su una finestra, sulla tela del piano: scende da sopra. */
export function drawShutter(ctx, x, y, w, h, shut) {
  const down = Math.round(h * shut)
  if (!down) return
  box(ctx, x, y, w, down, '#93a19e')
  for (let j = down - 1; j >= 0; j -= 3) box(ctx, x, y + j, w, 1, '#5d6b68')
}
function drawBox(ctx, b, wall) {
  const x = Math.round(b.x),
    y = Math.round(b.y),
    w = Math.round(b.w),
    h = Math.round(b.h),
    s = b.folded
  frame(ctx, x, y, w, h, mix(wall[2], BOARD, Math.min(1, s * 1.5)))
  // le pieghe: il piano si chiude a fisarmonica
  if (s < 0.95)
    for (let i = 1; i < 6; i++) {
      const at = x + Math.round((w * i) / 6)
      box(ctx, at, y + 1, 1, h - 2, i % 2 ? DARK : LIGHT)
    }
  else {
    box(ctx, x + 1, y + 1, w - 2, 2, LIGHT)
    box(ctx, x + (w >> 1) - 3, y + 1, 6, h - 2, '#e8d3a4')
    box(ctx, x + 4, y + h - 8, 7, 4, wall[1])
  }
  // le alette in cima si abbassano per ultime
  const flap = Math.round(9 * (1 - Math.max(0, s - 0.5) * 2))
  if (s > 0.3 && flap > 0)
    for (const [fx, lean] of [
      [x, -1],
      [x + w - 8, 1],
    ])
      for (let j = 0; j < flap; j++) box(ctx, fx + lean * (j >> 1), y - j, 8, 1, j === flap - 1 ? C.ink : LIGHT)
}
/**
 * Un fotogramma. La tela sporge di MARGIN sopra e sotto il piano, e il suo bordo di sotto è quello della riga: lì lo scatolone
 * scompare. `alone` è la versione in fretta, senza portinaio; `back` la riapertura.
 */
export function drawStow(ctx, { t, floor, tall, alone, back }) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.save()
  ctx.translate(0, MARGIN)
  const bottom = tall + MARGIN,
    b = boxAt(t, tall, bottom),
    a = alone ? null : porterAt(t, tall, bottom, back)
  if (b) drawBox(ctx, b, tintOfFloor(floor).wall)
  if (a) {
    const x = Math.round(a.x),
      y = Math.round(a.y)
    if (a.cord !== undefined) {
      box(ctx, x + 10, 4, 1, 14 + Math.round(a.cord * 12), '#e8efed')
      box(ctx, x + 9, 17 + Math.round(a.cord * 12), 3, 3, '#d8443a')
    }
    ctx.drawImage(sprite(PORTER_LOOK, { pose: a.pose, dir: a.dir, frame: a.frame }), x - FOOT.x, y - FOOT.y)
  }
  ctx.restore()
}
