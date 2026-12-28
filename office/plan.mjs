// La pianta dell'ufficio: misure in pixel della tela, mobili, posti e griglia dei passaggi. Nessun disegno.
export const WIDTH = 640,
  HEIGHT = 296,
  TILE = 8,
  WALL = 48
export const COLS = WIDTH / TILE,
  ROWS = HEIGHT / TILE

const at = (x, row, dir = 'down', extra) => ({ x, y: row * TILE + 7, dir, ...extra })

/** Le tre zone dei computer, da sinistra; `seats` sono le scrivanie. */
export const ZONES = [
  { id: 'first', x: 0, width: 176, seats: 3 },
  { id: 'second', x: 176, width: 176, seats: 3 },
  { id: 'here', x: 352, width: 128, seats: 2 },
].map(z => ({
  ...z,
  cabinet: { x: z.x + 5, y: 34, w: 22, h: 54 },
  desks: Array.from({ length: z.seats }, (_, i) => ({ x: z.x + 32 + i * 48, y: 88, w: 40, h: 16 })),
  bench: { x: z.x + 32, y: 132, w: z.seats * 48 - 8, h: 8 },
}))
/** Sui piani senza build c'è solo la zona di questo PC, larga: gli agenti lavorano qui, alle loro scrivanie. */
export const HOME = { id: 'here', x: 0, width: 480, cabinet: { x: 5, y: 34, w: 22, h: 54 }, desks: [], bench: null }
export const zonesOf = main => (main ? ZONES : [HOME])
export const zoneOf = id => ZONES.find(z => z.id === id)

export const OFFICE = { x: 480, y: 48, w: 160, h: 104, desk: { x: 528, y: 96, w: 64, h: 16 } }
/** Il tabellone degli abbonamenti, in basso a destra. */
export const LIMITS = { x: 400, y: 243, w: 239, h: 52 }
export const PULL_BOARD = { x: 492, y: 10, w: 70, h: 36 }
/** L'agenda delle automazioni, sulla parete di chi guida il piano. */
export const AGENDA = { x: 564, y: 1, w: 75, h: 46 }
/** La fotocopiatrice, contro la parete di chi guida il piano. */
export const COPIER = { x: 600, y: 48, w: 32, h: 16 }
/**
 * Il telo e il proiettore del browser interno: coi computer stanno nel passaggio fra le prime due zone, sugli altri piani sul
 * tappeto in basso a destra. `cloth` è il telo aperto, `cart` il carrello del proiettore, `box` tutto insieme.
 */
const SCREENS = {
  main: { cloth: { x: 168, y: 116, w: 40, h: 26 }, foot: 146, cart: { x: 176, y: 158, w: 24, h: 14 } },
  plain: { cloth: { x: 500, y: 164, w: 56, h: 36 }, foot: 208, cart: { x: 516, y: 224, w: 24, h: 14 } },
}
for (const s of Object.values(SCREENS)) s.box = { x: s.cloth.x, y: s.cloth.y - 4, w: s.cloth.w, h: s.cart.y + s.cart.h - s.cloth.y + 4 }
export const screenOf = main => SCREENS[main ? 'main' : 'plain']
export const DONE_BOARD = { x: 500, y: 160, w: 128, h: 32 }
export const DOOR = at(4, 35, 'down')
/** Da dove partono i pacchi per GitHub: un angolo libero su ogni piano, vicino all'ascensore. */
export const DISPATCH = { x: 119, y: 248 }

const row = (n, x, y, step, w) => Array.from({ length: n }, (_, i) => ({ x: x + i * step, y, w, h: 16 }))
/**
 * Tavoli personali: in `big` gli agenti principali, in `small` gli aiutanti. Sui piani senza build sono le due file nella
 * zona di questo PC; `more` serve a chi non ci sta, in file ordinate appena sotto.
 */
const TABLES = {
  main: { big: row(6, 136, 208, 56, 48), small: row(5, 136, 272, 48, 40), more: [] },
  plain: {
    big: row(7, 32, 80, 64, 48),
    small: row(7, 32, 144, 64, 48),
    more: [...row(6, 136, 208, 56, 48), ...row(5, 136, 272, 48, 40)],
  },
}
/** I tavoli della pianta scelta, per zona. */
export const SEATS = { ...TABLES.main }
export const tableOf = place => SEATS[place?.area]?.[place.index] ?? null

export const COUNTER = { x: 8, y: 184, w: 56, h: 8 }
export const SOFA = { x: 72, y: 176, w: 48, h: 16 }
export const ROUND_TABLE = { x: 56, y: 240, w: 16, h: 8 }
export const PLANTS = [
  { x: 624, y: 136 },
  { x: 488, y: 136 },
  { x: 120, y: 176 },
  { x: 472, y: 160 },
]

export const SHELVES = [
  { x: 408, y: 40, w: 64, h: 16 },
  { x: 568, y: 176, w: 64, h: 16 },
]
/** La cabina dell'ascensore, accanto a dove si entra. */
export const LIFT = { x: 0, y: 248, w: 24, h: 32 }

/** Tutto quello che ingombra, in rettangoli: la stanza coi computer, o quella semplice degli altri piani. */
const obstacles = main => [
  { x: 0, y: 0, w: WIDTH, h: WALL },
  ...zonesOf(main).flatMap(z => [z.cabinet, ...z.desks, ...(z.bench ? [z.bench] : [])]),
  ...(main ? [] : SHELVES),
  LIFT,
  LIMITS,
  { x: 480, y: 48, w: 8, h: 104 },
  { x: 480, y: 144, w: 48, h: 8 },
  { x: 560, y: 144, w: 80, h: 8 },
  OFFICE.desk,
  COPIER,
  { ...screenOf(main).cloth, y: (screenOf(main).foot >> 3) * TILE - TILE, h: TILE },
  screenOf(main).cart,
  ...(main ? [{ x: DONE_BOARD.x, y: 184, w: DONE_BOARD.w, h: 8 }] : []),
  ...Object.values(SEATS).flat(),
  COUNTER,
  SOFA,
  ROUND_TABLE,
  ...PLANTS.map(p => ({ ...p, w: 8, h: 8 })),
]
/** La stanza si vede in due metà: niente deve stare a cavallo del taglio (`CUT` in blocks.mjs). */
export let halved = false
const HALVED_ROW = [136, 184, 232, 280, 352].map(x => ({ x, y: 272, w: 40, h: 16 }))
export const GRID = new Uint8Array(COLS * ROWS)
/** Sceglie la pianta del piano: tavoli e passaggi cambiano sul posto, così tutti vedono quelli giusti. */
export function usePlan(main, split = false) {
  halved = split
  const tables = TABLES[main ? 'main' : 'plain']
  Object.assign(SEATS, tables)
  if (split) Object.assign(SEATS, main ? { small: HALVED_ROW } : { more: [...tables.more.slice(0, 6), ...HALVED_ROW] })
  GRID.fill(0)
  for (const o of obstacles(main))
    for (let r = Math.floor(o.y / TILE); r < Math.ceil((o.y + o.h) / TILE); r++)
      for (let c = Math.floor(o.x / TILE); c < Math.ceil((o.x + o.w) / TILE); c++) GRID[r * COLS + c] = 1
}
usePlan(true)

const behind = desk => at(desk.x + desk.w / 2, desk.y / TILE - 1)
// due colonne e tre file: ognuno ha lo spazio per la sua targhetta
const LOUNGE = [
  at(36, 24, 'up'),
  at(100, 24, 'down', { sofa: true }),
  at(36, 29, 'right'),
  at(92, 29, 'left'),
  at(36, 34),
  at(100, 34),
]
/** La fila: tre posti segnati per terra, poi chi non ci sta aspetta di lato. */
export const QUEUE_SPOTS = [
  at(534, 27),
  at(577, 27),
  at(618, 27),
  at(490, 27),
  at(468, 24),
  at(412, 24),
  at(356, 24),
  at(300, 24),
]
/** Dove si passeggia ogni tanto. */
export const STROLLS = [
  at(340, 7, 'up'),
  at(148, 7, 'up'),
  at(300, 21),
  at(440, 21),
  at(440, 29),
  at(388, 31),
  at(484, 26),
  at(132, 26),
]
export const PARTY = [at(512, 15, 'up'), at(608, 15, 'up'), at(496, 13, 'right'), at(544, 16, 'up')]

/** Davanti alla Regia: il capo a sinistra della scrivania, chi consegna a destra; e dove il capo beve il caffè. */
export const AT_REGIA = at(516, 12, 'right'),
  HANDOVER = at(540, 11, 'left'),
  DELIVERY_SPOT = at(604, 12, 'left'),
  AT_COFFEE = at(68, 24, 'up')
/** Davanti alla fotocopiatrice, e dove sta la copia appena uscita. */
export const AT_COPIER = at(627, 8, 'up'),
  COPY_OUT = at(556, 8)
/** Dove aspetta il fattorino delle automazioni, di fianco alla scrivania. */
export const ERRAND_SPOT = at(618, 14, 'left')

/** I telefoni sul banco di una zona, uno per emulatore. */
export function phoneAt(host, index, count) {
  const b = zoneOf(host).bench,
    pitch = Math.min(34, b.w / Math.max(1, count))
  return { x: Math.round(b.x + (b.w - pitch * count) / 2 + pitch * (index + 0.5)), y: b.y }
}
/** Il punto davanti a un foglio della bacheca o a una PR della lavagna. */
export const SHEETS = Array.from({ length: 16 }, (_, i) => ({
  x: DONE_BOARD.x + 5 + (i % 8) * 15,
  y: DONE_BOARD.y + 4 + (i >> 3) * 13,
  w: 12,
  h: 11,
}))
export const PULL_CARDS = Array.from({ length: 4 }, (_, i) => ({
  x: PULL_BOARD.x + 4 + (i % 2) * 33,
  y: PULL_BOARD.y + 4 + (i >> 1) * 16,
  w: 30,
  h: 14,
}))
export const frontOfSheet = i => at(SHEETS[i].x + 6, 25, 'up')
export const frontOfPull = i => at(PULL_CARDS[i].x + 15, 7, 'up')

/** La striscia delle fasi, sulla parete sopra una scrivania. */
export const phaseBox = desk => ({ x: desk.x + 1, y: 32, w: 38, h: 11 })

/** Da un posto assegnato alle coordinate; oltre l'ultima scrivania si lavora in piedi, lì accanto. */
export function spotOf(place) {
  const { area, index = 0, host } = place
  if (area === 'desk') {
    const z = zoneOf(host)
    return z.desks[index] ? { ...behind(z.desks[index]), desk: z.desks[index] } : at(z.x + 44 + (index - z.seats) * 32, 14)
  }
  if (area === 'phone') return at(phoneAt(host, index, place.count).x, 19, 'up')
  if (area === 'queue') return QUEUE_SPOTS[index % QUEUE_SPOTS.length]
  if (area === 'lead') return { ...behind(OFFICE.desk), desk: OFFICE.desk }
  const table = tableOf(place)
  if (table) return { ...behind(table), desk: table }
  return LOUNGE[index % LOUNGE.length]
}
/**
 * Dove si ferma chi va a parlare con qualcuno al suo posto: accanto a lui dietro le scrivanie, nel varco fra due, così non
 * copre targhette; null se non ha una scrivania.
 */
export const visitorOf = spot =>
  spot.desk ? at(spot.desk.x + spot.desk.w + 4, spot.desk.y / TILE - 1, 'left', { aside: true }) : null
export const LOUNGE_SIZE = LOUNGE.length
/** Un punto libero accanto a chi sta fermo, per andargli a parlare; `from` dice da che parte si preferisce arrivare. */
export function nearOf(spot, from = 'left') {
  const seat = visitorOf(spot)
  if (seat) return seat
  const free = p => p.x > 0 && p.x < WIDTH && p.y < HEIGHT && !GRID[Math.floor(p.y / TILE) * COLS + Math.floor(p.x / TILE)]
  const left = { x: spot.x - 24, y: spot.y, dir: 'right' },
    right = { x: spot.x + 24, y: spot.y, dir: 'left' }
  return [...(from === 'left' ? [left, right] : [right, left]), { x: spot.x, y: spot.y + 16, dir: 'up' }].find(free) ?? spot
}
