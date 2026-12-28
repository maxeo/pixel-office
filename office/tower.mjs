// Il palazzo: un piano per conversazione aperta, dal più vecchio in basso. Si passa da un piano all'altro con un clic o con
// Invio.
import { safe, show, span } from '../cards.mjs'
import { T, person } from '../lang/index.mjs'
import { alarmText, forkLines, taskLine } from './overlay.mjs'
import { alarmOf } from './schedule.mjs'
import { onForget } from './canvas.mjs'
import { C, frame, tintOf, tintOfFloor } from './furniture.mjs'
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
 * I piani dal più alto, raccolti per progetto; progetti e piani stanno in ordine di nascita e non si spostano quando cambia
 * l'attività.
 */
export const floorsOf = tower =>
  withForks(
    [...tower.floors].sort(
      (a, b) =>
        b.projectAt - a.projectAt ||
        (a.project < b.project ? 1 : a.project > b.project ? -1 : 0) ||
        b.created - a.created ||
        (a.id < b.id ? 1 : -1),
    ),
  )
/**
 * I piani di una famiglia stanno insieme, nel posto del più vecchio: ognuno subito sopra a quello da cui è nato. Restano vicini
 * anche se quello d'origine è chiuso.
 */
function withForks(floors) {
  const familyOf = f => `${f.project}|${f.fork?.seed ?? f.id}`,
    families = Map.groupBy(floors, familyOf)
  const tree = list => {
    const here = new Set(list.map(f => f.id)),
      above = f => [...list.filter(x => x.fork?.from === f.id).flatMap(above), f]
    return list.filter(f => !here.has(f.fork?.from)).flatMap(above)
  }
  return floors.flatMap(f => (families.get(familyOf(f)).at(-1) === f ? tree(families.get(familyOf(f))) : []))
}
/**
 * Le scalette: una per ogni piano d'origine, che sale fino all'ultimo dei piani nati da lui e ha una sporgenza a ognuno. Chi è
 * nato da un piano nato da un altro sta su una corsia più a destra: due scalette non si toccano mai. Niente scaletta per chi si
 * è riunito, o se il piano d'origine non si vede.
 */
export function laddersOf(floors) {
  const at = new Map(floors.map((f, i) => [f.id, i])),
    parent = f => floors[at.get(f?.fork?.from)],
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

function drawFloor(ctx, floor, now, t) {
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
      y = 4
    frame(ctx, x, y, 16, 13, o.light === 'on' ? '#f3cf7a' : '#5a5440')
    if (o.light === 'on') {
      box(x + 1, y + 1, 14, 2, '#fff0bd')
      box(x + 1, y + 10, 14, 2, '#c99a4c')
    }
    // una sagoma per ogni persona che lavora, le altre stanno ferme
    if (i < o.working + o.waiting) {
      const bob = i < o.working ? (t + i) % 2 : 0,
        px = x + 5 + (i < o.working ? ((t >> 1) + i) & 1 : 0),
        dark = i < o.working ? '#4a3417' : '#8a6c38'
      box(px + 1, y + 4 + bob, 4, 4, dark)
      box(px, y + 8 + bob, 6, 4 - bob, dark)
    }
  }
  if (floor.snoozed) {
    box(122, 2, 5, 7, C.gold)
    box(120, 3, 8, 5, C.gold)
    box(119, 1, 5, 6, wall[2])
  }
  if (now - floor.created < FRESH) {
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
/** Aggiorna i piani sul posto. `current` è quello che si sta guardando. */
export function renderTower(tower, current, now) {
  latest = { tower, current, now }
  const floors = floorsOf(tower)
  write(
    'floors',
    floors
      .map((f, i) => {
        const o = outside(f),
          words = [
            o.asks.length && T.tower.waiting(o.asks.length, person),
            o.errors && T.tower.errors(o.errors),
            o.working ? T.tower.working(o.working) : T.tower.nobody,
          ]
            .filter(Boolean)
            .join(', ')
        const alarm = alarmOf(f.tasks ?? [])
        const head =
          f.project !== floors[i - 1]?.project
            ? `<li class="project"><i style="--tint:${tintOf(f.project).rug[1]}" aria-hidden="true">${safe(initials(f.project))}</i>${safe(f.project)}</li>`
            : ''
        return `${head}<li><button type="button" class="floor ${o.light}" data-floor="${safe(f.id)}"${f.id === current ? ' aria-current="true"' : ''}><canvas width="${WIDTH}" height="${HEIGHT}" aria-hidden="true"></canvas><span class="plate"><b>${safe(f.name)}</b>${alarm.on ? `<i class="clock${alarm.bad ? ' late' : ''}" aria-hidden="true"></i>` : ''}<small>${f.people.length > 1 ? `${T.tower.agents(f.people.length)} · ` : ''}${f.pullCount ? `${+f.pullCount} PR · ` : ''}${o.working ? T.tower.atWork : o.waiting ? T.tower.onHold : ago(now - f.at)}</small></span><span class="crew">${crewHtml(f)}${forkLines(f, now).slice(f.fork?.merged ? 1 : 0).map(x => `<span>${safe(x)}</span>`).join('')}</span>${o.asks.length ? '<span class="sign asks" aria-hidden="true">?</span>' : o.errors ? '<span class="sign bad" aria-hidden="true">!</span>' : ''}<span class="sr">${safe(alarm.on ? `${words}, ${T.tower.tasksOn(alarm.on)}` : words)}</span></button></li>`
      })
      .join(''),
  )
  // al piano terra, le automazioni che non hanno una conversazione fra i piani
  const lodge = tower.lodge ?? []
  $('lodge').hidden = !lodge.length
  write('lodge-sum', `${T.tower.lodge}<small>${T.tower.tasks(lodge.length)}</small>`)
  write('lodge-list', lodge.map(t => taskLine(t, now, `${safe(t.project)}${t.closed ? T.tower.closed : ''} · `)).join(''))
  write('rest', tower.closed ? T.tower.shut(tower.closed) : T.tower.door)
  if (!bossImage)
    $('tower-boss')
      .getContext('2d')
      .drawImage((bossImage = sprite(BOSS_LOOK, { pose: 'stand', dir: 'down', frame: 0 })), 0, 0)
  paint()
  follow()
  drawLadders(floors)
  describe()
}
/** Su uno schermo stretto si vede il palazzo o la stanza, non tutti e due. */
const visible = () => !!$('tower').offsetParent
/** Le scalette stanno fra l'ascensore e le finestre; i nomi dei piani che attraversano si spostano a destra. */
function drawLadders(floors) {
  const rows = [...$('floors').querySelectorAll('.floor')],
    ladders = laddersOf(floors),
    width = $('floors').offsetWidth,
    from = width * 0.148,
    step = Math.min(18, (width * 0.285 - from) / Math.max(1, ...ladders.map(l => l.lane + 1))),
    size = Math.min(12, step - 2),
    x = lane => Math.round(from + lane * step)
  write(
    'ladders',
    !width
      ? ''
      : ladders
          .map(({ lane, top, bottom, stops }) => {
            const floorAt = i => rows[i].offsetTop + rows[i].querySelector('canvas').offsetHeight,
              start = floorAt(top) - 10
            return `<i class="ladder" style="left:${x(lane)}px;width:${size}px;top:${start}px;height:${rows[bottom].offsetTop + 12 - start}px"></i>${stops.map(i => `<i class="landing" style="left:${x(lane) - 2}px;width:${size + 4}px;top:${floorAt(i) - 3}px"></i>`).join('')}`
          })
          .join(''),
  )
  rows.forEach((row, i) => {
    const across = ladders.filter(l => l.top <= i && i < l.bottom).map(l => l.lane)
    row.classList.toggle('crossed', across.length > 0)
    row.style.setProperty('--clear', `${x(Math.max(0, ...across)) + size + 6}px`)
  })
}
function paint() {
  if (!visible()) return
  for (const b of $('floors').querySelectorAll('.floor')) {
    const f = floorsOf(latest.tower).find(f => f.id === b.dataset.floor)
    if (f) drawFloor(b.querySelector('canvas').getContext('2d'), f, latest.now, tick)
  }
}
/** Le sagome si muovono piano, e solo se il palazzo si vede. */
export function animateTower() {
  if (!latest || document.hidden || !visible()) return
  tick++
  paint()
}
/** La cabina sta al piano che si guarda, il capo dove è arrivato l'ultimo messaggio. */
function follow() {
  const at = id => [...$('floors').querySelectorAll('.floor')].find(b => b.dataset.floor === id)
  for (const [el, row] of [
    [$('cab'), at(latest.current)],
    [$('tower-boss'), at(latest.tower.boss)],
  ]) {
    el.hidden = !row
    if (row) el.style.transform = `translateY(${row.offsetTop}px)`
  }
  // all'apertura della pagina si porta in vista il piano che si guarda
  if (!shown && visible()) {
    shown = true
    at(latest.current)?.scrollIntoView({ block: 'nearest' })
  }
}
let rides = Promise.resolve()
/**
 * Qualcuno passa nel vano dell'ascensore, da un piano all'altro: chi si trasferisce con lo scatolone, chi apre un piano coi
 * documenti, chi si riunisce con la cartellina. Una volta sola e uno per volta; la promessa si compie all'arrivo.
 */
export const rideTower = trip => (rides = rides.then(() => travel(trip)))
function travel({ from, to, person = to.people[0], hold = 'box' }) {
  const row = id => [...$('floors').querySelectorAll('.floor')].find(b => b.dataset.floor === id),
    end = row(to.id),
    // il piano di prima può essersi appena chiuso: allora sale da terra
    start = row(from.id)?.offsetTop ?? $('floors').offsetHeight - 40,
    el = $('tower-mover')
  if (!end || !visible() || document.hidden) return
  const ctx = el.getContext('2d')
  ctx.clearRect(0, 0, el.width, el.height)
  ctx.drawImage(sprite(looksOf(to.people).get(person?.id) ?? LEAD, { pose: hold, dir: 'down', frame: 0 }), 0, 0)
  el.style.transition = 'none'
  el.style.transform = `translateY(${start}px)`
  el.hidden = false
  void el.offsetTop // la partenza va disegnata prima di accendere il movimento
  el.style.transition = ''
  setTimeout(() => {
    el.style.transform = `translateY(${end.offsetTop}px)`
  }, 700)
  return new Promise(done =>
    setTimeout(() => {
      el.hidden = true
      done()
    }, 3600),
  )
}
let pointed = null
function describe() {
  const f = floorsOf(latest.tower).find(f => f.id === (pointed ?? latest.current))
  if (!f) return write('floor-info', '')
  const o = outside(f),
    line = T.tower.summary(o.working, o.waiting, f.snoozed, span(latest.now - f.at))
  write(
    'floor-info',
    `<b>${safe(f.name)}</b> <span>${safe(f.project)}</span>${f.title !== f.name ? `<div>${safe(f.title)}</div>` : ''}<div>${line}</div>${forkLines(f, latest.now).map(x => `<div>${safe(x)}</div>`).join('')}${o.asks.length ? `<div class="warn">${safe(T.tower.asks(o.asks.map(p => p.short).join(', '), person))}</div>` : ''}${o.errors ? `<div class="bad">${T.tower.stopped(o.errors)}</div>` : ''}${f.tasks?.length ? `<div>${safe(alarmText(f.tasks, latest.now))}</div>` : ''}`,
  )
}

/** `pick` riceve il piano scelto. */
export function setupTower(pick) {
  const list = $('floors'),
    idOf = e => e.target.closest('[data-floor]')?.dataset.floor ?? null
  const point = id => {
    if (id !== pointed) {
      pointed = id
      if (latest) describe()
    }
  }
  list.addEventListener('pointerover', e => point(idOf(e)))
  list.addEventListener('pointerleave', () => point(null))
  list.addEventListener('focusin', e => point(idOf(e)))
  list.addEventListener('focusout', () => point(null))
  list.addEventListener('click', e => {
    const id = idOf(e)
    if (id) pick(id)
  })
}
