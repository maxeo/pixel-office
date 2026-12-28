// I disegni di chi smonta un piano: operai, attrezzi, gru, calcinacci e polvere. Che cosa c'è a ogni istante lo dice wreck.mjs.
import { C, box, frame, tintOfFloor } from './furniture.mjs'
import { FOOT, WORKERS, sprite } from './sprites.mjs'
import { AT, WIDE, ballAt, bitsAt, crewAt, cupAt, dustAt, edgeAt, fencesAt, windowsAt } from './wreck.mjs'

/** Quanto la scena sporge sopra e sotto il piano. */
export const MARGIN = 18
const YELLOW = '#f2c230',
  STEEL = '#59656b'

/** Come si presenta la facciata: luci, finestre rimaste e fin dove arriva il muro. Con la versione breve è ancora intera. */
export const facadeAt = (t, short) => ({
  dark: Math.min(1, short ? (t - AT.short) / 200 : t / AT.dark),
  gone: short ? [] : windowsAt(t),
  edge: short ? WIDE : edgeAt(t),
})
/** Il vuoto dopo il muro abbattuto, coi ferri che spuntano. `ctx` è la tela del piano, grande la metà. */
export function drawHole(ctx, edge, wall, height) {
  const from = edge / 2
  box(ctx, from, 0, WIDE / 2 - from, height - 2, '#121a19')
  for (let y = 0; y < height - 2; y += 2) {
    const out = [2, 0, 3, 1, 4, 1, 2, 0, 3, 1][(y / 2 + edge) % 10]
    box(ctx, from, y, out, 2, wall[2])
    box(ctx, from + out, y, 1, 2, C.ink)
  }
  for (const y of [5, 12]) box(ctx, from + 2, y, 6, 1, '#7b5a45')
}

const line = (ctx, x, y, to, down, wide, color) => {
  const n = Math.max(1, Math.round(Math.hypot(to - x, down - y)))
  ctx.fillStyle = color
  for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x + ((to - x) * i) / n) - (wide >> 1), Math.round(y + ((down - y) * i) / n) - (wide >> 1), wide, wide)
}
/** Il piccone: alzato dietro la testa, poi giù contro il muro. */
function drawPick(ctx, x, y, down) {
  const angle = -2.3 + 2.25 * down,
    hand = { x: x + 7, y: y - 13 },
    tip = { x: hand.x + 15 * Math.cos(angle), y: hand.y + 15 * Math.sin(angle) },
    side = { x: Math.cos(angle + Math.PI / 2), y: Math.sin(angle + Math.PI / 2) },
    head = (wide, color) => {
      line(ctx, tip.x - side.x * 7 - Math.cos(angle) * 2, tip.y - side.y * 7 - Math.sin(angle) * 2, tip.x, tip.y, wide, color)
      line(ctx, tip.x, tip.y, tip.x + side.x * 7 - Math.cos(angle) * 2, tip.y + side.y * 7 - Math.sin(angle) * 2, wide, color)
    }
  line(ctx, hand.x, hand.y, tip.x, tip.y, 4, C.ink)
  head(5, C.ink)
  line(ctx, hand.x, hand.y, tip.x, tip.y, 2, '#c08d52')
  head(2, '#cfd9d8')
}
function drawLoad(ctx, load, x, y) {
  if (load === 'window') {
    frame(ctx, x - 13, y - 21, 26, 18, '#5a5440')
    box(ctx, x - 11, y - 19, 22, 14, '#9fc4cf')
    box(ctx, x - 1, y - 19, 2, 14, '#5a5440')
    line(ctx, x - 9, y - 9, x - 4, y - 16, 1, '#e6f4f6')
    return
  }
  frame(ctx, x - 6, y - 12, 12, 9, '#c9774a')
  for (const [px, py, w, h] of [
    [-3, -20, 6, 8],
    [-9, -19, 5, 5],
    [4, -20, 5, 6],
    [-6, -25, 5, 6],
    [2, -26, 5, 6],
  ])
    frame(ctx, x + px, y + py, w, h, px % 2 ? '#4f9a53' : '#6cb86a')
}
function drawPaddle(ctx, x, y) {
  box(ctx, x - 2, y - 2, 4, 14, C.ink)
  box(ctx, x - 1, y - 2, 2, 13, '#c08d52')
  disc(ctx, x, y - 7, 8, C.ink)
  disc(ctx, x, y - 7, 7, '#d8443a')
  box(ctx, x - 5, y - 8, 10, 3, '#f4fbf9')
}
/** Un cerchio a quadretti, riga per riga. */
function disc(ctx, x, y, r, color) {
  ctx.fillStyle = color
  for (let j = -r; j < r; j++) {
    const w = Math.round(Math.sqrt(r * r - (j + 0.5) ** 2))
    ctx.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1)
  }
}

function drawPerson(ctx, a, t) {
  const x = Math.round(a.x),
    y = Math.round(a.y),
    image = sprite(WORKERS[a.who], { pose: a.load ? 'stand' : a.pose, dir: a.dir, frame: a.frame }),
    walked = a.load ? sprite(WORKERS[a.who], { pose: 'walk', dir: a.dir, frame: a.frame }) : image
  if (a.rides) {
    // a cavalcioni: si vede dalla vita in su, con una gamba per parte
    const bottom = 24
    ctx.drawImage(image, 0, 0, 24, bottom, x - FOOT.x, y - bottom + 4, 24, bottom)
    for (const side of [-1, 1]) {
      box(ctx, x + side * 9 - 2, y + 2, 4, 9, C.ink)
      box(ctx, x + side * 9 - 1, y + 2, 2, 6, '#34506e')
    }
  } else ctx.drawImage(walked, x - FOOT.x, y - FOOT.y)
  if (a.load) drawLoad(ctx, a.load, x + (a.dir === 'left' ? -5 : 5), y)
  if (a.pick !== undefined) drawPick(ctx, x, y, a.pick)
  if (a.paddle) drawPaddle(ctx, a.dir === 'left' ? x - 9 : x + 9, y - 21)
  if (a.cup && a.pose === 'walk') {
    box(ctx, x + (a.dir === 'left' ? -10 : 6), y - 14, 5, 5, C.ink)
    box(ctx, x + (a.dir === 'left' ? -9 : 7), y - 13, 3, 3, '#e8efed')
  }
  if (a.cup && a.pose === 'drink') {
    ctx.fillStyle = '#eef4f299'
    for (const i of [0, 1]) ctx.fillRect(x + (a.dir === 'left' ? -8 : 7) + ((Math.floor(t / 220) + i) % 2), y - 19 - i * 3, 1, 2)
  }
  if (a.fear) {
    frame(ctx, x - 21, y - 38, 8, 13, YELLOW)
    box(ctx, x - 18, y - 36, 2, 5, C.ink)
    box(ctx, x - 18, y - 29, 2, 2, C.ink)
  }
}
function drawBall(ctx, b) {
  // il braccio della gru: un traliccio giallo che entra di lato
  const left = Math.round(b.beam) - 8
  box(ctx, left, b.top - 7, WIDE - left, 10, C.ink)
  box(ctx, left + 1, b.top - 6, WIDE - left, 2, YELLOW)
  box(ctx, left + 1, b.top, WIDE - left, 2, YELLOW)
  for (let x = left + 1; x < WIDE; x += 8) line(ctx, x, b.top - 4, x + 4, b.top - 1, 1, '#c1922a')
  frame(ctx, Math.round(b.beam) - 5, b.top - 1, 10, 6, '#d8443a')
  line(ctx, b.beam, b.top + 5, b.x, b.y - 9, 3, C.ink)
  line(ctx, b.beam, b.top + 5, b.x, b.y - 9, 1, '#aebbb9')
  disc(ctx, b.x, b.y, 12, C.ink)
  disc(ctx, b.x, b.y, 11, '#3d474c')
  disc(ctx, b.x - 1, b.y - 1, 9, STEEL)
  disc(ctx, b.x - 4, b.y - 4, 3, '#a9b8bc')
}
function drawFence(ctx, { x, y, turn }) {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(turn)
  for (const side of [-12, 9]) box(ctx, side, -13, 3, 14, C.ink)
  frame(ctx, -16, -14, 32, 9, '#f4fbf9')
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 7; j++) box(ctx, -14 + i * 8 + (j >> 1), -13 + j, Math.min(4, 15 - (-14 + i * 8 + (j >> 1))), 1, '#d8443a')
  ctx.restore()
}
/** La stella del colpo, per un attimo solo. */
function drawSmack(ctx, x, y, age) {
  const r = 9 + age / 9
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3,
      long = r * (i % 2 ? 1.6 : 2.2)
    line(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * long, y + Math.sin(a) * long, 3, i % 2 ? '#f4fbf9' : YELLOW)
  }
}

/** Un fotogramma della scena. `tall` è l'altezza del piano, targa compresa; la tela sporge di MARGIN sopra e sotto. */
export function drawWreck(ctx, { t, short, floor, tall }) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.save()
  ctx.translate(0, MARGIN)
  const wall = tintOfFloor(floor).wall,
    colors = { wall: wall[1], ink: '#46524f', glass: '#9fc4cf', frame: '#7d745a', yellow: YELLOW },
    ball = ballAt(t),
    crew = short ? [] : crewAt(t)
  for (const a of crew) if (!a.rides) drawPerson(ctx, a, t)
  if (!short) for (const f of fencesAt(t)) drawFence(ctx, f)
  for (const b of bitsAt(t, tall + MARGIN)) {
    if (short && t < AT.hit) break
    frame(ctx, Math.round(b.x), Math.round(b.y), b.size + 2, b.size + 2, colors[b.kind])
  }
  if (ball) drawBall(ctx, ball)
  for (const a of crew) if (a.rides) drawPerson(ctx, a, t)
  if (t >= AT.hit && t < AT.hit + 130) drawSmack(ctx, ball.x - 10, ball.y, t - AT.hit)
  const cup = !short && cupAt(t)
  if (cup) {
    ctx.save()
    ctx.translate(Math.round(cup.x), Math.round(cup.y))
    ctx.rotate(cup.turn)
    frame(ctx, -3, -3, 7, 7, '#e8efed')
    box(ctx, -1, -6, 3, 3, '#6b4226')
    ctx.restore()
  }
  // prima tutte le ombre e poi tutte le luci: gli sbuffi vicini fanno una nuvola sola
  const dust = short && t < AT.hit ? [] : dustAt(t, tall)
  for (const [shift, size, color] of [
    [0, 1, '#a39e8f'],
    [1, 0.82, '#cfcaba'],
  ])
    for (const d of dust) disc(ctx, d.x - shift, d.y - shift * 2, Math.max(1, Math.round(d.r * size)), color)
  ctx.restore()
}
