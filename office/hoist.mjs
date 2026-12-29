// La salita di un piano: l'argano sul tetto cala il gancio, lo sgancia, lo tira su e lo incastra al suo posto nuovo. Gli altri scendono.
import { C, box, frame } from './furniture.mjs'
import { FOOT, WORKERS, sprite } from './sprites.mjs'
import { WIDE } from './wreck.mjs'

/** I momenti, in millesimi di secondo: gancio in fondo, si parte, in cima, incastrato, fine. */
export const RISE = { hook: 450, lift: 700, top: 1950, drop: 2100, end: 2700 }
/** Quanto la tela sporge sopra i piani: il tetto. */
export const ROOF = 30

const clamp = x => Math.max(0, Math.min(1, x)),
  smooth = p => p * p * (3 - 2 * p),
  part = (t, from, to) => clamp((t - from) / (to - from))
/** Quanta strada ha fatto chi sale, da 0 a 1. */
export const raisedAt = t => smooth(part(t, RISE.lift, RISE.top))
/** Quanta ne hanno fatta quelli che gli lasciano il posto. */
export const asideAt = t => smooth(part(t, RISE.lift - 50, RISE.top - 100))
/** Di quanti pixel sta staccato: si sgancia, resta appeso, cade e rimbalza una volta. */
export const hangAt = t =>
  t < RISE.top ? 6 * smooth(part(t, RISE.hook, RISE.lift)) : 6 * (1 - part(t, RISE.top, RISE.drop) ** 2) + 3 * Math.sin(Math.PI * part(t, RISE.drop, RISE.drop + 220))
/** Quanto dondola di lato. */
export const swayAt = t => 2.5 * Math.sin(t / 130) * (hangAt(t) / 6) * (t < RISE.top ? 1 : 0)
/** Dov'è il gancio fra il tetto (0) e il piano (1). */
export const hookAt = t => (t < RISE.drop ? smooth(part(t, 0, RISE.hook)) : 1 - smooth(part(t, RISE.drop + 150, RISE.end)))

/** `top` è dove sta adesso il piano che sale, dall'alto dei piani; `sway` il suo spostamento di lato. */
export function drawHoist(ctx, { t, top, sway }) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const turning = t < RISE.hook || (t > RISE.lift && t < RISE.top) || t > RISE.drop + 150,
    x = Math.round(WIDE / 2 + sway),
    y = Math.round(ROOF - 6 + (top + 6) * hookAt(t))
  // il cavo e la traversa coi due ganci
  box(ctx, WIDE / 2 - 1, 8, 3, Math.max(0, y - 14), C.ink)
  box(ctx, WIDE / 2, 8, 1, Math.max(0, y - 14), '#aebbb9')
  if (hookAt(t) > 0) {
    frame(ctx, x - 45, y - 8, 91, 5, '#f2c230')
    frame(ctx, x - 4, y - 13, 9, 7, '#d8443a')
    for (const side of [-40, 36]) box(ctx, x + side, y - 3, 4, 7, C.ink)
  }
  // l'argano sul tetto, e chi gira la manovella
  const base = ROOF - 4
  frame(ctx, WIDE / 2 - 6, 4, 13, 6, '#59656b')
  box(ctx, WIDE / 2 + 6, 6, 52, 2, C.ink)
  frame(ctx, 190, base - 14, 17, 14, '#f2c230')
  frame(ctx, 193, base - 11, 11, 8, '#59656b')
  const angle = turning ? t / 70 : 0.6
  box(ctx, Math.round(209 + 5 * Math.cos(angle)), Math.round(base - 8 + 5 * Math.sin(angle)), 4, 3, '#d8443a')
  const done = t > RISE.drop && t < RISE.drop + 450,
    image = sprite(WORKERS.picker, { pose: done ? 'cheer' : turning ? 'type' : 'stand', dir: done ? 'down' : 'left', frame: Math.floor(t / 110) % 2 })
  ctx.drawImage(image, 224 - FOOT.x, base - FOOT.y)
}
