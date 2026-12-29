// Un fotogramma della stanza: mobili e persone in ordine di profondità, poi targhette, percentuali e segnali.
import { T } from '../lang/index.mjs'
import {
  AGENDA,
  COPIER,
  DOOR,
  HEIGHT,
  LIFT,
  LIMITS,
  OFFICE,
  PULL_BOARD,
  PULL_CARDS,
  SEATS,
  SHEETS,
  WALL,
  WIDTH,
  halved,
  phaseBox,
  phoneAt,
  screenOf,
  tableOf,
  zonesOf,
} from './plan.mjs'
import {
  ACCENT,
  C,
  buildFurniture,
  drawAgenda,
  drawCabinet,
  drawDeskPhone,
  drawDeskScreen,
  drawCall,
  drawLaptop,
  drawLift,
  drawLimits,
  drawOperation,
  drawPhone,
  drawVacant,
  tablePicture,
  drawPull,
  drawPullBoard,
  drawPhases,
  drawSheet,
  frame,
  label,
  paintRoom,
  drawCopier,
  drawBeam,
  drawCloth,
  drawParcel,
  drawProjector,
  PLATE,
  tintOfFloor,
} from './furniture.mjs'
import { CUT } from './blocks.mjs'
import { onForget, picture } from './canvas.mjs'
import { fit, textWidth } from './font.mjs'
import { FOOT, chipOf, glow, sprite } from './sprites.mjs'
import { doneKey } from './events.mjs'
import { HIGHEST, gradeOf } from './grades.mjs'
import { browsersOf } from './scene.mjs'
import { FALLEN, cupAt, sheetAt } from './entrance.mjs'

let room = null,
  roomKey = ''
const furniture = {}
function background(date, computers, plain, floor) {
  const signs = Object.fromEntries(
    computers.map(c => [
      c.id,
      {
        name: c.name,
        note: c.off
          ? T.room.off
          : c.blind || c.age === null
            ? T.room.noData
            : c.age > 45000
              ? T.cards.stuck(c.age < 60000 ? `${Math.round(c.age / 1000)} s` : `${Math.floor(c.age / 60000)} min`)
              : '',
      },
    ]),
  )
  const key = `${date.getHours()}:${date.getMinutes()}|${plain}|${halved}|${JSON.stringify(signs)}`
  if (key !== roomKey) {
    roomKey = key
    room = picture(WIDTH, HEIGHT, c => paintRoom(c, date, signs, plain && tintOfFloor(floor)))
  }
  return room
}

/** Il rettangolo di una figura, per il mouse. */
export const bodyBox = a => ({ x: a.x - 9, y: a.y - 28, w: 18, h: 30 })

const layer = () => picture(WIDTH, HEIGHT, c => empty(c))
/** Un fondo pieno: se manca un disegno si vede scuro, mai quello che c'era prima. */
function empty(c) {
  c.fillStyle = C.ink
  c.fillRect(0, 0, WIDTH, HEIGHT)
}
let back = null,
  base = null,
  front = null,
  things = [],
  taken = [],
  baseAt = -1,
  baseKey = ''
onForget(() => {
  room = back = base = front = null
  roomKey = baseKey = ''
  for (const kind in furniture) delete furniture[kind]
})
/** Lo strato fermo si rifà otto volte al secondo; fra una e l'altra si ridisegna solo attorno a chi cammina. */
const REFRESH = 0.115

export function drawScene(ctx, s) {
  const { actors, bodies, looks, time: t, party, still } = s
  back ??= layer()
  base ??= layer()
  front ??= layer()
  const walking = [],
    resting = []
  for (const a of actors.values()) {
    if (a.hidden) continue
    const b = bodies.find(x => x.id === a.id) ?? a.last
    if (!b || !looks.has(b.person)) continue
    a.last = b
    ;(a.walking || a.sliding ? walking : resting).push({ a, b, x: Math.round(a.x), y: Math.round(a.y) })
  }
  const key = `${s.version}|${s.hovered}|${s.pinned}|${walking.map(o => o.a.id)}`
  if (key !== baseKey || t - baseAt >= REFRESH || t < baseAt) {
    baseKey = key
    baseAt = t
    drawStill(s, resting)
  }
  empty(ctx)
  ctx.drawImage(base, 0, 0)
  const movers = walking.map(o => personThing(o, s))
  for (const m of movers) {
    // il quadretto si ricompone da capo, in ordine di profondità: niente ombre disegnate due volte
    const [x, y, w, h] = m.box
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.drawImage(back, 0, 0)
    for (const o of [...things, ...movers].filter(o => meets(o.box, m.box)).sort((p, q) => p.base - q.base)) o.draw(ctx)
    ctx.restore()
  }
  for (const o of placePlates(walking, s, [...taken], t).reverse()) drawPlate(ctx, looks, o)
  marks(ctx, walking, s)
  ctx.drawImage(front, 0, 0)
  if (s.gag) drawGag(ctx, s.gag)
  if (s.lamp < 1) dim(ctx, s.lamp, s.state.floor?.tasks?.length > 0)
  if (s.held) heldTag(ctx, s.held)
  if (s.parcel) drawParcel(ctx, s.parcel)
  for (const f of s.floats) floater(ctx, f, t)
  for (const p of s.planes) plane(ctx, p, t)
  if (party > t && !still) confetti(ctx, t, party)
}
/** La luce spenta di una stanza vuota: più scura, ma si legge tutto; il tabellone degli abbonamenti e l'agenda restano come sono. */
function dim(ctx, lamp, agenda) {
  ctx.fillStyle = `rgba(8,14,20,${(0.46 * (1 - lamp)).toFixed(3)})`
  ctx.beginPath()
  ctx.rect(0, 0, WIDTH, HEIGHT)
  ctx.rect(LIMITS.x, LIMITS.y - 1, LIMITS.w, LIMITS.h + 2)
  if (agenda) ctx.rect(AGENDA.x, AGENDA.y, AGENDA.w, AGENDA.h)
  ctx.fill('evenodd')
}
/** Quello che succede attorno a chi arriva di corsa: fogli, tazza, polvere della frenata, punto esclamativo. */
function drawGag(ctx, { kind, age, left, actor }) {
  const dot = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  if (kind === 'papers')
    for (let i = left; i < FALLEN.length; i++) {
      const { x, y, flat } = sheetAt(i, age),
        wide = flat || Math.floor(age * 9 + i) % 2 ? 7 : 4,
        high = flat ? 5 : 7
      frame(ctx, Math.round(x) - 4, Math.round(y) - 4, wide + 2, high + 2, C.paper)
      if (wide > 4) dot(x - 2, y - 1, 4, 1, '#8aa39e')
    }
  if (kind === 'cup') {
    const c = cupAt(age)
    if (c) {
      frame(ctx, Math.round(c.x) - 4, Math.round(c.y) - 4, 8, 8, '#e8efed')
      dot(c.x + 4, c.y - 2, 2, 4, '#e8efed')
      dot(c.x - 1, c.y - 7, 3, 3, '#6b4226')
      dot(c.x - 6, c.y - 10, 2, 2, '#6b4226')
    }
  }
  if (!actor) return
  const x = Math.round(actor.x),
    y = Math.round(actor.y)
  if (kind === 'dust')
    for (let i = 0; i < 4; i++) {
      const p = (age * 1.7 + i / 4) % 1,
        size = 2 + Math.round(p * 3)
      if (age < 0.75) dot(x - 8 - p * 16, y - 3 - p * 7, size, size, `rgba(207,202,186,${(0.9 * (1 - p)).toFixed(2)})`)
    }
  if (kind === 'oops' && age < 0.9) {
    frame(ctx, x + 9, y - 36, 7, 12, C.gold)
    dot(x + 12, y - 34, 1, 5, C.ink)
    dot(x + 12, y - 28, 1, 1, C.ink)
  }
}
const meets = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

const LIGHT = '#f4fbf9'
function personThing({ a, b, x, y }, { looks, hovered, pinned, still, time }) {
  const id = `person:${b.person}`
  return {
    base: a.y,
    box: [x - 14, y - 34, 28, 38],
    draw(ctx) {
      const look = a.look(b.work, still, b.operation),
        image = sprite(looks.get(b.person), { ...look, small: b.double })
      const left = x - FOOT.x,
        top = y - FOOT.y + (a.settled && a.spot.sofa ? -2 : 0)
      // chi sta uscendo dalla fotocopiatrice scivola fuori di lato, come un foglio
      const out = a.born === undefined ? 1 : Math.min(1, (time - a.born) / 2)
      if (out < 1) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, COPIER.x - 1, HEIGHT)
        ctx.clip()
        ctx.drawImage(image, left + Math.round((1 - out) * 52), top)
        return ctx.restore()
      }
      ctx.fillStyle = '#0b121155'
      ctx.fillRect(x - 8, y - 1, 16, 3)
      ctx.fillRect(x - 6, y - 2, 12, 5)
      if (id === pinned || id === hovered) ctx.drawImage(glow(image, id === pinned ? C.gold : LIGHT), left - 1, top - 1)
      ctx.drawImage(image, left, top)
    },
  }
}

/** Mobili, schermi, fogli e chi sta fermo; poi, sullo strato davanti, le loro scritte. */
function drawStill(s, resting) {
  const { state, people, tables, problems, hovered, pinned, time: t, still, date, hiddenSheets, hiddenPulls } = s
  const plain = state.floor && !state.floor.main ? state.floor.id : '',
    kind = plain ? 'plain' : 'main'
  const fixed = (furniture[kind] ??= buildFurniture(!plain))
  const under = back.getContext('2d')
  empty(under)
  under.drawImage(background(date, state.computers, plain, state.floor), 0, 0)
  for (const p of s.phases) drawPhases(under, p.desk, ACCENT[p.host], p)
  const board = state.repository === false ? state.pulls.length > 0 : !plain || state.pulls.length > 0
  if (board) drawPullBoard(under)
  state.pulls.slice(0, PULL_CARDS.length).forEach((p, i) => {
    if (!hiddenPulls.has(p.number)) drawPull(under, PULL_CARDS[i], p)
  })
  if (state.pulls.length > PULL_CARDS.length)
    label(under, `+${state.pulls.length - PULL_CARDS.length}`, PULL_CARDS[1].x + 16, 1, C.warn)
  if (board && !state.pulls.length)
    label(under, state.pullsAge === null ? T.room.pullsUnknown : T.room.noPulls, PULL_CARDS[0].x + 4, 24, '#5f7470')

  // negli altri piani la prima fila c'è sempre; dietro solo i tavoli di chi c'è
  const used = plain ? [...SEATS.big, ...[...tables.values()].map(tableOf)] : [],
    atHome = d => plain && !SEATS.more.includes(d)
  things = [...fixed, ...[...new Set(used)].map(d => tablePicture(d, atHome(d) ? ACCENT.here : ''))].map(f => ({
    base: f.base,
    box: [f.x, f.y, f.image.width, f.image.height],
    draw: c => c.drawImage(f.image, f.x, f.y),
  }))
  const add = (base, box, draw) => things.push({ base, box, draw })
  /** Un oggetto sotto il mouse si schiarisce; quello aperto ha il bordo d'oro. */
  const light = (id, x, y, w, h) => {
    if (id === hovered || id === pinned)
      add(9000, [x, y, w, h], c => {
        if (id !== pinned) {
          c.fillStyle = '#ffffff26'
          c.fillRect(x + 1, y + 1, w - 2, h - 2)
        }
        outline(c, x, y, w, h, id === pinned ? C.gold : LIGHT)
      })
  }
  const near = Math.min(...[...s.actors.values()].map(a => Math.hypot(a.x - DOOR.x, a.y - DOOR.y)))
  add(LIFT.y + LIFT.h + 0.1, [LIFT.x, LIFT.y - 6, 26, 38], g => drawLift(g, near < 14 ? 1 : near < 34 ? 0.6 : 0))
  add(COPIER.y + COPIER.h, [COPIER.x - 2, COPIER.y + 2, COPIER.w + 2, 19], g => drawCopier(g, s.copying))
  // il browser interno: telo, luce e proiettore, ognuno alla sua profondità
  const screen = screenOf(!plain),
    { cloth, foot, cart, box: whole } = screen,
    users = browsersOf(people)
  add(foot, [cloth.x - 1, cloth.y - 4, cloth.w + 2, foot - cloth.y + 4], g =>
    drawCloth(g, screen, s.cloth, users.map(p => s.looks.get(p.id).shirt)),
  )
  add(cart.y + cart.h, [cart.x + (cart.w - PLATE) / 2, cloth.y + cloth.h, PLATE, cart.y + cart.h + 2 - cloth.y - cloth.h], g => {
    drawBeam(g, screen, s.cloth)
    drawProjector(g, screen, s.cloth, users.length > 1 ? T.room.browsers(users.length) : users[0]?.short)
  })
  light('browser:all', whole.x - 2, whole.y - 1, whole.w + 4, whole.h + 2)
  if (state.limits?.length) {
    add(296, [LIMITS.x, LIMITS.y - 1, LIMITS.w, LIMITS.h + 2], g => drawLimits(g, LIMITS, state.limits, chipOf, date.getTime()))
    light('limits:all', LIMITS.x - 1, LIMITS.y - 1, LIMITS.w + 2, LIMITS.h + 2)
  }
  const tasks = state.floor?.tasks
  if (tasks?.length) {
    add(1, [AGENDA.x, AGENDA.y, AGENDA.w, AGENDA.h], g => drawAgenda(g, AGENDA, tasks, date.getTime(), s.ringing, t, still))
    light('tasks:all', AGENDA.x - 1, AGENDA.y - 1, AGENDA.w + 2, AGENDA.h + 2)
  }
  if (state.floor?.settled) add(230, [250, 160, 200, 110], drawVacant)
  for (const p of s.phases) {
    const b = phaseBox(p.desk)
    light(p.id, b.x - 1, b.y - 1, b.w + 2, b.h + 2)
  }
  if (state.pulls.length > PULL_CARDS.length)
    light('pulls:all', PULL_BOARD.x - 1, PULL_BOARD.y - 1, PULL_BOARD.w + 2, PULL_BOARD.h + 2)
  const seated = new Set(resting.filter(o => o.a.home && o.a.spot.desk).map(o => o.a.spot.desk))
  for (const z of zonesOf(!plain)) {
    const c = state.computers.find(x => x.id === z.id),
      k = z.cabinet
    if (!c) continue
    add(k.y + k.h, [k.x, k.y - 32, 26, k.h + 34], g => drawCabinet(g, z, c, t, still))
    light(`cabinet:${z.id}`, k.x - 2, k.y - 2, k.w + 4, k.h + 4)
    for (const d of z.desks)
      add(d.y + d.h + 0.1, [d.x, d.y - 17, d.w, 20], g => drawDeskScreen(g, d, ACCENT[z.id], seated.has(d)))
    c.emulators.forEach((e, i) => {
      const p = phoneAt(z.id, i, c.emulators.length)
      add(z.bench.y + z.bench.h + 0.1, [p.x - 9, p.y - 27, 24, 29], g => {
        drawPhone(g, p, e, t, still)
        if (problems.has(`phone:${e.port}`)) alarm(g, p.x + 4, p.y - 22)
      })
      light(`phone:${e.port}`, p.x - 8, p.y - 21, 16, 23)
    })
    if (c.off)
      add(9001, [z.x + 2, WALL, z.width - 4, 114], g => {
        g.fillStyle = '#0b1211a0'
        // telo e proiettore stanno fra due zone: non si spengono con una delle due
        g.save()
        g.beginPath()
        g.rect(z.x + 2, WALL, z.width - 4, 114)
        g.clip()
        g.beginPath()
        g.rect(z.x + 2, WALL, z.width - 4, 114)
        g.rect(cloth.x - 1, cloth.y - 4, cloth.w + 2, 5 + Math.round(cloth.h * s.cloth))
        const wide = s.cloth < 1 ? cart.w : PLATE
        g.rect(cart.x + (cart.w - wide) / 2, cart.y - 9, wide, cart.h + 11)
        g.fill('evenodd')
        g.restore()
      })
  }
  const boss = OFFICE.desk
  add(boss.y + boss.h + 0.1, [boss.x, boss.y - 17, boss.w + 6, 20], g => {
    drawDeskScreen(g, boss, C.gold, seated.has(boss))
    drawDeskPhone(g, boss, s.deskPhone, t, still)
  })
  const owned = new Set()
  for (const p of people) {
    const d = tableOf(tables.get(p.id))
    owned.add(d)
    if (d)
      add(d.y + d.h + 0.1, [d.x, d.y - 17, d.w, 35], g => {
        // nella zona di questo PC si lavora ai suoi schermi, altrove col portatile
        atHome(d) ? drawDeskScreen(g, d, ACCENT.here, seated.has(d)) : drawLaptop(g, d, seated.has(d))
        if (!seated.has(d)) {
          const n = fit(p.short, d.w - 4)
          label(g, n, d.x + Math.round((d.w - textWidth(n)) / 2), d.y + 6, '#c9a077')
        }
      })
  }
  for (const d of plain ? SEATS.big.filter(d => !owned.has(d)) : [])
    add(d.y + d.h + 0.1, [d.x, d.y - 17, d.w, 20], g => drawDeskScreen(g, d, ACCENT.here, false))
  state.recent.slice(0, SHEETS.length).forEach((x, i) => {
    const o = SHEETS[i],
      id = `sheet:${doneKey(x)}`
    if (hiddenSheets.has(doneKey(x))) return
    add(192.1, [o.x, o.y - 1, o.w + 1, o.h + 2], g => drawSheet(g, o, x))
    light(id, o.x - 2, o.y - 2, 16, 15)
  })
  state.pulls
    .slice(0, PULL_CARDS.length)
    .forEach((p, i) => light(`pull:${p.number}`, PULL_CARDS[i].x - 2, PULL_CARDS[i].y - 2, 34, 18))
  // le targhette delle scrivanie sono mobili come gli altri: chi passa davanti non ci finisce sotto
  taken = []
  const signs = placePlates(resting, s, taken, t)
  for (const o of signs)
    if (o.desk) add(o.desk.y + o.desk.h + 0.2, [o.x, o.y, o.w, o.h], g => drawPlate(g, s.looks, o))
  for (const o of resting) things.push(personThing(o, s))
  things.sort((p, q) => p.base - q.base)
  const c = base.getContext('2d')
  c.drawImage(back, 0, 0)
  for (const o of things) o.draw(c)

  const over = front.getContext('2d')
  over.clearRect(0, 0, WIDTH, HEIGHT)
  for (const o of signs.filter(o => !o.desk).reverse()) drawPlate(over, s.looks, o)
  marks(over, resting, s)
}

/** Il cartellino in mano, durante il cambio. */
function drawTag(ctx, chip, x, y) {
  frame(ctx, x, y, 17, 11, chip.back, chip.edge)
  label(ctx, chip.text, x + ((18 - textWidth(chip.text)) >> 1), y + 2, chip.ink)
}
/**
 * Il cartellino in mano a chi lo cambia: il vecchio dalla targhetta a sopra la testa, poi in tasca; il nuovo sul petto, dove
 * il fumetto non lo copre, e poi sulla targhetta.
 */
function heldTag(ctx, { actor, tag, move, done }) {
  const chip = chipOf(tag)
  if (!chip) return
  const x = Math.round(actor.x),
    y = Math.round(actor.y),
    above = { x: x - 8, y: y - 36 },
    chest = { x: x - 8, y: y - 14 },
    pocket = { x: x + 8, y: y - 17 },
    at = actor.plate?.chip && lettersOf(actor.plate),
    desk = at ? { x: at.x - ((18 - textWidth(chip.text)) >> 1), y: at.y - 2 } : pocket
  const [from, to] = { up: [desk, above], show: [above, above], away: [above, pocket], out: [pocket, chest], wear: [chest, chest], down: [chest, desk] }[move]
  const p = done * done * (3 - 2 * done),
    left = Math.round(from.x + (to.x - from.x) * p),
    top = Math.round(from.y + (to.y - from.y) * p),
    // in tasca entra un po' per volta, ed esce allo stesso modo
    inside = Math.max(0, (to === pocket ? p : from === pocket ? 1 - p : 0) - 0.6) / 0.4
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, 17, Math.round(11 * (1 - inside)))
  ctx.clip()
  drawTag(ctx, chip, left, top)
  ctx.restore()
}

const SIGN = { work: b => b.operation ?? 'tool', waits: () => 'wait', error: () => 'error' }
/** I segni attorno a una figura ferma (icona, campanella, errore, percentuale): anche un clic lì sopra apre la sua scheda. */
export function signBoxes(a, b, problems) {
  if (a.walking || (b.double && !b.task)) return []
  const x = Math.round(a.x),
    y = Math.round(a.y),
    high = a.home && b.task
  return [
    problems.has(`person:${b.person}`) && !b.double && { x: x + 7, y: y - 30, w: 9, h: 11 },
    high && ['build', 'result'].includes(b.work) && { x: x - 14, y: y - 43, w: 28, h: 14 },
    b.asks && !b.double
      ? high
        ? { x: x - 11, y: y - 68, w: 22, h: 24 }
        : { x: x - 34, y: y - 31, w: 22, h: 24 }
      : a.settled && !b.task && SIGN[b.work] && { x: x - 22, y: y - 25, w: 14, h: 12 },
  ].filter(Boolean)
}
const SIGN_COLOR = { waits: C.warn, error: C.bad }
/** Percentuali, errori aperti, sbuffi e la freccia su chi si sta cercando. */
function marks(ctx, list, { actors, problems, pinned, hovered, seek, time: t, still }) {
  // chi è in visita sta proprio dove andrebbe l'icona del vicino
  const crowded = a =>
    [...actors.values()].some(o => o !== a && !o.walking && Math.abs(o.y - a.y) < 12 && a.x - o.x > 0 && a.x - o.x < 32)
  for (const { a, b, x, y } of list) {
    const top = y - (b.double ? 25 : 29),
      id = `person:${b.person}`
    if (a.step?.pose === 'angry' && !a.walking) steam(ctx, x, top, t)
    if (a.home && b.task) tag(ctx, b, x, top, t, still)
    if (!b.double && problems.has(id)) alarm(ctx, x + 7, top - 1)
    if (b.asks && !b.double) a.home && b.task ? drawCall(ctx, x, top - 14, t, still) : drawCall(ctx, x - 23, top + 23, t, still)
    else if (a.settled && !a.talking && !b.task && !b.double && SIGN[b.work] && !crowded(a))
      drawOperation(ctx, x - 15, top + 17, SIGN[b.work](b), SIGN_COLOR[b.work])
    if (a.talking && !a.walking) voice(ctx, x, top, t, still)
    if (id === pinned || (seek && id === hovered))
      arrow(ctx, x, top - (a.home && b.task && b.work !== 'queue' ? 22 : 8) + (still ? 0 : Math.floor(t * 4) % 2))
  }
}
/** Un foglietto piegato ad aeroplano, dalla Regia a un agente. */
function plane(ctx, { from, to, born, time }, t) {
  const p = (t - born) / time
  if (p < 0 || p > 1) return
  const at = q => ({ x: from.x + (to.x - from.x) * q, y: from.y - 20 + (to.y - from.y) * q - Math.sin(q * Math.PI) * 30 })
  const { x, y } = at(p),
    left = to.x < from.x
  for (let i = 1; i < 5; i++) {
    const q = p - i * 0.035
    if (q > 0) {
      const o = at(q)
      ctx.fillStyle = `rgba(238,244,242,${0.5 - i * 0.1})`
      ctx.fillRect(Math.round(o.x), Math.round(o.y) + 3, 2, 1)
    }
  }
  ;['#......', '###....', '######.', '.#######', '..####.', '..##...'].forEach((row, j) => {
    for (let i = 0; i < row.length; i++)
      if (row[i] === '#') {
        ctx.fillStyle = j > 3 ? C.paperShade : C.paper
        ctx.fillRect(Math.round(x) + (left ? 7 - i : i) - 4, Math.round(y) + j, 1, 1)
      }
  })
}
/** Le onde della voce accanto alla testa di chi parla. */
function voice(ctx, x, y, t, still) {
  const n = still ? 3 : 1 + (Math.floor(t * 3) % 3)
  ctx.fillStyle = C.gold
  for (let i = 0; i < n; i++) {
    const h = 3 + i * 2
    ctx.fillRect(x - 11 - i * 3, y + 13 - i, 1, h)
    ctx.fillRect(x - 10 - i * 3, y + 12 - i, 1, 1)
    ctx.fillRect(x - 10 - i * 3, y + 13 - i + h, 1, 1)
  }
}

function outline(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, 1)
  ctx.fillRect(x, y + h - 1, w, 1)
  ctx.fillRect(x, y, 1, h)
  ctx.fillRect(x + w - 1, y, 1, h)
}
function arrow(ctx, x, y) {
  for (const [c, g] of [
    [C.ink, 1],
    [C.gold, 0],
  ]) {
    ctx.fillStyle = c
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 3 + i - g, y + i - g, 7 - i * 2 + g * 2, 1 + g * 2)
  }
}
/** L'errore non ancora risolto. */
function alarm(ctx, x, y) {
  frame(ctx, x, y, 9, 11, '#d8443a')
  ctx.fillStyle = '#fff'
  ctx.fillRect(x + 4, y + 2, 1, 4)
  ctx.fillRect(x + 4, y + 7, 1, 1)
}

/** Gli sbuffi di chi è arrabbiato. */
function steam(ctx, x, y, t) {
  for (const side of [-1, 1])
    for (const i of [0, 0.5]) {
      const p = (t * 1.6 + i) % 1,
        s = 2 + Math.round(p * 2)
      ctx.fillStyle = `rgba(238,244,242,${(0.9 * (1 - p)).toFixed(2)})`
      ctx.fillRect(Math.round(x + side * (9 + p * 7) - s / 2), Math.round(y + 9 - p * 5), s, s)
    }
}

/** La percentuale vera sopra la testa; se non si sa, una barra che scorre. */
function tag(ctx, b, x, y, t, still) {
  if (b.work === 'queue') return
  const { percent = null, failed } = b.task.item,
    text = b.work === 'result' ? T.room.result : percent === null ? '…' : `${percent}%`
  const w = Math.max(28, textWidth(text) + 8)
  // chi prova ha il telefono davanti alla testa: il cartellino va di fianco
  if (b.work === 'test') {
    x += 10 + (w >> 1)
    y += 20
  }
  const left = x - (w >> 1)
  frame(ctx, left, y - 14, w, 14, '#15201e')
  label(ctx, text, x - (textWidth(text) >> 1), y - (text === '…' ? 15 : 12), C.text)
  ctx.fillStyle = '#2d3b39'
  ctx.fillRect(left + 2, y - 4, w - 4, 2)
  ctx.fillStyle = failed ? C.bad : C.run
  if (percent !== null) ctx.fillRect(left + 2, y - 4, Math.max(1, Math.round(((w - 4) * percent) / 100)), 2)
  else ctx.fillRect(left + 2 + (still ? 8 : Math.floor(t * 10) % (w - 10)), y - 4, 6, 2)
}

/** Una piccola operazione appena fatta: il cartellino sale dalla figura, e se ha scritto dei file volano i fogli. */
function floater(ctx, { actor, text, color, kind, raised, born }, t) {
  const age = t - born
  if (age < 0 || actor.walking) return
  const x = Math.round(actor.x),
    top = Math.round(actor.y) - (raised ? 46 + Math.min(8, Math.floor(age * 6)) : 25 + Math.min(2, Math.floor(age * 4))),
    w = textWidth(text) + 8
  if (kind === 'files')
    for (let i = 0; i < 4; i++) {
      const p = age * 0.8 - i * 0.22
      if (p <= 0 || p >= 1) continue
      const px = Math.round(x - 14 - p * 9 + Math.sin(p * 9 + i) * 2),
        py = Math.round(actor.y - 14 - p * 26)
      ctx.fillStyle = C.ink
      ctx.fillRect(px - 1, py - 1, 7, 8)
      ctx.fillStyle = C.paper
      ctx.fillRect(px, py, 5, 6)
      ctx.fillStyle = '#8aa39e'
      ctx.fillRect(px + 1, py + 2, 3, 1)
      ctx.fillRect(px + 1, py + 4, 2, 1)
    }
  const left = Math.max(1, Math.min(WIDTH - w - 1, x - (w >> 1)))
  frame(ctx, left, top - 11, w, 12, color)
  label(ctx, text, left + 4, top - 9, C.ink)
}

/** Quanto sono larghi, sulla targhetta, il cartellino dell'abbonamento e le tacche del grado. */
const chipWidth = chip => textWidth(chip.text) + 4,
  gradeWidth = rank => (rank ? rank * 4 + 1 : 0)
/**
 * La targhetta di chi sta alla scrivania: il nome, e sotto l'abbonamento a sinistra e le tacche a destra. Su una riga sola non
 * ci starebbero senza accorciare i nomi. Tutta sotto il piano della scrivania, così non copre chi ci lavora.
 */
export function deskPlate(desk, text, chip, rank) {
  const name = textWidth(text) + 8,
    w = chip ? Math.max(name, chipWidth(chip) + gradeWidth(HIGHEST) + 6) : name
  // nella stanza divisa in due un nome lungo sporge dalla parte lontana dal taglio
  const spare = desk.w - w,
    x = desk.x + (halved && spare < 0 ? (desk.x < CUT ? spare : 0) : Math.round(spare / 2))
  return { x, y: desk.y + 2, w, h: chip ? 21 : 12, text, chip, rank }
}
/** La targhetta di chi sta in piedi o cammina: una riga, col nome sempre al centro e il resto ai lati. */
export function floorPlate(plate, chip, rank) {
  const side = chipWidth(chip) + 1,
    w = side + plate.w + gradeWidth(rank)
  return { ...plate, x: Math.max(1, Math.min(WIDTH - w - 1, plate.x - side)), w, side, chip, rank }
}
/** Dove sono le due lettere: lì il cartellino in mano parte e arriva. */
const lettersOf = o => ({ x: o.x + 3, y: o.y + (o.h > 12 ? 12 : 2) })
const hits = (o, box) => o.x < box.x + box.w && box.x < o.x + o.w && o.y < box.y + box.h && box.y < o.y + o.h
/** Una stanza divisa in due mostra una targhetta a cavallo del taglio metà di qua e metà di là. */
const cut = box => halved && box.x < CUT && box.x + box.w > CUT

/**
 * I posti delle targhette. `done` raccoglie quelli già presi: chi è di passaggio non copre il nome di nessuno, piuttosto non
 * mostra il suo. Chi è in piedi ha accanto al nome anche abbonamento e tacche solo se lì attorno c'è posto.
 */
function placePlates(drawn, { people, tagOf }, done, t) {
  const out = []
  if (!done.length)
    for (const { a, x, y } of drawn)
      if (a.home) done.push({ x: x - 7, y: y - 26, w: 14, h: a.spot.desk ? 18 : 26, body: true, a })
  for (const { a, b, x, y } of [...drawn].sort((p, q) => q.a.home - p.a.home || (p.b.id < q.b.id ? -1 : 1))) {
    const p = people.find(q => q.id === b.person)
    a.plate = null
    if (!p) continue
    const desk = a.home ? a.spot.desk : null,
      shown = tagOf(b.person, p, !b.double),
      // mentre lo cambia il posto del cartellino resta, vuoto
      chip = chipOf(shown ?? p),
      rank = gradeOf((shown ?? p).model)?.grade ?? 0,
      more = { a, p, empty: !shown, main: ['main', 'lead', 'boss'].includes(p.role) }
    const text = fit(b.double ? `+ ${p.short}` : p.short, desk ? desk.w : p.role === 'lead' ? OFFICE.desk.w : b.work === 'queue' ? 34 : 48),
      w = textWidth(text) + 8
    const aside = !a.walking && !desk && (a.home ? a.spot : a.at)?.aside
    const box = desk
      ? deskPlate(desk, text, chip, rank)
      : { x: Math.max(1, Math.min(WIDTH - w - 1, x - (w >> 1))), y: aside ? y - 43 : y + 3, w, h: 12, text }
    if (aside && a.home && done.some(o => !o.body && hits(o, box))) continue
    // due nomi vicini: il secondo scende di una riga; chi cammina passa dietro
    for (let i = 0; i < 3 && a.home && !desk && done.some(o => !o.body && hits(o, box)); i++) box.y += 12
    // una volta nascosta torna solo dopo mezzo secondo di spazio libero: niente nomi che lampeggiano
    if (!a.home) {
      if (done.some(o => o.a !== a && hits(o, box))) a.coveredAt = t
      if (t - (a.coveredAt ?? -9) < 0.5) continue
    }
    box.y = Math.min(box.y, HEIGHT - box.h)
    out.push(Object.assign(box, more, { desk }))
    done.push(box)
  }
  // prima tutti i nomi, poi il resto dove avanza posto: per farlo stare non si nasconde e non si sposta nessun nome
  for (const box of out) {
    const { a, p } = box,
      chip = !box.desk && chipOf(tagOf(p.id, p, true) ?? p)
    if (chip) {
      const wide = floorPlate(box, chip, gradeOf((tagOf(p.id, p, true) ?? p).model)?.grade ?? 0)
      if (cut(wide) || done.some(o => o !== box && !(o.body && o.a === a) && hits(o, wide))) a.tightAt = t
      if (t - (a.tightAt ?? -9) >= 0.5) Object.assign(box, wide)
    }
    a.plate = box
  }
  return out
}
function drawPlate(ctx, looks, { p, main, text, chip, rank, empty, side = 0, ...box }) {
  const left = box.x + side,
    two = box.h > 12,
    // con due righe il nome resta in mezzo anche se la targhetta è più larga di lui
    name = two ? left + 4 + ((box.w - 7 - textWidth(text)) >> 1) : left + 5
  frame(ctx, box.x, box.y, box.w, box.h, main ? '#22312e' : '#15201e', main ? '#c79a3a' : C.ink)
  ctx.fillStyle = looks.get(p.id).shirt
  ctx.fillRect(left + 1, box.y + 1, 2, 10)
  label(ctx, text, name, box.y + 2, p.role === 'lead' || p.role === 'boss' ? C.gold : C.text)
  if (!chip) return
  const at = lettersOf(box)
  ctx.fillStyle = empty ? C.ink : chip.back
  ctx.fillRect(box.x + 1, at.y - 1, chipWidth(chip), two ? 9 : 10)
  if (empty) return
  label(ctx, chip.text, at.x, at.y, chip.ink)
  // larghe due e staccate di due: si contano anche dove un punto del disegno è un punto dello schermo
  ctx.fillStyle = rank === HIGHEST ? C.gold : '#f4fbf9'
  for (let i = 0; i < rank; i++) ctx.fillRect(box.x + box.w - 1 - gradeWidth(rank) + i * 4, at.y + 1, 2, 5)
}

const COLORS = [C.gold, C.bad, C.run, '#9a6fd0', C.ok]
function confetti(ctx, t, end) {
  const age = 5 - (end - t)
  for (let i = 0; i < 46; i++) {
    const fall = age * (26 + ((i * 7) % 22)) - ((i * 13) % 40)
    if (fall < 0 || fall > 96) continue
    ctx.fillStyle = COLORS[i % COLORS.length]
    ctx.fillRect(
      Math.round(OFFICE.x + 8 + ((i * 47) % 146) + Math.sin(age * 4 + i) * 3),
      WALL + Math.round(fall),
      2,
      ((i + Math.floor(t * 8)) % 2) + 1,
    )
  }
}
