// L'ufficio, un piano per volta: prende lo stato, muove gli omini, disegna e risponde a mouse, tocco e tastiera.
import { headline, safe, show, why } from '../cards.mjs'
import { NAME, T, fillPage, person, translate } from '../lang/index.mjs'
import { Actor, SPEED } from './actors.mjs'
import { BossScenes, variantOf } from './boss.mjs'
import { lateCall, HURRY, Shift, entranceSteps, exitSteps } from './entrance.mjs'
import { blocksOf, boxToPage, nearest, toPage as pageOf, stripOf, toRoom, viewOf } from './blocks.mjs'
import { compareStates, doneKey, forksBetween, mergesBetween, movesBetween, operationsBetween, publishedBetween, switchesBetween, talkNews } from './events.mjs'
import { createFeed } from './feed.mjs'
import { DEMO_LENGTH, demoState } from './demo.mjs'
import {
  bubbleCount,
  bubblesFull,
  cardOf,
  clearBubbles,
  hasBubble,
  markChart,
  phaseLabel,
  placeCard,
  renderChart,
  renderList,
  say,
  setBubbleLimit,
  updateBubbles,
} from './overlay.mjs'
import {
  AGENDA,
  AT_REGIA,
  DISPATCH,
  DONE_BOARD,
  DOOR,
  HEIGHT,
  LIMITS,
  OFFICE,
  PARTY,
  PULL_BOARD,
  PULL_CARDS,
  SHEETS,
  STROLLS,
  WIDTH,
  frontOfPull,
  frontOfSheet,
  nearOf,
  phaseBox,
  phoneAt,
  screenOf,
  spotOf,
  usePlan,
  visitorOf,
  zoneOf,
  zonesOf,
} from './plan.mjs'
import { TONE, accountNames, factOf, joke, operationText, remarksOf } from './phrases.mjs'
import { restingOf } from './resting.mjs'
import { browsersOf, floorView, isEmpty, lastTouchOf, latestFloor, openProblems, peopleOf, phaseOf, placeBodies, tablesOf } from './scene.mjs'
import { BOSS_LOOK, COURIER_LOOK, LEAD, looksOf } from './sprites.mjs'
import { drawRide } from './furniture.mjs'
import { forget, picture } from './canvas.mjs'
import { animateTower, floorsOf, freeLadders, holdLadder, outside, renderTower, rideTower, setupTower, stillTower } from './tower.mjs'
import { Parcel } from './parcel.mjs'
import { Switches } from './switches.mjs'
import { bodyBox, drawScene, signBoxes } from './view.mjs'

const $ = id => document.getElementById(id)
const params = new URLSearchParams(location.search),
  demo = params.has('demo')
const canvas = $('room'),
  /** La tela della stanza, e quella della metà destra quando lo schermo è stretto. */
  panes = [canvas, $('room-right')],
  screens = panes.map(c => c.getContext('2d', { alpha: false })),
  stage = $('stage'),
  scroller = $('scroller'),
  card = $('card')
canvas.width = WIDTH
panes.forEach(c => (c.height = HEIGHT))
const calm = matchMedia('(prefers-reduced-motion: reduce)')

let raw = null,
  floorId = params.get('floor'),
  ride = null
let state = null,
  received = 0,
  broken = false,
  /** I dati arrivano, ma non si riesce a usarli. */
  unusable = false
let people = [],
  looks = new Map(),
  bodies = [],
  /** Chi è del piano ma è andato via, perché lì non lavora nessuno. */
  absent = [],
  tables = new Map(),
  problems = new Map()
const actors = new Map(),
  hiddenSheets = new Set(),
  hiddenPulls = new Set()
let party = 0,
  hovered = null,
  pinned = null,
  seek = false,
  version = 0
const touch = matchMedia('(pointer: coarse)')
/**
 * Schermo stretto (`phone`, la pagina scorre) o basso e largo (`small`, classe `compact`: sta tutto lì): in tutti e due si vede il palazzo o una
 * stanza (`inside`), non insieme.
 */
let phone = false,
  small = false,
  inside = true,
  /** La stanza è scorsa via dallo schermo: è inutile disegnarla. */
  away = false,
  towerAt = 0,
  layout = blocksOf({ width: 0, height: 0 }),
  /** La densità dello schermo per cui è fatta. */
  density = 0,
  /** Alla misura dello schermo, quando i pixel del disegno vanno mescolati. */
  smooth = false,
  /** Dove si disegna: sullo schermo, o a parte se poi la stanza va divisa in due. */
  ctx = screens[0]
const seconds = () => performance.now() / 1000
const stateNow = () => state.now + Date.now() - received
const scene = () => ({ state, people, bodies: [...bodies, ...absent], problems, phases, visitors, used, absent })

// ---- dallo stato agli omini

let plan = null, // la pianta in uso: coi computer delle build o senza
  halves = false
/** `moves` dice chi ha appena cambiato piano (`movesBetween`): chi parte e chi arriva ha il suo scatolone. */
function apply(next, moves = new Map()) {
  // un piano può diventare quello delle build cambiando le impostazioni: la stanza riparte da capo
  const main = !next.floor || next.floor.main
  if (main !== plan || layout.split !== halves) {
    plan = main
    halves = layout.split
    usePlan(main, halves)
    actors.clear()
    bodies = []
    absent = []
  }
  const talk = talkNews(state, next),
    events = compareStates(state, next),
    operations = operationsBetween(state, next),
    // una stanza vuota non è una stanza appena aperta
    first = !state || !(bodies.length || absent.length),
    changes = steady ? switchesBetween(state, next) : []
  // si recita solo quello che succede sotto gli occhi di chi guarda
  const onStage = steady && !first && !calm.matches && watched(floorId)
  const published = steady && publishedBetween(state, next, opened)
  steady = !document.hidden
  state = next
  version++
  people = peopleOf(state)
  // prima di far uscire chi se ne va: il suo cambio non si finisce
  switches.keep(new Set(people.map(p => p.id)))
  const before = looks
  looks = looksOf(people).set('boss', BOSS_LOOK).set('courier', COURIER_LOOK)
  for (const id of visitors.keys()) looks.set(id, LEAD)
  // chi sta uscendo non è più fra le persone del piano: tiene il suo aspetto finché non è fuori
  for (const { guest } of actors.values())
    if (guest && !looks.has(guest.id) && before.has(guest.id)) looks.set(guest.id, before.get(guest.id))
  tables = tablesOf(people)
  problems = openProblems(state, people)
  bodies = placeBodies(state, people, [...bodies, ...absent])
  const call = talk.find(e => e.type === 'message' || e.type === 'task'),
    back = shift.update({ empty: isEmpty(state, bodies), called: !!call, first }, seconds()),
    returning = new Set(back ? bodies.map(b => b.id) : [])
  absent = shift.away ? bodies : []
  if (shift.away) bodies = []
  if (first || !shift.away) lampOn = !shift.away
  if (first) lamp = +lampOn
  if (back) for (const b of bodies) turnBack(actors.get(b.id), onStage)
  const late = lateEntrance(first)
  if (late) {
    lampOn = false
    lamp = 0
  }
  const alive = new Set(bodies.map(b => b.id))
  for (const a of actors.values())
    if (a.id !== 'boss' && a.id !== 'courier' && !visitors.has(a.id) && !alive.has(a.id) && !a.leaving && !a.packing) {
      const move = a.id === a.guest?.id && moves.get(a.id)
      if (move && !first) packUp(a, move)
      else if (calm.matches) actors.delete(a.id)
      else {
        if (a.guest?.status) sayAs(a, a.guest, { joke: joke('bye'), tone: 'chat' })
        a.leave()
      }
    }
  let boxes = 0,
    behind = 0
  for (const b of bodies) {
    const spot = spotOf(b.place)
    let a = actors.get(b.id)
    const enters = late && b.id === lead()?.id
    if (!a || a.leaving || a.packing) actors.set(b.id, (a = new Actor(b.id, enters ? DOOR : first || calm.matches || (returning.has(b.id) && !onStage) ? spot : (a ?? DOOR))))
    const p = people.find(p => p.id === b.person),
      comes = returning.has(b.id) && !a.guest,
      fresh = !a.guest && !comes && !first && !b.double && p.status,
      move = fresh && moves.get(p.id)
    a.guest = p
    if (move) moveIn(a, spot, move, boxes++)
    if (comes && onStage) b.id === lead()?.id ? rushIn(a, spot, call) : a.act([{ pose: 'stand', ms: 2500 + behind++ * 800, hidden: true }, { go: spot }])
    if (enters) rushIn(a, spot, late.call)
    a.place(spot, (first && !enters) || calm.matches || (comes && !onStage))
    // un agente nuovo entra dall'ascensore e si presenta
    if (fresh && !move) {
      const hello = () => speak(a, 'hello', p.role === 'lead' ? p.name : `${p.name}: ${p.title}`)
      calm.matches ? hello() : a.act([{ go: spot }, { pose: 'wave', ms: 1800, dir: 'down', run: hello }])
    }
  }
  // il tempo è passato mentre non si guardava: si trova la stanza già vuota
  if (!onStage && shift.due(seconds())) goHome(true)
  // aprendo la pagina il telo è già com'è; poi scende e risale
  if (first) cloth = browsersOf(people).length ? 1 : 0
  phases = phasesNow()
  for (const e of events) direct(e)
  for (const o of operations) operate(o)
  // un compito in attesa si vede anche aprendo la pagina a cose già cominciate
  if (first) errands.clear()
  for (const e of [...talk, ...(state.floor?.due ?? [])]) {
    if (e.type === 'task') {
      if (errands.has(e.id)) continue
      errands.add(e.id)
    }
    calm.matches ? tellStill(e) : scenes.add(e)
  }
  if (state.tower && state.tower.boss !== state.floor.id) scenes.called()
  switched(changes, first)
  if (published && !first && watched(floorId)) parcel.add(seconds())
  const live = new Set(state.recent.map(doneKey))
  for (const k of hiddenSheets) if (!live.has(k)) hiddenSheets.delete(k)
}

// ---- la stanza vuota

const shift = new Shift()
let lamp = 1, // quanta luce c'è in stanza, da 0 a 1
  lampOn = true,
  /** Quello che si vede attorno a chi arriva di corsa: { kind, since, left }. */
  gag = null
const setGag = (kind, left = 0) => {
  gag = kind && { kind, left, since: gag?.kind === kind ? gag.since : seconds() }
}
/** Le riaccensioni già viste, coi soli tempi: ricaricando la pagina l'entrata non si ripete. */
const SEEN = 'pixel-office:seen'
let seenWakes = []
try {
  seenWakes = JSON.parse(sessionStorage.getItem(SEEN)) ?? []
} catch {
  /* senza memoria della scheda si ricomincia */
}
/** Il piano si è riacceso mentre si guardava altrove, e chi lo guida arriva adesso: una volta sola per riaccensione. */
function lateEntrance(first) {
  const { floor } = state,
    shows = inside && !document.hidden && !((phone || small) && away)
  if (!floor?.woke || !shows || seenWakes.includes(floor.woke)) return null
  // chi è già in stanza lo vede entrare subito, o ha visto che c'era
  seenWakes = [...seenWakes.slice(-19), floor.woke]
  try {
    sessionStorage.setItem(SEEN, JSON.stringify(seenWakes))
  } catch {
    /* vale finché la pagina è aperta */
  }
  return first && !calm.matches ? lateCall(floor, bodies, state.now) : null
}
/** Chi guida il piano arriva di corsa; senza un messaggio (si è mosso un suo agente) arriva e basta. */
function rushIn(a, spot, call) {
  const kind = call && variantOf(call.id).entrance
  lampOn = false
  a.arriving = true
  const done = () => {
    a.arriving = false
    a.speed = SPEED
  }
  a.act(entranceSteps(kind ?? 'walk', spot, { gag: setGag, lamp: () => (lampOn = true), done }))
}
/** Stava uscendo e lo richiamano: torna indietro in fretta. */
function turnBack(a, live) {
  if (!a?.resting) return
  a.resting = a.packing = a.leaving = false
  a.skip()
  a.path = []
  a.arriving = live && a.id === lead()?.id
  a.speed = HURRY
  // `apply` gli ridà il suo posto: qui basta che si fermi e capisca
  a.act([
    { pose: 'stand', ms: 400, dir: 'down', run: () => a.id === lead()?.id && live && setGag('oops') },
    { go: spotOf(bodies.find(b => b.id === a.id).place) },
    {
      pose: 'stand',
      ms: 50,
      run: () => {
        a.arriving = false
        a.speed = SPEED
        if (gag?.kind === 'oops') setGag(null)
      },
    },
  ])
  if (!live) a.skip()
}
/** Prima di uscire si finisce tutto: scene, consegne, fumetti. */
const occupied = () =>
  scenes.current ||
  scenes.queue.length ||
  scenes.errand ||
  boss() ||
  visitors.size ||
  planes.length ||
  parcel.flying ||
  switches.current ||
  bubbleCount() > 0 ||
  party > seconds() ||
  bodies.some(b => actors.get(b.id).busy)
/** Non c'è più niente da fare: se ne vanno tutti, e chi guida il piano spegne la luce. Con `now` senza scena. */
function goHome(now) {
  shift.away = true
  absent = bodies
  bodies = []
  version++
  const boss = lead()?.id,
    order = absent.filter(b => b.id !== boss).concat(absent.filter(b => b.id === boss))
  if (now) {
    for (const b of order) actors.delete(b.id)
    lampOn = false
    lamp = 0
    return
  }
  order.forEach((b, i) => {
    const a = actors.get(b.id),
      last = i === order.length - 1,
      // se intanto lo richiamano, quello che restava da fare non vale più
      still = f => () => a.resting && f()
    a.last = b
    a.packing = a.resting = true
    a.act(
      exitSteps(i, last, {
        bye: still(() => last && a.guest && sayAs(a, a.guest, { joke: joke('bye'), tone: 'chat' })),
        dark: still(() => (lampOn = false)),
        leave: still(() => a.leave()),
      }),
    )
  })
}
/** Chi è in stanza e non sta uscendo. */
const present = id => {
  const a = actors.get(id)
  return a && !a.resting ? a : null
}
function moveLamp(dt) {
  const to = lampOn ? 1 : 0
  lamp = calm.matches ? to : lamp < to ? Math.min(to, lamp + dt / 1.6) : Math.max(to, lamp - dt / 1.6)
}

// ---- chi si trasferisce

/** Parla solo chi si trasferisce: gli agenti che porta con sé lo seguono. */
const tellMove = (a, { person: p, alone }, kind, fact) =>
  alone && sayAs(a, p, { joke: joke(kind), fact, tone: 'plain' })
/** Raccoglie le sue cose, saluta e va all'ascensore. */
function packUp(a, move) {
  const bye = () => tellMove(a, move, 'packing', T.bubbles.movesTo(move.to.name))
  if (calm.matches) {
    bye()
    return actors.delete(a.id)
  }
  a.skip()
  a.packing = true
  a.act([
    { pose: 'box', ms: 2200, dir: 'down', hold: 'box', run: bye },
    { pose: 'box', ms: 50, run: () => a.leave('box') },
  ])
}
/** Esce dall'ascensore con lo scatolone, uno per volta, lo porta al suo posto e dice da dove arriva. */
function moveIn(a, spot, move, turn) {
  const hello = () => tellMove(a, move, 'arrived', T.bubbles.movedFrom(move.from.name))
  if (calm.matches) return hello()
  a.hold = 'box'
  a.act([
    { pose: 'box', ms: 60 + turn * 900, dir: 'down' },
    { go: spot },
    { pose: 'box', ms: 700, dir: 'down' },
    { pose: 'wave', ms: 1800, dir: 'down', hold: null, run: hello },
  ])
}

// ---- chi cambia fornitore o abbonamento

/** Fra il prossimo stato e quello di adesso non ci sono errori né vuoti. */
let steady = false
/** Che cosa usava prima chi è cambiato sotto gli occhi della pagina: persona → { name, at, instance }, `instance` è quella nuova. */
const used = new Map()
/** Le scene brevi non si riprendono: dopo un vuoto, o altrove, si vede com'è adesso. */
function dropShort() {
  switches.drop()
  parcel.drop()
}
const switches = new Switches({
  actor: id => actors.get(id) ?? null,
  // chi ha una build ha già percentuale e fasi sopra la testa: cambia il cartellino e lo dice
  reduced: id => calm.matches || !!bodies.find(b => b.id === id)?.task,
  // il fumetto deve uscire mentre mostra il cartellino, non dopo
  blocked: () => !!scenes.current || bubblesFull(),
  tell: tellSwitch,
  changed: () => version++,
})
function tellSwitch(id, from, to) {
  const a = actors.get(id),
    p = people.find(p => p.id === id)
  if (!a || !p) return
  sayAs(a, p, {
    joke: joke('switched'),
    fact: T.bubbles.switched(...accountNames(from, to)),
    tone: 'plain',
  })
}
function switched(changes, first) {
  for (const { id, from, to } of changes) used.set(id, { name: accountNames(from, to)[0], at: stateNow(), instance: to.instance })
  // un cambio che non si è visto accadere: quello che si sapeva non vale più
  for (const p of people) if (p.instance && used.has(p.id) && used.get(p.id).instance !== p.instance) used.delete(p.id)
  if (first || !watched(floorId)) return switches.drop()
  switches.add(changes)
  if (calm.matches) switches.update(seconds())
}

// ---- qualcosa è stato pubblicato su GitHub

let opened = Infinity // l'ora del primo dato mostrato: prima di allora la pagina non c'era
const parcel = new Parcel({
  calm: () => calm.matches,
  blocked: () => !!switches.current || bubblesFull(),
  tell: () =>
    say({
      now: true,
      key: 'parcel',
      name: 'GitHub',
      color: '#e0913f',
      joke: joke('published'),
      fact: T.bubbles.published(state.floor?.alone || state.floor?.project === T.people.noProject ? '' : state.floor?.project),
      tone: 'plain',
      anchor: () => ({ x: DISPATCH.x, y: DISPATCH.y - 2 }),
    }),
})

// ---- piani che nascono da un altro, e che ci si riuniscono

/** Il piano è quello che si guarda, e la stanza si vede. */
const watched = id => id === floorId && inside && !ride && !((phone || small) && away)
/** Con meno movimento lo dice chi guida il piano, senza scena. */
const tellCalm = (f, fact) => {
  const a = watched(f.id) && actors.get(lead()?.id)
  if (a) sayAs(a, a.guest, { joke: joke('family'), fact, tone: 'plain' })
}
/** La scena si recita sul piano d'origine; se si guarda altro si vede solo la corsa nel palazzo. */
function born(e) {
  if (calm.matches) return tellCalm(e.from, T.bubbles.bornHere(e.to.name))
  if (!watched(e.from.id) || !present(lead()?.id)) return rideTower({ ...e, hold: 'sheet' })
  // la scaletta la costruisce chi sale ad aprire il piano, quando esce dalla stanza
  holdLadder(e.to.id)
  scenes.add({ ...e, type: 'fork' })
}
/** Giù con la cartellina, e su a mani vuote. */
function roundTrip(e) {
  rideTower({ ...e, hold: 'folder', person: e.from.people[0] })
  rideTower({ from: e.to, to: e.from, hold: 'stand', person: e.from.people[0] })
}
function merged(e) {
  if (calm.matches) {
    tellCalm(e.from, T.bubbles.rejoins(e.to.name))
    return tellCalm(e.to, T.bubbles.mergedHere(e.from.name))
  }
  const here = id => watched(id) && present(lead()?.id)
  if (here(e.from.id)) scenes.add({ ...e, type: 'carry' })
  else if (!here(e.to.id)) roundTrip(e)
  else
    rideTower({ ...e, hold: 'folder', person: e.from.people[0] }).then(() => {
      // intanto si può essere andati a guardare altrove
      here(e.to.id) ? scenes.add({ ...e, type: 'merge' }) : rideTower({ from: e.to, to: e.from, hold: 'stand' })
    })
}

// ---- il proiettore del browser interno

let cloth = 0 // quanto è giù il telo, da 0 a 1
function moveCloth(dt) {
  const to = browsersOf(people).length ? 1 : 0
  cloth = calm.matches ? to : cloth < to ? Math.min(to, cloth + dt / 1.2) : Math.max(to, cloth - dt / 1.2)
}

// ---- segni di quello che succede: cartellini che salgono e fasi delle build

let floats = [],
  phases = []
const FLOAT_COLOR = { files: '#8fb4f0', tests: '#84cf92' }
const waitingOps = new Map() // figura → operazioni non ancora mostrate, sommate per genere
function operate(o) {
  const owner = people.find(p => p.copies.includes(o.copy))
  const b =
    owner &&
    (bodies.find(b => b.task && b.task.item.start === o.start && b.task.item.copy === o.copy) ??
      (o.kind === 'files' ? bodies.find(b => b.id === owner.id) : null))
  if (!b) return
  const mine = waitingOps.get(b.id) ?? new Map(),
    old = mine.get(o.kind)
  mine.set(o.kind, { ...o, n: o.n + (old?.n ?? 0) })
  waitingOps.set(b.id, mine)
}
/** Un cartellino per volta e per figura, distanziati: chi avanza in fretta somma. */
function showOperations(t) {
  floats = floats.filter(f => t - f.born < 2.4)
  for (const [id, mine] of waitingOps) {
    const actor = actors.get(id),
      body = bodies.find(b => b.id === id)
    if (!actor || !body) {
      waitingOps.delete(id)
      continue
    }
    if (!actor.home || actor.talking || t < (actor.nextFloat ?? 0)) continue
    const [kind, o] = mine.entries().next().value
    mine.delete(kind)
    if (!mine.size) waitingOps.delete(id)
    actor.nextFloat = t + 9
    floats.push({ actor, kind, text: operationText(kind, o.n), color: FLOAT_COLOR[kind], raised: !!body.task, born: t })
  }
}

const lastPhase = new Map() // lavoro → ultima fase letta: certi passi di Gradle non dicono niente
/** Le icone sopra le scrivanie occupate. */
function phasesNow() {
  const out = []
  for (const b of bodies) {
    const { area, host, index } = b.place,
      desk = area === 'desk' && zoneOf(host).desks[index]
    if (!desk) continue
    // se il passo di adesso non dice la fase resta accesa l'ultima letta, e la scheda lo spiega
    const read = phaseOf(b.task.item),
      phase = read ?? lastPhase.get(b.task.key) ?? null
    lastPhase.set(b.task.key, phase)
    out.push({ id: `phase:${b.task.key}`, desk, host, phase, sure: !!read, person: b.person, task: b.task })
  }
  for (const key of lastPhase.keys()) if (!bodies.some(b => b.task?.key === key)) lastPhase.delete(key)
  return out
}

/** Un fumetto col nome di chi parla, attaccato alla sua figura. */
const sayAs = (actor, p, bubble) =>
  say({
    key: actor.id,
    name: p.short,
    color: looks.get(p.id)?.shirt ?? '#7f95a8',
    anchor: () => ({ x: actor.x, y: actor.y - 30 }),
    started: s => actor.talk(Math.min(s, 4)),
    ...bubble,
  })
/** Una figura parla: il fumetto porta il suo nome e lei muove la bocca finché resta. */
function speak(actor, kind, fact) {
  const b = bodies.find(x => x.id === actor.id) ?? actor.last,
    p = actor.id === 'boss' ? BOSS : actor.id === 'courier' ? COURIER : people.find(x => x.id === b?.person)
  if (p) sayAs(actor, p, { joke: joke(kind), fact, tone: fact ? TONE[kind] : 'chat' })
}

// ---- il capo e gli altri

const BOSS = { id: 'boss', short: T.people.boss, role: 'boss', copies: [] },
  BOSS_BODY = { id: 'boss', person: 'boss', double: false, task: null, work: 'boss', place: {} }
const PHONE = { x: OFFICE.desk.x + 48, y: OFFICE.desk.y - 14 }
const boss = () => actors.get('boss') ?? null
const COURIER = { id: 'courier', short: T.people.courier, role: 'courier', copies: [] },
  COURIER_BODY = { ...BOSS_BODY, id: 'courier', person: 'courier', work: 'courier' }
/** Chi guida un piano nato da questo, di passaggio: esce dalla fotocopiatrice, o porta la cartellina di una riunione. */
const visitors = new Map()
let copying = null // da quando lavora la fotocopiatrice
function visitorAt(e, floor, start, after) {
  const id = `visitor:${e.id}`,
    a = new Actor(id, start)
  a.last = { ...BOSS_BODY, id, person: id, work: 'idle' }
  a.guest = { id, short: floor.name, role: 'lead', copies: [] }
  a.after = () => {
    visitors.delete(id)
    after()
  }
  visitors.set(id, a.guest)
  looks.set(id, LEAD)
  actors.set(id, a)
  return a
}
const errands = new Set()
let planes = [],
  deskPhone = '',
  bossLeaves = 0,
  ringUntil = 0,
  ringTask = null
/** Suona la sveglia e dice quale automazione è partita. */
function ring(e) {
  ringUntil = seconds() + 5
  ringTask = e.task
  const task = state.floor?.tasks.find(t => t.id === e.task)
  say({
    key: 'alarm',
    name: T.bubbles.news,
    color: '#f0c64a',
    joke: joke('alarm'),
    fact: task?.title ?? T.bubbles.started,
    tone: 'plain',
    anchor: () => ({ x: AGENDA.x + 8, y: AGENDA.y + AGENDA.h }),
  })
}
function callCourier() {
  let c = actors.get('courier')
  if (c) c.skip()
  else {
    actors.set('courier', (c = new Actor('courier', DOOR)))
    c.last = COURIER_BODY
    c.speed = 84
  }
  c.leaving = false
  return c
}
const DOTS = { joke: '● ● ●', tone: 'dots', ms: 4200 }
/** Parla, ma quello che dice resta fra loro. */
function dots(actor) {
  const p = actor.id === 'boss' ? BOSS : actor.guest
  if (p) sayAs(actor, p, { ...DOTS, started: s => actor.talk(s - 0.3) })
}
function enter(at = DOOR) {
  let b = boss()
  if (!b) {
    actors.set('boss', (b = new Actor('boss', at)))
    b.last = BOSS_BODY
    b.speed = 84
    b.greeted = false
  }
  b.leaving = false
  return b
}
const scenes = new BossScenes({
  copier: on => {
    copying = on ? seconds() : null
  },
  copy: e => {
    const a = visitorAt(e, e.to, DOOR, () => rideTower({ ...e, hold: 'sheet' }))
    a.born = seconds()
    return a
  },
  visitor: e => visitorAt(e, e.from, DOOR, () => rideTower({ from: e.to, to: e.from, hold: 'stand' })),
  tellFork: (a, kind, e) =>
    a.guest && sayAs(a, a.guest, { joke: joke(kind), fact: T.bubbles[kind](e.to.name), tone: 'plain' }),
  carried: roundTrip,
  ring,
  courier: callCourier,
  due: id => !!state?.floor?.due?.some(e => e.id === id),
  boss,
  enter,
  dots,
  lead: () => present(lead()?.id),
  arriving: () => !!present(lead()?.id)?.arriving,
  answering: () => people.some(p => p.awaiting),
  agent: present,
  joke: (actor, kind) => speak(actor, kind),
  dotsOnPhone: () =>
    say({ ...DOTS, key: 'desk-phone', name: T.bubbles.bossOnPhone, color: BOSS_LOOK.shirt, anchor: () => PHONE }),
  phone: s => {
    deskPhone = s
  },
  fly: (from, to) => planes.push({ from: { x: from.x, y: from.y }, to, born: seconds(), time: 2 }),
})
/** Con meno movimento il capo compare al suo posto e se ne va senza camminare. */
function tellStill(e) {
  if (e.type === 'task') return ring(e)
  const chief = actors.get(e.to ?? e.from)
  if (!chief || (e.type !== 'message' && e.type !== 'reply')) return
  if (e.type === 'message') {
    const spot = e.to === lead()?.id ? AT_REGIA : nearOf(chief.spot),
      b = enter(spot)
    b.place(spot, true)
    dots(b)
    bossLeaves = seconds() + 30
  } else {
    dots(chief)
    bossLeaves = seconds() + 6
  }
}
/** Chi è vicino al capo che passa si raddrizza; uno solo lo dice a voce. */
function straighten() {
  const b = boss()
  if (!b?.walking) return
  for (const o of bodies) {
    const a = actors.get(o.id)
    if (a.walking || Math.abs(a.x - b.x) > 46 || Math.abs(a.y - b.y) > 50) continue
    a.notice(b.x)
    if (!b.greeted && !b.leaving && o.work === 'idle' && a.settled) {
      b.greeted = true
      speak(a, 'boss')
    }
  }
}

const lead = () => people.find(p => p.role === 'lead')
/** Che cosa recita chi, per ogni evento. */
function direct(e) {
  const owner = people.find(p => p.copies.includes(e.copy)) ?? (e.pull ? lead() : null),
    actor = owner && actors.get(owner.id)
  // partenze, traguardi e commit si vedono già nella stanza: a voce solo se non c'è confusione
  if (['started', 'progress', 'committed'].includes(e.type) && bubbleCount() > 1) return
  const { kind, fact } = factOf(e),
    still = calm.matches
  const tell = who => () => speak(who, kind, fact)
  if (!actor) {
    const phone = e.port && phonePoint(e.port),
      i = state.recent.findIndex(x => doneKey(x) === e.key)
    const point = phone || (SHEETS[i] ? { x: SHEETS[i].x + 6, y: SHEETS[i].y } : { x: DONE_BOARD.x + 60, y: DONE_BOARD.y })
    return say({ key: `point-${point.x}`, joke: joke(kind), fact, tone: TONE[kind], anchor: () => point })
  }
  // chi parla di una build è la figura che la sta facendo, anche se è l'aiutante
  if (['started', 'progress', 'testFailed'].includes(e.type)) {
    const own = bodies.find(
        b => b.task && b.task.item.copy === e.copy && (e.item ? b.task.item.start === e.item.start : b.task.item.failed),
      ),
      who = actors.get(own?.id) ?? actor
    if (e.type !== 'testFailed' || still) return tell(who)()
    return who.act([{ pose: 'angry', ms: 2800, dir: 'down', run: tell(who) }])
  }
  if (still || e.type === 'committed') return tell(actor)()
  if (actor.script.length > 8) actor.skip()
  if (e.type === 'finished' && kind === 'ok') {
    hiddenSheets.add(e.key)
    const index = Math.max(
      0,
      state.recent.findIndex(x => doneKey(x) === e.key),
    )
    actor.act([
      { pose: 'cheer', ms: 1600, dir: 'down', run: tell(actor) },
      { go: frontOfSheet(index), hold: true },
      {
        pose: 'tap',
        ms: 900,
        dir: 'up',
        hold: null,
        run: () => {
          hiddenSheets.delete(e.key)
          version++
        },
      },
    ])
  } else if (e.type === 'pullOpened') {
    hiddenPulls.add(e.pull.number)
    const index = Math.min(
      PULL_CARDS.length - 1,
      Math.max(
        0,
        state.pulls.findIndex(p => p.number === e.pull.number),
      ),
    )
    actor.act([
      { go: frontOfPull(index), hold: true },
      {
        pose: 'tap',
        ms: 1600,
        dir: 'up',
        hold: null,
        run: () => {
          hiddenPulls.delete(e.pull.number)
          version++
          tell(actor)()
        },
      },
    ])
  } else if (e.type === 'pullMerged') {
    const boss = actors.get(lead()?.id) ?? actor
    boss.act([
      {
        pose: 'cheer',
        ms: 4200,
        dir: 'down',
        run: () => {
          party = seconds() + 5
          tell(boss)()
        },
      },
    ])
    const free = bodies.filter(b => b.work === 'idle' && actors.get(b.id).settled).map(b => actors.get(b.id))
    const guests = [...new Set([actor, ...free])].filter(a => a !== boss && !a.busy).slice(0, 3)
    // quando arriva il primo invitato si festeggia un'altra volta insieme
    let again = () => {
      again = () => {}
      party = seconds() + 5
      boss.act([{ pose: 'cheer', ms: 3000, dir: 'down' }])
    }
    guests.forEach((a, i) => a.act([{ go: PARTY[i] }, { pose: 'cheer', ms: 3000, dir: 'down', run: () => again() }]))
  } else if (kind === 'failed' || kind === 'red') actor.act([{ pose: 'angry', ms: 2800, dir: 'down', run: tell(actor) }])
  else actor.act([{ pose: kind === 'passed' ? 'cheer' : 'stand', ms: 1800, dir: 'down', run: tell(actor) }])
}
function phonePoint(port) {
  for (const c of state.computers) {
    const i = c.emulators.findIndex(e => e.port === port)
    if (i >= 0) {
      const p = phoneAt(c.id, i, c.emulators.length)
      return { x: p.x, y: p.y - 22 }
    }
  }
  return null
}

/** Chi è libero ogni tanto fa due passi, al massimo due per volta. */
let nextStroll = 6,
  nextTalk = 8,
  nextVisit = 18
const remarks = b =>
  remarksOf(state, b, {
    person: people.find(p => p.id === b.person),
    touched: lastTouchOf(
      state,
      people.find(p => p.id === b.person),
    ),
    problem: problems.get(`person:${b.person}`),
  })
const any = list => list[Math.floor(Math.random() * list.length)]
/** Un agente principale (o la Regia) va da chi lavora per lui e chiede come va; l'altro risponde coi dati veri. */
function visit() {
  if (actors.has('boss')) return
  const pairs = bodies.flatMap(b => {
    const p = people.find(x => x.id === b.person),
      host = actors.get(b.id),
      boss = p.parent && actors.get(p.parent),
      work = bodies.find(x => x.id === p.parent)?.work
    return host?.settled &&
      boss?.settled &&
      (['follow', 'lead', 'idle'].includes(work) || people.find(x => x.id === p.parent)?.waiting?.agents.includes(p.id)) &&
      visitorOf(host.spot) &&
      remarks(b).length
      ? [{ b, host, boss }]
      : []
  })
  const pair = any(pairs)
  if (!pair) return
  const { b, host, boss } = pair
  boss.act([
    { go: visitorOf(host.spot) },
    { pose: 'stand', ms: 2200, dir: 'left', face: 'left', run: () => speak(boss, 'ask') },
    {
      pose: 'stand',
      ms: 4200,
      dir: 'left',
      run: () => {
        const r = any(remarks(b))
        if (r && host.home) speak(host, r.kind, r.fact)
      },
    },
  ])
}
/**
 * Un fumetto che resta finché dura: chi scrive una risposta e chi è al telefono con un altro agente. Il testo dei messaggi non
 * si vede mai.
 */
const lastingText = kind => (kind === 'answer' ? T.bubbles.answering(person) : T.bubbles.phoning)
const lastingOf = id => {
  const b = bodies.find(b => b.id === id && !b.double)
  return b?.work === 'answer' ? 'answer' : b?.work === 'work' && b.operation === 'agent' ? 'phone' : null
}
function showLasting() {
  const c = actors.get('courier')
  if (c && scenes.waiting && !hasBubble('courier'))
    sayAs(c, COURIER, {
      joke: T.bubbles.waiting,
      tone: 'lasting',
      started: null,
      keep: () => scenes.waiting && actors.get('courier') === c,
    })
  for (const { id } of bodies) {
    const a = actors.get(id),
      kind = lastingOf(id)
    if (kind && a.guest && (a.settled || calm.matches) && !hasBubble(id))
      sayAs(a, a.guest, {
        joke: lastingText(kind),
        tone: 'lasting',
        started: null,
        keep: () => lastingOf(id) === kind && actors.get(id) === a && !a.walking,
      })
  }
}
function idleLife(t) {
  const free = bodies.filter(b => b.work === 'idle').map(b => actors.get(b.id)),
    calmOnes = free.filter(a => a.settled)
  if (t > nextStroll) {
    nextStroll = t + 6 + Math.random() * 8
    if (calmOnes.length && free.length - calmOnes.length < 2) {
      const taken = [...actors.values()].flatMap(a => [a.step?.go, ...a.script.map(s => s.go)]),
        spots = STROLLS.filter(s => !taken.includes(s))
      if (spots.length)
        calmOnes[Math.floor(Math.random() * calmOnes.length)].act([
          { go: spots[Math.floor(Math.random() * spots.length)] },
          { pose: 'stand', ms: 2500 },
        ])
    }
  }
  // chi cambia cartellino e il pacco in partenza hanno la precedenza sulle chiacchiere
  if (switches.waiting.size || parcel.flying) return
  if (t > nextVisit && !bubbleCount()) {
    nextVisit = t + 35 + Math.random() * 25
    nextTalk = t + 22
    visit()
  }
  // ogni tanto uno racconta a che punto è; chi non ha niente di vero da dire al massimo parla del caffè
  if (t > nextTalk && !bubbleCount()) {
    nextTalk = t + 11 + Math.random() * 9
    const b = any(bodies.filter(b => actors.get(b.id).settled)),
      r = b && any(remarks(b))
    if (r) speak(actors.get(b.id), r.kind, r.fact)
    else if (b?.work === 'idle') speak(actors.get(b.id), 'chat')
  }
}

// ---- disegno

let last = 0,
  timer = 0,
  pace = 1 / 30,
  drawnAt = 0
const lively = () =>
  ride || (!calm.matches && !broken && (party > seconds() || planes.length > 0 || switches.current || parcel.flying || gag || lamp !== +lampOn || [...actors.values()].some(a => a.walking || a.sliding)))
function frame() {
  timer = 0
  if (document.hidden) return
  // qui la stanza non si vede: niente disegni, si tiene aggiornata solo la scheda aperta
  if ((phone || small) && (!inside || away)) {
    dropShort()
    if (state && inside) followCard()
    if (pinned)
      timer = setTimeout(() => {
        timer = 0
        frame()
      }, 1000)
    return
  }
  const t = seconds()
  // il passo segue la media dei tempi: se il computer è carico e un fotogramma tarda, la camminata non fa un balzo
  pace += (Math.min(0.12, t - last) - pace) * 0.25
  const dt = lively() ? pace : Math.min(0.2, t - last)
  last = t
  if (gag && !actors.has(lead()?.id)) gag = null
  if (state) {
    if (!calm.matches && !broken) {
      if (!shift.due(t)) idleLife(t)
      showOperations(t)
      // un cambio di cartellino dura poco: il capo e gli altri aspettano che sia finito
      switches.update(t)
      if (!switches.current) scenes.update(t)
      parcel.update(t)
      straighten()
      planes = planes.filter(p => t - p.born < p.time)
      for (const a of actors.values()) {
        a.update(dt)
        if (a.gone) {
          actors.delete(a.id)
          a.after?.()
        }
      }
    }
    if (!broken && shift.due(t) && !occupied()) goHome(calm.matches)
    if (calm.matches && boss() && t > bossLeaves) actors.delete('boss')
    if (!broken) {
      moveCloth(dt)
      moveLamp(dt)
    }
    draw(t)
    if (ride) riding(t)
    if (broken) {
      ctx.fillStyle = 'rgba(8,13,12,.68)'
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
    }
    if (smooth) mixPixels()
    if (layout.split) layout.blocks.forEach((b, i) => screens[i].drawImage(ctx.canvas, -b.x, 0))
    if (!broken) showLasting()
    updateBubbles(toPage, view(), performance.now(), headsOnPage, phone ? onScreen : undefined)
    followCard()
  }
  schedule()
}
/**
 * La stanza a una misura non intera: prima il doppio, coi pixel netti, poi giù alla misura dello schermo mescolando i vicini.
 * Ogni riga del disegno resta larga uguale.
 */
let doubled = null
function mixPixels() {
  const [out] = screens,
    k = Math.max(2, Math.ceil(layout.blocks[0].scale * density))
  if (doubled?.canvas.width !== WIDTH * k) doubled = picture(WIDTH * k, HEIGHT * k).getContext('2d')
  doubled.imageSmoothingEnabled = false
  doubled.drawImage(ctx.canvas, 0, 0, WIDTH * k, HEIGHT * k)
  out.imageSmoothingEnabled = true
  out.imageSmoothingQuality = 'high'
  out.drawImage(doubled.canvas, 0, 0, out.canvas.width, out.canvas.height)
}
/** La stanza com'è adesso, sulla tela. */
function draw(t) {
  drawScene(ctx, {
    planes,
    deskPhone,
    floats: broken ? [] : floats,
    phases,
    state,
    actors,
    bodies,
    ringing: ringUntil > t ? ringTask : null,
    people: [...people, BOSS, COURIER, ...visitors.values()],
    cloth,
    copying: copying === null ? null : Math.min(1, (t - copying) / 3.2),
    looks,
    held: switches.held,
    parcel: parcel.look,
    lamp,
    gag: gag && { ...gag, age: t - gag.since, actor: actors.get(lead()?.id) },
    tagOf: (...who) => switches.tagOf(...who),
    tables,
    problems,
    hovered,
    pinned,
    seek,
    version,
    time: t,
    still: calm.matches || broken,
    date: new Date(stateNow()),
    hiddenSheets,
    hiddenPulls,
    party,
  })
}
// ---- da un piano all'altro

const RIDE = 1.1
const address = () => `?${params.toString().replace(/\b(demo|palazzo)=(?=&|$)/g, '$1')}`
/**
 * Su uno schermo stretto decide se si vede il palazzo o la stanza: lo dice l'indirizzo, così ricaricare e il tasto indietro
 * funzionano da soli. Il telefono parte dal palazzo; uno schermo piccolo dalla stanza, il palazzo lo si chiede. Senza palazzo
 * c'è solo la stanza. Rende vero se è cambiato, e allora la stanza riparte da capo.
 */
function settle() {
  const now = !raw?.tower || (small ? !params.has('palazzo') : !phone || params.has('floor'))
  document.body.classList.toggle('inside', now)
  if (now === inside) return false
  if (now) towerAt = scrollY
  inside = now
  away = false
  hovered = null
  select(null, true)
  openChart(false)
  if (inside) arrive()
  else {
    restart()
    clearBubbles()
    state = floorView(raw, floorId)
    refresh()
  }
  if (phone) scrollTo(0, inside ? 0 : towerAt)
  return true
}
/** Torna al palazzo; se ci si è entrati da lì è un passo indietro, altrimenti si cambia l'indirizzo. */
function toTower() {
  if (history.state?.tower) return history.back()
  if (small) params.set('palazzo', '')
  else params.delete('floor')
  history.replaceState(null, '', address())
  settle()
}
$('back').addEventListener('click', toTower)
addEventListener('popstate', () => {
  const now = new URLSearchParams(location.search),
    floor = now.get('floor')
  now.has('palazzo') ? params.set('palazzo', '') : params.delete('palazzo')
  if (!phone && !small && !floor) return
  floor ? params.set('floor', floor) : params.delete('floor')
  const moved = floor && floor !== floorId
  if (moved) floorId = floor
  if (!settle() && moved && raw) arrive()
})
/** I piani fermi da molto; se il server non risponde il tempo non passa. */
let resting = new Set()
function showTower() {
  const now = broken ? raw.now : stateNow()
  resting = restingOf(raw, now, floorId)
  renderTower(raw.tower, floorId, stateNow(), resting)
}
/** Va a un piano: l'indirizzo lo ricorda, così ricaricando si resta lì. `then` si esegue all'arrivo. */
function goTo(id, then) {
  if (!raw || (id === floorId && !ride && inside)) return then?.()
  const order = floorsOf(raw.tower).map(f => f.id),
    up = order.indexOf(id) < order.indexOf(floorId)
  floorId = id
  params.set('floor', id)
  params.delete('from')
  params.delete('palazzo')
  // entrando dal palazzo si lascia un passo indietro, così il tasto del telefono riporta lì
  if (inside) history.replaceState(history.state, '', address())
  else history.pushState({ tower: true }, '', address())
  hovered = null
  select(null, true)
  if (phone || (small && !inside)) {
    if (!settle()) arrive()
    return then?.()
  }
  if (calm.matches || !state) {
    arrive()
    then?.()
  } else ride = { from: seconds(), up, then, name: floorsOf(raw.tower).find(f => f.id === id)?.name ?? '' }
  showTower()
  wake()
}
function arrive() {
  freeLadders()
  dropShort()
  state = null
  bodies = []
  absent = []
  gag = null
  actors.clear()
  visitors.clear()
  hiddenSheets.clear()
  hiddenPulls.clear()
  waitingOps.clear()
  lastPhase.clear()
  clearBubbles()
  scenes.reset()
  floats = []
  planes = []
  deskPhone = ''
  copying = null
  party = 0
  ringUntil = 0
  apply(floorView(raw, floorId))
  refresh()
}
function riding(t) {
  const p = (t - ride.from) / RIDE
  if (p >= 0.5 && !ride.there) {
    ride.there = true
    const { then } = ride
    arrive()
    then?.()
  }
  if (p >= 1) ride = null
  else drawRide(ctx, p, ride.name, ride.up)
}

/**
 * Al massimo trenta fotogrammi al secondo, a passo con lo schermo, solo se qualcuno cammina o si festeggia; altrimenti otto, e
 * due se tutto è fermo.
 */
function schedule() {
  if (timer || document.hidden) return
  timer = lively()
    ? -requestAnimationFrame(tick)
    : setTimeout(
        () => {
          timer = -requestAnimationFrame(tick)
        },
        calm.matches || broken ? 500 : 120,
      )
}
function tick(at) {
  if (at - drawnAt < 31 && lively()) {
    timer = -requestAnimationFrame(tick)
    return
  }
  drawnAt = at
  frame()
}
function wake() {
  if (timer > 0) {
    clearTimeout(timer)
    timer = 0
  }
  if (!timer && !document.hidden) timer = -requestAnimationFrame(tick)
}

const headsOnPage = () => {
  // mentre suona, l'agenda conta più di un volto: i fumetti la lasciano leggere
  const agenda = boxToPage(layout, AGENDA)
  return [
    ...[...actors.values()].map(a => boxToPage(layout, { x: a.x - 7, y: a.y - 27, w: 14, h: 14 })),
    ...(ringUntil > seconds() ? [agenda, agenda, agenda] : []),
    // anche il telo, quando è giù: si deve vedere chi lo sta usando
    ...(cloth ? [boxToPage(layout, screenOf(plan).cloth)] : []),
  ]
}
const toPage = p => pageOf(layout, p)
const view = () => ({
  x: scroller.scrollLeft,
  y: scroller.scrollTop,
  w: Math.min(scroller.clientWidth, stage.offsetWidth),
  h: Math.min(scroller.clientHeight, stage.offsetHeight),
})
/** Sul telefono scorre la pagina: la parte di stanza fra l'intestazione e i pulsanti in basso. */
function onScreen() {
  const v = view(),
    top = stage.getBoundingClientRect().top,
    y = Math.max(0, $('bar').getBoundingClientRect().bottom - top),
    calls = $('calls').getBoundingClientRect(),
    end = calls.height && calls.top > 100 ? calls.top : innerHeight
  return { ...v, y, h: Math.min(v.h, end - top) - y }
}
/** La parte di stanza non coperta dall'elenco aperto con la tastiera. */
function freeView() {
  const v = view(),
    covered = $('list').matches(':focus-within')
      ? Math.max(0, $('list').getBoundingClientRect().right - Math.max(0, stage.getBoundingClientRect().left))
      : 0
  return { ...v, x: v.x + covered, w: v.w - covered }
}
const [badge, ...links] = document.querySelectorAll('#badge, .quiet, a.only-demo')
function resize() {
  const wanted = viewOf({ width: innerWidth, height: innerHeight, touch: touch.matches })
  if ((wanted === 'phone') !== phone || (wanted === 'small') !== small) {
    phone = wanted === 'phone'
    small = wanted === 'small'
    document.body.classList.toggle('phone', phone)
    document.body.classList.toggle('compact', small)
    // nell'intestazione di una riga l'avviso della Dimostrazione e i collegamenti non ci stanno: scendono subito sotto
    if (phone) {
      $('full').before($('chart-toggle'))
      $('below').append(badge, ...links)
    } else {
      $('full').before(badge, $('chart-toggle'), ...links)
      // sullo schermo piccolo lo schema si apre dalla fila dei piani
      if (small) $('strip').append($('chart-toggle'))
    }
    badge.textContent = small ? T.page.demo : T.page.demoBadge
    $('below').hidden = !phone
    card.style.transform = ''
    setBubbleLimit(phone ? 2 : 4)
    openChart(false)
    if (!settle() && state) refresh()
  }
  if (small) {
    setBubbleLimit(innerWidth < 760 || innerHeight < 340 ? 1 : 2, true)
    $('full').hidden = !document.fullscreenEnabled || !!document.fullscreenElement || innerHeight >= screen.height
  }
  // su uno schermo stretto scorre la pagina, su uno piccolo i piani prendono quello che avanza: conta lo schermo, meno
  // l'intestazione
  const { clientWidth, clientHeight } = phone || small ? document.documentElement : $('view')
  layout = blocksOf({
    width: clientWidth,
    height: clientHeight - (phone || small ? $('bar').offsetHeight : 0),
    dpr: (density = devicePixelRatio || 1),
    phone,
    small,
  })
  const { split, blocks } = layout
  if (raw?.tower) {
    renderCalls()
    renderStrip()
  }
  const apart = split || !!layout.smooth
  if (apart !== (ctx !== screens[0])) ctx = apart ? picture(WIDTH, HEIGHT).getContext('2d') : screens[0]
  smooth = !!layout.smooth
  if (!smooth) doubled = null
  if (split !== !panes[1].hidden) {
    panes[1].hidden = !split
    // cambia anche la pianta: la stanza riparte da capo, senza aspettare il prossimo dato
    if (inside && raw && state) arrive()
  }
  stage.style.width = `${layout.width}px`
  stage.style.height = `${layout.height}px`
  blocks.forEach(({ w, left, top, scale }, i) => {
    const dots = smooth ? Math.round(layout.width * density) : w,
      lines = smooth ? Math.round(layout.height * density) : HEIGHT
    if (panes[i].width !== dots) panes[i].width = dots
    if (panes[i].height !== lines) panes[i].height = lines
    Object.assign(panes[i].style, { width: `${w * scale}px`, height: `${HEIGHT * scale}px`, left: `${left}px`, top: `${top}px` })
  })
  wake()
}

// ---- mouse, tocco e tastiera

/** Gli elementi sotto il mouse, dal più vicino a chi guarda. */
function hit(x, y) {
  const inside = (b, m = 1) => x >= b.x - m && x < b.x + b.w + m && y >= b.y - m && y < b.y + b.h + m
  const near = [...bodies, BOSS_BODY, COURIER_BODY, ...[...visitors.keys()].map(id => ({ id, person: id }))]
    .map(b => ({ b, a: actors.get(b.id) }))
    .filter(o => o.a && !o.a.hidden)
    .sort((p, q) => q.a.y - p.a.y)
  for (const { b, a } of near)
    if (
      inside(bodyBox(a)) ||
      (a.home && a.spot.desk && inside({ x: a.spot.desk.x, y: a.spot.desk.y - 6, w: a.spot.desk.w, h: 24 }, 0))
    )
      return `person:${b.person}`
  for (const { b, a } of near) if ([a.plate, ...signBoxes(a, b, problems)].some(s => s && inside(s, 0))) return `person:${b.person}`
  return targets().find(o => inside(o.box))?.id ?? null
}
function targets() {
  return [
    ...state.computers.flatMap(c =>
      c.emulators.map((e, i) => {
        const p = phoneAt(c.id, i, c.emulators.length)
        return { id: `phone:${e.port}`, box: { x: p.x - 7, y: p.y - 20, w: 14, h: 22 } }
      }),
    ),
    ...state.recent.slice(0, SHEETS.length).map((x, i) => ({ id: `sheet:${doneKey(x)}`, box: SHEETS[i] })),
    ...state.pulls.slice(0, PULL_CARDS.length).map((p, i) => ({ id: `pull:${p.number}`, box: PULL_CARDS[i] })),
    ...phases.map(p => ({ id: p.id, box: phaseBox(p.desk) })),
    ...(state.pulls.length > PULL_CARDS.length ? [{ id: 'pulls:all', box: PULL_BOARD }] : []),
    { id: 'browser:all', box: screenOf(plan).box },
    ...(state.limits?.length ? [{ id: 'limits:all', box: LIMITS }] : []),
    ...(state.floor?.tasks?.length ? [{ id: 'tasks:all', box: AGENDA }] : []),
    ...zonesOf(plan)
      .filter(z => state.computers.some(c => c.id === z.id))
      .map(z => ({ id: `cabinet:${z.id}`, box: z.cabinet })),
  ]
}
function boxOf(id) {
  if (id.startsWith('person:')) {
    const a = actors.get(id.slice(7))
    if (a) return bodyBox(a)
    // chi non c'è si apre dall'elenco: la scheda sta accanto al suo posto
    const b = absent.find(b => b.person === id.slice(7))
    return b && bodyBox(spotOf(b.place))
  }
  return targets().find(o => o.id === id)?.box
}

let shown = null,
  cardTime = 0
/**
 * Il mouse illumina e basta; la scheda si apre con un clic, un tocco o Invio. `from` dice se si cerca dallo schema o
 * dall'elenco.
 */
function select(id, pin = false, from = false) {
  seek = from && !!id
  if (pin) {
    pinned = id
    cardTime = -Infinity // la scheda si apre e si chiude al primo giro, senza aspettare il prossimo aggiornamento
  } else hovered = id
  markChart(pinned ?? hovered)
  wake()
}
function followCard() {
  const id = pinned,
    now = performance.now()
  if (id !== shown || now - cardTime > 1000) {
    const html = id && cardOf(id, scene(), stateNow())
    cardTime = now
    if (!html) {
      card.hidden = true
      pinned = null
      shown = null
      return
    }
    show('card-body', html)
    card.hidden = false
    shown = id
  }
  // su uno schermo stretto la scheda sta in basso, a tutta larghezza
  const box = id && !phone && !card.hidden && boxOf(id)
  if (box) placeCard(card, boxToPage(layout, box), freeView())
}
const point = e => {
  const r = e.target.getBoundingClientRect()
  return toRoom(layout, panes.indexOf(e.target), e.clientX - r.left, e.clientY - r.top)
}
/** Col dito si prende anche quello che sta lì accanto. */
const touched = p =>
  hit(p.x, p.y) ??
  (phone
    ? nearest(
        [
          ...bodies.map(b => ({ id: `person:${b.person}`, box: actors.has(b.id) && bodyBox(actors.get(b.id)) })).filter(o => o.box),
          ...targets(),
        ],
        p,
      )
    : null)
for (const pane of panes) {
  pane.addEventListener('pointermove', e => {
    if (!state || e.pointerType === 'touch') return
    const { x, y } = point(e),
      id = hit(x, y)
    pane.style.cursor = id ? 'pointer' : ''
    const phase = phases.find(p => p.id === id),
      hint = phase ? phaseLabel(phase) : ''
    if (pane.title !== hint) pane.title = hint
    if (id !== hovered) select(id)
  })
  pane.addEventListener('pointerleave', () => {
    if (hovered) select(null)
  })
  pane.addEventListener('click', e => {
    if (state) {
      const id = touched(point(e))
      hovered = null
      select(id === pinned ? null : id, true)
    }
  })
}
document.addEventListener('pointerdown', e => {
  if (pinned && !e.target.closest('#card, #stage canvas, [data-id]')) select(null, true)
})
/** Lo schema si apre col suo pulsante; all'apertura della pagina è chiuso. */
function openChart(on) {
  $('chart').hidden = !on
  $('chart-toggle').setAttribute('aria-expanded', on)
}
// Esc chiude prima la scheda, poi lo schema
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return
  if (!pinned) openChart(false)
  hovered = null
  select(null, true)
})
$('close').addEventListener('click', () => select(null, true))
$('chart-close').addEventListener('click', () => openChart(false))
for (const area of [$('tree'), $('list')]) {
  const idOf = e => e.target.closest('[data-id]')?.dataset.id ?? null
  area.addEventListener('pointerover', e => {
    if (e.pointerType !== 'touch') select(idOf(e), false, true)
  })
  area.addEventListener('pointerleave', () => select(null))
  area.addEventListener('focusin', e => {
    if (e.target.matches(':focus-visible')) select(idOf(e), false, true)
  })
  area.addEventListener('focusout', () => select(null))
  area.addEventListener('click', e => {
    const id = idOf(e)
    if (id) {
      hovered = null
      select(id === pinned ? null : id, true)
    }
  })
}
$('chart-toggle').addEventListener('click', () => openChart($('chart').hidden))

// ---- dati

/** In cima: su un piano coi computer i conteggi delle build, sugli altri chi lavora. */
function heading() {
  const top = headline(state, stateNow(), broken && trouble()),
    f = state.floor,
    note =
      raw.tower || ['ok', 'wait', 'off'].includes(raw.registry)
        ? ''
        : ` · <span class="warn">${T.page.registry[raw.registry] ?? ''}</span>`
  if (!f) return `<h1>${top.counts}</h1><p>${top.note}${note}</p>`
  if (!inside)
    return `<h1>${T.tower.title}</h1><p>${T.page.atWork(raw.tower.floors.reduce((n, x) => n + outside(x).working, 0))} · ${top.note}</p>`
  if (f.alone) return `<h1>${safe(f.name)}</h1><p>${top.note}${note}</p>`
  const o = outside(f)
  return `<h1>${safe(f.name)}</h1><p>${f.main ? `${top.counts} · ` : f.project ? `${safe(f.project)} · ` : ''}${f.settled ? T.page.vacant : T.page.atWork(o.working)} · ${top.note}</p>`
}
/** Chi aspetta una risposta, su qualunque piano: un pulsante ciascuno, che porta da lui. */
function renderCalls() {
  const calls = raw.tower?.floors.flatMap(f => outside(f).asks.map(p => ({ f, p }))) ?? [],
    most = small ? (innerWidth < 760 ? 1 : 2) : 3
  show(
    'calls',
    calls
      .slice(0, most)
      .map(
        ({ f, p }) =>
          `<button type="button" data-floor="${safe(f.id)}" data-person="${safe(p.id)}">${safe(T.page.calls(p.role === 'lead' ? f.name : p.short, person))}</button>`,
      )
      .join('') + (calls.length > most ? `<span>${T.page.moreCalls(calls.length - most)}</span>` : ''),
  )
  // sul telefono stanno in fondo allo schermo: quello che c'è sotto deve potersi leggere
  if (phone) document.body.style.setProperty('--calls', `${getComputedStyle($('calls')).position === 'fixed' ? $('calls').offsetHeight : 0}px`)
}
/** Sullo schermo piccolo, sotto la stanza: i piani in fila, se avanza posto. Non toglie niente alla stanza. */
function renderStrip() {
  const strip = $('strip'),
    floors = small && inside && raw.tower ? floorsOf(raw.tower).filter(f => !resting.has(f.id)) : [],
    free = document.documentElement.clientHeight - $('bar').offsetHeight - layout.height - 4,
    { columns, rows, row, tall } = stripOf({ width: innerWidth, height: free, count: floors.length + 1 })
  strip.hidden = !floors.length || !rows
  if (strip.hidden) return
  strip.style.setProperty('--columns', columns)
  strip.style.setProperty('--rows', rows)
  strip.style.setProperty('--row', `${row}px`)
  strip.classList.toggle('tall', tall)
  show(
    'strip-floors',
    floors
      .map(f => {
        const o = outside(f),
          sign = o.asks.length ? '<i class="sign asks">?</i>' : o.errors ? '<i class="sign bad">!</i>' : ''
        const line = o.asks.length
          ? T.tower.waiting(o.asks.length, person)
          : o.errors
            ? T.tower.errors(o.errors)
            : o.working
              ? T.tower.working(o.working)
              : o.waiting
                ? T.tower.onHold
                : T.tower.nobody
        return `<button type="button" class="${o.light}" data-floor="${safe(f.id)}" title="${safe(`${f.name}: ${line}`)}"${f.id === floorId ? ' aria-current="true"' : ''}><b>${safe(f.name)}</b>${sign}<small>${safe(line)}</small></button>`
      })
      .join(''),
  )
}
$('strip').addEventListener('click', e => {
  const id = e.target.closest('[data-floor]')?.dataset.floor
  if (id) goTo(id)
})
$('full').addEventListener('click', () => document.documentElement.requestFullscreen().catch(() => {}))
$('calls').addEventListener('click', e => {
  const b = e.target.closest('button')
  if (b) {
    const { floor, person: who } = b.dataset
    goTo(floor, () => select(`person:${who}`, true, true))
  }
})

/** Che cosa non va, in poche parole: nessuna risposta, o una che non si legge. */
const trouble = () => (unusable ? T.page.unreadable : T.page.silent)
function refresh() {
  const top =
    state
      ? heading()
      : `<h1>${T.page.office}</h1><p${broken ? ' class="warn"' : ''}>${broken ? `${trouble()}. ${T.page.retry}` : T.page.loading}</p>`
  // su uno schermo stretto in cima resta solo il titolo, il resto scende di una riga
  const cut = phone ? top.indexOf('<p') : top.length
  show('top', top.slice(0, cut))
  show('note', top.slice(cut))
  $('lost').hidden = !broken
  if (broken) {
    $('lost-why').textContent = trouble()
    $('lost-time').textContent = unusable
      ? T.page.unusable
      : state?.dataAt
        ? T.page.lastData(new Date(state.dataAt).toLocaleTimeString(T.locale))
        : T.page.noData
  }
  // la stanza è vuota: si dice perché, invece di far credere che non lavori nessuno
  $('empty').hidden = broken || !state?.floor?.alone || people.length > 0
  $('chart-toggle').hidden = !people.length
  if (!$('empty').hidden) $('empty-why').textContent = `${why(raw)} ${T.page.emptyHelp}`
  if (raw?.tower) {
    // nel palazzo le finestre stanno a grandezza doppia solo se ci sta tutto
    showTower()
    const floors = raw.tower.floors.filter(f => !resting.has(f.id)),
      projects = new Set(floors.map(f => f.project))
    document.body.classList.toggle('roomy', small && innerHeight >= (resting.size ? 148 : 120) + 46 * floors.length + 21 * projects.size)
    renderCalls()
    renderStrip()
  }
  if (state && !broken) {
    renderChart(scene(), looks)
    markChart(pinned ?? hovered)
    renderList(scene())
  }
}
const readState = async () => {
  const r = await fetch('/state.json', { signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`risposta ${r.status}`)
  return r.json()
}

let demoStart = 0
function readDemo() {
  demoStart ||= Date.now() - (+params.get('from') || 0) * 1000
  if (Date.now() - demoStart >= DEMO_LENGTH * 1000) {
    demoStart = Date.now()
    state = null
    stillTower()
    dropShort()
    used.clear()
    actors.clear()
  }
  const next = demoState((Date.now() - demoStart) / 1000, demoStart)
  if (!next) throw new Error('demo')
  return next
}

let shownAt = 0 // quando è arrivato l'ultimo stato mostrato bene
/** La stanza riparte da capo con quello che c'è adesso. */
function restart() {
  freeLadders()
  dropShort()
  state = null
  actors.clear()
  visitors.clear()
  copying = null
  bodies = []
  absent = []
  gag = null
  scenes.reset()
}
/** Aspetta un momento libero, così non si ruba un fotogramma a chi cammina. */
const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 800 }) : r()))
/** Mostra uno stato; se qualcosa non torna lancia un errore, e chi chiama rimette l'ultimo buono. */
async function showState(next) {
  // appena acceso, il server non ha ancora niente da dire
  if (next && !next.computers && !raw) return false
  const translated = translate(next),
    hadTower = !!raw?.tower,
    // la stanza che riparte da capo non ha un prima: niente traslochi
    moves = state ? movesBetween(raw?.tower, translated?.tower) : new Map(),
    forks = state ? forksBetween(raw?.tower, translated?.tower, translated?.now) : [],
    merges = state ? mergesBetween(raw?.tower, translated?.tower, translated?.now) : []
  // registro ritrovato, o risposte tornate dopo un vuoto: il palazzo si mostra com'è
  if (!hadTower || broken) stillTower()
  raw = next = translated
  received = Date.now()
  broken = unusable = false
  opened = Math.min(opened, next.now)
  // la Dimostrazione si propone solo a chi non ha ancora collegato niente
  document.body.classList.toggle('bare', !demo && next.registry === 'off' && !next.builds && !next.repository)
  if (next.tower) {
    // il piano si sceglie una volta sola, all'apertura; poi cambia solo se sparisce dal palazzo
    const known = id => floorsOf(next.tower).some(f => f.id === id)
    const id = known(floorId) ? floorId : latestFloor(next.tower)
    if (id !== floorId) {
      // la conversazione che si guardava si è chiusa: sul telefono si torna al palazzo
      if (phone && params.has('floor')) {
        params.delete('floor')
        history.replaceState(null, '', address())
      }
      floorId = id
      if (state) restart()
    }
  }
  // registro perso o ritrovato: la stanza riparte con l'altra squadra
  if (state && hadTower !== !!next.tower) restart()
  const appears = $('tower').hidden !== !next.tower
  $('tower').hidden = !next.tower
  // certe finestre cambiano schermo senza dirlo: la densità si guarda anche qui
  if (appears || density !== devicePixelRatio) resize()
  if (phone || small) settle()
  if (!inside) state = floorView(next, floorId)
  else if (!ride) {
    apply(floorView(next, floorId), moves)
    // un dato che non si riesce a disegnare si scopre qui, non a metà di un fotogramma
    if (!(phone || small) || !away) draw(seconds())
  }
  stage.classList.add('ready')
  wake()
  // schema ed elenco aspettano
  await idle()
  refresh()
  const mover = [...moves.values()].find(m => m.alone)
  if (mover && !calm.matches) rideTower(mover)
  for (const f of forks) born(f)
  for (const m of merges) merged(m)
  shownAt = received
}
/** Nessuna risposta, o una che non si riesce a usare: si torna all'ultima buona, si dice e si continua a chiedere. */
function lost(error, good, arrived) {
  stillTower()
  steady = false
  dropShort()
  broken = true
  unusable = arrived
  if (arrived) {
    console.error(error)
    ride = null
    raw = good && translate(good)
    received = shownAt
    restart()
    if (raw) inside ? apply(floorView(raw, floorId)) : (state = floorView(raw, floorId))
  }
  wake()
  refresh()
}
const feed = createFeed({ read: () => (demo ? readDemo() : readState()), show: showState, failed: lost })
const load = () => (document.hidden ? null : feed())

fillPage()
document.title = `${T.page.office} · ${NAME}`
document.body.classList.toggle('demo', demo)
addEventListener('resize', resize)
document.addEventListener('fullscreenchange', resize)
touch.addEventListener('change', resize)
// da uno schermo all'altro può cambiare solo la densità dei pixel
const watchDensity = () =>
  matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
    'change',
    () => {
      resize()
      watchDensity()
    },
    { once: true },
  )
watchDensity()
calm.addEventListener('change', () => {
  if (calm.matches) stillTower()
  dropShort()
  if (state) {
    for (const a of actors.values()) {
      a.skip()
      a.place(a.spot, calm.matches)
    }
    // con meno movimento chi è di passaggio non arriverebbe mai all'ascensore
    if (calm.matches) {
      for (const id of visitors.keys()) actors.delete(id)
      visitors.clear()
      copying = null
    }
    wake()
  }
})
// il browser può perdere quello che sta sulla scheda grafica: si rifà tutto da capo. Gli eventi delle tele non risalgono, si
// ascoltano in discesa
for (const event of ['contextlost', 'contextrestored'])
  document.addEventListener(
    event,
    () => {
      forget()
      animateTower()
      wake()
    },
    true,
  )
document.addEventListener('visibilitychange', () => {
  // a scheda nascosta non arrivano dati: al ritorno il palazzo si mostra com'è
  stillTower()
  steady = false
  if (document.hidden) {
    dropShort()
    if (timer < 0) cancelAnimationFrame(-timer)
    else clearTimeout(timer)
    timer = 0
    return
  }
  last = seconds()
  if (shift.due(last)) goHome(true)
  forget()
  load()
  wake()
})
setupTower(id => goTo(id))
new IntersectionObserver(([e]) => {
  if (away === !e.isIntersecting) return
  away = !e.isIntersecting
  last = seconds()
  if (state && shift.due(last)) goHome(true)
  wake()
}).observe(stage)
resize()
setInterval(() => {
  if (!calm.matches) animateTower()
}, 700)
load()
setInterval(load, demo ? 1000 : 3000)
