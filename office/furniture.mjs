// Pavimento, pareti e mobili, disegnati a rettangoli di pixel con una tavolozza sola.
import {
  phaseBox,
  COPIER,
  COUNTER,
  DONE_BOARD,
  HEIGHT,
  HOME,
  LIFT,
  OFFICE,
  PLANTS,
  PULL_BOARD,
  QUEUE_SPOTS,
  ROUND_TABLE,
  SEATS,
  SHELVES,
  SOFA,
  WALL,
  WIDTH,
  ZONES,
  halved,
} from './plan.mjs'
import { failed, hourText } from './schedule.mjs'
import { T } from '../lang/index.mjs'
import { onForget, picture } from './canvas.mjs'
import { drawText, fit, textWidth } from './font.mjs'

export const C = {
  ink: '#0b1211',
  wall: '#3b524d',
  wallLight: '#486560',
  wallDark: '#2c3f3b',
  trim: '#1c2a27',
  text: '#e6edec',
  soft: '#9fb0ad',
  dim: '#5f7470',
  run: '#4cc2b5',
  bad: '#ff7f73',
  ok: '#84cf92',
  warn: '#e6b45c',
  gold: '#f0c64a',
  paper: '#eef4f2',
  paperShade: '#c3d0cc',
  wood: '#b5824f',
  woodLight: '#cb9a64',
  woodDark: '#8a5c37',
  woodDeep: '#63412a',
  metal: '#6d827e',
  metalDark: '#3c4d4a',
  metalLight: '#93a8a3',
}
export const ACCENT = { first: '#5fb4e0', second: '#b493ea', here: '#86cc7e' }
const CARPET = { first: ['#27414d', '#2b4855'], second: ['#39355090', '#3f3b59'], here: ['#2b463a', '#304e41'] }

export const box = (ctx, x, y, w, h, c) => {
  ctx.fillStyle = c
  ctx.fillRect(x, y, w, h)
}
/** Un riquadro con il contorno scuro e gli angoli smussati. */
export function frame(ctx, x, y, w, h, fill, edge = C.ink) {
  box(ctx, x + 1, y, w - 2, h, edge)
  box(ctx, x, y + 1, w, h - 2, edge)
  box(ctx, x + 1, y + 1, w - 2, h - 2, fill)
}

const texts = new Map()
onForget(() => texts.clear())
/** I testi si disegnano un pixel per volta: quelli già fatti si tengono. */
export function label(ctx, text, x, y, color) {
  const key = `${color}|${text}`
  let image = texts.get(key)
  if (!image) {
    if (texts.size > 400) texts.clear()
    texts.set(key, (image = picture(Math.max(1, textWidth(text)), 9, c => drawText(c, text, 0, 0, color))))
  }
  ctx.drawImage(image, x, y)
}

function checker(ctx, x, y, w, h, a, b, size = 8) {
  box(ctx, x, y, w, h, a)
  ctx.fillStyle = b
  for (let j = 0; j * size < h; j++)
    for (let i = j % 2; i * size < w; i += 2)
      ctx.fillRect(x + i * size, y + j * size, Math.min(size, w - i * size), Math.min(size, h - j * size))
}
function planks(ctx, x, y, w, h, base, line, light) {
  box(ctx, x, y, w, h, base)
  for (let j = 0; j < h; j += 6) {
    box(ctx, x, y + j, w, 1, line)
    for (let i = ((j / 6) % 3) * 17 + 6; i < w; i += 48) {
      box(ctx, x + i, y + j, 1, Math.min(6, h - j), line)
      if (i + 9 < w) box(ctx, x + i + 4, y + j + 3, 5, 1, light)
    }
  }
}

const SKY = hour =>
  hour < 6 || hour >= 20
    ? ['#141c38', '#1d2a4c', true]
    : hour < 8
      ? ['#5a6a9a', '#e0a27a', false]
      : hour < 17
        ? ['#6fb3d9', '#a5d5ea', false]
        : ['#4b4f86', '#d98a6a', false]
function windowAt(ctx, x, y, w, h, hour) {
  const [top, low, night] = SKY(hour)
  frame(ctx, x, y, w, h, C.wallDark)
  box(ctx, x + 2, y + 2, w - 4, h - 5, top)
  box(ctx, x + 2, y + h - 12, w - 4, 7, low)
  if (night) {
    for (const [i, j] of [
      [6, 5],
      [13, 9],
      [w - 9, 6],
      [w - 15, 11],
      [w >> 1, 4],
    ])
      box(ctx, x + i, y + j, 1, 1, '#dfe8ff')
  }
  // tetti lontani, con qualche luce accesa di notte
  for (let i = 0; i < w - 4; i += 6) {
    const t = 3 + ((i * 7) % 5)
    box(ctx, x + 2 + i, y + h - 3 - t, Math.min(5, w - 4 - i), t, night ? '#0e1428' : '#4a5f6a')
    if (night && i % 4 === 0 && i < w - 9) box(ctx, x + 4 + i, y + h - 1 - t, 1, 1, '#f0c64a')
  }
  box(ctx, x + (w >> 1), y + 2, 1, h - 5, C.trim)
  box(ctx, x - 1, y + h - 3, w + 2, 3, C.metalLight)
  box(ctx, x - 1, y + h - 1, w + 2, 1, C.metalDark)
}

/** I colori di un piano: i suoi, o quelli della conversazione da cui discende, più chiari a ogni passo. */
export function tintOfFloor({ id, fork }) {
  if (!fork) return tintOf(id)
  const { floor, wall, rug } = tintOf(fork.seed),
    keep = 1 - 0.2 * Math.min(3, fork.depth)
  const lighter = c =>
    `#${[1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * keep + 255 * (1 - keep)).toString(16).padStart(2, '0')).join('')}`
  return { floor, wall: wall.map(lighter), rug: rug.map(lighter) }
}
/** Pavimento, parete e tappeto degli altri piani: ognuno ha i suoi, scelti dal suo codice. */
const TINTS = [
  { floor: ['#2f3a4a', '#334052'], wall: ['#46586e', '#566b84', '#35455a'], rug: ['#7a5a34', '#8f6c42'] },
  { floor: ['#43352f', '#4a3b34'], wall: ['#6e5548', '#846758', '#57423a'], rug: ['#355f5b', '#41736d'] },
  { floor: ['#33402f', '#394735'], wall: ['#54694c', '#677e5d', '#41533b'], rug: ['#6e4152', '#834f63'] },
  { floor: ['#3b3247', '#41384f'], wall: ['#5e4f74', '#71608a', '#493d5b'], rug: ['#3b5f77', '#48728e'] },
  { floor: ['#46323a', '#4e3840'], wall: ['#75505d', '#8b6170', '#5b3d48'], rug: ['#4d6040', '#5d744e'] },
  { floor: ['#274044', '#2c474b'], wall: ['#3f666b', '#4f7b81', '#304f54'], rug: ['#77603a', '#8d7348'] },
]
export function tintOf(id) {
  let h = 7
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}

/** Il tappeto di una zona, col filo del suo colore attorno. */
function paintZone(ctx, z) {
  checker(ctx, z.x + 2, WALL, z.width - 4, 114, ...CARPET[z.id].map(c => c.slice(0, 7)))
  box(ctx, z.x + 2, WALL + 113, z.width - 4, 1, ACCENT[z.id] + '55')
  box(ctx, z.x + 2, WALL, 1, 114, ACCENT[z.id] + '55')
  box(ctx, z.x + z.width - 3, WALL, 1, 114, ACCENT[z.id] + '55')
}
/** La targa di un computer sulla parete, con l'eventuale avviso. */
function paintSign(ctx, z, sign) {
  if (!sign) return
  // più in là c'è la finestra
  const name = fit(sign.name, 80),
    w = textWidth(name) + 10
  frame(ctx, z.x + 33, 6, w, 14, '#15201e')
  box(ctx, z.x + 34, 17, w - 2, 2, ACCENT[z.id])
  drawText(ctx, name, z.x + 38, 8, C.text)
  if (sign.note) drawText(ctx, sign.note, z.x + 34, 22, C.warn)
}

function paintPlain(ctx, hour, signs, { floor, wall, rug }) {
  checker(ctx, 0, WALL, WIDTH, HEIGHT - WALL, ...floor)
  paintZone(ctx, HOME)
  frame(ctx, 512, 192, 96, 72, rug[1], '#0b121166')
  box(ctx, 516, 196, 88, 64, rug[0])
  box(ctx, 520, 200, 80, 56, rug[1])
  box(ctx, 0, 0, WIDTH, WALL, wall[0])
  box(ctx, 0, 0, WIDTH, 2, C.trim)
  box(ctx, 0, 2, WIDTH, 1, wall[1])
  for (let x = 0; x < WIDTH; x += 16) box(ctx, x, 32, 1, 11, wall[2])
  box(ctx, 0, 31, WIDTH, 1, wall[1])
  box(ctx, 0, 32, WIDTH, 1, wall[2])
  box(ctx, 0, 43, WIDTH, 5, C.trim)
  box(ctx, 0, 43, WIDTH, 1, wall[1])
  ctx.fillStyle = '#0b121140'
  ctx.fillRect(0, WALL, WIDTH, 3)
  for (const x of halved ? [130, 200] : [130, 200, 304]) windowAt(ctx, x, 3, 58, 27, hour)
  paintSign(ctx, HOME, signs[HOME.id])
}

/** Lo sfondo: cambia solo con l'ora e con gli avvisi sulle targhe; con `tint` è un piano semplice. */
export function paintRoom(ctx, date, signs, tint) {
  const hour = date.getHours()
  if (tint) paintPlain(ctx, hour, signs, tint)
  else checker(ctx, 0, WALL, WIDTH, HEIGHT - WALL, '#293734', '#2c3b38')
  if (!tint) for (const z of ZONES) paintZone(ctx, z)
  planks(ctx, OFFICE.x + 4, WALL, OFFICE.w - 4, OFFICE.h, '#553c2c', '#493325', '#5f4534')
  frame(ctx, 508, 84, 104, 46, '#6b3440', '#3f1f28')
  box(ctx, 511, 87, 98, 40, '#7d3f4c')
  box(ctx, 514, 90, 92, 34, '#6b3440')
  // zona del caffè
  planks(ctx, 0, 168, 128, HEIGHT - 168, '#4a3a2e', '#3f3127', '#554436')
  box(ctx, 128, 168, 1, HEIGHT - 168, C.trim)
  frame(ctx, 30, 230, 68, 30, '#2f5a58', '#1f3e3d')
  box(ctx, 33, 233, 62, 24, '#376b67')
  box(ctx, 36, 236, 56, 18, '#2f5a58')
  // zerbino davanti all'ascensore
  frame(ctx, 1, 282, 24, 11, '#5b6b4a', '#3b4732')
  box(ctx, 4, 284, 18, 1, '#76895f')
  box(ctx, 4, 290, 18, 1, '#76895f')
  // sala d'attesa: posti segnati per terra
  if (!tint)
    for (const { x, y } of QUEUE_SPOTS.slice(0, 3)) {
      box(ctx, x - 7, y - 3, 14, 5, '#3a4d49')
      box(ctx, x - 9, y - 2, 18, 3, '#3a4d49')
      box(ctx, x - 6, y - 2, 12, 3, '#2c3b38')
    }
  // parete
  if (!tint) {
    box(ctx, 0, 0, WIDTH, WALL, C.wall)
    box(ctx, 0, 0, WIDTH, 2, C.trim)
    box(ctx, 0, 2, WIDTH, 1, C.wallLight)
    for (let x = 0; x < WIDTH; x += 16) box(ctx, x, 32, 1, 11, C.wallDark)
    box(ctx, 0, 31, WIDTH, 1, C.wallLight)
    box(ctx, 0, 32, WIDTH, 1, C.wallDark)
    box(ctx, 0, 43, WIDTH, 5, C.trim)
    box(ctx, 0, 43, WIDTH, 1, C.wallLight)
    ctx.fillStyle = '#0b121140'
    ctx.fillRect(0, WALL, WIDTH, 3)
    for (const z of ZONES) {
      if (z.x) {
        box(ctx, z.x - 1, 2, 3, WALL - 2, C.trim)
        box(ctx, z.x - 1, 2, 1, WALL - 2, C.wallLight)
      }
      if (!signs[z.id]) continue
      paintSign(ctx, z, signs[z.id])
      if (z.seats === 3) windowAt(ctx, z.x + 124, 3, 44, 27, hour)
      else windowAt(ctx, z.x + 92, 3, 30, 27, hour)
    }
  }
  // orologio vero
  const cx = 280,
    cy = 17
  box(ctx, cx - 6, cy - 8, 13, 17, C.ink)
  box(ctx, cx - 8, cy - 6, 17, 13, C.ink)
  box(ctx, cx - 5, cy - 7, 11, 15, C.paper)
  box(ctx, cx - 7, cy - 5, 15, 11, C.paper)
  const hand = (turn, len, c) => {
    for (let i = 0; i <= len; i++)
      box(ctx, Math.round(cx + Math.sin(turn * 6.2832) * i), Math.round(cy - Math.cos(turn * 6.2832) * i), 1, 1, c)
  }
  hand(((hour % 12) + date.getMinutes() / 60) / 12, 3, C.ink)
  hand(date.getMinutes() / 60, 5, '#b3261e')
  box(ctx, OFFICE.x, 0, 4, WALL, C.trim)
}

function desk(ctx, w, { big = false, tint } = {}) {
  // il disegno parte 6 pixel sopra l'ingombro
  box(ctx, 1, 20, w - 2, 3, '#0b121155')
  frame(ctx, 0, 0, w, 11, C.wood)
  box(ctx, 1, 1, w - 2, 1, C.woodLight)
  if (big) box(ctx, 1, 9, w - 2, 1, C.woodLight)
  frame(ctx, 1, 10, w - 2, 12, C.woodDark)
  box(ctx, 2, 10, w - 4, 1, C.woodDeep)
  if (tint) box(ctx, 2, 20, w - 4, 1, tint)
}
function screenBack(ctx, x, y, color, on) {
  frame(ctx, x, y, 12, 9, on ? '#46585a' : '#2b3836')
  box(ctx, x + 5, y + 9, 2, 2, C.ink)
  box(ctx, x + 3, y + 11, 6, 1, C.ink)
  box(ctx, x + 5, y + 4, 2, 1, on ? color : '#1c2725')
  if (on) {
    box(ctx, x + 1, y - 1, 10, 1, color)
  }
}

const tables = {}
onForget(() => {
  for (const kind in tables) delete tables[kind]
})
/** Un tavolo personale: grande per gli agenti principali, piccolo per gli aiutanti; `tint` è il filo del computer a cui sta. */
export function tablePicture(t, tint = '') {
  const big = t.w > 40
  const image = (tables[`${big}${tint}`] ??= picture(t.w, 24, c => {
    desk(c, t.w, { big, tint })
    if (big) {
      box(c, t.w - 11, 2, 7, 5, C.paper)
      box(c, t.w - 10, 4, 5, 1, C.paperShade)
    } else {
      box(c, t.w - 7, 2, 4, 4, '#c9574d')
      box(c, t.w - 6, 2, 2, 1, C.ink)
    }
  }))
  return { x: t.x, y: t.y - 6, base: t.y + t.h, image }
}

const plant = picture.bind(null, 16, 26)
/** I mobili fermi, ognuno con la riga di terra che decide chi sta davanti. */
export function buildFurniture(main) {
  const out = []
  const add = (x, y, base, image) => out.push({ x, y, base, image })
  if (main)
    for (const z of ZONES) {
      for (const d of z.desks)
        add(
          d.x,
          d.y - 6,
          d.y + d.h,
          picture(d.w, 24, c => {
            desk(c, d.w, { tint: ACCENT[z.id] })
          }),
        )
      const b = z.bench
      add(
        b.x,
        b.y - 4,
        b.y + b.h,
        picture(b.w, 18, c => {
          box(c, 1, 15, b.w - 2, 2, '#0b121155')
          frame(c, 0, 0, b.w, 7, C.metalLight)
          box(c, 1, 1, b.w - 2, 1, '#b5c7c3')
          frame(c, 2, 6, b.w - 4, 9, C.metalDark)
          for (let i = 12; i < b.w - 6; i += 16) box(c, i, 8, 1, 5, C.ink)
        }),
      )
    }
  const o = OFFICE.desk
  add(
    o.x,
    o.y - 6,
    o.y + o.h,
    picture(o.w, 24, c => {
      desk(c, o.w, { big: true, tint: C.gold })
      box(c, o.w - 14, 2, 8, 6, C.paper)
      box(c, o.w - 12, 4, 5, 1, C.paperShade)
      box(c, 4, 2, 6, 5, '#b3463f')
      box(c, 5, 3, 4, 1, C.paper)
    }),
  )
  if (main) for (const t of [...SEATS.big, ...SEATS.small]) out.push(tablePicture(t))
  // vetrata della Regia, con il passaggio
  for (const [x, w] of [
    [OFFICE.x, 48],
    [560, 80],
  ])
    add(
      x,
      132,
      152,
      picture(w, 20, c => {
        box(c, 0, 0, w, 20, '#a5d5ea22')
        box(c, 0, 0, w, 2, C.metalLight)
        box(c, 0, 16, w, 4, C.metalDark)
        box(c, 0, 16, w, 1, C.metal)
        for (let i = 0; i < w; i += 24) {
          box(c, i, 0, 2, 20, C.metal)
          box(c, i + 7, 5, 1, 6, '#ffffff33')
          box(c, i + 9, 3, 1, 6, '#ffffff33')
        }
        box(c, w - 2, 0, 2, 20, C.metal)
      }),
    )
  add(
    OFFICE.x,
    WALL,
    WALL + 1,
    picture(6, 100, c => {
      box(c, 0, 0, 5, 100, '#a5d5ea2b')
      box(c, 0, 0, 1, 100, C.metalLight)
      box(c, 4, 0, 1, 100, C.metal)
    }),
  )
  const lift = LIFT
  add(
    lift.x,
    lift.y - 6,
    lift.y + lift.h,
    picture(26, 38, c => {
      frame(c, 0, 0, 25, 38, C.metalDark)
      box(c, 1, 1, 23, 1, C.metal)
      frame(c, 4, 2, 17, 7, '#15201e')
      box(c, 3, 11, 19, 26, C.ink)
    }),
  )
  for (const o of main ? [] : SHELVES)
    add(
      o.x,
      o.y - 26,
      o.y + o.h,
      picture(o.w, 43, c => {
        frame(c, 0, 0, o.w, 42, C.woodDeep)
        box(c, 1, 1, o.w - 2, 1, C.wood)
        for (let r = 0; r < 3; r++) {
          box(c, 3, 4 + r * 12, o.w - 6, 10, '#3a2519')
          for (let i = 0, x = 4; x < o.w - 9; i++) {
            const w = 2 + ((i * 7 + r) % 3),
              h = 6 + ((i * 5 + r * 3) % 4)
            if ((i + r * 2) % 7)
              box(
                c,
                x,
                14 + r * 12 - h,
                w,
                h,
                ['#b3463f', '#5fb4e0', '#d9b45c', '#6f9f62', '#b493ea', '#d8d2c0'][(i * 5 + r) % 6],
              )
            x += w + 1
          }
        }
      }),
    )
  // bacheca
  if (main)
    add(
      DONE_BOARD.x - 2,
      DONE_BOARD.y - 2,
      192,
      picture(DONE_BOARD.w + 4, 36, c => {
        for (const x of [8, DONE_BOARD.w - 8]) box(c, x, 30, 4, 6, C.woodDeep)
        frame(c, 0, 0, DONE_BOARD.w + 4, 33, C.woodDark)
        box(c, 2, 2, DONE_BOARD.w, 29, '#a67b4a')
        for (let i = 0; i < 60; i++) box(c, 3 + ((i * 37) % 125), 3 + ((i * 17) % 27), 1, 1, i % 2 ? '#956c3e' : '#b78c59')
      }),
    )
  // cartello della fila
  if (main)
    add(
      478,
      196,
      209,
      picture(46, 18, c => {
        frame(c, 0, 0, 46, 13, '#15201e')
        box(c, 1, 11, 44, 1, C.warn)
        drawText(c, T.room.queue, 23 - (textWidth(T.room.queue) >> 1), 2, C.text)
      }),
    )
  // caffè
  add(
    COUNTER.x,
    164,
    192,
    picture(COUNTER.w, 30, c => {
      frame(c, 0, 14, COUNTER.w, 7, C.paperShade)
      frame(c, 1, 20, COUNTER.w - 2, 9, C.woodDark)
      for (const i of [18, 36]) box(c, i, 21, 1, 7, C.woodDeep)
      frame(c, 5, 0, 17, 18, '#b3463f')
      box(c, 6, 1, 15, 2, '#d1665d')
      box(c, 8, 5, 11, 3, C.ink)
      box(c, 9, 6, 2, 1, C.ok)
      box(c, 13, 6, 4, 1, C.warn)
      box(c, 9, 10, 9, 6, '#5d221e')
      box(c, 12, 10, 2, 2, C.metalLight)
      box(c, 11, 13, 4, 3, C.paper)
      for (const [i, h] of [
        [27, 12],
        [32, 12],
        [30, 9],
      ]) {
        box(c, i, h, 4, 4, C.paper)
        box(c, i, h + 3, 4, 1, C.paperShade)
      }
      frame(c, 42, 4, 9, 13, '#6fb3d9')
      box(c, 43, 5, 3, 6, '#a5d5ea')
    }),
  )
  add(
    SOFA.x,
    SOFA.y - 8,
    SOFA.y + 8,
    picture(SOFA.w, 25, c => {
      frame(c, 0, 2, SOFA.w, 21, '#3f6f8c')
      box(c, 2, 3, SOFA.w - 4, 2, '#5789a6')
      box(c, 6, 13, SOFA.w - 12, 6, '#4d809e')
      box(c, SOFA.w / 2, 13, 1, 6, '#2e5269')
      frame(c, 0, 9, 7, 14, '#4d809e')
      frame(c, SOFA.w - 7, 9, 7, 14, '#4d809e')
      box(c, 6, 19, SOFA.w - 12, 3, '#345d77')
    }),
  )
  add(
    ROUND_TABLE.x - 3,
    232,
    248,
    picture(22, 18, c => {
      box(c, 9, 7, 4, 9, C.woodDeep)
      box(c, 6, 15, 10, 2, C.ink)
      box(c, 3, 0, 16, 9, C.ink)
      box(c, 0, 2, 22, 5, C.ink)
      box(c, 3, 1, 16, 7, C.wood)
      box(c, 1, 2, 20, 4, C.wood)
      box(c, 4, 1, 14, 1, C.woodLight)
      box(c, 6, 2, 3, 3, C.paper)
      box(c, 12, 3, 5, 3, '#6fb3d9')
    }),
  )
  const green = plant(c => {
    frame(c, 4, 16, 9, 10, '#b3673f')
    box(c, 5, 17, 7, 1, '#cf8257')
    for (const [x, y, w, h, k] of [
      [5, 6, 6, 11, 0],
      [1, 5, 5, 7, 1],
      [10, 4, 5, 8, 1],
      [6, 0, 4, 8, 1],
      [3, 10, 4, 5, 0],
      [10, 11, 4, 4, 0],
    ]) {
      box(c, x - 1, y + 1, w + 2, h - 2, C.ink)
      box(c, x, y, w, h, C.ink)
      box(c, x, y + 1, w, h - 2, k ? '#4f9e5b' : '#3d7f4b')
      box(c, x + 1, y + 1, 1, h - 3, '#77c07c')
    }
  })
  for (const p of PLANTS) add(p.x - 4, p.y - 18, p.y + 8, green)
  return out
}

// ---- cose che cambiano

/** Le porte dell'ascensore: aperte da 0 a 1; sopra, la spia. */
export function drawLift(ctx, open) {
  const { x, y } = LIFT,
    w = Math.round(9 * (1 - open))
  box(ctx, x + 4, y + 6, 17, 25, open ? '#e9c98a' : '#2b3836')
  if (open) {
    box(ctx, x + 4, y + 6, 17, 2, '#fff1cc')
    box(ctx, x + 4, y + 25, 17, 6, '#8a6a42')
  }
  if (w) {
    box(ctx, x + 4, y + 6, w, 25, C.metalLight)
    box(ctx, x + 21 - w, y + 6, w, 25, C.metalLight)
    box(ctx, x + 3 + w, y + 6, 1, 25, C.metal)
    box(ctx, x + 21 - w, y + 6, 1, 25, C.metalDark)
  }
  for (const [i, c] of [
    [8, C.gold],
    [15, '#3c4d4a'],
  ])
    for (let k = 0; k < 3; k++) box(ctx, x + i + k - 1, y - 2 + (i === 8 ? 2 - k : k), 1, 1, c)
}
const BALLOON = [3, 5, 7, 8, 8, 9, 9, 9, 9, 8, 8, 7, 6, 5, 4, 3, 2] // mezza larghezza di ogni riga
/** Il pacco per GitHub: esce da terra, si gonfia il palloncino e sale. (x, y) è dove poggia. */
export function drawParcel(ctx, { box: ready, balloon, x, y, up }) {
  // l'ombra resta a terra solo finché sta per partire
  if (!up) box(ctx, x - 9, y - 1, 18, 3, '#0b121155')
  if (balloon) {
    const n = Math.max(2, Math.round(BALLOON.length * balloon)),
      foot = y - 13 - Math.round(9 * balloon)
    box(ctx, x, foot, 1, y - 13 - foot, '#dfe8e5')
    for (let j = 0; j < n; j++) {
      const half = Math.max(1, Math.round(BALLOON[Math.floor((j * BALLOON.length) / n)] * balloon)),
        row = foot - n + j
      box(ctx, x - half - 1, row, half * 2 + 3, 1, C.ink)
      box(ctx, x - half, row, half * 2 + 1, 1, '#e0913f')
      box(ctx, x - half, row, Math.ceil(half / 2), 1, '#f6c177')
    }
    box(ctx, x - Math.round(3 * balloon), foot - n - 1, Math.round(6 * balloon) + 1, 1, C.ink)
  }
  // la scatola col nastro e la freccia verso l'alto
  const h = Math.max(2, Math.round(13 * ready)),
    top = y - h
  frame(ctx, x - 9, top, 19, h, '#c08d52')
  if (h < 13) return
  box(ctx, x - 8, top + 1, 17, 2, '#e0b77c')
  box(ctx, x - 1, top + 1, 3, 2, '#efe0bd')
  box(ctx, x, top + 4, 1, 7, '#3a2716')
  box(ctx, x - 1, top + 5, 3, 1, '#3a2716')
  box(ctx, x - 2, top + 6, 5, 1, '#3a2716')
}
/** La fotocopiatrice; `p` da 0 a 1 mentre lavora: la luce passa una volta sola, da sinistra a destra. */
export function drawCopier(ctx, p) {
  const { x, w } = COPIER,
    y = COPIER.y + 3 // un poco staccata dalla parete
  box(ctx, x + 1, y + 16, w - 2, 2, '#0b121155')
  // corpo coi due cassetti
  frame(ctx, x, y + 4, w, 13, '#c9d3d0')
  box(ctx, x + 1, y + 5, w - 2, 1, '#e8eeec')
  box(ctx, x + 3, y + 9, w - 12, 1, '#8fa09b')
  box(ctx, x + 3, y + 13, w - 12, 1, '#8fa09b')
  // pannello coi tasti
  box(ctx, x + w - 7, y + 7, 5, 4, C.trim)
  box(ctx, x + w - 6, y + 8, 2, 1, p === null ? C.dim : C.ok)
  // vetro e coperchio
  frame(ctx, x + 2, y - 1, w - 4, 6, p === null ? '#7f918d' : '#25413f')
  if (p === null) box(ctx, x + 3, y, w - 6, 1, '#a9b8b4')
  else {
    const at = x + 3 + Math.round((w - 12) * p)
    box(ctx, at, y, 6, 4, '#7fe0d2')
    box(ctx, at + 2, y, 2, 4, '#effffb')
  }
  // la bocca da cui esce la copia
  box(ctx, x - 2, y + 7, 3, 8, C.ink)
}
/** La corsa fra due piani: le porte si chiudono e si riaprono. `p` da 0 a 1. */
export function drawRide(ctx, p, name, up) {
  const shut = p < 0.35 ? p / 0.35 : p > 0.65 ? (1 - p) / 0.35 : 1,
    w = Math.round((WIDTH / 2) * shut)
  for (const [x, edge] of [
    [0, w - 3],
    [WIDTH - w, WIDTH - w],
  ]) {
    box(ctx, x, 0, w, HEIGHT, '#5d716d')
    for (let i = 20; i < w; i += 40) box(ctx, x + (x ? w - i : i), 0, 1, HEIGHT, '#526561')
    box(ctx, edge, 0, 3, HEIGHT, C.metalDark)
  }
  if (shut < 1) return
  const text = fit(name, 200),
    tw = textWidth(text) + 34,
    x = (WIDTH - tw) >> 1
  frame(ctx, x, 130, tw, 22, '#15201e')
  label(ctx, text, x + 24, 137, C.gold)
  for (let i = 0; i < 5; i++) box(ctx, x + 13 - i, 138 + (up ? i : 4 - i), i * 2 + 1, 1, C.gold)
}
/** Un piano sgomberato: scatoloni e cartello. */
export function drawVacant(ctx) {
  for (const [x, y] of [
    [250, 176],
    [276, 180],
    [262, 164],
    [420, 236],
    [330, 250],
  ]) {
    box(ctx, x - 1, y + 17, 24, 3, '#0b121155')
    frame(ctx, x, y, 22, 18, '#b58a57')
    box(ctx, x + 1, y + 1, 20, 4, '#cda46f')
    box(ctx, x + 9, y + 1, 4, 16, '#9a7142')
  }
  frame(ctx, 292, 190, 46, 16, '#e6d5a8')
  label(ctx, T.room.vacant, 315 - (textWidth(T.room.vacant) >> 1), 194, '#4a3310')
  box(ctx, 314, 206, 2, 12, C.woodDeep)
}
export const OPERATION_ICONS = {
  command: ['.........', '#........', '.#.......', '..#......', '.#.......', '#...####.', '.........'],
  write: ['......##.', '.....###.', '....###..', '...###...', '..###....', '.###.....', '.#.......'],
  read: ['.........', '###...###', '#..#.#..#', '#...#...#', '#...#...#', '###.#.###', '...###...'],
  search: ['..###....', '.#...#...', '.#...#...', '.#...#...', '..####...', '.....##..', '......##.'],
  browser: ['#########', '#.#.#...#', '#########', '#.......#', '#.......#', '#.......#', '#########'],
  think: ['..####...', '.######..', '########.', '.######..', '.........', '..##.....', '.#.......'],
  agent: ['.##...##.', '.##...##.', '.........', '####.####', '####.####', '####.####', '.........'],
  tool: ['.#.#.#...', '.#####...', '##...##..', '.#...#...', '##...##..', '.#####...', '.#.#.#...'],
  wait: ['.#######.', '..#...#..', '...#.#...', '....#....', '...#.#...', '..#####..', '.#######.'],
  error: ['.#.....#.', '..#...#..', '...#.#...', '....#....', '...#.#...', '..#...#..', '.#.....#.'],
}
/** L'icona di quello che uno sta facendo, sopra la testa. */
export function drawOperation(ctx, x, y, name, color = C.run) {
  frame(ctx, x - 7, y - 13, 14, 12, '#15201e')
  ctx.fillStyle = color
  OPERATION_ICONS[name]?.forEach((row, r) => {
    for (let i = 0; i < 9; i++) if (row[i] === '#') ctx.fillRect(x - 5 + i, y - 11 + r, 1, 1)
  })
}
/** Qualcuno aspetta una risposta: il segnale più vistoso della stanza. */
export function drawCall(ctx, x, y, t, still) {
  const up = still ? 0 : Math.round(Math.sin(t * 3) + 0.5)
  y -= up
  frame(ctx, x - 11, y - 25, 22, 22, C.gold)
  box(ctx, x - 10, y - 24, 20, 1, '#fff1b0')
  box(ctx, x - 2, y - 4, 5, 2, C.ink)
  box(ctx, x - 1, y - 4, 3, 1, C.gold)
  box(ctx, x, y - 2, 1, 1, C.ink)
  ctx.fillStyle = '#2a1c02'
  ;[
    '....##......',
    '.##.##.##...',
    '.##.##.##...',
    '.##.##.##.##',
    '.##.##.##.##',
    '.##.##.##.##',
    '.###########',
    '.###########',
    '.###########',
    '.###########',
    '..#########.',
    '...#######..',
    '...#######..',
    '...#######..',
  ].forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x - 7 + i, y - 21 + j, 1, 1)
  })
}

export const PHASE_ICONS = {
  prepare: ['..#.#..', '.#####.', '##...##', '.#...#.', '##...##', '.#####.', '..#.#..'],
  code: ['.......', '.#...#.', '#..#..#', '#..#..#', '#..#..#', '.#...#.', '.......'],
  package: ['#######', '#..#..#', '#######', '#.....#', '#.....#', '#.....#', '#######'],
  tests: ['.......', '......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'],
}
/** A che fase è la build di una scrivania: quattro icone fisse, quella in corso è una tessera piena. */
export function drawPhases(ctx, d, color, { phase }) {
  const { x, y, w, h } = phaseBox(d)
  frame(ctx, x, y, w, h, '#0d1816')
  Object.entries(PHASE_ICONS).forEach(([name, rows], i) => {
    if (name === phase) box(ctx, x + 1 + i * 9, y + 1, 9, 9, color)
    ctx.fillStyle = name === phase ? C.ink : '#8fa5a1'
    rows.forEach((row, r) => {
      for (let k = 0; k < 7; k++) if (row[k] === '#') ctx.fillRect(x + 2 + i * 9 + k, y + 2 + r, 1, 1)
    })
  })
}

/** Telo e fascio insieme: il telo scende, poi si accende la luce. */
const LIT = 0.85
/** Quanto può essere larga la targa del proiettore. */
export const PLATE = 60
/**
 * Il telo del browser interno, `down` da 0 (avvolto) a 1. La pagina è finta e sempre la stessa: di quella vera non si sa
 * niente. In alto una linguetta per ognuno che lo usa, col colore della sua maglia.
 */
export function drawCloth(ctx, { cloth, foot }, down, shirts) {
  const { x, y, w, h } = cloth,
    open = Math.round(h * down)
  box(ctx, x + 2, foot - 2, w - 4, 2, '#0b121155')
  for (const px of [x, x + w - 2]) {
    box(ctx, px, y - 1, 2, foot - y, C.metalDark)
    box(ctx, px - (px === x ? 0 : 2), foot - 2, 4, 2, C.ink)
  }
  if (open > 1) {
    box(ctx, x + 1, y, w - 2, open, C.ink)
    box(ctx, x + 2, y, w - 4, open - 1, down < LIT ? '#aebbb8' : '#e9f3f0')
  }
  if (down >= LIT) {
    const left = x + 4,
      wide = w - 8,
      top = y + 2
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 2, y, w - 4, open - 1)
    ctx.clip()
    box(ctx, left, top, wide, 5, '#56706b')
    shirts.slice(0, 4).forEach((c, i) => {
      box(ctx, left + 1 + i * 8, top + 1, 7, 4, '#e9f3f0')
      box(ctx, left + 2 + i * 8, top + 2, 5, 2, c)
    })
    box(ctx, left, top + 5, wide, 4, '#c3d0cc')
    box(ctx, left + 7, top + 6, wide - 9, 2, '#f8fcfb')
    box(ctx, left + 1, top + 6, 2, 2, '#7d918d')
    box(ctx, left + 4, top + 6, 2, 2, '#7d918d')
    // un'immagine, un titolo, qualche riga e un pulsante
    const half = wide >> 1
    box(ctx, left, top + 11, half - 2, h - 17, '#9cc9dc')
    box(ctx, left, top + 11 + ((h - 17) >> 1), half - 2, h - 17 - ((h - 17) >> 1), '#7fb487')
    box(ctx, left + half, top + 11, half - 3, 2, '#3c4d4a')
    for (let i = 0; i < (h > 30 ? 4 : 2); i++) box(ctx, left + half, top + 15 + i * 3, half - (i % 2 ? 5 : 1), 1, '#8fa39f')
    box(ctx, left + half, y + h - 7, 9, 3, C.run)
    ctx.restore()
  }
  // il rullo, che c'è sempre, e l'asta in fondo al telo
  frame(ctx, x - 1, y - 4, w + 2, 5, C.metal)
  box(ctx, x, y - 3, w, 1, C.metalLight)
  if (open > 1) box(ctx, x + 1, y + open - 1, w - 2, 1, C.metalDark)
  else box(ctx, x + (w >> 1) - 1, y + 1, 2, 2, C.metalDark)
}
/** La luce dal proiettore al telo: ferma e tenue, così sotto si vede tutto. */
export function drawBeam(ctx, { cloth, cart }, down) {
  if (down < LIT) return
  const from = cloth.y + cloth.h,
    to = cart.y - 7,
    middle = cart.x + cart.w / 2
  for (const [color, more] of [
    ['rgba(255,244,205,0.10)', 0],
    ['rgba(255,244,205,0.10)', 5],
  ])
    for (let y = from; y < to; y++) {
      const half = Math.round(3 + ((cloth.w / 2 - 5) * (to - y)) / (to - from)) - more
      if (half > 0) box(ctx, middle - half, y, half * 2, 1, color)
    }
}
/** Il proiettore sul suo carrello; col telo giù porta il nome di chi usa il browser. */
export function drawProjector(ctx, { cart }, down, name) {
  const { x, y, w, h } = cart,
    lit = down >= LIT
  box(ctx, x, y + h - 1, w, 2, '#0b121155')
  frame(ctx, x, y - 1, w, 4, C.woodLight)
  for (const px of [x + 2, x + w - 4]) box(ctx, px, y + 3, 2, h - 3, C.woodDeep)
  frame(ctx, x + 4, y - 8, w - 8, 8, '#d5dedb')
  box(ctx, x + 5, y - 3, w - 10, 1, '#93a8a3')
  frame(ctx, x + (w >> 1) - 3, y - 9, 6, 4, lit ? '#fff4cd' : C.metalDark)
  box(ctx, x + w - 7, y - 5, 1, 1, lit ? C.ok : C.metalDark)
  if (!lit || !name) return
  const text = fit(name, PLATE - 8),
    wide = textWidth(text) + 8,
    left = x + ((w - wide) >> 1)
  frame(ctx, left, y + 2, wide, 12, '#15201e', C.run)
  label(ctx, text, left + 4, y + 4, C.text)
}
export function drawDeskScreen(ctx, d, color, on, big) {
  screenBack(ctx, d.x + 2, d.y - 15, color, on)
  if (big) screenBack(ctx, d.x + d.w - 14, d.y - 15, color, on)
}
/** Il telefono della Regia: `ring` trema, `up` ha la cornetta alzata. */
export function drawDeskPhone(ctx, d, state, t, still) {
  const shake = state === 'ring' && !still ? Math.floor(t * 9) % 2 : 0,
    x = d.x + 43 + shake,
    y = d.y - 9
  frame(ctx, x, y + 2, 11, 6, '#c9574d')
  ctx.fillStyle = C.paper
  ctx.fillRect(x + 4, y + 4, 3, 2)
  if (state !== 'up') frame(ctx, x - 1, y - shake, 13, 4, '#e07a6c')
  if (state !== 'ring') return
  ctx.fillStyle = C.gold
  for (const side of [-1, 1])
    for (const i of [0, 1]) {
      const px = x + 5 + side * (9 + i * 3 + shake)
      ctx.fillRect(px, y - 2 - i, 1, 4 + i * 2)
    }
}
export function drawLaptop(ctx, d, on) {
  const x = d.x + 4,
    y = d.y - 11
  frame(ctx, x, y, 12, 8, on ? '#8fa5a1' : '#4a5c58')
  box(ctx, x + 5, y + 3, 2, 2, on ? C.run : '#2b3836')
}

/** Il periodo si è azzerato dopo l'ultima lettura: quel numero non vale più, e quello nuovo non si sa. */
export const isOver = (l, w, now) => !!w.resetsAt && w.resetsAt <= now && !(l.checkedAt >= w.resetsAt)
export const levelColor = left => (left < 10 ? C.bad : left < 25 ? C.warn : C.run)
/** Quanto tempo manca all'azzeramento, da 0 a 100: se resta più abbonamento che tempo, si sta consumando piano. */
export const timeLeft = (w, now) =>
  w?.minutes && w.resetsAt ? Math.max(0, Math.min(100, (100 * (w.resetsAt - now)) / ((w.length ?? w.minutes) * 60000))) : null
/**
 * Come va il passo: `on` se resta almeno tanto abbonamento quanto tempo, `near` se manca poco, `off` se si sta correndo troppo
 * o è finito; null se non si sa.
 */
export function paceOf(w, now) {
  const time = timeLeft(w, now)
  if (!w || (time === null && w.left)) return null
  return !w.left ? 'off' : w.left >= time ? 'on' : w.left >= time - 10 ? 'near' : 'off'
}
const PACE = { on: C.ok, near: C.warn, off: C.bad }
/** Un dato vecchio ha gli stessi colori, spenti. */
const FADED = { [C.run]: '#35625d', [C.warn]: '#6e5c35', [C.bad]: '#74413d', '#9aa8ee': '#535c7c' }
/** Il passo peggiore fra quelli di un abbonamento; di un dato vecchio non si dice, perché dipende dall'ora di adesso. */
export const worstPace = (l, now) => {
  const all = l.stale ? [] : l.windows.filter(w => !isOver(l, w, now)).map(w => paceOf(w, now))
  return ['off', 'near', 'on'].find(p => all.includes(p)) ?? null
}

/**
 * Il tabellone: per ogni abbonamento il segnale del passo e due barre, sopra le 5 ore e sotto la settimana, con quanto resta e
 * la tacca del tempo. Un dato vecchio è spento e senza tacca; un trattino è un dato che non c'è, o non vale più.
 */
export function drawLimits(ctx, p, list, chipOf, now) {
  const pitch = Math.floor((p.w - 1) / 3),
    W = pitch - 27
  box(ctx, p.x + 2, p.y + p.h - 1, p.w - 4, 2, '#0b121166')
  frame(ctx, p.x, p.y, p.w, p.h, '#15201e')
  box(ctx, p.x + 1, p.y, p.w - 2, 1, C.metal)
  list.slice(0, 6).forEach((l, i) => {
    const x = p.x + 1 + (i % 3) * pitch,
      y = p.y + 1 + (i > 2 ? 23 : 0),
      chip = chipOf(l),
      pace = worstPace(l, now)
    if (i % 3) box(ctx, x - 1, y + 1, 1, 19, '#2d3b39')
    frame(ctx, x + 2, y, 19, 11, chip.back, chip.edge)
    label(ctx, chip.text, x + 2 + ((20 - textWidth(chip.text)) >> 1), y + 2, chip.ink)
    ctx.fillStyle = PACE[pace] ?? C.dim
    if (pace === 'on' || pace === 'off')
      for (let k = 0; k < 5; k++)
        ctx.fillRect(x + 11 - (pace === 'on' ? k : 4 - k), y + 14 + k, (pace === 'on' ? k : 4 - k) * 2 + 1, 1)
    else ctx.fillRect(x + 7, y + 15, 9, 3)
    const of = minutes => l.windows.find(w => w.minutes === minutes),
      valid = w => (w && !isOver(l, w, now) ? w : null),
      month = of(43200),
      bx = x + 24
    drawGauge(ctx, bx, y, W, valid(of(300)), now, l.stale)
    drawGauge(ctx, bx, y + 11, W, valid(of(10080)), now, l.stale)
    if (month) drawMonth(ctx, bx, y + 21, W, valid(month), now, l.stale)
  })
}
/**
 * Il mese, per chi ce l'ha: una striscia sottile di un altro colore, attaccata sotto la barra della settimana. Il numero sta
 * nella scheda.
 */
function drawMonth(ctx, x, y, W, w, now, old) {
  box(ctx, x, y, W + 2, 6, '#0b1211')
  box(ctx, x + 1, y + 1, W, 4, '#2d3b39')
  if (!w) return box(ctx, x + (W >> 1) - 1, y + 2, 4, 1, C.dim)
  const fill = Math.round((W * w.left) / 100),
    time = old ? null : timeLeft(w, now),
    mark = time === null ? null : Math.min(W - 1, Math.round((W * time) / 100)),
    color = w.left < 25 ? levelColor(w.left) : '#9aa8ee'
  box(ctx, x + 1, y + 1, fill, 4, old ? FADED[color] : color)
  if (mark === null) return
  for (let k = fill; k < mark; k++)
    for (let r = 0; r < 4; r++) if ((k + r) % 3 === 0) box(ctx, x + 1 + k, y + 1 + r, 1, 1, PACE[paceOf(w, now)])
  box(ctx, x + mark, y + 1, 3, 4, C.ink)
  box(ctx, x + 1 + mark, y + 1, 1, 4, '#ffffff')
}
/** Una barra del residuo larga `W`, col numero dentro, la tacca del tempo e tratteggiato quello che manca per arrivarci. */
function drawGauge(ctx, bx, by, W, w, now, old) {
  box(ctx, bx, by, W + 2, 11, '#0b1211')
  box(ctx, bx + 1, by + 1, W, 9, '#2d3b39')
  if (!w) {
    box(ctx, bx + (W >> 1) - 1, by + 5, 4, 1, C.dim)
    return
  }
  const fill = w.left ? Math.max(1, Math.round((W * w.left) / 100)) : 0,
    time = old ? null : timeLeft(w, now),
    mark = time === null ? null : Math.min(W - 1, Math.round((W * time) / 100)),
    state = paceOf(w, now),
    color = levelColor(w.left)
  box(ctx, bx + 1, by + 1, fill, 9, old ? FADED[color] : color)
  // quello che manca per arrivare alla tacca
  if (mark !== null && fill < mark)
    for (let k = fill; k < mark; k++)
      for (let r = 0; r < 9; r++) if ((k + r) % 3 === 0) box(ctx, bx + 1 + k, by + 1 + r, 1, 1, PACE[state])
  // la cifra va dove la tacca non la taglia: a sinistra o a destra nella parte piena, oppure in quella vuota
  const text = String(w.left),
    tw = textWidth(text),
    clear = at => mark === null || at + tw < mark || at > mark + 3
  const spots = [
      [3, fill >= tw + 3],
      [fill - tw, fill >= tw + 3],
      [W - tw, fill < W - 1 - tw],
      [Math.max(3, fill + 3), fill + 3 + tw < W],
    ]
      .filter(([, fits]) => fits)
      .map(([at]) => at),
    at = spots.find(clear) ?? spots[0] ?? 3,
    full = at + tw <= fill + 1
  if (!full) box(ctx, bx + at - 1, by + 1, tw + 2, 9, '#2d3b39')
  label(ctx, text, bx + at, by + 2, full && !old ? C.ink : C.text)
  if (mark !== null) {
    box(ctx, bx + mark, by - 1, 3, 4, C.ink)
    box(ctx, bx + mark, by + 8, 3, 3, C.ink)
    box(ctx, bx + 1 + mark, by, 1, 3, '#ffffff')
    box(ctx, bx + 1 + mark, by + 8, 1, 3, '#ffffff')
  }
}
const levels = c => [c.load, c.memory && (100 * c.memory.used) / c.memory.total, c.gpu && c.gpu.load]
/** L'armadio di un computer: tre colonne di spie, ventole e fumo quando è al massimo. `t` in secondi. */
export function drawCabinet(ctx, z, c, t, still) {
  const { x, y } = z.cabinet,
    off = c.off,
    all = levels(c)
  box(ctx, x, y + 53, 24, 2, '#0b121166')
  frame(ctx, x, y, 22, 54, '#2a3745')
  box(ctx, x + 1, y + 1, 20, 1, '#4a5d70')
  box(ctx, x + 1, y + 1, 1, 51, '#3a4a5b')
  // ventole: più il processore lavora, più girano
  for (const i of [0, 1]) {
    const fx = x + 3 + i * 9,
      fy = y + 4
    frame(ctx, fx, fy, 8, 8, '#111a22')
    const step = off || still ? 0 : Math.floor(t * (2 + (c.load ?? 0) / 9)) % 4,
      blade = off ? '#2e3b48' : '#7f95a8'
    for (const [bx, by] of [
      [
        [3, 1],
        [4, 6],
        [1, 4],
        [6, 3],
      ],
      [
        [5, 1],
        [2, 6],
        [1, 2],
        [6, 5],
      ],
      [
        [6, 2],
        [1, 5],
        [2, 1],
        [5, 6],
      ],
      [
        [6, 4],
        [1, 3],
        [4, 1],
        [3, 6],
      ],
    ][step])
      box(ctx, fx + bx, fy + by, 1, 1, blade)
    box(ctx, fx + 3, fy + 3, 2, 2, blade)
  }
  all.forEach((v, i) => {
    const bx = x + 3 + i * 6
    frame(ctx, bx - 1, y + 14, 6, 26, '#111a22')
    for (let k = 0; k < 8; k++) {
      const lit = !off && v !== null && v !== undefined && v > k * 12.5
      box(ctx, bx, y + 36 - k * 3, 4, 2, lit ? (k > 6 ? C.bad : k > 4 ? C.warn : C.run) : '#24313d')
    }
  })
  for (let i = 0; i < 6; i++)
    box(ctx, x + 3 + i * 3, y + 43, 2, 1, off ? '#24313d' : still || Math.sin(t * (3 + i * 1.7) + i * 2) > 0 ? C.ok : '#2f5a3a')
  box(ctx, x + 3, y + 47, 16, 1, '#111a22')
  box(ctx, x + 3, y + 49, 16, 1, '#111a22')
  if (!off && Math.max(all[0] ?? 0, all[2] ?? 0) >= 97)
    for (let i = 0; i < 4; i++) {
      const p = still ? i / 4 : (t * 0.45 + i / 4) % 1,
        s = 3 + Math.round(p * 4)
      ctx.fillStyle = `rgba(200,212,210,${(0.42 * (1 - p)).toFixed(2)})`
      ctx.fillRect(Math.round(x + 9 + Math.sin(i * 2 + p * 5) * 4), Math.round(y - 2 - p * 24), s, s)
      ctx.fillRect(Math.round(x + 8 + Math.sin(i * 2 + p * 5) * 4), Math.round(y - 1 - p * 24), s + 2, Math.max(1, s - 2))
    }
}

export function drawPhone(ctx, p, e, t, still) {
  const x = p.x - 6,
    y = p.y - 19
  if (e.state === 'busy' && e.age !== null) {
    ctx.fillStyle = '#4cc2b522'
    ctx.fillRect(x - 3, y - 2, 18, 21)
  }
  frame(ctx, x, y, 12, 19, '#1a2423', C.ink)
  box(ctx, x + 1, y + 1, 10, 1, C.metal)
  if (e.age === null) {
    box(ctx, x + 2, y + 3, 8, 13, '#0f1716')
    if (still || t % 2 < 1) box(ctx, x + 5, y + 9, 2, 1, C.warn)
    return
  }
  if (e.state === 'idle') {
    box(ctx, x + 2, y + 3, 8, 13, '#2c4f63')
    box(ctx, x + 2, y + 11, 8, 5, '#3b6a75')
    box(ctx, x + 4, y + 5, 4, 1, C.paper)
    return
  }
  box(ctx, x + 2, y + 3, 8, 13, '#d7ece8')
  const row = still ? 0 : Math.floor(t * 3) % 4
  for (let i = 0; i < 3; i++) box(ctx, x + 3, y + 4 + i * 2, 3 + ((i * 3 + row) % 4), 1, i === row % 3 ? C.run : '#8fb0aa')
  box(ctx, x + 2, y + 12, 8, 3, C.ink)
  if (e.percent === null) box(ctx, x + 2 + (still ? 2 : Math.floor(t * 6) % 6), y + 12, 2, 3, C.run)
  else box(ctx, x + 2, y + 12, Math.max(1, Math.round((e.percent * 8) / 100)), 3, e.failed ? C.bad : C.run)
}

const MARK = { ok: C.ok, failed: C.bad, aborted: C.warn, unknown: C.soft }
export function drawSheet(ctx, s, x) {
  box(ctx, s.x + 1, s.y + 1, s.w, s.h, '#63412a')
  box(ctx, s.x, s.y, s.w, s.h, C.paper)
  box(ctx, s.x, s.y + s.h - 1, s.w, 1, C.paperShade)
  box(ctx, s.x + 5, s.y - 1, 2, 2, '#c9574d')
  const c = MARK[x.result] ?? C.soft
  if (x.result === 'ok')
    for (const [i, j] of [
      [3, 5],
      [4, 6],
      [5, 7],
      [6, 6],
      [7, 5],
      [8, 4],
      [9, 3],
    ])
      box(ctx, s.x + i, s.y + j - 1, 1, 2, '#2f8a45')
  else if (x.result === 'failed')
    for (let i = 0; i < 6; i++) {
      box(ctx, s.x + 3 + i, s.y + 3 + i, 1, 1, '#c5362c')
      box(ctx, s.x + 8 - i, s.y + 3 + i, 1, 1, '#c5362c')
    }
  else if (x.result === 'aborted') box(ctx, s.x + 3, s.y + 5, 6, 2, '#b0761a')
  else label(ctx, '?', s.x + 5, s.y + 2, '#5f7470')
  box(ctx, s.x, s.y, 1, s.h, c)
}
const BELL = ['...#...', '..###..', '.#####.', '.#####.', '.#####.', '#######', '...#...']
const DIAL = ['..#####..', '.#ooooo#.', '#ooooooo#', '#ooooooo#', '#ooooooo#', '#ooooooo#', '#ooooooo#', '.#ooooo#.', '..#####..']
const MOON = ['...##..z.', '..##..zzz', '.###...z.', '.###.....', '.###.....', '.####...#', '..######.', '...####..', '.........']
/**
 * Sveglia o addormentata: un orologino verde con la lancetta che gira, rosso col segnale se è andata male, o la luna se è in
 * pausa.
 */
function drawAwake(ctx, x, y, on, bad, t, still) {
  const colors = on ? { '#': bad ? '#c5362c' : '#2f8a45', o: bad ? '#c5362c' : '#ffffff' } : { '#': '#6f82a8', z: '#c79a3a' }
  ;(on ? DIAL : MOON).forEach((row, r) => {
    for (let k = 0; k < 9; k++) if (colors[row[k]]) box(ctx, x + k, y + r, 1, 1, colors[row[k]])
  })
  if (bad) {
    box(ctx, x + 4, y + 2, 1, 3, '#ffffff')
    box(ctx, x + 4, y + 6, 1, 1, '#ffffff')
    return
  }
  if (!on) return
  const [dx, dy] = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ][still ? 1 : Math.floor(t) % 8]
  for (let k = 0; k < (dx && dy ? 3 : 4) - 1; k++) box(ctx, x + 4 + dx * k, y + 4 + dy * k, 1, 1, '#1c5a2b')
}
/**
 * L'agenda delle automazioni: chi è attiva e a che ora parte, chi dorme. Se c'è posto, il nome di chi è attiva ha una riga
 * tutta sua. `ringing` è quella che scatta adesso.
 */
export function drawAgenda(ctx, p, tasks, now, ringing, t, still) {
  const some = tasks.some(x => x.enabled),
    rows = tasks.slice(0, tasks.length > 3 ? 2 : 3),
    wide = tasks.length === rows.length && rows.reduce((h, x) => h + (x.enabled ? 20 : 12), 0) <= 35
  frame(ctx, p.x, p.y, p.w, p.h, some ? '#e6eeeb' : '#c3cdca')
  box(ctx, p.x + 1, p.y + 1, p.w - 2, 10, some ? '#a8433d' : '#5f6d6a')
  label(ctx, T.room.tasks, p.x + 13, p.y + 2, C.paper)
  const shake = ringing && !still ? Math.floor(t * 9) % 2 : 0
  ctx.fillStyle = ringing ? C.gold : C.paper
  BELL.forEach((row, r) => {
    for (let k = 0; k < 7; k++) if (row[k] === '#') ctx.fillRect(p.x + 3 + k + shake, p.y + 2 + r, 1, 1)
  })
  let y = p.y + 11
  rows.forEach((x, k) => {
    const step = !wide ? 11 : x.enabled ? 20 : 12,
      on = x.enabled,
      bad = on && failed(x),
      hour = hourText(x, now),
      ink = on ? '#1b2a27' : '#6a7975',
      time = bad ? '#b3261e' : '#1f6b35'
    if (x.id === ringing) box(ctx, p.x + 1, y, p.w - 2, step - 1, '#f3cf7a')
    if (k) box(ctx, p.x + 3, y - 1, p.w - 6, 1, '#c3d0cc')
    drawAwake(ctx, p.x + 2, y + (wide && on ? 5 : 1), on, bad, t, still)
    if (wide && on) {
      label(ctx, fit(x.short, p.w - 15), p.x + 13, y + 1, ink)
      label(ctx, /\d/.test(hour) ? T.room.at(hour) : hour === '-:--' ? T.room.onCall : hour, p.x + 13, y + 11, time)
    } else {
      if (on) label(ctx, hour, p.x + 13, y + 2, time)
      const left = p.x + (on ? 33 : 13)
      label(ctx, fit(x.short, p.x + p.w - 2 - left), left, y + 2, ink)
    }
    y += step
  })
  if (tasks.length > rows.length) label(ctx, T.room.more(tasks.length - rows.length), p.x + 13, y + 2, '#6a7975')
}
export function drawPullBoard(ctx) {
  const b = PULL_BOARD
  frame(ctx, b.x, -1, textWidth(T.room.pulls) + 9, 12, '#15201e')
  label(ctx, T.room.pulls, b.x + 5, 1, C.text)
  frame(ctx, b.x, b.y, b.w, b.h, C.metalLight)
  box(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, '#dfe8e5')
  box(ctx, b.x + 2, b.y + 2, b.w - 4, 1, C.paper)
}
export function drawPull(ctx, s, p) {
  const c = p.failed ? '#f3b3ab' : p.pending ? '#f2dca4' : p.ok ? '#bfe5c4' : '#cfdad7'
  box(ctx, s.x + 1, s.y + 1, s.w, s.h, '#9fb0ad')
  box(ctx, s.x, s.y, s.w, s.h, c)
  box(ctx, s.x + 13, s.y - 1, 4, 2, '#c9574d')
  label(ctx, fit(`#${p.number}`, 19), s.x + 2, s.y + 4, '#1b2a27')
  const m = s.x + 21,
    n = s.y + 4
  if (p.failed)
    for (let i = 0; i < 6; i++) {
      box(ctx, m + i, n + i, 2, 1, '#c5362c')
      box(ctx, m + 5 - i, n + i, 2, 1, '#c5362c')
    }
  else if (p.pending) for (const i of [0, 3, 6]) box(ctx, m + i, n + 3, 2, 2, '#a8731a')
  else if (p.ok) {
    box(ctx, m, n, 7, 7, '#2f8a45')
    box(ctx, m + 1, n - 1, 5, 9, '#2f8a45')
    for (const [i, j] of [
      [1, 3],
      [2, 4],
      [3, 3],
      [4, 2],
      [5, 1],
    ])
      box(ctx, m + i, n + j, 1, 2, C.paper)
  }
}
