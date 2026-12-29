// Il palazzo: un piano per conversazione aperta, i più recenti in alto (`order.mjs`). Si passa da un piano all'altro con un clic o con
// Invio.
import { fill, safe, show, span } from '../cards.mjs'
import { T, person } from '../lang/index.mjs'
import { alarmText, forkLines, taskLine } from './overlay.mjs'
import { alarmOf } from './schedule.mjs'
import { onForget } from './canvas.mjs'
import { C, frame, tintOf, tintOfFloor } from './furniture.mjs'
import { RISE, ROOF, drawHoist, swayAt } from './hoist.mjs'
import { Standing, floorsOf, projectKey } from './order.mjs'
import { drawShutter, drawStow } from './parcels.mjs'
import { FOLD, REST_HOURS, shutAt, wayAt } from './resting.mjs'
import { MARGIN, drawHole, drawWreck, facadeAt } from './crane.mjs'
import { AT, WIDE, flightOf } from './wreck.mjs'
import { Works, glowOf, heightOf, shownOf, slideOf } from './works.mjs'
import { BOSS_LOOK, LEAD, looksOf, sprite } from './sprites.mjs'

const written = {}
const write = (id, html) => {
  if (written[id] !== html) show(id, (written[id] = html))
}
const $ = id => document.getElementById(id)
const WIDTH = 132,
  HEIGHT = 22,
  WINDOWS = 5
const FRESH = 10 * 60000

/** Quello che si vede da fuori: quanti lavorano, chi aspetta una risposta, gli errori e la luce. */
export function outside(floor) {
  const count = (...s) => floor.people.filter(p => s.includes(p.status)).length
  const working = count('works'),
    waiting = count('waits', 'agents', 'queued'),
    asks = floor.people.filter(p => p.status === 'asks'),
    errors = count('error')
  return { working, waiting, asks, errors, light: working || (waiting && !floor.snoozed) ? 'on' : 'dim' }
}
/**
 * Le scalette: una per ogni piano d'origine, che sale fino all'ultimo dei piani nati da lui e ha una sporgenza a ognuno. Chi è
 * nato da un piano nato da un altro sta su una corsia più a destra: due scalette non si toccano mai. Niente scaletta per chi si
 * è riunito, o se il piano d'origine non si vede. Le corsie contano anche i piani fermi (`all`), che qui non ci sono.
 */
export function laddersOf(floors, all = floors) {
  const known = new Map(all.map(f => [f.id, f])),
    parent = f => known.get(f?.fork?.from),
    lane = f => (parent(f) ? 1 + lane(parent(f)) : 0)
  return floors.flatMap((origin, bottom) => {
    const stops = floors.flatMap((f, i) => (f.fork?.from === origin.id && f.project === origin.project && !f.fork.merged ? [i] : []))
    return stops.length ? [{ lane: lane(origin), top: stops[0], bottom, stops }] : []
  })
}
/** La sigla di un progetto: le iniziali, o le maiuscole di una parola sola. */
export function initials(name) {
  const words = name.split(/\s+/).filter(Boolean),
    caps = name.match(/\p{Lu}/gu)
  return (
    words.length > 1 ? words[0][0] + words[1][0] : caps?.length > 1 ? caps.slice(0, 2).join('') : name.slice(0, 2)
  ).toUpperCase()
}
/** Chi lavora, chi aspetta e chi è fermo, per nome: su uno schermo stretto sta sotto ogni piano. */
export function crewHtml(floor) {
  const line = (cls, word, ...s) => {
    const who = floor.people.filter(p => s.includes(p.status)).map(p => p.short)
    return who.length ? `<span class="${cls}">${safe(word)}: <b>${safe(who.join(', '))}</b></span>` : ''
  }
  return (
    line('asks', T.tower.crew.asks(person), 'asks') +
      line('bad', T.tower.crew.error, 'error') +
      line('ok', T.tower.crew.works, 'works') +
      line('warn', T.tower.crew.waits, 'waits', 'agents', 'queued') || `<span>${T.tower.crew.nobody}</span>`
  )
}
const ago = ms => {
  const m = Math.floor(ms / 60000)
  return m < 1
    ? T.tower.now
    : m < 60
      ? `${m} min`
      : m < 1440
        ? `${Math.floor(m / 60)} h`
        : `${Math.floor(m / 1440)} ${T.card.day}`
}

/** `lit` da 0 a 1 è quanta luce c'è, `dark` da 0 a 1: su un piano che si chiude le finestre si spengono una per volta. `gone` ed `edge`: quelle già smontate, e il muro. */
function drawFloor(ctx, floor, now, t, { lit = 1, dark = 0, gone = [], edge = WIDE, shut = 0 } = {}) {
  const o = outside(floor),
    wall = tintOfFloor(floor).wall,
    box = (x, y, w, h, c) => {
      ctx.fillStyle = c
      ctx.fillRect(x, y, w, h)
    }
  box(0, 0, WIDTH, HEIGHT, wall[2])
  box(0, 0, WIDTH, 1, wall[1])
  box(0, HEIGHT - 2, WIDTH, 2, C.ink)
  // il vano dell'ascensore
  box(0, 0, 16, HEIGHT, '#0e1615')
  box(7, 0, 1, HEIGHT, '#3c4d4a')
  box(16, 0, 1, HEIGHT, C.ink)
  for (let i = 0; i < WINDOWS; i++) {
    const x = 38 + i * 19,
      y = 4,
      glow = i < Math.ceil((1 - dark) * WINDOWS) ? glowOf(lit, i, WINDOWS) : 0,
      on = glow > 0.5
    if (gone[i]) {
      frame(ctx, x, y, 16, 13, '#0e1615', wall[1])
      box(x + 2, y + 10, 3, 2, wall[1])
      box(x + 11, y + 9, 3, 3, wall[1])
      continue
    }
    frame(ctx, x, y, 16, 13, '#5a5440')
    if (glow) {
      ctx.globalAlpha = glow
      frame(ctx, x, y, 16, 13, '#f3cf7a')
      box(x + 1, y + 1, 14, 2, '#fff0bd')
      box(x + 1, y + 10, 14, 2, '#c99a4c')
      ctx.globalAlpha = 1
    }
    // una sagoma per ogni persona che lavora, le altre stanno ferme
    if (i < o.working + o.waiting && (on || (!dark && o.light !== 'on'))) {
      const bob = i < o.working ? (t + i) % 2 : 0,
        px = x + 5 + (i < o.working ? ((t >> 1) + i) & 1 : 0),
        dark = i < o.working ? '#4a3417' : '#8a6c38'
      box(px + 1, y + 4 + bob, 4, 4, dark)
      box(px, y + 8 + bob, 6, 4 - bob, dark)
    }
  }
  if (shut) for (let i = 0; i < WINDOWS; i++) drawShutter(ctx, 39 + i * 19, 5, 14, 11, shut)
  if (floor.snoozed) {
    box(122, 2, 5, 7, C.gold)
    box(120, 3, 8, 5, C.gold)
    box(119, 1, 5, 6, wall[2])
  }
  if (edge < WIDE) drawHole(ctx, edge, wall, HEIGHT)
  if (now - floor.created < FRESH && !gone.length) {
    // piano appena nato: ponteggio
    for (let x = 36; x < WIDTH - 2; x += 24) box(x, 1, 1, HEIGHT - 3, '#e6b45c')
    for (let x = 34; x < WIDTH - 2; x += 8) box(x, 17, 4, 2, x % 16 ? '#e6b45c' : '#22302e')
  }
}

let bossImage = null,
  tick = 0,
  latest = null,
  shown = false
onForget(() => {
  bossImage = null
})
const heading = project =>
  `<div class="project"><i style="--tint:${tintOf(project).rug[1]}" aria-hidden="true">${safe(initials(project))}</i>${safe(project)}</div>`
function button(f, current, now) {
  const o = outside(f),
    words = [
      o.asks.length && T.tower.waiting(o.asks.length, person),
      o.errors && T.tower.errors(o.errors),
      o.working ? T.tower.working(o.working) : T.tower.nobody,
    ]
      .filter(Boolean)
      .join(', ')
  const alarm = alarmOf(f.tasks ?? [])
  return `<button type="button" class="floor ${o.light}" data-floor="${safe(f.id)}"${f.id === current ? ' aria-current="true"' : ''}><canvas width="${WIDTH}" height="${HEIGHT}" aria-hidden="true"></canvas><span class="plate"><b>${safe(f.name)}</b>${alarm.on ? `<i class="clock${alarm.bad ? ' late' : ''}" aria-hidden="true"></i>` : ''}<small>${f.people.length > 1 ? `${T.tower.agents(f.people.length)} · ` : ''}${f.pullCount ? `${+f.pullCount} PR · ` : ''}${o.working ? T.tower.atWork : o.waiting ? T.tower.onHold : ago(now - f.at)}</small></span><span class="crew">${crewHtml(f)}${forkLines(f, now).slice(f.fork?.merged ? 1 : 0).map(x => `<span>${safe(x)}</span>`).join('')}</span>${o.asks.length ? '<span class="sign asks" aria-hidden="true">?</span>' : o.errors ? '<span class="sign bad" aria-hidden="true">!</span>' : ''}<span class="sr">${safe(alarm.on ? `${words}, ${T.tower.tasksOn(alarm.on)}` : words)}</span></button>`
}
/** Le righe del palazzo dall'alto: le intestazioni dei progetti e i piani, senza quelli `resting`. */
export function rowsOf(tower, current, now, resting = new Set(), ranks = undefined) {
  let group = null,
    project,
    named = false
  return floorsOf(tower, ranks, now).flatMap(f => {
    const row = () => ({ key: `floor:${f.id}`, group, id: f.id, floor: f, on: outside(f).light === 'on', html: button(f, current, now) })
    if (projectKey(f) !== project) {
      project = projectKey(f)
      named = false
      group = `project:${project}`
    }
    if (resting.has(f.id)) return []
    if (named) return [row()]
    named = true
    return [{ key: group, group, html: heading(f.project) }, row()]
  })
}

/** Una riga che sta facendo qualcosa. */
const moving = r => r.leaving || r.waking || r.open < 1 || r.fold !== undefined || r.wreck !== undefined || !!r.slide
const standing = new Standing()
const works = new Works(),
  scenes = new Map(), // piano che si smonta → la sua tela
  parcels = new Map(), // piano che si mette via, o che torna → la sua tela
  elements = new Map() // riga → il suo elemento
let recount = true, // e l'ordine dei piani si rifà dai dati
  still = true, // la prossima volta il palazzo si mostra com'è, senza lavori
  seen = false,
  frameAt = 0,
  frameId = 0,
  settling = 0
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
/** Il prossimo dato può essere lontano da quello di prima: si mostra e basta. Quello che si sta muovendo finisce subito. */
export function stillTower() {
  still = recount = true
  if (frameId) settle()
}
/** La scaletta di un piano nuovo aspetta chi va ad aprirlo; `freeLadders` la lascia andare, tutte se non si dice quale. */
export function holdLadder(id) {
  works.held.add(id)
  setTimeout(() => freeLadders(id), 60000)
}
export function freeLadders(id) {
  if (id === undefined ? !works.held.size : !works.held.has(id)) return
  id === undefined ? works.held.clear() : works.held.delete(id)
  start()
}

/** La parte di pagina dove si vede il palazzo: sul telefono scorre tutta, sotto l'intestazione. */
const viewport = () =>
  document.body.classList.contains('phone')
    ? { top: $('bar').getBoundingClientRect().bottom, bottom: innerHeight }
    : $('building').getBoundingClientRect()
/**
 * Gli operai vengono se il piano si vede tutto. Sullo schermo piccolo ogni piano è una riga bassa: lì si spengono le luci e
 * basta, come per chi è diventato l'aiutante di un altro piano, che non si è chiuso davvero.
 */
works.worth = r => {
  if (!visible() || document.body.classList.contains('compact')) return false
  if (latest.tower.floors.some(f => f.people.some(p => p.id === r.id))) return false
  const view = viewport(),
    own = elements.get(r.key).getBoundingClientRect(),
    // chi torna dalla riga dei fermi non ha ancora la sua altezza
    bottom = r.leaving ? own.bottom : own.top + elements.get(r.key).firstElementChild.offsetHeight
  return own.top >= view.top - 4 && bottom <= view.bottom + 4
}

/** Le automazioni senza un piano aperto. */
export const lodgeOf = (lodge, now) => lodge.map(t => taskLine(t, now, `${safe(t.project)}${t.closed ? T.tower.closed : ''} · `)).join('')

/** I piani fermi, dal più recente: nome, progetto e da quanto. */
export const restingHtml = (floors, now) =>
  floors
    .toSorted((a, b) => b.at - a.at)
    .map(f => {
      const alarm = alarmOf(f.tasks ?? [])
      return `<li><button type="button" class="rested" data-floor="${safe(f.id)}"><b>${safe(f.name)}</b>${alarm.on ? `<i class="clock${alarm.bad ? ' late' : ''}" aria-hidden="true"></i><span class="sr">${safe(T.tower.tasksOn(alarm.on))}</span>` : ''}<small>${safe(f.project)} · ${T.tower.still(ago(now - f.at))}</small></button></li>`
    })
    .join('')
/** Chi ha scelto un piano dalla riga lo ritrova nel palazzo, col fuoco addosso. */
let reveal = null
function showPicked() {
  const row = reveal && works.row(reveal) && rowOf(reveal)
  // finché il piano era nello scatolone il fuoco è rimasto sulla riga
  if (row && [document.body, $('resting-sum')].includes(document.activeElement)) row.focus({ preventScroll: true })
  row?.scrollIntoView({ block: 'nearest', behavior: calm?.matches ? 'auto' : 'smooth' })
  reveal = null
}
let counted = 0
/** La riga dei piani fermi. Chi è ancora per strada non è ancora arrivato: il numero cambia quando la riga lo accoglie. */
function renderResting() {
  const coming = new Set(works.rows.filter(r => r.leaving).map(r => r.id)),
    floors = latest.tower.floors.filter(f => latest.resting.has(f.id) && !coming.has(f.id)),
    boxes = works.rows.some(r => r.fold !== undefined)
  $('resting').hidden = !floors.length && !boxes
  write('resting-sum', `${T.tower.resting}${floors.length ? ` · ${floors.length}` : ''}<small>${T.tower.restingFor(REST_HOURS)}</small>`)
  const picked = document.activeElement?.closest?.('#resting-list [data-floor]')?.dataset.floor
  write('resting-list', restingHtml(floors, latest.now))
  // le righe si riscrivono sul posto: il fuoco segue il suo piano, anche se è uscito da qui
  if (picked && document.activeElement?.dataset.floor !== picked) {
    const button = [...$('resting-list').querySelectorAll('[data-floor]')].find(b => b.dataset.floor === picked)
    if (button) button.focus({ preventScroll: true })
    else {
      if (latest.current === picked && works.row(picked)) reveal = picked
      $('resting-sum').focus({ preventScroll: true })
    }
  }
  if (floors.length > counted && frameId) $('resting-sum').animate?.([{ translate: '0 0' }, { translate: '0 2px' }, { translate: '0 0' }], 260)
  counted = floors.length
}

/**
 * Aggiorna i piani sul posto. `current` è quello che si sta guardando, `resting` quelli fermi da molto (`restingOf`), che stanno
 * nella riga in basso.
 */
export function renderTower(tower, current, now, resting = new Set()) {
  const fresh = tower !== latest?.tower,
    held = !recount && (underHand() || works.rows.some(moving)),
    // sotto le dita, o mentre si muove qualcosa, nessuno viene messo via: si aspetta
    waits = new Set(held ? [...resting].filter(id => works.row(id) && !works.row(id).leaving) : [])
  if (waits.size) resting = new Set([...resting].filter(id => !waits.has(id)))
  const visibleNow = tower.floors.filter(f => !resting.has(f.id)),
    here = new Set(visibleNow.map(f => f.id)),
    // prima si finisce di chiudere chi se ne va, poi si riordina
    risen = recount ? standing.reset(visibleNow, now) : standing.follow(visibleNow, now, held || works.rows.some(r => r.id !== undefined && !here.has(r.id))),
    all = floorsOf(tower, standing.ranks, now),
    floors = all.filter(f => !resting.has(f.id)),
    // mentre non si vedeva, il palazzo può essere cambiato di molto
    jump = still || !seen || !visible() || document.hidden || !!calm?.matches
  works.brisk = !!latest && latest.current !== current
  latest = { tower, current, now, resting }
  seen = visible() && !document.hidden
  if (fresh) recount = false
  if (fresh && seen) still = false
  renderRows(rowsOf(tower, current, now, resting, standing.ranks), laddersOf(floors, all).map(l => ({ origin: floors[l.bottom].id, lane: l.lane, stops: l.stops.map(i => floors[i].id) })), jump, risen?.at(-1))
  // al piano terra, le automazioni che non hanno una conversazione fra i piani
  const lodge = tower.lodge ?? []
  $('lodge').hidden = !lodge.length
  write('lodge-sum', `${T.tower.lodge}<small>${T.tower.tasks(lodge.length)}</small>`)
  write('lodge-list', lodgeOf(lodge, now))
  write('rest', tower.closed ? T.tower.shut(tower.closed) : T.tower.door)
  if (!bossImage)
    $('tower-boss')
      .getContext('2d')
      .drawImage((bossImage = sprite(BOSS_LOOK, { pose: 'stand', dir: 'down', frame: 0 })), 0, 0)
  const busy = !jump && works.step(0, ladderHeight)
  renderResting()
  place()
  paint()
  if (busy) start()
  else showPicked()
  // all'apertura della pagina si porta in vista il piano che si guarda
  if (!shown && visible()) {
    shown = true
    rowOf(current)?.scrollIntoView({ block: 'nearest' })
  }
  describe()
}
/** Su uno schermo stretto si vede il palazzo o la stanza, non tutti e due. */
const visible = () => !!$('tower').offsetParent
const elementOf = id => elements.get(`floor:${id}`)
const rowOf = id => elementOf(id)?.firstElementChild
/** Mette in pagina righe nuove e testi cambiati; chi era già lì resta lo stesso elemento, col suo fuoco. */
function renderRows(rows, ladders, jump, riser) {
  const list = $('floors'),
    focused = document.activeElement?.closest?.('#floors li'),
    before = new Map(works.rows.map(r => [r.key, elements.get(r.key).offsetTop + slideOf(r)])),
    moved = works.sync(rows, ladders, jump, latest.resting)
  // il browser non deve correggere lo scorrimento quando le righe cambiano posto
  if (moved) $('tower').classList.add('wrecking')
  let next = list.firstElementChild
  for (const r of works.rows) {
    let li = elements.get(r.key)
    if (!li) elements.set(r.key, (li = document.createElement('li')))
    if (li.inert !== r.leaving) li.inert = r.leaving
    if (r.leaving) {
      li.firstElementChild.removeAttribute('aria-current')
      r.written = null
    } else if (r.written !== r.html) fill(li, (r.written = r.html))
    if (li === next) next = li.nextElementSibling
    else list.insertBefore(li, next)
  }
  prune()
  // chi si chiude col fuoco addosso lo passa al piano vicino; chi è stato spostato se lo riprende
  if (focused && (focused.inert || !list.contains(document.activeElement))) {
    const at = works.rows.findIndex(r => elements.get(r.key) === focused),
      near = works.rows.slice(Math.max(0, at)).find(r => r.id && !r.leaving) ?? works.rows.findLast(r => r.id && !r.leaving)
    if (near) rowOf(near.id).focus({ preventScroll: true })
  }
  if (jump) return settle()
  if (moved) {
    size()
    for (const r of works.rows) {
      const by = before.has(r.key) ? before.get(r.key) - elements.get(r.key).offsetTop : 0
      r.slide = by ? { by, p: 0 } : null
    }
    const block = riser === undefined ? [] : risingWith(riser)
    if (block.length && worthRise(block)) for (const r of works.rows) if (r.slide) r.slide = { by: r.slide.by, t: 0, lifted: block.includes(r) }
  }
}
/** Chi sale insieme a un piano: tutto il progetto se sale anche il suo nome, o i piani della sua famiglia. */
function risingWith(id) {
  const own = works.row(id),
    up = r => r.slide?.by > 0
  if (!own || !up(own) || works.rows.some(r => r.open < 1 || r.waking || r.fold !== undefined)) return []
  const whole = works.rows.some(r => r.key === own.group && up(r))
  return works.rows.filter(r => r.group === own.group && up(r) && (whole || Math.abs(r.slide.by - own.slide.by) < 1))
}
/** L'argano si muove se si vedono bene partenza e arrivo; se no, e sullo schermo piccolo, i piani scorrono e basta. */
function worthRise(block) {
  if (document.body.classList.contains('compact')) return false
  const view = viewport(),
    from = $('shaft').getBoundingClientRect().top + $('shaft').clientTop,
    first = elements.get(block[0].key),
    last = elements.get(block.at(-1).key)
  return (
    from + first.offsetTop >= view.top - 4 &&
    from + last.offsetTop + last.offsetHeight + Math.max(...block.map(r => r.slide.by)) <= view.bottom + 4
  )
}
/** Toglie dalla pagina le righe finite. */
function prune() {
  const keys = new Set(works.rows.map(r => r.key))
  for (const [key, li] of elements)
    if (!keys.has(key)) {
      li.remove()
      elements.delete(key)
    }
}
/** Dove sta un piano, dall'alto dei piani. */
const topOf = id => elementOf(id).offsetTop + slideOf(works.row(id))
const landingAt = id => topOf(id) + rowOf(id).firstElementChild.offsetHeight
const ladderFrom = id => topOf(id) + 12
const ladderHeight = (origin, id) => ladderFrom(origin) - landingAt(id) + 10
function settle() {
  cancelAnimationFrame(frameId)
  frameId = 0
  $('shaft').classList.remove('moving')
  if (visible()) works.finish(ladderHeight)
  else works.finish(() => 0)
  // i lavori sono finiti senza farsi vedere: nessuno arriva dopo
  for (const r of works.rows) if (r.on) delete r.woke
  prune()
  renderResting()
  showPicked()
  place()
}
function start() {
  if (frameId || !latest) return
  if (still || !visible() || document.hidden || calm?.matches) return settle()
  frameAt = performance.now()
  clearTimeout(settling)
  $('shaft').classList.add('moving')
  frameId = requestAnimationFrame(move)
}
/** Un fotogramma dei lavori; quando non c'è più niente da muovere non ne chiede altri. */
function move(now) {
  if (!visible()) return settle()
  // dopo una pausa del computer si riprende da dove si era, senza balzi
  const busy = works.step(Math.max(0, Math.min(60, now - frameAt)), ladderHeight)
  frameAt = now
  prune()
  renderResting()
  place()
  for (const r of works.rows) if (r.woke && r.on && r.lit === 1) comeBack(r)
  for (const r of works.rows)
    if (r.floor && (r.lit !== r.painted || (r.leaving && r.dark) || r.wreck !== undefined || r.facade || r.fold !== undefined || r.shut)) {
      const facade = r.wreck === undefined ? '' : JSON.stringify(facadeAt(r.wreck, r.short))
      if (!facade || facade !== r.facade) paintRow(r)
      r.facade = facade
      r.shut = r.fold !== undefined
    }
  frameId = busy ? requestAnimationFrame(move) : 0
  // le targhe finiscono di spostarsi un attimo dopo
  if (!busy) showPicked()
  if (!busy) settling = setTimeout(() => $('shaft').classList.remove('moving'), 500)
}
/** Le finestre di un piano tornato dalla riga dei fermi sono accese: chi lo guida sale di corsa. Se si guarda lì, arriva in stanza. */
function comeBack(r) {
  delete r.woke
  if (r.id !== latest.current) rideTower({ from: { id: null }, to: r.floor, hold: 'stand', hurry: true })
}
/** L'altezza di ogni riga: intera, o quella a cui è arrivata. */
function size() {
  // prima si misura e poi si scrive, così la pagina si ricalcola una volta sola
  const natural = works.rows.map(r => (r.open === 1 && r.wreck === undefined && r.fold === undefined ? 0 : elements.get(r.key).firstElementChild.offsetHeight))
  works.rows.forEach((r, i) => {
    const li = elements.get(r.key),
      { style } = li
    if (r.wreck !== undefined || r.flew) fly(r, li, natural[i])
    if (r.wreck !== undefined) return
    const piece = li.firstElementChild.style,
      away = r.fold >= FOLD.shut ? 'hidden' : ''
    if (piece.visibility !== away) piece.visibility = away
    if (r.fold !== undefined) {
      r.tall = natural[i]
      style.overflow = style.opacity = ''
      style.height = `${natural[i] * heightOf(r)}px`
    } else if (r.open === 1) {
      if (style.height) style.height = style.overflow = style.opacity = ''
    } else {
      style.overflow = 'hidden'
      style.height = `${natural[i] * heightOf(r)}px`
      style.opacity = shownOf(r)
    }
    const slide = slideOf(r),
      lifted = r.slide?.lifted
    if (slide || style.transform) style.transform = slide || lifted ? `translate(${lifted ? swayAt(r.slide.t) : 0}px, ${slide}px)` : ''
    if (lifted || r.lifted) {
      // chi sale passa davanti agli altri
      style.position = lifted ? 'relative' : ''
      style.zIndex = lifted ? 1 : ''
      r.lifted = !!lifted
    }
  })
}
/** Un piano che si smonta: dopo il colpo vola via di lato, e il suo posto si chiude quando cadono quelli di sopra. */
function fly(r, li, tall) {
  const { style } = li,
    piece = li.firstElementChild.style,
    f = r.wreck === undefined ? null : flightOf(r.wreck)
  if (r.wreck !== undefined) r.tall = tall
  r.flew = !!f
  style.overflow = style.opacity = ''
  style.height = f ? `${tall * heightOf(r)}px` : ''
  style.position = f ? 'relative' : ''
  style.zIndex = f ? 3 : ''
  piece.visibility = f?.gone ? 'hidden' : ''
  // il nome del progetto gira attorno allo stesso punto: vanno via come un pezzo solo
  piece.transformOrigin = f ? (r.id === undefined ? '50% 100%' : '50% 0') : ''
  piece.transform = f ? `translate(${f.x * scaleOf()}px, ${f.y}px) rotate(${f.turn}deg)` : ''
}
const scaleOf = () => $('floors').offsetWidth / WIDE
/** Gli operai e la gru, su una tela davanti al loro piano. */
function drawScenes() {
  const active = works.rows.filter(r => r.id !== undefined && r.wreck !== undefined)
  for (const [id, canvas] of scenes)
    if (!active.some(r => r.id === id)) {
      canvas.remove()
      scenes.delete(id)
    }
  // lo spazio in cima quando i piani cadono: così quelli sotto non si muovono. Il browser intanto non deve correggere lo scorrimento
  const gap = `${works.gap()}px`
  if ($('roof').style.marginTop !== gap) $('roof').style.marginTop = gap === '0px' ? '' : gap
  $('tower').classList.toggle('wrecking', gap !== '0px' || active.length > 0 || works.rows.some(r => r.slide))
  const scale = active.length ? scaleOf() : 1
  for (const r of active) {
    let canvas = scenes.get(r.id)
    const tall = Math.round(r.tall / scale),
      li = elements.get(r.key)
    if (!canvas) scenes.set(r.id, (canvas = $('shaft').appendChild(Object.assign(document.createElement('canvas'), { className: 'wreck', width: WIDE }))))
    if (canvas.height !== tall + MARGIN * 2) canvas.height = tall + MARGIN * 2
    canvas.style.top = `${li.offsetTop + li.offsetHeight - r.tall - MARGIN * scale}px`
    drawWreck(canvas.getContext('2d'), { t: r.wreck, short: r.short, floor: r.floor, tall })
  }
}
/** Il portinaio e lo scatolone, su una tela che scende col piano fino alla riga dei fermi. */
function drawParcels() {
  const active = works.rows.filter(r => r.fold !== undefined)
  for (const [id, canvas] of parcels)
    if (!active.some(r => r.id === id)) {
      canvas.remove()
      parcels.delete(id)
    }
  if (!active.length) return
  const scale = scaleOf(),
    shaft = $('shaft'),
    end = $('resting').getBoundingClientRect().top - shaft.getBoundingClientRect().top - shaft.clientTop
  for (const r of active) {
    let canvas = parcels.get(r.id)
    const tall = Math.round(r.tall / scale),
      height = tall + MARGIN * 2,
      from = elements.get(r.key).offsetTop - MARGIN * scale
    if (!canvas) parcels.set(r.id, (canvas = shaft.appendChild(Object.assign(document.createElement('canvas'), { className: 'wreck', width: WIDE }))))
    if (canvas.height !== height) canvas.height = height
    const top = from + (end - height * scale - from) * wayAt(r.fold)
    canvas.style.top = `${top}px`
    // la riga sta davanti: lo scatolone ci finisce dietro
    canvas.style.clipPath = `inset(0 0 ${Math.max(0, top + height * scale - end)}px 0)`
    drawStow(canvas.getContext('2d'), { t: r.fold, floor: r.floor, tall, alone: r.short, back: !r.leaving })
  }
}
let hoist = null
/** L'argano, dal tetto fino al piano che sale. */
function drawLift() {
  const first = works.rows.find(r => r.slide?.lifted)
  if (!first) {
    hoist?.remove()
    hoist = null
    return
  }
  const scale = scaleOf(),
    top = (elements.get(first.key).offsetTop + slideOf(first)) / scale
  if (!hoist) {
    hoist = $('shaft').appendChild(Object.assign(document.createElement('canvas'), { className: 'wreck', width: WIDE }))
    hoist.height = Math.ceil(top) + ROOF + 12
    hoist.style.top = `${-ROOF * scale}px`
  }
  drawHoist(hoist.getContext('2d'), { t: first.slide.t, top, sway: swayAt(first.slide.t) })
}
function place() {
  size()
  drawScenes()
  drawLift()
  drawParcels()
  if (!visible()) return
  follow()
  drawLadders()
}
/** Le scalette stanno fra l'ascensore e le finestre; i nomi dei piani che attraversano si spostano a destra. */
function drawLadders() {
  // le finestre sono larghe quanto la riga, ma non sullo schermo piccolo
  const width = $('floors').querySelector('canvas')?.offsetWidth ?? 0,
    ladders = [...works.ladders.values()].filter(l => l.len > 0),
    from = width * 0.148,
    step = Math.min(18, (width * 0.285 - from) / Math.max(1, ...ladders.map(l => l.lane + 1))),
    thick = Math.min(12, step - 2),
    x = lane => Math.round(from + lane * step)
  const parts = [
    ...ladders.map(l => ({
      key: `ladder:${l.origin}`,
      name: 'ladder',
      css: { left: x(l.lane), width: thick, top: Math.round(ladderFrom(l.origin) - l.len), height: Math.round(l.len) },
    })),
    ...[...works.landings.values()]
      .filter(s => works.ladders.has(s.origin) && s.open)
      .map(s => ({
        key: `landing:${s.id}`,
        name: 'landing',
        css: {
          left: x(works.ladders.get(s.origin).lane) - 2,
          width: Math.round((thick + 4) * s.open),
          top: Math.round(landingAt(s.id)) - 3,
        },
      })),
  ]
  const box = $('ladders'),
    old = new Map([...box.children].map(e => [e.dataset.key, e]))
  for (const { key, name, css } of parts) {
    const e = old.get(key) ?? box.appendChild(Object.assign(document.createElement('i'), { className: name }))
    e.dataset.key = key
    old.delete(key)
    for (const [k, v] of Object.entries(css)) if (e.style[k] !== `${v}px`) e.style[k] = `${v}px`
  }
  for (const e of old.values()) e.remove()
  // chi è attraversato: conta anche il pezzo che si sta ancora costruendo
  const spans = ladders.map(l => {
    const from = ladderFrom(l.origin)
    return { ...l, from, to: from - Math.max(l.len, l.p < 1 && l.goal ? ladderHeight(l.origin, l.goal) : 0) }
  })
  const clears = works.rows.map(r => {
    if (!r.id) return ''
    const bottom = topOf(r.id) + rowOf(r.id).offsetHeight,
      lanes = spans.filter(l => l.origin !== r.id && bottom <= l.from && bottom > l.to).map(l => l.lane)
    return lanes.length ? `${x(Math.max(...lanes)) + thick + 6}px` : ''
  })
  works.rows.forEach((r, i) => {
    const li = elements.get(r.key)
    if (li.style.getPropertyValue('--clear') === clears[i]) return
    li.style.setProperty('--clear', clears[i])
    li.classList.toggle('crossed', !!clears[i])
  })
}
const paintRow = r => {
  r.painted = r.lit
  drawFloor(rowOf(r.id).querySelector('canvas').getContext('2d'), r.floor, latest.now, tick, { lit: r.lit, ...(r.wreck === undefined ? { dark: r.dark, shut: r.fold === undefined ? 0 : shutAt(r.fold) } : facadeAt(r.wreck, r.short)) })
}
function paint() {
  if (!visible()) return
  for (const r of works.rows) if (r.id) paintRow(r)
}
/** Le sagome si muovono piano, e solo se il palazzo si vede. */
export function animateTower() {
  if (!latest || document.hidden || !visible()) return
  tick++
  paint()
}
/**
 * Cabina, capo e omino stanno a un piano: `top` lo segue mentre scorre, e il passaggio da un piano all'altro si fa con
 * `transform`.
 */
function stand(el, id) {
  const known = !el.hidden && el.dataset.floor
  if (known !== id) {
    const was = el.getBoundingClientRect().top
    el.hidden = false
    el.dataset.floor = id
    el.style.transition = 'none'
    el.style.transform = ''
    el.style.top = `${topOf(id)}px`
    if (known) {
      el.style.transform = `translateY(${was - el.getBoundingClientRect().top}px)`
      void el.offsetTop // la partenza va disegnata prima di accendere il movimento
    }
    el.style.transition = ''
    el.style.transform = ''
  } else if (el.style.top !== `${topOf(id)}px`) el.style.top = `${topOf(id)}px`
}
/** La cabina sta al piano che si guarda, il capo dove è arrivato l'ultimo messaggio. */
function follow() {
  for (const [el, id] of [
    [$('cab'), latest.current],
    [$('tower-boss'), latest.tower.boss],
  ])
    id && works.row(id) && works.row(id).wreck === undefined && !(works.row(id).leaving && works.row(id).fold !== undefined)
      ? stand(el, id)
      : (el.hidden = true)
  const mover = $('tower-mover')
  if (!mover.hidden && mover.dataset.floor !== 'ground' && !works.row(mover.dataset.floor)) mover.hidden = true
  else if (!mover.hidden && works.row(mover.dataset.floor)) stand(mover, mover.dataset.floor)
}
let rides = Promise.resolve()
/**
 * Qualcuno passa nel vano dell'ascensore, da un piano all'altro: chi si trasferisce con lo scatolone, chi apre un piano coi
 * documenti, chi si riunisce con la cartellina. Una volta sola e uno per volta; la promessa si compie all'arrivo.
 */
export const rideTower = trip => (rides = rides.then(() => travel(trip)))
function travel({ from, to, person = to.people[0], hold = 'box', hurry = false }) {
  const el = $('tower-mover'),
    gone = () => !visible() || document.hidden || !works.row(to.id)
  // è passato di lì, o non ci passerà più nessuno: la scaletta si può costruire
  if (gone()) return freeLadders(to.id)
  el.classList.toggle('hurry', hurry)
  const ctx = el.getContext('2d')
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.drawImage(sprite(looksOf(to.people).get(person?.id) ?? LEAD, { pose: hold, dir: 'down', frame: 0 }), 0, 0)
  if (works.row(from.id)) stand(el, from.id)
  else {
    // un piano già chiuso, o fermo: sale da terra
    el.dataset.floor = 'ground'
    el.style.top = `${$('floors').offsetHeight - 40}px`
    el.hidden = false
  }
  setTimeout(() => {
    if (visible() && works.row(to.id)) stand(el, to.id)
    freeLadders(to.id)
  }, hurry ? 250 : 700)
  return new Promise(done =>
    setTimeout(() => {
      el.hidden = true
      done()
    }, hurry ? 1700 : 3600),
  )
}
let pointed = null
function describe() {
  const { floors } = latest.tower,
    f = floors.find(f => f.id === pointed) ?? floors.find(f => f.id === latest.current)
  write('floor-info', f ? infoOf(f, latest.now) : '')
}
/** Il riassunto di un piano, sotto al palazzo. */
export function infoOf(f, now) {
  const o = outside(f),
    line = T.tower.summary(o.working, o.waiting, f.snoozed, span(now - f.at))
  return `<b>${safe(f.name)}</b> <span>${safe(f.project)}</span>${f.title !== f.name ? `<div>${safe(f.title)}</div>` : ''}<div>${line}</div>${forkLines(f, now).map(x => `<div>${safe(x)}</div>`).join('')}${o.asks.length ? `<div class="warn">${safe(T.tower.asks(o.asks.map(p => p.short).join(', '), person))}</div>` : ''}${o.errors ? `<div class="bad">${T.tower.stopped(o.errors)}</div>` : ''}${f.tasks?.length ? `<div>${safe(alarmText(f.tasks, now))}</div>` : ''}`
}

/** Mouse o tastiera sui piani: finché ci sono, i piani non cambiano posto. Una freccia dimenticata lì non li ferma per sempre. */
const PATIENCE = 30000,
  hand = { pointer: 0, keys: 0 }
const underHand = () => [hand.pointer, hand.keys].some(at => at && performance.now() - at < PATIENCE)
/** I piani come stanno adesso nel palazzo, dall'alto. */
export const shownFloors = () => works.rows.filter(r => r.id !== undefined && !r.leaving).map(r => r.floor)
/** Il clic vale per il piano su cui si è premuto, anche se intanto sotto il dito ne è arrivato un altro. */
export function listenPress(box, idOf, pick) {
  let pressed = null
  box.addEventListener('pointerdown', e => {
    pressed = { id: idOf(e), at: performance.now() }
  })
  box.addEventListener('click', e => {
    // da tastiera non si preme niente
    const id = e.detail && pressed && performance.now() - pressed.at < 1500 ? pressed.id : idOf(e)
    pressed = null
    if (id) pick(id)
  })
}

/** `pick` riceve il piano scelto. */
export function setupTower(pick) {
  const list = $('floors'),
    idOf = e => e.target.closest('li:not([inert]) [data-floor]')?.dataset.floor ?? null
  const point = id => {
    if (id !== pointed) {
      pointed = id
      if (latest) describe()
    }
  }
  for (const box of [list, $('resting-list')]) {
    box.addEventListener('pointerover', e => point(idOf(e)))
    box.addEventListener('pointerleave', () => point(null))
    box.addEventListener('focusin', e => point(idOf(e)))
    box.addEventListener('focusout', () => point(null))
    listenPress(box, idOf, pick)
  }
  for (const type of ['pointerenter', 'pointermove', 'pointerdown']) list.addEventListener(type, () => (hand.pointer = performance.now()))
  for (const type of ['pointerleave', 'pointercancel']) list.addEventListener(type, () => (hand.pointer = 0))
  list.addEventListener('keydown', () => (hand.keys = performance.now()))
  list.addEventListener('focusin', e => e.target.matches(':focus-visible') && (hand.keys = performance.now()))
  list.addEventListener('focusout', () => (hand.keys = 0))
}
