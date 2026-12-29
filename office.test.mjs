import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTeam, changedPaths, lastCommit } from './team.mjs'
import {
  COPIER,
  COUNTER,
  DONE_BOARD,
  LIMITS,
  PLANTS,
  SHELVES,
  SOFA,
  OFFICE,
  phoneAt,
  screenOf,
  zonesOf,
  AT_COFFEE,
  AT_REGIA,
  COLS,
  DELIVERY_SPOT,
  ERRAND_SPOT,
  HANDOVER,
  DOOR,
  GRID,
  HEIGHT,
  LOUNGE_SIZE,
  PARTY,
  SEATS,
  STROLLS,
  TILE,
  WIDTH,
  ZONES,
  frontOfPull,
  frontOfSheet,
  nearOf,
  spotOf,
  usePlan,
  visitorOf,
} from './office/plan.mjs'
import { findPath } from './office/path.mjs'
import { browsersOf, floorView, isEmpty, latestFloor, openProblems, peopleOf, placeBodies } from './office/scene.mjs'
import { CUT, blocksOf, boxToPage, nearest, stripOf, toPage, toRoom, viewOf } from './office/blocks.mjs'
import { compareStates, forksBetween, mergesBetween, movesBetween, operationsBetween, publishedBetween, switchesBetween, talkNews } from './office/events.mjs'
import { BossScenes, variantOf } from './office/boss.mjs'
import { ENTRANCES, LATE, LINGER, Shift, lateCall, entranceSteps, sheetAt } from './office/entrance.mjs'
import { INFLATE, PACK, Parcel, RISE } from './office/parcel.mjs'
import { Switches } from './office/switches.mjs'
import { Actor } from './office/actors.mjs'
import { crewHtml, laddersOf, outside } from './office/tower.mjs'
import { RISE as RISING, asideAt, hangAt, hookAt, raisedAt } from './office/hoist.mjs'
import { Standing, floorsOf } from './office/order.mjs'
import { WORKERS, chipOf, contrast, paint } from './office/sprites.mjs'
import { drawLimits, isOver, paceOf, timeLeft, worstPace } from './office/furniture.mjs'
import { alarmOf, hourText, leftText, scheduleText, whenText } from './office/schedule.mjs'
import { accountNames } from './office/phrases.mjs'
import { HIGHEST, gradeOf } from './office/grades.mjs'
import { deskPlate, signBoxes } from './office/view.mjs'
import { T, setLanguage, translate } from './lang/index.mjs'
import { cardOf, forkLines, phaseLabel, renderChart, renderList } from './office/overlay.mjs'
import { TIMES, Works, glowOf, heightOf, shownOf, slideOf } from './office/works.mjs'
import { AT, WIDE, ballAt, bitsAt, crewAt, dustAt, fallOf, fencesAt, flightOf, windowsAt } from './office/wreck.mjs'
import { infoOf, lodgeOf, restingHtml, rowsOf } from './office/tower.mjs'
import { FOLD, HASTE, REST_HOURS, boxAt, goneAt, porterAt, restingOf, shutAt, wayAt } from './office/resting.mjs'
import { looksOf } from './office/sprites.mjs'
import * as cards from './cards.mjs'
import { fit, textWidth } from './office/font.mjs'
import { PLATE, tintOf, tintOfFloor } from './office/furniture.mjs'
import { placeBubbles } from './office/bubbles.mjs'
import { DEMO_LENGTH, demoState } from './office/demo.mjs'

const TEAM = buildTeam({
  regia: { who: 'Regia', what: 'coordina', lead: true },
  photo: { who: 'Agente editor foto', what: 'disegno' },
  'photo-export': { who: 'Agente editor foto', what: 'salvataggio' },
  screens: { who: 'Agente Archivio', what: 'schermate', helper: 'Schermate' },
})
const NOW = 1e12
const build = (copy, start, more) => ({ copy, start, text: 'prove', failed: 0, names: [], ...more })
const phone = (port, more) => ({ port, copy: '', state: 'idle', start: 0, failed: 0, names: [], ...more })
const makeState = ({ first = [], here = [], phones = [], ...more } = {}) => ({
  now: NOW,
  team: TEAM,
  queue: [],
  ending: [],
  recent: [],
  pulls: [],
  merged: [],
  pullsAge: 0,
  activity: {},
  computers: [
    { id: 'first', builds: first, emulators: phones },
    { id: 'second', builds: [], emulators: [] },
    { id: 'here', builds: here, emulators: [] },
  ],
  ...more,
})
/** Una pagina finta che ricorda solo l'HTML scritto in ogni elemento. */
function withPage(use) {
  const pages = {},
    node = id =>
      new Proxy(
        {
          childNodes: [],
          style: {},
          dataset: {},
          classList: { toggle() {} },
          setAttribute() {},
          append() {},
          contains: () => false,
          querySelectorAll: () => [],
          getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }),
        },
        { get: (o, k) => (k in o ? o[k] : null), set: () => true },
      )
  const before = globalThis.document
  globalThis.document = {
    activeElement: null,
    querySelectorAll: () => [],
    getElementById: node,
    createElement: name =>
      name === 'template'
        ? {
            content: { childNodes: [], textContent: '' },
            set innerHTML(html) {
              this.html = html
              made = html
            },
          }
        : node(name),
  }
  let made = ''
  const ids = globalThis.document.getElementById
  globalThis.document.getElementById = id => {
    if (made) {
      pages[id] = made
      made = ''
    }
    return ids(id)
  }
  try {
    use()
  } finally {
    globalThis.document = before
  }
  return pages
}
const place = (state, before) => placeBodies(state, peopleOf(state), before)
const body = (bodies, id) => bodies.find(b => b.id === id)
const FOTO = 'agent:Agente editor foto'

test('squadra: chi coordina, gli agenti e sotto i loro aiutanti', () => {
  assert.deepEqual(
    TEAM.map(p => [p.short, p.role]),
    [
      ['Regia', 'lead'],
      ['Editor foto', 'main'],
      ['Archivio', 'main'],
      ['Schermate', 'helper'],
    ],
  )
  assert.deepEqual(TEAM[1].copies, ['photo', 'photo-export'])
  assert.equal(TEAM[3].parent, TEAM[2].id)
  assert.deepEqual(
    buildTeam({ a: { who: 'Agente dei suoni' }, b: null }).map(p => p.short),
    ['Suoni'],
  )
})

test('git: file cambiati e ultimo commit', () => {
  assert.deepEqual(changedPaths(' M a b.kt\0R  nuovo.kt\0vecchio.kt\0?? x/\0'), ['a b.kt', 'nuovo.kt', 'x/'])
  assert.equal(
    lastCommit(
      '0 1 A <a@b> 100 +0100\tcommit: Uno\n1 2 A <a@b> 200 +0100\tcommit (amend): Due\n2 3 A <a@b> 300 +0100\tcheckout: moving\n',
    ),
    200000,
  )
  assert.equal(lastCommit(null), null)
})

for (const [main, split] of [[true], [false], [true, true], [false, true]])
  test(`ogni posto si raggiunge dall’ascensore senza attraversare i mobili, piano ${main ? 'coi computer' : 'semplice'}${split ? ' in due metà' : ''}`, t => {
    usePlan(main, split)
    t.after(() => usePlan(true))
    const spots = [
      ...(main ? ['first', 'second', 'here'] : []).flatMap(host =>
        [0, 1, 2, 3, 4].map(index => spotOf({ area: 'desk', host, index })),
      ),
      ...(main ? [0, 1, 2, 3].map(index => spotOf({ area: 'phone', host: 'here', index, count: 4 })) : []),
      ...[...Array(8).keys()].map(index => spotOf({ area: 'queue', index })),
      ...Object.entries(SEATS).flatMap(([area, list]) => list.map((_, index) => spotOf({ area, index }))),
      ...[...Array(LOUNGE_SIZE).keys()].map(index => spotOf({ area: 'lounge', index })),
      spotOf({ area: 'lead' }),
      AT_COFFEE,
      AT_REGIA,
      DELIVERY_SPOT,
      ERRAND_SPOT,
      HANDOVER,
      ...STROLLS,
      ...PARTY,
      ...[...Array(4).keys()].map(frontOfPull),
      ...(main ? [...Array(16).keys()].map(frontOfSheet) : []),
    ]
    spots.push(...spots.flatMap(s => [nearOf(s), nearOf(s, 'right')]))
    for (const spot of spots) {
      const where = JSON.stringify(spot)
      assert.equal(GRID[Math.floor(spot.y / TILE) * COLS + Math.floor(spot.x / TILE)], 0, `occupato: ${where}`)
      const path = findPath(DOOR, spot)
      assert.ok(path?.length, `irraggiungibile: ${where}`)
      let p = DOOR
      for (const q of path) {
        assert.ok(p.x === q.x || p.y === q.y, 'solo tratti dritti')
        const steps = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y))
        for (let i = 0; i <= steps; i++)
          assert.equal(
            GRID[
              Math.floor((p.y + ((q.y - p.y) * i) / steps) / TILE) * COLS + Math.floor((p.x + ((q.x - p.x) * i) / steps) / TILE)
            ],
            0,
            `mobile attraversato verso ${where}`,
          )
        p = q
      }
      assert.deepEqual([p.x, p.y], [spot.x, spot.y])
    }
  })

test('due build insieme: compare un aiutante, e chi resta non cambia posto', () => {
  const one = place(makeState({ first: [build('photo', 1)] }))
  assert.equal(body(one, FOTO).place.area, 'desk')
  const two = place(makeState({ first: [build('photo-export', 2), build('photo', 1)] }), one)
  assert.deepEqual(body(two, FOTO).place, body(one, FOTO).place)
  const double = two.find(b => b.double)
  assert.equal(double.person, FOTO)
  assert.notEqual(double.place.index, body(two, FOTO).place.index)
  // finisce la prima: la figura principale prende l'altra, l'aiutante se ne va
  const last = place(makeState({ first: [build('photo-export', 2)] }), two)
  assert.equal(last.filter(b => b.person === FOTO).length, 1)
  assert.equal(body(last, FOTO).task.item.copy, 'photo-export')
})

test('posti: coda, telefoni, scrittura, chi segue e cartelle sconosciute', () => {
  const s = makeState({
    phones: [phone('1'), phone('2', { copy: 'screens', state: 'busy' })],
    queue: [{ copy: 'nuova', text: 'x' }],
    activity: { photo: { edited: NOW - 1000, committed: null } },
  })
  const b = place(s)
  assert.deepEqual(body(b, 'copy:screens').place, { area: 'phone', host: 'first', index: 1, count: 2 })
  assert.equal(body(b, 'copy:nuova').place.area, 'queue')
  assert.equal(peopleOf(s).at(-1).short, 'nuova')
  assert.deepEqual(
    [body(b, FOTO).work, body(b, 'agent:Agente Archivio').work, body(b, 'agent:Regia').work],
    ['writing', 'follow', 'lead'],
  )
  assert.equal(body(place(makeState()), FOTO).work, 'idle')
})

test('eventi fra due stati', () => {
  const pull = (number, more) => ({ number, copy: 'photo', ok: 0, failed: 0, pending: 2, ...more })
  const a = makeState({ first: [build('photo', 1)], pulls: [pull(1), pull(2)] })
  assert.deepEqual(compareStates(null, a), [])
  assert.deepEqual(compareStates(a, a), [])
  const done = { kind: 'build', host: 'first', copy: 'screens', start: 5, end: NOW - 1000, result: 'ok' }
  const b = makeState({
    first: [build('photo', 1, { failed: 1, names: ['T.a'] })],
    recent: [done, { ...done, start: 6, end: NOW - 1e6 }],
    pulls: [pull(2, { ok: 2, pending: 0 }), pull(3)],
    merged: [{ number: 1, at: NOW }],
  })
  assert.deepEqual(
    compareStates(a, b).map(e => e.type),
    ['testFailed', 'finished', 'checksPassed', 'pullOpened', 'pullMerged'],
  )
  assert.deepEqual(compareStates(a, b)[0].names, ['T.a'])
  // una PR chiusa senza unirla non fa festa
  assert.deepEqual(compareStates(a, makeState({ first: [build('photo', 1)], pulls: [pull(2)] })), [])
})

test('partenze, traguardi e commit', () => {
  const at = (percent, unit = 'steps') => makeState({ first: [build('photo', 1, { percent, unit })] })
  const types = (a, b) => compareStates(a, b).map(e => e.type + (e.mark ?? ''))
  assert.deepEqual(types(at(48), at(51)), ['progress50'])
  assert.deepEqual(types(at(20), at(92)), ['progress90'])
  assert.deepEqual(types(at(51), at(60)), [])
  assert.deepEqual(types(at(null), at(30)), [])
  // dai passi alle prove: la percentuale misura un'altra cosa
  assert.deepEqual(types(at(20), at(60, 'tests')), [])
  assert.deepEqual(types(makeState(), makeState({ first: [build('photo', NOW - 2000)] })), ['started'])
  assert.deepEqual(
    types(makeState({ activity: { photo: { committed: 5 } } }), makeState({ activity: { photo: { committed: NOW - 1000 } } })),
    ['committed'],
  )
})

test('piccole operazioni: file scritti e prove finite', () => {
  const at = (tests, a) => makeState({ first: [build('photo', 1, { tests })], activity: { photo: a } })
  const seen = operationsBetween(at(0, { edited: 5, changed: 2 }), at(0, { edited: 9, changed: 5 }))
  assert.deepEqual(
    seen.map(o => [o.kind, o.n]),
    [['files', 3]],
  )
  assert.deepEqual(
    operationsBetween(at(3, {}), at(7, {})).map(o => [o.kind, o.n]),
    [['tests', 4]],
  )
  assert.deepEqual(operationsBetween(null, at(0, {})), [])
})

test('zona del caffè piena: chi è libero resta al suo tavolo', () => {
  const team = buildTeam(Object.fromEntries([...Array(9).keys()].map(i => [`c${i}`, { who: `Agente ${i}`, what: '' }])))
  const areas = place(makeState({ team })).map(b => b.place)
  assert.equal(areas.filter(p => p.area === 'lounge').length, LOUNGE_SIZE)
  assert.equal(new Set(areas.map(p => `${p.area}${p.index}`)).size, 9)
})

test('da chi sta a una scrivania si può andare a parlare', () => {
  for (const place of [
    { area: 'desk', host: 'first', index: 0 },
    { area: 'desk', host: 'here', index: 1 },
    { area: 'big', index: 2 },
    { area: 'small', index: 4 },
  ]) {
    const spot = visitorOf(spotOf(place))
    assert.equal(GRID[Math.floor(spot.y / TILE) * COLS + Math.floor(spot.x / TILE)], 0)
    assert.ok(findPath(DOOR, spot)?.length)
  }
  assert.equal(visitorOf(spotOf({ area: 'queue', index: 0 })), null)
})

test('un errore resta aperto finché la stessa cartella non finisce bene', () => {
  const x = (result, end, more) => ({ kind: 'build', copy: 'photo', text: 't', names: ['T.a'], failed: 1, result, end, ...more })
  const open = recent => {
    const s = makeState({ recent })
    return [...openProblems(s, peopleOf(s)).keys()]
  }
  assert.deepEqual(open([x('failed', 1)]), [`person:${FOTO}`])
  assert.deepEqual(open([x('aborted', 3), x('failed', 2)]), [`person:${FOTO}`])
  assert.deepEqual(open([x('ok', 3), x('failed', 2)]), [])
  assert.deepEqual(open([x('failed', 1, { kind: 'run', copy: '', port: '5690' })]), ['phone:5690'])
})

test('i fumetti non si coprono e restano nella finestra', () => {
  const bounds = { x: 0, y: 0, w: 1280, h: 600 }
  const items = [
    [60, 90],
    [70, 95],
    [90, 90],
    [1270, 20],
    [1260, 30],
    [640, 300],
    [640, 300],
  ].map(([x, y]) => ({ x, y, w: 200, h: 54 }))
  const out = placeBubbles(items, bounds)
  out.forEach((a, i) => {
    assert.ok(a && a.x >= 0 && a.y >= 0 && a.x + 200 <= 1280 && a.y + 54 <= 600)
    out.slice(i + 1).forEach(b => assert.ok(a.x + 200 <= b.x || b.x + 200 <= a.x || a.y + 54 <= b.y || b.y + 54 <= a.y))
  })
})

test('un fumetto si scansa dal volto vicino', () => {
  const head = { x: 300, y: 200, w: 40, h: 40 }
  const [b] = placeBubbles([{ x: 280, y: 250, w: 200, h: 54 }], { x: 0, y: 0, w: 1280, h: 600 }, [head])
  assert.ok(b.x + 200 <= 300 || b.x >= 340 || b.y + 54 <= 200 || b.y >= 240)
})

test('la dimostrazione passa da tutte le situazioni', () => {
  const seen = new Set(),
    works = new Set()
  let before = null,
    bodies = [],
    doubles = 0
  for (let t = 0; t < DEMO_LENGTH; t++) {
    const made = demoState(t, NOW),
      raw = made && translate(made)
    if (!raw) {
      seen.add('silenzio')
      continue
    }
    const s = floorView(raw, 'demo-casa')
    for (const f of raw.tower.floors) placeBodies(floorView(raw, f.id), f.people)
    for (const e of compareStates(before, s)) seen.add(e.type === 'finished' ? `finished ${e.item.result}` : e.type)
    bodies = place(s, bodies)
    for (const b of bodies) {
      works.add(b.work)
      doubles += b.double
    }
    const used = bodies.map(b => {
      const p = spotOf(b.place)
      return `${p.x},${p.y}`
    })
    assert.equal(new Set(used).size, used.length, `due omini nello stesso posto al secondo ${t}`)
    before = s
  }
  for (const e of [
    'silenzio',
    'testFailed',
    'started',
    'progress',
    'finished ok',
    'finished failed',
    'pullOpened',
    'checksPassed',
    'checksFailed',
    'pullMerged',
  ])
    assert.ok(seen.has(e), e)
  for (const w of ['build', 'test', 'result', 'queue', 'work', 'follow', 'idle', 'lead', 'answer', 'asks', 'waits', 'error'])
    assert.ok(works.has(w), w)
  assert.ok(doubles > 0)
})

test('gli omini camminano: mai un salto, mai dentro un mobile, e chi se ne va esce dalla porta', () => {
  const a = new Actor('x', spotOf({ area: 'lounge', index: 0 }))
  let hung = 0
  const run = seconds => {
    for (let i = 0; i < seconds * 30 && !a.gone; i++) {
      const { x, y } = a
      a.update(1 / 30)
      assert.ok(Math.hypot(a.x - x, a.y - y) < 3, 'salto')
      assert.equal(GRID[Math.floor(a.y / TILE) * COLS + Math.floor(a.x / TILE)], 0, `dentro un mobile: ${a.x},${a.y}`)
    }
  }
  a.place(spotOf({ area: 'desk', host: 'here', index: 1 }))
  run(4)
  // cambia idea a metà strada, poi appende un foglio e torna
  a.place(spotOf({ area: 'desk', host: 'first', index: 0 }))
  a.act([
    { go: frontOfSheet(3), hold: true },
    { pose: 'tap', ms: 500, hold: null, run: () => hung++ },
  ])
  run(40)
  assert.ok(a.settled && hung === 1)
  assert.deepEqual(
    [a.x, a.y],
    [spotOf({ area: 'desk', host: 'first', index: 0 }).x, spotOf({ area: 'desk', host: 'first', index: 0 }).y],
  )
  // chi viene mandato via con un foglio in mano lo consegna lo stesso
  a.act([{ go: frontOfSheet(3) }, { pose: 'tap', ms: 500, run: () => hung++ }])
  a.leave()
  assert.equal(hung, 2)
  run(20)
  assert.ok(a.gone)
})

/** Un palco finto: figure vere, disegno nessuno. */
function makeStage() {
  const lead = new Actor('lead', spotOf({ area: 'lead' })),
    agent = new Actor('uno', spotOf({ area: 'big', index: 1 })),
    log = []
  let boss = null,
    courier = null
  const due = new Set()
  const stage = {
    lead: () => lead,
    agent: id => ({ lead, uno: agent })[id] ?? null,
    boss: () => boss,
    answering: () => false,
    enter: () => {
      boss ??= new Actor('boss', DOOR)
      boss.leaving = false
      log.push('entra')
      return boss
    },
    dots: a => log.push(`${a.id} parla`),
    dotsOnPhone: () => log.push('voce al telefono'),
    joke: (a, kind) => log.push(`${a.id} ${kind}`),
    phone: s => s && log.push(s),
    fly: () => log.push('vola'),
    ring: () => log.push('sveglia'),
    due: id => due.has(id),
    courier: () => {
      courier ??= new Actor('courier', DOOR)
      courier.leaving = false
      return courier
    },
  }
  const scenes = new BossScenes(stage)
  let t = 0
  const run = s => {
    for (let i = 0; i < s * 20; i++) {
      t += 0.05
      scenes.update(t)
      for (const a of [lead, agent, boss, courier]) a?.update(0.05)
      if (courier?.gone) {
        courier = null
        log.push('fattorino esce')
      }
      if (boss?.gone) {
        boss = null
        log.push('esce')
      }
    }
  }
  return { scenes, log, run, lead, agent, due, boss: () => boss, courier: () => courier }
}
const idOf = want => {
  for (let n = 0; ; n++) if (Object.entries(want).every(([k, x]) => variantOf(`x${n}`)[k] === x)) return `x${n}`
}

test('capo di persona: entra, parla, aspetta, riceve il foglio ed esce', () => {
  const s = makeStage()
  s.scenes.add({ type: 'message', to: 'lead', id: idOf({ phone: false, after: 'stay' }) })
  s.run(18)
  assert.deepEqual(s.log, ['entra', 'boss parla'])
  assert.deepEqual([s.boss().x, s.boss().y], [AT_REGIA.x, AT_REGIA.y])
  // scrive ancora mentre è lì: resta e riparla
  s.scenes.add({ type: 'message', to: 'lead', id: idOf({ phone: true }) })
  s.run(7)
  assert.equal(s.log.filter(x => x === 'boss parla').length, 2)
  assert.ok(!s.log.includes('ring'))
  s.scenes.add({ type: 'reply', from: 'lead', id: idOf({ coffee: true }) })
  s.run(45)
  assert.deepEqual(s.log.slice(-3), ['lead parla', 'boss bye', 'esce'])
  assert.ok(s.lead.settled)
})

test('capo al telefono, e risposta quando non c’è più', () => {
  const s = makeStage()
  s.scenes.add({ type: 'message', to: 'lead', id: idOf({ phone: true }) })
  s.run(12)
  assert.deepEqual(s.log, ['ring', 'up', 'voce al telefono'])
  s.scenes.add({ type: 'reply', from: 'lead', id: 'r' })
  s.run(10)
  assert.deepEqual(s.log.slice(3), ['up', 'lead parla'])
  assert.equal(s.boss(), null)
})

test('se la risposta tarda il capo se ne va da solo; se riscrive mentre beve il caffè torna', () => {
  const s = makeStage(),
    coffee = idOf({ phone: false, after: 'coffee' })
  s.scenes.add({ type: 'message', to: 'lead', id: coffee })
  s.run(28)
  assert.deepEqual([s.boss().x, s.boss().y], [AT_COFFEE.x, AT_COFFEE.y])
  s.scenes.add({ type: 'message', to: 'lead', id: coffee })
  s.run(28)
  assert.equal(s.log.filter(x => x === 'boss parla').length, 2)
  s.run(90)
  assert.equal(s.boss(), null)
})

test('foglietto e consegna; chi non si conosce non muove nessuno', () => {
  const s = makeStage()
  s.scenes.add({ type: 'send', id: idOf({ walk: false }), from: 'lead', to: 'uno' })
  s.scenes.add({ type: 'send', id: 'a', from: 'lead', to: 'ignoto' })
  s.scenes.add({ type: 'delivery', id: 'b', from: 'uno', to: 'lead' })
  s.run(45)
  assert.deepEqual(s.log, ['vola', 'uno delivery'])
  assert.ok(s.agent.settled && s.lead.settled)
})

test('automazione: suona, il fattorino aspetta chi è occupato, consegna ed esce; il capo non si muove', () => {
  const s = makeStage()
  s.due.add('t1')
  s.scenes.add({ type: 'task', id: 't1', to: 'lead', task: 'x' })
  s.run(30)
  assert.deepEqual([s.log, s.scenes.waiting, s.courier().x, s.courier().y], [['sveglia'], true, ERRAND_SPOT.x, ERRAND_SPOT.y])
  // mentre aspetta le altre scene vanno avanti
  s.scenes.add({ type: 'send', id: idOf({ walk: false }), from: 'lead', to: 'uno' })
  s.run(6)
  s.due.clear()
  s.run(25)
  assert.deepEqual(s.log, ['sveglia', 'vola', 'courier errand', 'fattorino esce'])
  assert.ok(s.boss() === null && s.lead.settled)
})

test('scheda delle fasi: spiega le icone, dice di chi è il lavoro e non inventa la fase', () => {
  const item = {
    ...build('photo', NOW - 240000),
    who: 'Agente editor foto',
    percent: 62,
    unit: 'dei passi',
    detail: 'prepara il pacchetto · 62 passi su 100',
    phase: 'package',
  }
  const card = (more, kind = 'build') => {
    const p = {
      id: 'phase:x',
      host: 'first',
      phase: 'package',
      sure: true,
      person: FOTO,
      task: { kind, item: kind === 'result' ? { ...item, end: NOW - 9000 } : item },
      ...more,
    }
    return [
      phaseLabel(p),
      cardOf(
        'phase:x',
        {
          state: { computers: [{ id: 'first', name: 'Portatile' }] },
          people: TEAM,
          bodies: [],
          problems: new Map(),
          phases: [p],
        },
        NOW,
      ),
    ]
  }
  const [label, html] = card()
  assert.equal(label, 'Fase: pacchetto')
  for (const text of [
    'preparazione',
    'codice',
    'pacchetto',
    'prove',
    'in corso',
    'Agente editor foto',
    'su Portatile',
    '62% dei passi',
    'da 4 min',
  ])
    assert.ok(html.includes(text), text)
  assert.deepEqual([html.match(/class="now"/g).length, html.match(/<svg/g).length], [1, 4])
  assert.equal(card({ sure: false })[0], 'Ultima fase letta: pacchetto')
  for (const [name, page] of [card({ phase: null, sure: false }), card({ sure: false }, 'result')])
    assert.ok(!page.includes('class="now"') && /non riconosciuta|aspetta l’esito/.test(name), name)
  assert.equal(cardOf('phase:sparita', { state: {}, phases: [] }, NOW), null)
})

test('il clic sull’icona accanto alla testa vale per la persona', () => {
  const a = new Actor('uno', spotOf({ area: 'big', index: 1 })),
    b = more => ({ person: 'uno', work: 'work', operation: 'read', ...more })
  assert.equal(signBoxes(a, b(), new Map()).length, 1)
  assert.equal(signBoxes(a, b({ work: 'idle' }), new Map()).length, 0)
  assert.equal(signBoxes(a, b({ work: 'error' }), new Map([['person:uno', {}]])).length, 2)
})

test('automazioni in parole', () => {
  const now = new Date(2026, 11, 27, 23, 50).getTime(),
    at = (...d) => new Date(2026, 11, ...d).getTime()
  const say = s => scheduleText(s, now),
    every = minutes => say({ type: 'interval', every: minutes * 60000 }),
    daily = (time, days) => say({ type: 'fixed_time', time, days })
  assert.deepEqual([1, 45, 60, 120, 90, 1440, 0].map(every), [
    'ogni minuto',
    'ogni 45 minuti',
    'ogni ora',
    'ogni 2 ore',
    'ogni 1 ora e 30 minuti',
    'ogni giorno',
    'non si sa ogni quanto',
  ])
  assert.deepEqual(
    [daily('09:00'), daily('01:05', [1, 2, 3, 4, 5]), daily('7:30', [0, 6]), daily(null)],
    ['ogni giorno alle 9:00', 'dal lunedì al venerdì all’1:05', 'ogni sabato e domenica alle 7:30', 'non si sa quando'],
  )
  assert.deepEqual(
    [say({ type: 'once', runAt: at(28, 7) }), say({ type: 'webhook' }), say({ type: 'nuovo' })],
    ['una volta, domani alle 7:00', 'quando arriva una chiamata', 'non si sa quando'],
  )
  assert.deepEqual([whenText(at(27, 9, 5), now), whenText(at(35, 9), now)], ['oggi alle 9:05', 'il 4 gennaio alle 9:00'])
  assert.deepEqual([0, 30e3, 43 * 60e3, 65 * 60e3, 50 * 3600e3].map(leftText), ['ora', '1 min', '43 min', '1 h 5', '2 g'])
  assert.deepEqual(
    [at(28, 0, 38), at(29, 23), null].map(next => hourText({ next }, now)),
    ['0:38', 'mar', '-:--'],
  )
  assert.deepEqual(
    alarmOf([
      { enabled: true, next: 9, result: 'succeeded' },
      { enabled: true, next: 5, result: 'never' },
      { enabled: false, next: null, result: 'failed' },
    ]),
    { on: 2, paused: 1, next: 5, bad: false },
  )
})

test('conversazione: all’apertura solo gli ultimi secondi, poi solo le novità', () => {
  const talk = (...events) => ({ now: NOW, talk: { awaiting: null, events: events.map(([id, ago]) => ({ id, at: NOW - ago })) } })
  const ids = (a, b) => talkNews(a, b).map(e => e.id)
  assert.deepEqual(ids(null, talk(['a', 60000], ['b', 5000])), ['b'])
  assert.deepEqual(ids(talk(['a', 60000]), talk(['a', 60000], ['b', 50000])), ['b'])
  assert.deepEqual(ids(talk(), { now: NOW, talk: null }), [])
})

test('un messaggio scritto a un agente: il capo va da lui, non dalla Regia', () => {
  const s = makeStage()
  s.scenes.add({ type: 'message', to: 'uno', id: idOf({ phone: true, after: 'stay' }) })
  s.run(16)
  const near = nearOf(s.agent.spot)
  assert.deepEqual([s.boss().x, s.boss().y], [near.x, near.y])
  s.scenes.add({ type: 'reply', from: 'uno', id: idOf({ coffee: false }) })
  s.run(6)
  assert.ok(s.log.includes('uno parla'))
  // passa a un altro piano: prende l'ascensore
  s.scenes.called()
  s.run(30)
  assert.equal(s.boss(), null)
})

const agent = (id, status, more) => ({
  id,
  name: id,
  short: id,
  role: 'main',
  parent: 'capo',
  copies: [],
  status,
  operation: null,
  awaiting: null,
  pulls: [],
  ...more,
})
test('stato vero: ognuno al suo posto secondo il registro', () => {
  const team = [
    agent('capo', 'works', { role: 'lead', parent: null, awaiting: 1 }),
    agent('a', 'works', { operation: 'write' }),
    agent('b', 'asks'),
    agent('c', 'agents'),
    agent('d', 'waits'),
    agent('e', 'done'),
    agent('f', 'error'),
  ]
  const s = makeState({ team }),
    b = place(s)
  assert.deepEqual(
    b.map(x => [x.work, x.place.area]),
    [
      ['answer', 'lead'],
      ['work', 'big'],
      ['asks', 'big'],
      ['follow', 'big'],
      ['waits', 'big'],
      ['idle', 'lounge'],
      ['error', 'big'],
    ],
  )
  assert.deepEqual([b[1].operation, b[2].asks], ['write', true])
  assert.ok(openProblems(s, team).get('person:f').turn)
})

test('piani: quello coi computer ha tutto, gli altri solo le loro persone; una cartella senza agente prende il nome da workers.json', () => {
  const floor = (id, at, more) => ({
    id,
    at,
    created: at,
    main: false,
    settled: false,
    people: [agent('capo', 'done', { role: 'lead', pulls: [{ number: 3, url: 'x' }] })],
    events: [],
    ...more,
  })
  const raw = makeState({ first: [build('photo', 1)], tower: { floors: [floor('casa', 5, { main: true }), floor('altro', 9)] } })
  assert.equal(latestFloor(raw.tower), 'altro')
  assert.deepEqual(
    peopleOf(floorView(raw, 'casa')).map(p => p.name),
    ['capo', 'Agente editor foto'],
  )
  const other = floorView(raw, 'altro')
  assert.deepEqual([other.computers.map(c => c.id), other.pulls.map(p => p.number), peopleOf(other).length], [['here'], [3], 1])
  assert.deepEqual(placeBodies(floorView({ ...raw, tower: { floors: [] } }, 'casa'), []), [])
  assert.equal(floorView({ ...raw, tower: { floors: [] } }, 'casa').floor.settled, true)
  assert.equal(floorView(raw, 'sparito').floor.id, 'casa')
  // senza registro resta la squadra di workers.json
  assert.deepEqual(peopleOf(floorView({ ...raw, tower: null }, 'altro')).length, TEAM.length)
})

test('chi va a trovare qualcuno gli sta accanto senza coprire né lui, né i vicini, né le targhette', () => {
  for (const main of [true, false]) {
    usePlan(main)
    for (const [area, { length: n }] of Object.entries(SEATS))
      for (let i = 0; i < n; i++) {
        const v = visitorOf(spotOf({ area, index: i }))
        for (let k = 0; k < n; k++) {
          const s = spotOf({ area, index: k })
          assert.ok(s.y !== spotOf({ area, index: i }).y || Math.abs(s.x - v.x) >= 20, `${area} ${i} e ${k}`)
          assert.ok(s.y !== spotOf({ area, index: i }).y || v.y < s.desk.y + 4)
        }
      }
  }
  usePlan(true)
})

test('targhette alle scrivanie: abbonamento e grado sotto il nome, senza coprire persone, vicini e telefoni', () => {
  const chip = chipOf({ provider: 'Claude', account: 'MW', color: null }),
    long = 'Un nome lunghissimo che non ci sta',
    apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
  try {
    for (const main of [true, false])
      for (const split of [true, false]) {
        usePlan(main, split)
        const desks = [...Object.values(SEATS).flat(), ...(main ? ZONES.flatMap(z => z.desks) : []), OFFICE.desk]
        for (const text of ['Io', long]) {
          const plates = desks.map(d => deskPlate(d, fit(text, d.w), chip, HIGHEST))
          plates.forEach((p, i) => {
            const d = desks[i]
            assert.ok(p.x > 0 && p.x + p.w < WIDTH && p.y + p.h <= HEIGHT)
            assert.ok(p.y > d.y, 'chi lavora sta sopra il piano della scrivania')
            assert.ok(p.w >= textWidth(p.text) + 8 && p.w >= textWidth(chip.text) + HIGHEST * 4 + 8)
            assert.ok(!split || p.x >= CUT || p.x + p.w <= CUT, 'non a cavallo del taglio')
            plates.forEach((q, k) => i === k || assert.ok(apart(p, q), `${i} e ${k}`))
            // le teste di chi sta nella fila dopo, e quello che ci sale sopra
            for (const o of desks) assert.ok(apart(p, { x: o.x, y: o.y - 41, w: o.w, h: 41 }), `${i}`)
            assert.ok(apart(p, screenOf(main).box))
            if (main)
              for (const z of ZONES)
                for (const n of [1, 2, 3, 4]) for (let k = 0; k < n; k++) assert.ok(apart(p, { x: phoneAt(z.id, k, n).x - 6, y: phoneAt(z.id, k, n).y - 19, w: 12, h: 19 }))
          })
        }
      }
  } finally {
    usePlan(true)
  }
})

test('targhette di chi è in piedi: abbonamento e grado accanto al nome solo se c’è posto, e il nome non si sposta', async () => {
  const { forget } = await import('./office/canvas.mjs'),
    { drawScene } = await import('./office/view.mjs'),
    before = globalThis.document,
    ctx = new Proxy({}, { get: () => () => {}, set: () => true })
  let turn = 0
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  forget()
  const person = (id, x, more) => ({
      p: { id, name: id, short: 'Misure', role: 'helper', provider: 'Claude', account: 'Uno', color: null, model: 'claude-opus-5-6', ...more },
      a: new Actor(id, { x, y: 239, dir: 'down' }),
    }),
    show = list => {
      const time = ++turn
      drawScene(ctx, {
        actors: new Map(list.map(({ p, a }) => [p.id, a])),
        bodies: list.map(({ p }) => ({ id: p.id, person: p.id, work: 'work', place: {} })),
        looks: looksOf(list.map(o => o.p)),
        people: list.map(o => o.p),
        tagOf: (id, own) => (id === 'cambia' ? null : own),
        tables: new Map(),
        problems: new Map(),
        phases: [],
        floats: [],
        planes: [],
        hiddenSheets: new Set(),
        hiddenPulls: new Set(),
        date: new Date(0),
        state: { ...makeState(), computers: [] },
        version: time,
        party: 0,
        cloth: 0,
        time,
      })
      return list.map(o => o.a.plate)
    }
  try {
    for (const list of [[person('uno', 300)], [person('uno', 300), person('due', 400)]])
      for (const { side, chip, rank, x, w } of show(list)) {
        assert.deepEqual([side > 0, chip.text, rank], [true, 'UN', 3])
        assert.ok(Math.abs(x + side + (textWidth('Misure') + 8) / 2 - (x < 340 ? 300 : 400)) <= 1 && w > side)
      }
    // vicini: restano i due nomi alla stessa altezza, e chi ha posto non toglie niente all'altro
    const [a, b] = show([person('uno', 300), person('due', 342)])
    assert.deepEqual([a.y, b.y, a.text, b.text], [242, 242, 'Misure', 'Misure'])
    assert.ok(a.x + a.w <= b.x)
    assert.ok(!(a.side && b.side))
    const [plain] = show([person('uno', 300, { provider: null })]),
      [none] = show([person('uno', 300, { model: 'sconosciuto' })]),
      [swapping] = show([person('cambia', 300)])
    assert.deepEqual([plain.side, plain.w], [undefined, textWidth('Misure') + 8])
    assert.deepEqual([none.chip.text, none.rank], ['UN', 0])
    assert.deepEqual([swapping.empty, swapping.w > plain.w], [true, true], 'mentre lo cambia il posto resta, vuoto')
  } finally {
    forget()
    globalThis.document = before
  }
})

test('targhette degli abbonamenti: sempre leggibili, con qualunque colore', () => {
  for (let i = 0; i < 4096; i++) {
    const color = `#${[i >> 8, (i >> 4) & 15, i & 15].map(v => v.toString(16).repeat(2)).join('')}`,
      c = chipOf({ provider: 'Claude', account: 'Prova', color })
    assert.ok(contrast(c.back, c.ink) >= 4.5, color)
  }
  assert.deepEqual(
    [
      chipOf({ provider: 'Codex', account: '', color: null }).text,
      chipOf({ provider: 'Claude', account: 'studio', color: null }).text,
      chipOf({}),
    ],
    ['CO', 'ST', null],
  )
})

test('tacca del tempo: quanto manca all’azzeramento, in percentuale', () => {
  const w = { minutes: 300, resetsAt: NOW + 60 * 60000 }
  assert.equal(timeLeft(w, NOW), 20)
  assert.deepEqual(
    [60, 20, 12, 5, 0].map(left => paceOf({ ...w, left }, NOW)),
    ['on', 'on', 'near', 'off', 'off'],
  )
  assert.deepEqual([paceOf(undefined, NOW), paceOf({ minutes: 0, left: 50, resetsAt: NOW }, NOW)], [null, null])
  assert.deepEqual(
    [false, true].map(stale =>
      worstPace(
        {
          stale,
          windows: [
            { ...w, left: 60 },
            { ...w, left: 12 },
          ],
        },
        NOW,
      ),
    ),
    ['near', null],
  )
  assert.deepEqual(
    [timeLeft(w, NOW + 1e9), timeLeft({ minutes: 0, resetsAt: NOW }, NOW), timeLeft(undefined, NOW)],
    [0, null, null],
  )
})

test('di spalle le cose in mano non si disegnano sulla schiena', () => {
  const look = {
    id: 'x',
    shirt: '#3fa7d6',
    hair: '#20202a',
    skin: '#f2c9a5',
    pants: '#36485e',
    style: 'short',
    accessory: '',
    accent: '#8fdc86',
  }
  const PROPS = { drink: '#e8efed', sheet: '#eef4f2', board: '#a8783f', notes: '#a8783f', phone: '#c9574d' }
  for (const [pose, color] of Object.entries(PROPS))
    for (const small of [false, true])
      for (const frame of [0, 1, 2, 3]) {
        const has = (dir, c) => paint(look, { pose, dir, frame, small }).some(r => r.includes(c))
        assert.ok(!has('up', color), `${pose} di spalle`)
        for (const dir of ['down', 'left', 'right']) assert.ok(has(dir, color), `${pose} ${dir}`)
      }
  // niente mani sulla schiena: il corpo va dalla colonna 7 alla 16
  for (const pose of [
    'stand',
    'walk',
    'type',
    'tap',
    'drink',
    'sheet',
    'board',
    'notes',
    'phone',
    'think',
    'wave',
    'talk',
    'cheer',
    'nod',
  ])
    for (const frame of [0, 1])
      assert.ok(
        !paint(look, { pose, dir: 'up', frame })
          .slice(17, 24)
          .some(r => r.slice(7, 17).includes(look.skin)),
        `mano di ${pose}`,
      )
})

test('al banco del caffè si prende la tazza di spalle e si beve girati verso di noi', () => {
  const a = new Actor('x', AT_COFFEE),
    seen = new Set()
  a.clock = 0
  for (let i = 0; i < 160; i++) {
    const l = a.look('idle', false)
    seen.add(`${l.pose} ${l.dir}`)
    a.update(0.1)
  }
  assert.deepEqual([...seen], ['tap up', 'drink down'])
  assert.deepEqual(a.look('boss', true), { pose: 'drink', dir: 'down', frame: 0 })
})

test('i testi che arrivano da fuori non diventano mai HTML, e i link sono solo https', () => {
  const BAD = '"><img src=x onerror=alert(1)>\'&',
    links = [
      'javascript:alert(1)',
      'http://sito.example/1',
      'data:text/html,x',
      ` https://sito.example`,
      `https://sito.example/"onmouseover="alert(1)`,
    ]
  const item = {
    copy: BAD,
    who: BAD,
    what: BAD,
    text: BAD,
    detail: BAD,
    unit: BAD,
    note: BAD,
    percent: 40,
    start: NOW,
    end: NOW,
    since: NOW,
    failed: 2,
    names: [BAD],
    port: BAD,
    state: 'busy',
    age: 0,
    kind: 'build',
    result: 'failed',
    where: BAD,
    tests: 1,
  }
  const task = {
    id: 't',
    title: BAD,
    short: BAD,
    project: BAD,
    enabled: true,
    next: NOW + 1e6,
    last: NOW,
    result: BAD,
    runs: 2,
    schedule: { type: BAD, time: BAD, days: [BAD] },
  }
  for (const url of links) {
    const pull = { number: 7, title: BAD, branch: BAD, url, ok: 1, pending: 0, failed: 0 }
    const p = {
      id: 'x',
      name: BAD,
      short: BAD,
      what: BAD,
      title: BAD,
      role: 'main',
      parent: null,
      copies: [BAD],
      status: 'works',
      operation: 'read',
      since: NOW,
      last: NOW,
      awaiting: NOW,
      provider: BAD,
      account: BAD,
      instance: 'i',
      color: null,
      model: BAD,
      effort: BAD,
      pulls: [pull],
    }
    const state = {
      now: NOW,
      late: [{ name: BAD, age: 1 }],
      queue: [item],
      recent: [item],
      buildCount: 1,
      emulatorCount: 1,
      dataAt: NOW,
      pulls: [pull, { ...pull, bare: true, number: 8 }],
      pullsAge: 0,
      activity: { [BAD]: { edited: NOW, changed: 1, committed: NOW } },
      limits: [
        {
          instance: 'i',
          provider: BAD,
          account: BAD,
          color: null,
          windows: [{ label: BAD, minutes: 1, left: 5, resetsAt: NOW + 1 }],
        },
      ],
      floor: { tasks: [task] },
      talk: { events: [] },
      computers: [
        { id: 'first', name: BAD, load: 1, memory: null, gpu: null, age: 0, free: 1, builds: [item], emulators: [item] },
      ],
    }
    const scene = {
      state,
      people: [p],
      bodies: [{ id: 'x', person: 'x', work: 'build', task: { kind: 'build', host: 'first', item } }],
      problems: new Map([['person:x', { text: BAD, names: [BAD], failed: 1 }]]),
      phases: [{ id: 'phase:1', host: 'first', person: 'x', phase: 'code', sure: true, task: { kind: 'build', item } }],
    }
    const html = [
      ...[
        'person:x',
        'person:boss',
        'tasks:all',
        'limits:all',
        'phase:1',
        'pulls:all',
        'pull:7',
        'pull:8',
        'cabinet:first',
        `phone:${BAD}`,
      ].map(id => cardOf(id, scene, NOW)),
      cards.meters(state.computers[0]),
      cards.queued(item, 0, NOW),
      ...state.pulls.map(cards.pull),
      cards.done(item),
      cards.headline(state, NOW).note,
    ]
    html.forEach((h, i) => {
      assert.ok(h, `scheda ${i}`)
      assert.ok(!/<img/i.test(h), `scheda ${i}: ${h}`)
      for (const [, href] of h.matchAll(/href="([^"]*)"/g)) assert.match(href, /^https:\/\//)
      assert.ok(!/"\s*onmouseover=/.test(h))
    })
    if (url !== links[0]) continue
    // palazzo, schema ed elenco scrivono da soli nella pagina: si guarda che cosa ci mettono
    const floor = (id, more) => ({
      id,
      name: BAD,
      title: BAD,
      project: BAD,
      projectAt: 1,
      created: 1,
      at: NOW,
      pullCount: 1,
      main: false,
      settled: false,
      snoozed: false,
      people: [p, { ...p, id: 'y', status: 'asks' }],
      events: [],
      due: [],
      tasks: [task],
      ...more,
    })
    const pages = withPage(() => {
      const tower = { floors: [floor(BAD)], lodge: [task], closed: 1, boss: null },
        whole = { ...scene, people: [p, { ...p, id: 'g', role: 'guest' }] }
      cards.show('floors', rowsOf(tower, BAD, NOW).map(r => r.html).join(''))
      cards.show('lodge-list', lodgeOf(tower.lodge, NOW))
      cards.show('resting-list', restingHtml(tower.floors, NOW))
      cards.show('floor-info', infoOf(tower.floors[0], NOW))
      renderChart(whole, looksOf(whole.people))
      renderList({ ...whole, state: { ...state, floor: null } })
    })
    for (const id of ['floors', 'resting-list', 'lodge-list', 'floor-info', 'tree', 'list']) {
      assert.ok(pages[id]?.includes('&lt;img'), `${id} dice il testo`)
      assert.ok(!/<img/i.test(pages[id]), `${id}: ${pages[id]}`)
    }
  }
})

test('ogni piano ha questo PC col suo carico; build, emulatori e altri computer solo sul piano delle build', t => {
  t.after(() => usePlan(true))
  const lead = agent('capo', 'works', { role: 'lead', parent: null }),
    floor = (id, more) => ({ id, at: 1, created: 1, main: false, settled: false, people: [lead], events: [], ...more })
  const raw = makeState({
    first: [build('photo', 1)],
    here: [build('photo-export', 2)],
    queue: [{ copy: 'photo', text: 'x' }],
    recent: [{ kind: 'build', copy: 'photo', end: NOW, start: 1, result: 'ok' }],
    tower: { floors: [floor('casa', { main: true }), floor('altro')] },
  })
  Object.assign(raw.computers[2], { name: 'Studio', load: 63 })
  const main = floorView(raw, 'casa'),
    other = floorView(raw, 'altro')
  assert.deepEqual([main.computers.length, main.computers[2].builds.length, main.queue.length], [3, 1, 1])
  const [pc] = other.computers
  assert.deepEqual([other.computers.length, pc.name, pc.load, pc.builds, pc.emulators], [1, 'Studio', 63, [], []])
  assert.deepEqual([other.queue, other.recent, other.ending], [[], [], []])
  // la scheda dice che il carico è di tutto il computer, e che la build è di un altro piano
  const card = cardOf('cabinet:here', { state: other, people: [], bodies: [], problems: new Map() }, NOW)
  assert.match(card, /63%/)
  assert.match(card, /tutto il computer, non solo di questo piano\. 1 build in corso per un altro piano/)
  assert.doesNotMatch(card, /posti? liber/)
  // gli agenti riempiono prima la zona di questo PC, poi le file sotto: mai due allo stesso posto
  usePlan(false)
  const team = [lead, ...Array.from({ length: 25 }, (_, i) => agent(`a${i}`, 'works', { role: i % 3 ? 'helper' : 'main' }))],
    bodies = placeBodies({ ...other, team }, team)
  const spots = bodies.map(b => spotOf(b.place))
  assert.equal(new Set(spots.map(s => `${s.x},${s.y}`)).size, team.length)
  assert.deepEqual(
    [spots.slice(1).filter(s => s.y < 162).length, bodies.filter(b => b.place.area === 'more').length],
    [14, 11],
  )
})

test('senza build: un piano semplice, con questo PC e senza bacheca; coi dati di GitHub restano le PR', () => {
  const floor = {
    id: 'casa',
    at: 5,
    created: 1,
    main: true,
    settled: false,
    people: [agent('capo', 'done', { role: 'lead', pulls: [] })],
    events: [],
  }
  const raw = more =>
    makeState({
      builds: false,
      repository: false,
      computers: [{ id: 'here', builds: [], emulators: [] }],
      tower: { floors: [floor], free: [] },
      ...more,
    })
  const only = floorView(raw(), 'casa'),
    pulls = floorView(raw({ repository: true, pulls: [{ number: 4 }] }), 'casa')
  assert.deepEqual([only.floor.main, only.computers.map(c => c.id), only.pulls], [false, ['here'], []])
  assert.deepEqual([pulls.floor.main, pulls.computers.map(c => c.id), pulls.pulls.map(p => p.number)], [false, ['here'], [4]])
  // nemmeno il registro: resta questo PC, e si sa perché non c'è nessuno
  const none = floorView(raw({ tower: null, team: [] }), null)
  assert.deepEqual([none.floor.alone, none.computers.length, peopleOf(none).length], [true, 1, 0])
})

test('uno sfondo perso dal browser non lascia mai la scia, e tornando si rifà tutto', async () => {
  const { forget } = await import('./office/canvas.mjs')
  const before = globalThis.document,
    made = []
  // una tela finta che ricorda che cosa ci si disegna; chi non dice di voler leggere finirebbe sulla scheda grafica
  const canvas = () => {
    const log = []
    const ctx = new Proxy(
      { fillStyle: '' },
      {
        get: (o, k) => o[k] ?? ((...a) => log.push([k, o.fillStyle, ...a])),
        set: (o, k, v) => ((o[k] = v), true),
      },
    )
    const c = { log, getContext: (_, how) => ((c.how ??= how ?? {}), ctx) }
    made.push(c)
    return c
  }
  globalThis.document = { createElement: canvas }
  const full = ([what, color, ...at]) => what === 'fillRect' && /^#\w{6}$/.test(color) && at.join() === '0,0,640,296'
  try {
    const { drawScene } = await import('./office/view.mjs')
    const state = makeState()
    for (const c of state.computers) c.name = 'PC'
    const screen = canvas(),
      draw = time =>
        drawScene(screen.getContext(), {
          actors: new Map(),
          bodies: [],
          looks: new Map(),
          people: [],
          tables: new Map(),
          problems: new Map(),
          phases: [],
          floats: [],
          planes: [],
          hiddenSheets: new Set(),
          hiddenPulls: new Set(),
          date: new Date(0),
          state,
          version: 1,
          party: 0,
          cloth: 1,
          time,
        })
    made.length = 0
    forget()
    draw(1)
    const first = made.length
    assert.ok(first > 10)
    assert.ok(made.every(c => c.how.willReadFrequently))
    assert.ok(full(screen.log[0]))
    // un attimo dopo si riusa tutto, ma il fotogramma riparte comunque dal fondo pieno
    screen.log.length = 0
    draw(1.01)
    assert.equal(made.length, first)
    assert.ok(full(screen.log[0]))
    forget()
    draw(1.02)
    assert.equal(made.length, first * 2)
  } finally {
    forget()
    globalThis.document = before
  }
})

test('la scheda di chi aspetta dice che cosa e da quanto, in tutte e due le lingue', () => {
  const people = [
    { id: 'capo', name: 'Capotavola', short: 'Capotavola', role: 'lead', copies: [], pulls: [], status: 'waits', since: NOW - 600000, last: NOW },
    { id: 'uff', name: 'Uffi<b>cio', short: 'Uffi<b>cio', role: 'main', parent: 'capo', copies: [], pulls: [], status: 'waits', last: NOW },
  ]
  people[0].waiting = { since: NOW - 600000, jobs: [], agents: ['uff'] }
  people[1].since = NOW - 86000
  people[1].waiting = { since: NOW - 86000, jobs: [{ kind: 'command', n: 1 }], agents: [] }
  const state = { ...makeState(), team: people, floor: { id: 'x', people, tasks: [] }, talk: { events: [] } },
    bodies = placeBodies(state, people),
    card = id => cardOf(`person:${id}`, { state, people, bodies, problems: new Map() }, NOW)
  // resta alla scrivania, non va a prendere il caffè, e non è un avviso per la persona
  assert.deepEqual(bodies.map(b => [b.work, b.place.area, b.asks]), [['waits', 'lead', false], ['waits', 'big', false]])
  try {
    for (const [language, agent, command, since] of [
      ['it', 'Aspetta l’agente Uffi&lt;b&gt;cio', 'Aspetta un comando in background', 'Aspetta da 1 min'],
      ['en', 'Waiting for agent Uffi&lt;b&gt;cio', 'Waiting for a background command', 'Waiting for 1 min'],
    ]) {
      setLanguage(language)
      assert.ok(card('capo').includes(agent), card('capo'))
      assert.ok(card('uff').includes(command) && card('uff').includes(since), card('uff'))
    }
  } finally {
    setLanguage('it')
  }
})

test('un trasloco si recita una volta sola, e solo se succede con la pagina aperta', () => {
  const tower = t => demoState(t, NOW).tower,
    moves = (a, b) => [...movesBetween(a, b)].map(([id, m]) => [id, m.from.id, m.to.id, m.alone])
  const found = []
  for (let t = 131; t < 160; t++) found.push(...moves(tower(t), tower(t + 1)).map(m => [t + 1, ...m]))
  assert.deepEqual(found, [
    [146, 'sicurezza', 'demo-casa', 'demo-nuovo', true],
    [146, 'chiavi', 'demo-casa', 'demo-nuovo', false],
  ])
  // pagina aperta o server riavviato dopo: non c'è un prima, e chi si è trasferito sta già al suo posto
  assert.deepEqual([moves(null, tower(150)), moves(tower(150), tower(150))], [[], []])
  // chi nasce o se ne va non trasloca
  assert.deepEqual(moves(tower(119), tower(121)), [])
})

test('chi si è trasferito: la scheda dice da dove, chi lo aspetta lo chiama per nome, la sua cartella non lo fa ricomparire', () => {
  const raw = demoState(148, NOW),
    see = floor => {
      const state = floorView(raw, floor),
        people = peopleOf(state)
      return { state, people, bodies: placeBodies(state, people), problems: new Map() }
    }
  const before = floorView(demoState(140, NOW), 'demo-casa')
  assert.ok(peopleOf(before).some(p => p.id === 'sicurezza'))
  const old = see('demo-casa')
  assert.ok(!old.people.some(p => p.id === 'sicurezza' || p.copies.includes('sec-rest')))
  // se in quella cartella gira una build, qualcuno alla scrivania ci deve essere
  const busy = structuredClone(raw)
  busy.computers[1].builds[0].copy = 'sec-rest'
  assert.ok(peopleOf(floorView(busy, 'demo-casa')).some(p => p.copies.includes('sec-rest')))
  const waiting = floorView(raw, 'demo-casa').team.find(p => p.id === 'regia')
  assert.deepEqual(waiting.waiting.agents, ['sicurezza'])
  try {
    for (const [language, waits, from, role] of [
      ['it', 'Aspetta l’agente Sicurezza', 'Arriva dal piano «Album di casa»', 'Agente principale'],
      ['en', 'Waiting for agent', 'Comes from the floor', 'Main agent'],
    ]) {
      setLanguage(language)
      assert.ok(cardOf('person:regia', old, raw.now).includes(waits))
      const card = cardOf('person:sicurezza', see('demo-nuovo'), raw.now)
      assert.ok(card.includes(from) && card.includes(role), card)
    }
  } finally {
    setLanguage('it')
  }
})

test('chi trasloca cammina con lo scatolone fino all’ascensore, poi non c’è più', () => {
  const a = new Actor('x', spotOf({ area: 'big', index: 1 }))
  a.leave('box')
  a.update(0.1)
  assert.equal(a.look('work').pose, 'box')
  for (let i = 0; i < 600 && !a.gone; i++) a.update(0.1)
  assert.ok(a.gone && Math.hypot(a.x - DOOR.x, a.y - DOOR.y) < 2)
})

test('un abbonamento con dati vecchi si vede spento e senza passo; un periodo azzerato resta un trattino', () => {
  const MIN = 60000,
    limit = (windows, checked, stale) => ({ instance: 'x', provider: 'Codex', account: '', color: null, checkedAt: checked && NOW - checked * MIN, stale, windows }),
    session = more => ({ label: 'S', minutes: 300, left: 73, resetsAt: NOW + 60 * MIN, ...more }),
    week = { label: 'W', minutes: 10080, left: 41, resetsAt: NOW + 4000 * MIN },
    gone = session({ resetsAt: NOW - 5 * MIN })
  // vale quello letto dopo l'azzeramento, non quello letto prima
  assert.deepEqual(
    [isOver(limit([], 40), gone, NOW), isOver(limit([], 2), gone, NOW), isOver(limit([], 40), week, NOW), isOver(limit([], 40), { left: 5 }, NOW)],
    [true, false, false, false],
  )
  assert.equal(worstPace(limit([{ ...gone, left: 0 }, week], 10, false), NOW), 'on')
  // sul tabellone: colori usati per le barre
  const colors = l => {
    const used = [],
      ctx = new Proxy({}, { get: (o, k) => (k === 'fillRect' ? () => used.push(o.fillStyle) : (o[k] ?? (() => {}))), set: (o, k, v) => ((o[k] = v), true) })
    const before = globalThis.document
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    try {
      drawLimits(ctx, { x: 0, y: 0, w: 198, h: 46 }, [l], () => ({ text: 'CO', back: '#000000', edge: '#000000', ink: '#ffffff' }), NOW)
    } finally {
      globalThis.document = before
    }
    return new Set(used)
  }
  const fresh = colors(limit([session(), week], 1, false)),
    old = colors(limit([session(), week], 40, true)),
    over = colors(limit([gone], 40, true)),
    none = colors(limit([], null, true))
  const [BRIGHT, DIM] = ['#4cc2b5', '#35625d']
  assert.deepEqual([fresh, old, over, none].map(c => [c.has(BRIGHT), c.has(DIM)]), [[true, false], [false, true], [false, false], [false, false]])
  // nella scheda
  const card = l => cardOf('limits:all', { state: { limits: [l] }, people: [], bodies: [], problems: new Map() }, NOW)
  try {
    for (const [language, age, reset, empty, pace] of [
      ['it', 'dato di 40 min fa', 'azzerato, manca il dato nuovo', 'Nessun dato', 'in linea'],
      ['en', 'data from 40 min ago', 'reset, no new data yet', 'No data', 'on track'],
    ]) {
      setLanguage(language)
      const html = card(limit([gone, week], 40, true))
      assert.ok(html.includes(age) && html.includes(reset) && html.includes('41%'), html)
      assert.ok(!html.includes('73%') && !html.includes(T.card.pace.off) && !html.includes('<u'), html)
      assert.ok(card(limit([session()], 1, false)).includes(pace))
      const never = card(limit([], null, true))
      assert.ok(never.includes(empty) && !never.includes('warn'), never)
    }
  } finally {
    setLanguage('it')
  }
})

test('schermo stretto: la stanza sta tutta in larghezza, in due metà, e nessun mobile è a cavallo del taglio', t => {
  t.after(() => usePlan(true))
  for (const width of [320, 360, 390, 430, 639])
    for (const dpr of [1, 2, 2.625, 3]) {
      const { split, height, blocks } = blocksOf({ width, height: 700, dpr, phone: true })
      assert.ok(split && blocks.length === 2)
      for (const b of blocks) {
        assert.ok(b.left >= 0 && b.left + b.w * b.scale <= width, `${width} ${dpr}`)
        // di quarto in quarto di pixel dello schermo: i pixel del disegno restano netti
        assert.ok(Math.abs(b.scale * dpr * 4 - Math.round(b.scale * dpr * 4)) < 1e-9)
      }
      assert.ok(blocks[1].top >= HEIGHT * blocks[0].scale && height >= blocks[1].top + HEIGHT * blocks[1].scale - 1)
      assert.equal(blocks[0].w + blocks[1].w, WIDTH)
    }
  for (const main of [true, false]) {
    usePlan(main, true)
    const things = [...Object.values(SEATS).flat(), ...(main ? ZONES.flatMap(z => [z.cabinet, z.bench, ...z.desks]) : [])]
    for (const o of things) assert.ok(o.x + o.w <= CUT || o.x >= CUT, `${main} ${o.x}`)
  }
  // telefono girato: intera; su schermo largo la misura è quella di sempre
  assert.deepEqual(blocksOf({ width: 844, height: 342, dpr: 2, phone: true }).split, false)
  assert.equal(blocksOf({ width: 1628, height: 820 }).blocks[0].scale, 2.5)
  assert.equal(blocksOf({ width: 500, height: 300 }).blocks[0].scale, 1.5)
})

/** Le misure degli schermi piccoli, e quello che ne resta togliendo la barra di Windows e quelle del browser. */
const SMALL = [
  [630, 420],
  [630, 372],
  [630, 290],
  [480, 320],
  [640, 480],
  [800, 480],
  [1024, 600],
  [1280, 400],
]
test('che pagina ci vuole: piccola se è bassa e larga, telefono e computer come sempre', () => {
  for (const [width, height] of SMALL) assert.equal(viewOf({ width, height }), 'small', `${width}×${height}`)
  // com'era prima: stretto sotto i 700, o basso sotto i 480
  const before = (w, h) => (w <= 700 || (w <= 1000 && h <= 480) ? 'phone' : 'wide')
  for (const [width, height] of [[390, 844], [360, 640], [430, 932], [320, 568], [700, 800], [768, 1024]])
    for (const touch of [true, false]) assert.equal(viewOf({ width, height, touch }), before(width, height), `${width}×${height}`)
  for (const [width, height] of [[1440, 900], [1920, 1080], [1366, 650], [1280, 720], [1252, 485], [1100, 800]])
    assert.equal(viewOf({ width, height }), 'wide', `${width}×${height}`)
  // il telefono girato resta com'è se la stanza ci sta già in larghezza; se no la vede intera
  for (const [width, height] of [[844, 390], [740, 360], [932, 430]]) assert.equal(viewOf({ width, height, touch: true }), 'phone')
  assert.equal(viewOf({ width: 667, height: 375, touch: true }), 'small')
})

test('schermo piccolo: la stanza ci sta tutta, la più grande possibile, e a pixel interi quando si può', () => {
  for (const [width, whole] of SMALL)
    for (const dpr of [1, 1.25, 1.5, 2]) {
      const height = whole - 28,
        layout = blocksOf({ width, height, dpr, small: true }),
        [b] = layout.blocks,
        dots = b.scale * dpr,
        say = `${width}×${whole} ${dpr}`
      assert.equal(layout.split, false)
      assert.ok(layout.width <= width && layout.height <= height, say)
      // si perde al massimo un pugno di pixel ai lati, mai sopra o sotto; a destra pochissimi, lì finiscono le cifre dei crediti
      const right = b.left + WIDTH * b.scale - layout.width
      assert.ok(-b.left <= 7 * b.scale + 1 && right >= -0.01 && right <= 3 * b.scale + 1, say)
      assert.ok((WIDTH * b.scale - layout.width) / b.scale <= 10.01, say)
      assert.ok(Math.abs(layout.height - HEIGHT * b.scale) <= 1, say)
      // netta a misura intera, se no mescolata e coi bordi sui pixel dello schermo
      assert.equal(!layout.smooth, Number.isInteger(Math.round(dots * 1e6) / 1e6), say)
      for (const n of [layout.width, layout.height, b.left]) assert.ok(Math.abs(n * dpr - Math.round(n * dpr)) < 1e-6, say)
      // più grande non ci starebbe, salvo quel poco che si lascia per restare netti
      const fit = Math.min(width / WIDTH, height / HEIGHT)
      assert.ok(b.scale >= fit / 1.04 - 0.005, `${say} ${b.scale} ${fit}`)
    }
  const at = (width, height) => blocksOf({ width, height: height - 28, small: true })
  assert.deepEqual([at(630, 420).blocks[0].scale, at(630, 420).width, at(630, 420).smooth], [1, 630, false])
  assert.equal(at(630, 372).blocks[0].scale, 1)
  assert.ok(at(630, 290).blocks[0].scale > 0.88)
  // chi clicca prende la cosa giusta anche se il bordo è tagliato
  const layout = at(630, 420),
    on = toPage(layout, { x: 300, y: 100 })
  assert.equal(on.x, 293)
  assert.deepEqual(toRoom(layout, 0, on.x - layout.blocks[0].left, on.y), { x: 300, y: 100, scale: 1 })
})

test('schermo piccolo: la fila dei piani usa solo quello che avanza', () => {
  assert.equal(stripOf({ width: 630, height: 0, count: 6 }).rows, 0)
  for (const [width, whole] of SMALL)
    for (const count of [2, 6, 10, 30]) {
      const height = whole - 28 - blocksOf({ width, height: whole - 28, small: true }).height - 4,
        { rows, row, columns, tall } = stripOf({ width, height, count })
      assert.ok(rows * row <= Math.max(0, height), `${width}×${whole} ${count}`)
      assert.ok(columns >= 2 && columns <= Math.max(2, count))
      if (tall) assert.ok(rows * columns >= count, 'i piani alti ci stanno tutti')
    }
  // a 630×420 dieci piani si vedono tutti
  const { rows, columns } = stripOf({ width: 630, height: 92, count: 11 })
  assert.ok(rows * columns >= 11)
})

test('schermo stretto: ogni punto toccato torna al suo posto nella stanza, e il dito prende anche lì accanto', () => {
  const layout = blocksOf({ width: 390, height: 700, dpr: 3, phone: true })
  for (const p of [{ x: 0, y: 0 }, { x: 351, y: 200 }, { x: 352, y: 10 }, { x: 600, y: 290 }]) {
    const i = p.x < CUT ? 0 : 1,
      on = toPage(layout, p),
      { x, y } = toRoom(layout, i, on.x - layout.blocks[i].left, on.y - layout.blocks[i].top)
    assert.ok(Math.abs(x - p.x) < 1e-9 && Math.abs(y - p.y) < 1e-9)
  }
  assert.equal(boxToPage(layout, { x: 560, y: 0, w: 10, h: 10 }).w, 10 * layout.blocks[1].scale)
  const targets = [
    { id: 'a', box: { x: 100, y: 100, w: 18, h: 30 } },
    { id: 'b', box: { x: 130, y: 100, w: 18, h: 30 } },
  ]
  const at = x => nearest(targets, { x, y: 115, scale: 1 })
  assert.deepEqual([at(109), at(90), at(122), at(127), at(80), at(200)], ['a', 'a', 'a', 'b', null, null])
})

test('sotto ogni piano, sul telefono: chi lavora, chi aspetta e chi vuole una risposta', () => {
  const who = (short, status) => ({ short, status }),
    html = crewHtml({ people: [who('Uno', 'works'), who('<b>Due', 'agents'), who('Tre', 'asks'), who('Quattro', 'done')] })
  assert.deepEqual(html.match(/class="(\w+)"/g), ['class="asks"', 'class="ok"', 'class="warn"'])
  assert.ok(html.includes('&lt;b&gt;Due') && !html.includes('Quattro'))
  assert.ok(crewHtml({ people: [who('Quattro', 'done')] }).includes('Nessuno'))
})

// ---- piani nati da un altro

const branch = (id, created, from, more) => ({
  id,
  project: 'p',
  projectAt: 1,
  created,
  people: [],
  fork: from && { from, name: from, seed: 'a', depth: 1, merged: null, merging: null, ...more },
})

test('i piani nati da un altro stanno sopra al loro, e le scalette non si toccano', () => {
  const order = floors => floorsOf({ floors }).map(f => f.id)
  // a → b → d, a → c → e, a → f; x è di un'altra famiglia, nata in mezzo
  const all = [branch('a', 1), branch('b', 2, 'a'), branch('x', 3), branch('c', 4, 'a'), branch('d', 5, 'b', { depth: 2 }), branch('e', 6, 'c', { depth: 2 }), branch('f', 7, 'a')]
  assert.deepEqual(order(all), ['f', 'e', 'c', 'd', 'b', 'a', 'x'])
  const floors = floorsOf({ floors: all }),
    ladders = laddersOf(floors),
    names = l => [floors[l.bottom].id, l.stops.map(i => floors[i].id).join(''), l.lane]
  assert.deepEqual(ladders.map(names), [['c', 'e', 1], ['b', 'd', 1], ['a', 'fcb', 0]])
  // due sulla stessa corsia non hanno mai un piano in comune
  for (const p of ladders) for (const q of ladders) if (p !== q && p.lane === q.lane) assert.ok(p.bottom <= q.top || q.bottom <= p.top)
  // chi si è riunito non ha più la sporgenza, ma resta al suo posto
  const merged = all.map(f => (f.id === 'c' ? { ...f, fork: { ...f.fork, merged: { id: 'm', at: 8 } } } : f))
  assert.deepEqual(order(merged), order(all))
  assert.deepEqual(laddersOf(floorsOf({ floors: merged })).map(l => l.stops.length), [1, 1, 2])
  // origine chiusa: niente scaletta, e i suoi restano vicini
  const closed = all.filter(f => f.id !== 'a')
  assert.deepEqual(order(closed), ['f', 'e', 'c', 'd', 'b', 'x'])
  assert.deepEqual(laddersOf(floorsOf({ floors: closed })).map(l => l.lane), [0, 0])
  // in un altro progetto resta con quel progetto, senza scaletta che attraversi il palazzo
  const far = [branch('a', 1), { ...branch('b', 2, 'a'), project: 'q', projectAt: 2 }]
  assert.deepEqual([order(far), laddersOf(floorsOf({ floors: far }))], [['b', 'a'], []])
  // un giro impossibile nei dati non blocca niente
  assert.deepEqual(order([branch('g', 1, 'g')]), ['g'])
})

test('il piano nato ha il colore della famiglia, più chiaro a ogni passo', () => {
  const light = f => tintOfFloor(f).wall.reduce((n, c) => n + parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5), 16), 0)
  const [a, b, d] = [branch('a', 1), branch('b', 2, 'a'), branch('d', 3, 'b', { depth: 2 })]
  assert.deepEqual(tintOfFloor(a), tintOf('a'))
  assert.ok(light(a) < light(b) && light(b) < light(d))
  assert.deepEqual(tintOfFloor(b).floor, tintOf('a').floor)
})

test('nascita e riunione si recitano una volta sola, e solo se succedono con la pagina aperta', () => {
  const at = t => demoState(t, NOW).tower,
    clock = t => NOW + t * 1000,
    found = []
  for (let t = 185; t < DEMO_LENGTH - 1; t++) {
    for (const f of forksBetween(at(t), at(t + 1), clock(t + 1))) found.push([t + 1, 'nasce', f.to.id, f.from.id])
    for (const m of mergesBetween(at(t), at(t + 1), clock(t + 1))) found.push([t + 1, 'riunito', m.from.id, m.to.id])
  }
  assert.deepEqual(found, [
    [192, 'nasce', 'demo-nonni', 'demo-casa'],
    [214, 'nasce', 'demo-stampa', 'demo-casa'],
    [230, 'nasce', 'demo-cornici', 'demo-nonni'],
    [246, 'riunito', 'demo-nonni', 'demo-casa'],
  ])
  // la riunione in attesa non si recita
  assert.ok(at(240).floors.find(f => f.id === 'demo-nonni').fork.merging)
  assert.deepEqual(mergesBetween(at(236), at(240), clock(240)), [])
  // pagina appena aperta, server riavviato, conversazione riaperta dopo tanto: niente scena
  assert.deepEqual([forksBetween(null, at(250), clock(250)), mergesBetween(null, at(250), clock(250))], [[], []])
  assert.deepEqual(forksBetween(at(190), at(250), clock(192) + 10 * 60000), [])
  const without = { ...at(240), floors: at(240).floors.filter(f => f.id !== 'demo-nonni') }
  assert.deepEqual(mergesBetween(without, at(250), clock(250)), [])
})

/** Il palco di un piano solo con chi lo guida: chi passa, da dove entra e quando esce. */
function makeForkStage() {
  usePlan(true)
  const lead = new Actor('lead', spotOf({ area: 'lead' })),
    guests = [],
    log = []
  const enter = () => {
    const a = new Actor(`ospite${guests.length}`, DOOR)
    guests.push(a)
    return a
  }
  const scenes = new BossScenes({
    lead: () => lead,
    boss: () => null,
    phone() {},
    copier: on => log.push(on ? 'copia' : 'fatto'),
    copy: enter,
    visitor: enter,
    tellFork: (a, kind) => log.push(`${a.id} ${kind}`),
    carried: () => log.push('sceso'),
  })
  let t = 0
  return {
    lead,
    guests,
    log,
    scenes,
    run(s) {
      for (let i = 0; i < s * 20; i++) {
        scenes.update((t += 0.05))
        for (const a of [lead, ...guests]) {
          if (a.gone) continue
          a.update(0.05)
          if (a.gone) log.push(`${a.id} esce`)
        }
      }
    },
  }
}
test('le scene dei piani nati: la copia, la cartellina consegnata, e chi scende e ritorna', () => {
  const s = makeForkStage(),
    from = { name: 'Nuovo' },
    to = { name: 'Origine' }
  s.scenes.add({ type: 'fork', id: 'f', from: to, to: from })
  s.run(35)
  assert.deepEqual(s.log, ['copia', 'fatto', 'ospite0 copied', 'ospite0 esce'])
  assert.ok(s.lead.settled)
  s.log.length = 0
  s.scenes.add({ type: 'merge', id: 'm', from, to })
  s.run(3)
  assert.deepEqual([s.guests[1].look('idle').pose, s.log], ['folder', []])
  s.run(37)
  assert.deepEqual(s.log, ['ospite1 rejoins', 'ospite1 esce'])
  assert.ok(s.lead.settled)
  s.log.length = 0
  s.scenes.add({ type: 'carry', id: 'c', from, to })
  s.run(18)
  assert.deepEqual([s.log, s.lead.hidden], [['lead rejoins', 'sceso'], true])
  s.run(25)
  assert.ok(s.lead.settled && !s.lead.hidden && !s.lead.hold)
})

test('la scheda di un piano nato: da dove, riunito e da quanto, o in attesa; nelle due lingue', () => {
  const see = (t, id = 'demo-nonni') => {
    const state = translate(floorView(demoState(t, NOW), id)),
      people = peopleOf(state)
    return cardOf(`person:${people[0].id}`, { state, people, bodies: placeBodies(state, people), problems: new Map() }, state.now)
  }
  try {
    for (const [language, born, waits, done, gone] of [
      ['it', 'Nato dal piano «Album di casa»', 'in attesa da 4 s', 'Riunito al piano «Album di casa» 10 s fa', 'non c’è più'],
      ['en', 'Born from the floor "Home album"', 'pending for 4 s', 'Merged back into the floor "Home album" 10 s ago', 'no longer exists'],
    ]) {
      setLanguage(language)
      const text = html => html.replaceAll('&quot;', '"')
      assert.ok(text(see(200)).includes(born) && !see(200).includes(waits))
      assert.ok(see(242).includes(waits), see(242))
      assert.ok(text(see(256)).includes(done) && !see(256).includes(waits), see(256))
      assert.ok(!see(200, 'demo-casa').includes(born))
      assert.ok(forkLines({ fork: { name: '', merged: null, merging: null } }, NOW)[0].includes(gone))
    }
  } finally {
    setLanguage('it')
  }
})

test('sul telefono il fumetto sta nella parte di stanza che si vede; chi è fuori parla dov’è', () => {
  const whole = { x: 0, y: 0, w: 360, h: 700 },
    seen = { x: 0, y: 300, w: 360, h: 300 },
    [near, far] = placeBubbles([{ x: 180, y: 340, w: 150, h: 60 }, { x: 180, y: 120, w: 150, h: 60 }], whole, [], seen)
  assert.ok(near.y >= seen.y && near.y + 60 <= seen.y + seen.h)
  assert.ok(far.y + 60 <= 120)
})

test('proiettore: chi usa il browser interno, in ordine e a parole; nelle due lingue', () => {
  const see = (t, id) => {
    const state = translate(floorView(demoState(t, NOW), id)),
      people = peopleOf(state),
      scene = { state, people, bodies: placeBodies(state, people), problems: new Map() }
    return { ...scene, users: browsersOf(people).map(p => p.id), card: x => cardOf(x, scene, state.now) }
  }
  try {
    for (const [language, since, last, nobody] of [
      ['it', 'Lo sta usando da 20 s', 'ultima volta 1 s fa', 'non lo usa nessuno'],
      ['en', 'Using it for 20 s', 'last time 1 s ago', 'Nobody is using it'],
    ]) {
      setLanguage(language)
      const both = see(25, 'demo-casa')
      assert.deepEqual(both.users, ['regia', 'foto'])
      const card = both.card('browser:all')
      for (const p of both.people.filter(p => p.browser)) assert.ok(card.includes(p.name), p.name)
      assert.ok(card.includes(since) && !card.includes(last), card)
      assert.ok(both.card('person:regia').includes(since))
      assert.ok(!both.card('person:archivio').includes(since))
      // fra due chiamate si dice anche da quanto non lo tocca
      assert.ok(see(29, 'demo-casa').card('browser:all').includes(last))
      const none = see(100, 'demo-casa')
      assert.deepEqual(none.users, [])
      assert.ok(none.card('browser:all').includes(nobody))
      assert.deepEqual(see(12, 'demo-cuffie').users, ['disegno'])
      // «da più di»: l'inizio è più in là di quello che si è letto
      const state = { ...both.state, floor: null },
        people = [{ ...both.people[0], browser: { since: state.now - 65000, last: state.now, open: true, more: true } }]
      assert.ok(cardOf('browser:all', { state, people, bodies: [], problems: new Map() }, state.now).includes(language === 'it' ? 'da più di 1 min' : 'for more than 1 min'))
      assert.ok(textWidth(T.room.browsers(12)) <= PLATE - 8)
    }
  } finally {
    setLanguage('it')
  }
})

test('proiettore: sta da solo, da una parte sola del taglio, e chi usa il browser tiene il telecomando', () => {
  const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  for (const main of [true, false])
    for (const split of [false, true]) {
      usePlan(main, split)
      const { box } = screenOf(main)
      assert.ok(box.x + box.w < CUT || box.x >= CUT)
      const things = [
        LIMITS,
        COPIER,
        COUNTER,
        SOFA,
        ...PLANTS.map(p => ({ x: p.x - 4, y: p.y - 18, w: 16, h: 26 })),
        ...Object.values(SEATS).flat(),
        ...zonesOf(main).flatMap(z => [z.cabinet, ...z.desks, ...(z.bench ? [z.bench] : [])]),
        ...(main ? [DONE_BOARD] : SHELVES.map(s => ({ ...s, y: s.y - 26, h: 42 }))),
      ]
      for (const o of things) assert.ok(!meets(box, o), `${main} ${split}: ${JSON.stringify(o)}`)
    }
  usePlan(true)
  const a = new Actor('x', { x: 160, y: 207, dir: 'down' })
  assert.equal(a.look('work', true, 'browser').pose, 'remote')
})

// Un palazzo finto: ogni piano è alto 60, le scalette vanno dal piano d'origine a quelli d'arrivo.
const FLOOR = 60
function site(...ids) {
  const works = new Works(),
    height = (origin, id) => {
      const at = key => works.rows.slice(0, works.rows.findIndex(r => r.id === key)).reduce((n, r) => n + FLOOR * heightOf(r), 0)
      return at(origin) - at(id)
    },
    rows = list =>
      list.flatMap(name => {
        const [group, id] = name.split('/'),
          first = list.find(n => n.startsWith(`${group}/`)) === name
        return [...(first ? [{ key: group, group }] : []), { key: name, group, id }]
      }),
    set = (list, ladders = [], now = false) => works.sync(rows(list), ladders, now),
    /** Fa passare il tempo un fotogramma per volta e dice se si muove ancora qualcosa. */
    run = (ms, each = () => {}) => {
      let busy = true
      for (let t = 0; t < ms && busy; t += 16) {
        busy = works.step(16, height)
        each(t)
      }
      return busy
    },
    keys = () => works.rows.map(r => r.key)
  set(ids, [], true)
  works.finish(height)
  return { works, set, run, keys, height, row: id => works.row(id) }
}
const LADDER = [{ origin: 'a', lane: 0, stops: ['b'] }]

test('lavori: all’apertura il palazzo è già finito e non si muove niente', () => {
  const s = site('p/b', 'p/a')
  assert.equal(s.run(16), false)
  s.set(['p/b', 'p/a', 'q/c'], LADDER, true)
  s.works.finish(s.height)
  assert.ok(s.works.rows.every(r => r.open === 1))
  assert.equal(s.works.ladders.get('a').len, FLOOR)
  assert.equal(s.works.landings.get('b').open, 1)
  assert.equal(s.run(16), false)
})

test('lavori: prima si apre il piano, poi si costruisce la scaletta un pezzo per volta', () => {
  const s = site('p/a')
  s.set(['p/b', 'p/a'], LADDER)
  let last = 0,
    opened = 0,
    built = 0
  const lengths = new Set()
  s.run(9000, t => {
    const { open } = s.row('b'),
      { len } = s.works.ladders.get('a')
    assert.ok(open >= last, 'il piano si apre e basta')
    last = open
    if (open < 1) assert.equal(len, 0, 'la scaletta aspetta il piano')
    else opened ||= t
    lengths.add(len)
    if (len === FLOOR) built ||= t
  })
  assert.ok(Math.abs(opened - TIMES.open) < 50, `piano in ${opened}`)
  assert.ok(Math.abs(built - opened - TIMES.build) < 350, `scaletta in ${built - opened}`)
  assert.ok(lengths.size >= 5, 'cresce a pezzi')
  assert.equal(s.run(16), false, 'poi non gira più niente')
})

test('lavori: un piano tolto ritira la scaletta, spegne le luci e solo dopo si chiude', () => {
  const s = site('p/b', 'p/a')
  s.set(['p/b', 'p/a'], LADDER, true)
  s.works.finish(s.height)
  s.set(['p/a'])
  assert.deepEqual(s.keys(), ['p', 'p/b', 'p/a'], 'resta al suo posto mentre si chiude')
  s.run(9000, () => {
    const b = s.row('b')
    if (!b) return
    if (s.works.landings.size || s.works.ladders.get('a')?.len) assert.equal(b.dark, 0, 'la scaletta va via prima')
    if (b.dark < 1) assert.equal(b.open, 1, 'le luci prima di chiudere')
  })
  assert.deepEqual(s.keys(), ['p', 'p/a'])
  assert.equal(s.works.ladders.size, 0)
  assert.equal(s.run(16), false)
})

test('lavori: la scaletta che sparisce da sola si ritira, e i piani restano fermi', () => {
  const s = site('p/b', 'p/a')
  s.set(['p/b', 'p/a'], LADDER, true)
  s.works.finish(s.height)
  s.set(['p/b', 'p/a'])
  s.run(TIMES.retract / 2)
  const { len } = s.works.ladders.get('a')
  assert.ok(len > 0 && len < FLOOR, `a metà è lunga ${len}`)
  s.run(9000, () => assert.ok(s.works.rows.every(r => r.open === 1 && !r.dark)))
  assert.equal(s.works.ladders.size, 0)
})

test('lavori: un piano che sparisce e torna a metà si riapre da dove era', () => {
  const s = site('p/b', 'p/a')
  s.set(['p/a'])
  s.run(TIMES.dark + TIMES.close / 2)
  const { open } = s.row('b')
  assert.ok(open > 0 && open < 1)
  s.set(['p/b', 'p/a'])
  s.run(16)
  assert.ok(Math.abs(s.row('b').open - open) < 0.05, 'nessun salto')
  s.run(9000)
  assert.deepEqual([s.row('b').open, s.row('b').leaving, s.row('b').dark], [1, false, 0])
})

test('lavori: lo stesso dato ripetuto a metà non fa ripartire niente', () => {
  const s = site('p/a'),
    other = site('p/a')
  for (const x of [s, other]) x.set(['p/b', 'p/a'], LADDER)
  for (let i = 0; i < 20; i++) {
    s.run(160)
    s.set(['p/b', 'p/a'], LADDER)
    other.run(160)
    assert.equal(s.row('b').open, other.row('b').open)
    assert.equal(s.works.ladders.get('a').len, other.works.ladders.get('a').len)
  }
})

test('lavori: più piani insieme, e l’intestazione va e viene col suo progetto', () => {
  const s = site('p/a', 'q/c', 'q/d')
  s.set(['n/e', 'n/f', 'p/a'])
  assert.deepEqual(s.keys(), ['n', 'n/e', 'n/f', 'p', 'p/a', 'q', 'q/c', 'q/d'])
  s.run(9000, () => {
    const q = s.works.rows.find(r => r.key === 'q')
    if (s.row('c')?.dark < 1) assert.equal(q.open, 1, 'il nome del progetto resta finché c’è un piano acceso')
  })
  assert.deepEqual(s.keys(), ['n', 'n/e', 'n/f', 'p', 'p/a'])
  assert.ok(s.works.rows.every(r => r.open === 1))
  // resta un piano: il nome del progetto non si tocca
  s.set(['n/f', 'p/a'])
  s.run(9000, () => assert.equal(s.works.rows.find(r => r.key === 'n').open, 1))
  assert.deepEqual(s.keys(), ['n', 'n/f', 'p', 'p/a'])
  // e il palazzo può svuotarsi
  s.set([])
  assert.equal(s.run(9000), false)
  assert.deepEqual(s.keys(), [])
})

test('lavori: si accorge se i piani rimasti cambiano ordine', () => {
  const s = site('p/a', 'p/b', 'p/c')
  assert.equal(s.set(['p/a', 'p/c']), false, 'uno in meno non è un cambio d’ordine')
  assert.equal(s.set(['p/a', 'p/x', 'p/c']), false, 'uno in più nemmeno')
  assert.equal(s.set(['p/c', 'p/a']), true)
  s.row('a').slide = { by: -60, p: 0 }
  assert.equal(slideOf(s.row('a')), -60)
  s.run(TIMES.slide + 32)
  assert.equal(slideOf(s.row('a')), 0)
})

test('lavori: la scaletta trattenuta aspetta chi apre il piano, il piano no', () => {
  const s = site('p/a')
  s.works.held.add('b')
  s.set(['p/b', 'p/a'], LADDER)
  assert.equal(s.run(9000), false, 'mentre aspetta non gira niente')
  assert.deepEqual([s.row('b').open, s.works.ladders.get('a').len], [1, 0])
  s.works.held.delete('b')
  s.run(9000)
  assert.equal(s.works.ladders.get('a').len, FLOOR)
})

test('lavori: lo spazio si apre prima che il piano si veda', () => {
  assert.deepEqual([heightOf({ open: 0 }), heightOf({ open: 1 })], [0, 1])
  assert.deepEqual([shownOf({ open: 0.3 }), shownOf({ open: 1 })], [0, 1])
  assert.ok(heightOf({ open: 0.5 }) > shownOf({ open: 0.5 }))
})

// La scena dello smantellamento: gli operai, la gru e il colpo. Il resto del palazzo segue le regole di sempre.
const razing = (...ids) => {
  const s = site(...ids)
  s.works.worth = () => true
  for (const r of s.works.rows) r.tall = FLOOR
  return s
}

test('gru: la scena dura fra i sei e gli otto secondi, e ogni cosa viene al suo momento', () => {
  assert.ok(AT.end >= 6000 && AT.end <= 8000)
  const seen = new Map()
  for (let t = 0; t <= AT.end; t += 10) {
    for (const a of crewAt(t)) {
      if (!seen.has(a.who)) seen.set(a.who, t)
      assert.ok(Object.hasOwn(WORKERS, a.who), a.who)
      if (!a.rides) assert.ok(a.x >= -16 && a.x <= WIDE, `${a.who} in ${a.x}`)
      // al colpo sul piano non c'è più nessuno, tranne chi sta sulla palla
      if (t >= AT.hit) assert.ok(a.rides, `${a.who} ancora lì a ${t}`)
    }
    assert.equal(flightOf(t) === null, t < AT.hit)
  }
  assert.deepEqual([...seen.keys()].sort(), ['carrier', 'foreman', 'idler', 'picker'])
  // le finestre una per volta, tutte prima che arrivi la gru
  const gone = [0, 1, 2, 3, 4].map(n => [...Array(AT.end)].findIndex((_, t) => windowsAt(t).filter(Boolean).length > n))
  assert.ok(gone.every((t, i) => t > AT.dark && t < AT.crane && (!i || t > gone[i - 1])), `${gone}`)
  assert.ok(ballAt(AT.crane - 1) === null && ballAt(AT.hit))
  // i piani di sopra cadono dopo il volo, rimbalzano poco e si fermano
  assert.deepEqual([fallOf(AT.gone), fallOf(AT.land), fallOf(AT.calm)], [0, 1, 1])
  const low = Math.min(...[0.25, 0.5, 0.75].map(p => fallOf(AT.land + (AT.calm - AT.land) * p)))
  assert.ok(low < 1 && low > 0.8, `rimbalzo ${low}`)
  assert.deepEqual([crewAt(AT.end), bitsAt(AT.end, 60), dustAt(AT.end, 60), fencesAt(AT.end)], [[], [], [], []])
})

test('gru: si ritira prima la scaletta, poi vengono gli operai, e quello che sta sotto non si muove', () => {
  const s = razing('p/b', 'p/a', 'q/c')
  s.set(['p/b', 'p/a', 'q/c'], LADDER, true)
  s.works.finish(s.height)
  for (const r of s.works.rows) r.tall = FLOOR
  s.set(['p/a', 'q/c'])
  const under = () => s.works.gap() + FLOOR * heightOf(s.row('b'))
  let spent = 0
  s.run(20000, t => {
    const b = s.row('b')
    if (!b) return
    spent = t
    if (s.works.landings.size || s.works.ladders.get('a')?.len) assert.equal(b.wreck, undefined, 'la scaletta va via prima')
    if (b.wreck < AT.calm) assert.ok(Math.abs(under() - FLOOR) < 0.01, `${b.wreck}: ${under()}`)
  })
  assert.ok(spent > AT.end && spent < AT.end + 2500, `${spent}`)
  assert.deepEqual([s.keys(), s.works.gap(), s.run(16)], [['p', 'p/a', 'q', 'q/c'], 0, false])
})

test('gru: più piani insieme, una scena intera e gli altri solo col colpo, tutto entro dieci secondi', () => {
  const ids = Array.from({ length: 14 }, (_, i) => `p${i % 5}/f${i}`).sort(),
    s = razing(...ids, 'z/resta')
  s.set(['z/resta'])
  const hits = new Set()
  let spent = 0
  const busy = s.run(20000, t => {
    spent = t
    const rows = s.works.rows.filter(r => r.id && r.wreck !== undefined)
    assert.ok(rows.filter(r => !r.short).length <= 1, 'una sola scena intera')
    for (const r of rows) if (r.wreck >= AT.hit) hits.add(r.id)
  })
  assert.equal(busy, false)
  assert.equal(hits.size, 14)
  assert.ok(spent < 10000, `${spent}`)
  // col suo ultimo piano se ne va anche il nome del progetto
  assert.deepEqual([s.keys(), s.works.gap()], [['z', 'z/resta'], 0])
})

test('gru: il nome del progetto vola col suo ultimo piano, non prima', () => {
  const s = razing('p/a', 'q/c', 'q/d')
  s.set(['p/a'])
  s.run(20000, () => {
    const q = s.works.rows.find(r => r.key === 'q')
    if (q?.wreck !== undefined) assert.ok(['c', 'd'].every(id => !s.row(id) || s.row(id).wreck >= AT.hit), 'c’è ancora un piano in piedi')
  })
  assert.deepEqual(s.keys(), ['p', 'p/a'])
})

test('gru: se la conversazione riapre si rimette a posto, prima e dopo il colpo', () => {
  for (const when of [200, 2000, AT.hit - 50, AT.hit + 200, AT.land - 100, AT.calm + 200]) {
    const s = razing('p/b', 'p/a')
    s.set(['p/a'])
    s.run(when)
    const before = [heightOf(s.row('b')), s.works.gap()]
    s.set(['p/b', 'p/a'])
    s.works.step(0, s.height)
    const after = [heightOf(s.row('b')), s.works.gap()]
    before.forEach((x, i) => assert.ok(Math.abs(x - after[i]) < 0.05, `salto a ${when}: ${before} ${after}`))
    assert.equal(s.run(9000), false)
    const b = s.row('b')
    assert.deepEqual([b.open, b.leaving, b.dark, b.wreck, s.works.gap()], [1, false, 0, undefined, 0], `${when}`)
    // e se poi si chiude davvero, la scena ricomincia dall'inizio
    s.set(['p/a'])
    s.run(16)
    assert.ok(s.row('b').wreck < 50 && !s.row('b').short)
  }
})

test('gru: scheda nascosta, movimento ridotto o dato da mostrare subito, e della scena non resta niente', () => {
  for (const when of [0, 1000, AT.hit + 300, AT.land]) {
    const s = razing('p/a', 'q/c', 'q/d')
    s.set(['p/a'])
    s.run(when)
    s.works.finish(s.height)
    assert.deepEqual([s.keys(), s.works.gap(), s.run(16)], [['p', 'p/a'], 0, false], `finita a ${when}`)
    const o = razing('p/a', 'q/c')
    o.set(['p/a'])
    o.run(when)
    o.set(['p/a', 'q/c'], [], true)
    assert.ok(o.works.rows.every(r => r.wreck === undefined) && o.works.gap() === 0)
  }
})

test('gru: chi non si vede, o è già mezzo chiuso, si chiude come prima; chi cambia posto non chiama nessuno', () => {
  const s = razing('p/a', 'q/c', 'q/d')
  s.works.worth = r => r.id === 'd'
  s.set(['p/a'])
  s.run(300)
  assert.deepEqual([s.row('c').wreck, s.row('c').dark > 0, s.row('d').wreck > 0], [undefined, true, true])
  s.run(20000)
  assert.deepEqual(s.keys(), ['p', 'p/a'])
  const m = razing('p/a', 'p/b', 'q/c')
  m.set(['q/c', 'p/b', 'p/a'])
  m.run(3000, () => assert.ok(m.works.rows.every(r => r.wreck === undefined)))
})

test('le righe del palazzo: ogni progetto col suo nome una volta sola', () => {
  const { tower, now } = demoState(20, NOW),
    rows = rowsOf(tower, tower.floors[0].id, now)
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length)
  assert.equal(rows.filter(r => r.id).length, tower.floors.length)
  assert.equal(rows.filter(r => !r.id).length, new Set(tower.floors.map(f => f.project)).size)
  assert.equal(rows.filter(r => r.html.includes('aria-current')).length, 1)
  // nella Dimostrazione un piano si chiude presto, e più avanti un fork con la sua scaletta
  const names = t => demoState(t, NOW).tower.floors.map(f => f.id)
  assert.equal(names(23).length - names(25).length, 1)
  assert.equal(names(261).length - names(263).length, 1)
})

const UNO = { instance: 'x-1', provider: 'Claude', account: 'Uno', color: '#f2d35c' },
  DUE = { instance: 'x-2', provider: 'Claude', account: 'Due', color: '#4a1d63' },
  CODEX = { instance: 'x-3', provider: 'Codex', account: '', color: null }
const crewOf = (team, more) => ({
  registry: 'ok',
  now: NOW,
  floor: { id: 'f' },
  team: Object.entries(team).map(([id, account]) => ({ id, status: 'works', ...account })),
  ...more,
})

test('cambio di abbonamento: conta solo il codice, fra due stati buoni dello stesso piano', () => {
  const found = (a, b, more, before) =>
    switchesBetween(crewOf({ p: a }, before), crewOf({ p: b }, { now: NOW + 3000, ...more })).map(c => [c.id, c.from.account, c.to.instance])
  assert.deepEqual(found(UNO, DUE), [['p', 'Uno', 'x-2']], 'anche fra due abbonamenti dello stesso fornitore')
  assert.deepEqual(found(UNO, CODEX), [['p', 'Uno', 'x-3']])
  assert.deepEqual(found(UNO, { ...UNO, account: 'Primo', color: '#ffffff' }), [], 'nome e colore non sono un cambio')
  assert.deepEqual(found({ ...UNO, instance: '' }, UNO), [])
  assert.deepEqual(found(UNO, { ...UNO, instance: '' }), [])
  assert.deepEqual(found(UNO, DUE, { floor: { id: 'g' } }), [])
  assert.deepEqual(found(UNO, DUE, { now: NOW + 60000 }), [], 'dopo un vuoto')
  assert.deepEqual(found(UNO, DUE, {}, { registry: 'wait' }), [])
  assert.deepEqual(switchesBetween(null, crewOf({ p: UNO })), [])
  assert.deepEqual(switchesBetween(crewOf({}), crewOf({ p: UNO })), [], 'chi arriva adesso non ha cambiato')
})

function makeSwitches(...ids) {
  const crew = new Map(ids.map((id, i) => [id, new Actor(id, { x: 60 + i * 60, y: 200, dir: 'down' })])),
    said = [],
    s = { crew, said, busy: new Set(), blocked: false, time: 0 }
  s.switches = new Switches({
    actor: id => crew.get(id) ?? null,
    reduced: id => s.busy.has(id),
    blocked: () => s.blocked,
    tell: (id, from, to) => said.push(`${id}: ${from.account || from.provider}>${to.account || to.provider}`),
    changed: () => {},
  })
  s.change = (id, from, to) => s.switches.add([{ id, from, to }])
  /** Come la pagina: prima i cambi, poi le figure. Rende i cartellini visti, sulla scrivania o in mano. */
  s.run = (seconds, own = {}) => {
    const seen = []
    for (let i = 0; i < seconds * 20; i++) {
      s.time += 0.05
      s.switches.update(s.time)
      for (const a of crew.values()) a.update(0.05)
      for (const id of crew.keys()) {
        const desk = s.switches.tagOf(id, own[id] ?? DUE, true),
          held = s.switches.held?.actor.id === id ? s.switches.held : null
        assert.ok(!(desk && held), 'mai due cartellini insieme')
        const now = `${id} ${desk ? `desk ${desk.instance}` : held ? `${held.move} ${held.tag.instance}` : '-'}`
        if (!seen.includes(now) || now.endsWith('-')) seen.at(-1) !== now && seen.push(now)
      }
    }
    return seen
  }
  return s
}

test('cambio di abbonamento: toglie il vecchio, mostra il nuovo e lo posa, in meno di cinque secondi', () => {
  const s = makeSwitches('p')
  s.change('p', UNO, DUE)
  assert.equal(s.switches.tagOf('p', DUE, true), UNO, 'fino alla scena resta quello vecchio')
  assert.deepEqual(s.run(5), ['p up x-1', 'p show x-1', 'p away x-1', 'p -', 'p out x-2', 'p wear x-2', 'p down x-2', 'p desk x-2'])
  assert.deepEqual(s.said, ['p: Uno>Due'])
  assert.ok(s.crew.get('p').settled)
  assert.equal(s.switches.waiting.size, 0)
})

test('cambio di abbonamento: chi è occupato finisce, e se dura troppo cambia senza scena', () => {
  const s = makeSwitches('p'),
    a = s.crew.get('p')
  let worked = false
  a.act([{ pose: 'type', ms: 4000 }, { pose: 'stand', ms: 100, run: () => (worked = true) }])
  s.change('p', UNO, DUE)
  assert.deepEqual(s.run(3.8), ['p desk x-1'])
  s.run(6)
  assert.deepEqual([worked, s.said.length], [true, 1])
  s.blocked = true
  s.change('p', DUE, CODEX)
  assert.deepEqual(s.run(29, { p: CODEX }), ['p desk x-2'])
  assert.deepEqual(s.run(3, { p: CODEX }), ['p desk x-2', 'p desk x-3'])
  assert.deepEqual(s.said, ['p: Uno>Due', 'p: Due>Codex'])
  // con una build, o con meno movimento, cambia subito
  s.busy.add('p')
  s.change('p', CODEX, UNO)
  assert.deepEqual(s.run(0.1, { p: UNO }), ['p desk x-1'])
  assert.equal(s.said.at(-1), 'p: Codex>Uno')
})

test('cambio di abbonamento: conta l’ultimo, e chi torna indietro non recita', () => {
  const s = makeSwitches('p')
  s.blocked = true
  s.change('p', UNO, DUE)
  s.run(1)
  s.change('p', DUE, CODEX)
  s.blocked = false
  s.run(5, { p: CODEX })
  assert.deepEqual(s.said, ['p: Uno>Codex'])
  // torna a quello di prima mentre lo sta ancora togliendo
  s.change('p', CODEX, UNO)
  s.run(1, { p: UNO })
  s.change('p', UNO, CODEX)
  assert.deepEqual(s.run(6, { p: CODEX }), ['p desk x-3'])
  assert.equal(s.said.length, 1)
  // cambia ancora quando il nuovo è già in mostra: prima finisce, poi un'altra scena
  s.change('p', CODEX, UNO)
  s.run(3.2, { p: UNO })
  s.change('p', UNO, DUE)
  s.run(8)
  assert.deepEqual(s.said.slice(1), ['p: Codex>Uno', 'p: Uno>Due'])
})

test('cambio di abbonamento: più persone una per volta, e chi esce non lascia resti', () => {
  const s = makeSwitches('a', 'b', 'c')
  for (const id of s.crew.keys()) s.change(id, UNO, DUE)
  s.run(1)
  assert.deepEqual([...s.crew.values()].map(a => a.busy), [true, false, false])
  // il primo esce a metà: niente fumetto, e tocca al secondo
  s.switches.keep(new Set(['b', 'c']))
  s.crew.get('a').leave()
  s.crew.delete('a')
  s.run(11)
  assert.deepEqual(s.said, ['b: Uno>Due', 'c: Uno>Due'])
  // una figura che sparisce da sola, e un altro lavoro che le toglie la scaletta
  s.change('b', DUE, UNO)
  s.run(1, { b: UNO })
  s.crew.delete('b')
  s.run(1)
  s.change('c', DUE, UNO)
  s.run(1, { c: UNO })
  s.crew.get('c').skip()
  s.run(1, { c: UNO })
  assert.deepEqual([s.switches.waiting.size, s.switches.current, s.said.length], [0, null, 3], 'chi viene interrotto lo dice e basta')
})

test('cambio di abbonamento: cambiando piano o dopo un errore resta solo il cartellino giusto', () => {
  const s = makeSwitches('a', 'b')
  s.change('a', UNO, DUE)
  s.change('b', UNO, DUE)
  s.run(1)
  s.switches.drop()
  assert.deepEqual(s.run(8), ['a desk x-2', 'b desk x-2'])
  assert.deepEqual([s.said, s.crew.get('a').hold], [[], null])
})

test('cambio di abbonamento: i nomi, la scheda e i momenti della Dimostrazione', () => {
  assert.deepEqual(accountNames(UNO, CODEX), ['Uno', 'Codex'])
  assert.deepEqual(accountNames({ provider: 'Claude', account: 'Casa' }, { provider: 'Codex', account: 'Casa' }), ['Claude Casa', 'Codex Casa'])
  const at = (t, floor) => floorView(translate(demoState(t, NOW)), floor),
    found = (t, floor) => switchesBetween(at(t - 1, floor), at(t, floor)).map(c => c.id)
  assert.deepEqual([found(7, 'demo-casa'), found(49, 'demo-casa'), found(16, 'demo-cuffie')], [['regia'], ['esportazione'], ['disegno']])
  for (let t = 1; t < DEMO_LENGTH; t++) if (![7, 49].includes(t) && !(t >= 56 && t <= 62)) assert.deepEqual(found(t, 'demo-casa'), [], `a ${t}`)
  const state = at(10, 'demo-casa'),
    people = peopleOf(state),
    data = { state, people, bodies: placeBodies(state, people, []), problems: new Map() }
  const used = new Map([['regia', { name: '<Tre>', at: state.now - 120000 }]])
  assert.ok(cardOf('person:regia', { ...data, used }, state.now).includes(T.card.usedBefore('&lt;Tre&gt;', '2 min')))
  assert.ok(!cardOf('person:regia', data, state.now).includes('&lt;Tre&gt;'))
})

test('push: si racconta solo quello visto accadere, sul piano che si guarda', () => {
  const at = (pushed, now, floor = { id: 'f' }) => ({ now, floor: { ...floor, pushed } }),
    seen = (a, b, opened = NOW - 60000) => publishedBetween(a, b, opened)
  assert.equal(seen(at(null, NOW), at(NOW + 1000, NOW + 3000)), true)
  assert.equal(seen(at(NOW - 9000, NOW), at(NOW - 9000, NOW + 3000)), false)
  assert.equal(seen(null, at(NOW, NOW + 3000)), false, 'aprendo la pagina')
  assert.equal(seen(at(null, NOW), at(NOW - 5000, NOW + 3000), NOW - 2000), false, 'partito prima che si aprisse')
  assert.equal(seen(at(null, NOW), at(NOW + 1000, NOW + 90000)), false, 'dopo un vuoto')
  assert.equal(seen(at(null, NOW), at(NOW + 1000, NOW + 3000, { id: 'g' })), false)
  assert.equal(seen(at(NOW, NOW), at(null, NOW + 3000)), false)
  // senza registro conta il progetto delle impostazioni
  assert.equal(seen({ now: NOW, floor: null, pushed: null }, { now: NOW + 3000, floor: null, pushed: NOW + 1000 }), true)
})

function makeParcel() {
  const s = { said: [], full: false, still: false, time: 0 }
  s.parcel = new Parcel({ blocked: () => s.full, calm: () => s.still, tell: () => s.said.push(Math.round(s.time * 10) / 10) })
  s.run = seconds => {
    const looks = []
    for (let i = 0; i < seconds * 20; i++) {
      s.parcel.update((s.time += 0.05))
      if (s.parcel.look) looks.push(s.parcel.look)
    }
    return looks
  }
  return s
}

test('push: il pacco si fa, si gonfia il palloncino e sale fuori dalla stanza', () => {
  const s = makeParcel(),
    length = PACK + INFLATE + RISE
  assert.ok(length >= 3 && length <= 6)
  s.parcel.add(0)
  const looks = s.run(length + 1)
  for (let i = 1; i < looks.length; i++) {
    assert.ok(looks[i].y <= looks[i - 1].y, 'non torna mai giù')
    assert.ok(looks[i].box >= looks[i - 1].box && looks[i].balloon >= looks[i - 1].balloon)
    if (looks[i].up) assert.deepEqual([looks[i].box, looks[i].balloon], [1, 1])
  }
  assert.ok(looks.at(-1).y < 0)
  assert.deepEqual([s.parcel.look, s.said.length], [null, 1])
})

test('push: più push vicini fanno una scena sola, e quelli dopo un’altra', () => {
  const s = makeParcel()
  for (let i = 0; i < 5; i++) {
    s.parcel.add(s.time)
    s.run(3)
  }
  assert.equal(s.said.length, 1)
  s.run(20)
  s.parcel.add(s.time)
  s.run(6)
  assert.equal(s.said.length, 2)
})

test('push: aspetta il posto per il fumetto, con meno movimento lo dice, e cambiando piano smette', () => {
  const s = makeParcel()
  s.full = true
  s.parcel.add(0)
  assert.deepEqual([s.run(5).length, s.said.length], [0, 0])
  s.full = false
  assert.ok(s.run(1).length > 0)
  s.parcel.drop()
  assert.deepEqual([s.run(6).length, s.said.length], [0, 0])
  const busy = makeParcel()
  busy.full = true
  busy.parcel.add(0)
  assert.deepEqual([busy.run(25).length, busy.said.length], [0, 1], 'se non si libera lo dice e basta')
  const still = makeParcel()
  still.still = true
  still.parcel.add(0)
  assert.deepEqual([still.run(6).length, still.said.length], [0, 1])
})

test('push: nella Dimostrazione pubblicano due progetti, e due push vicini fanno un pacco', () => {
  const at = (t, floor) => floorView(translate(demoState(t, NOW)), floor),
    when = floor => {
      const out = []
      for (let t = 1; t < DEMO_LENGTH; t++) {
        if (t >= 56 && t <= 62) continue
        if (publishedBetween(at(t - 1, floor), at(t, floor), NOW)) out.push(t)
      }
      return out
    }
  assert.deepEqual([when('demo-casa'), when('demo-cuffie'), when('demo-sito')], [[34, 37], [26], []])
})

test('gradi: le otto famiglie si riconoscono dalla parola, in ogni versione e da ogni fornitore', () => {
  const of = (...ids) => ids.map(id => gradeOf(id)?.grade ?? null)
  assert.deepEqual(of('claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-4', 'claude-3-5-haiku'), [4, 3, 2, 1])
  assert.deepEqual(of('gpt-6.3-astra', 'gpt-6-sol', 'gpt-5.6-terra', 'gpt-7-luna'), [4, 3, 2, 1])
  assert.deepEqual(of('opencode/gpt-6.3-astra', 'v1:12:jetbrains-ai:claude-fable-5-2', 'claude-opus-5-6[1m]', 'duo-chat-opus-5'), [4, 4, 3, 3])
  assert.deepEqual(of('solar-pro', 'gpt-5.5', 'astral-1', 'qwen/qwen3.8-27b-fable', '', null, undefined, 'constructor'), Array(8).fill(null))
  assert.equal(gradeOf('claude-fable-5-2').guess, false)
})

test('gradi: gli altri contano solo con la loro versione', () => {
  const same = (grade, ...ids) => {
    for (const id of ids) assert.deepEqual(gradeOf(id), grade && { grade, guess: true }, id)
  }
  same(2, 'gemini-helium', 'gemini-4-hydrogen', 'gemini-4-hydrogen-tiered-high', 'opencode-go/gemini-4-argon', 'minimax-m4')
  same(3, 'google/gemini-4-neon', 'gemini-4-neon-fast', 'opencode/gemini-4-carbon')
  same(2, 'opencode-go/kimi-k3.1-pro', 'opencode/kimi-k3.1-pro-fast', 'databricks-kimi-k3-1-pro', 'accounts/fireworks/models/kimi-k3p1-pro', 'kimi-k3.2-flash')
  same(1, 'opencode-go/deepseek-v4-pro', 'deepseek-v4-pro-0813', 'deepseek-ai/deepseek-v4-pro-20260423', 'opencode/minimax-m3-free')
  same(1, 'minimax-m3.1-flash-free', 'mimo-v2.6-pro', 'mimo-v2.6-flash:free', 'hy4.1-flash', 'nemotron-3.5-super-vl-free', 'nemotron-3.5-lightning-free')
  // versioni vicine, nuove o rifatte da altri: non si sa
  same(null, 'opencode-go/kimi-k3', 'kimi-k3-fast', 'kimi-k3.1', 'kimi-k3.1-flash', 'kimi-k3.2-pro', 'kimi-k3.3-pro', 'kimi-k31-pro-x')
  same(null, 'gemini-5-neon', 'gemini-3.8-flash', 'minimax-m3.2', 'minimax-m4.1', 'minimax-m2.7', 'deepseek-v4.1-flash', 'deepseek-v4-flash')
  same(null, 'hy4', 'hy4-flash', 'mimo-v2.5-pro', 'nemotron-3-super', 'kimi-k3.1-pro-abliterated', 'orca/orcacyber-minimax-m3.1-flash', 'bge-m3')
})

test('gradi: la scheda dice modello e grado, e la Dimostrazione li ha tutti', () => {
  const state = floorView(translate(demoState(60 - 6, NOW)), 'demo-casa'),
    people = peopleOf(state),
    data = { state, people, bodies: placeBodies(state, people, []), problems: new Map() },
    card = id => cardOf(`person:${id}`, data, state.now)
  assert.deepEqual([...new Set(people.filter(p => p.status).map(p => gradeOf(p.model)?.grade ?? 0))].sort(), [0, 1, 2, 3, 4])
  assert.ok(card('regia').includes('claude-fable-5-2') && card('regia').includes(T.card.grade(4, 4)))
  assert.ok(!card('regia').includes(T.card.gradeGuess))
  assert.ok(card('copie').includes(T.card.gradeUnknown))
  const p = people.find(p => p.id === 'copie')
  p.model = 'opencode-go/<b>/minimax-m4'
  assert.ok(card('copie').includes(T.card.gradeGuess) && !card('copie').includes('<b>/'))
})

test('stanza vuota: resta chi guida il piano finché qualcuno lavora, aspetta, chiede o è in errore', () => {
  const lead = status => agent('capo', status, { role: 'lead', parent: null }),
    room = (people, more = {}) => {
      const state = { ...makeState(), floor: { alone: false }, team: people, ...more }
      return isEmpty(state, placeBodies(state, people))
    }
  assert.equal(room([lead('done')]), true)
  assert.equal(room([lead('done'), agent('uno', 'done')]), true, 'anche i suoi agenti hanno finito')
  for (const status of ['works', 'agents', 'queued', 'waits', 'asks', 'error']) {
    assert.equal(room([lead(status)]), false, status)
    assert.equal(room([lead('done'), agent('uno', status)]), false, `un agente: ${status}`)
  }
  // il palazzo e la stanza sono d'accordo: dove la luce è accesa, o c'è un segno, qualcuno c'è
  for (const snoozed of [false, true])
    for (const status of ['works', 'agents', 'queued', 'waits', 'asks', 'error', 'done']) {
      const o = outside({ people: [lead(status)], snoozed })
      if (o.light === 'on' || o.asks.length || o.errors) assert.equal(room([lead(status)]), false)
    }
  // una build in corso, senza nessuno che lavori secondo il registro: la sta seguendo qualcuno
  const copy = { ...agent('uno', 'done'), copies: ['photo'] }
  assert.equal(room([lead('done'), copy], { computers: makeState({ first: [build('photo', 1)] }).computers }), false)
  // senza registro non si sa chi ha finito
  assert.equal(room([lead('done')], { floor: null }), false)
  assert.equal(room([]), false)
})

test('stanza vuota: chi se ne va e chi torna', () => {
  const still = { empty: true, called: false, first: false },
    s = new Shift()
  assert.equal(s.update({ ...still, first: true }, 0), false)
  assert.equal(s.away, true, 'aprendo la pagina non c’è già nessuno')
  assert.equal(s.due(999), false)
  assert.equal(s.update({ ...still, called: true }, 5), true, 'un messaggio lo richiama anche se il lavoro non risulta ancora')
  assert.equal(s.update({ ...still, empty: false }, 8), false, 'una sola entrata')
  assert.equal(s.update({ ...still, empty: false, called: true }, 9), false)
  s.update(still, 20)
  s.update(still, 50)
  assert.deepEqual([s.due(20 + LINGER - 1), s.due(20 + LINGER)], [false, true])
  // un altro messaggio prima dell'uscita fa ripartire l'attesa
  s.update({ ...still, called: true }, 70)
  assert.equal(s.due(20 + LINGER), false)
  assert.equal(s.due(70 + LINGER), true)
  s.away = true
  assert.equal(s.update({ ...still, empty: false }, 200), true)
  assert.equal(s.update({ ...still, empty: false, first: true }, 201), false, 'una stanza appena aperta non recita')
})

test('entrate: ognuna arriva al suo posto in pochi secondi, accende la luce e non lascia niente in giro', t => {
  t.after(() => usePlan(true))
  for (const main of [true, false])
    for (const kind of [...ENTRANCES, 'walk']) {
      usePlan(main)
      const spot = spotOf({ area: 'lead' }),
        a = new Actor('capo', DOOR),
        seen = new Set()
      let gag = null,
        lit = 0,
        done = 0,
        time = 0
      a.act(entranceSteps(kind, spot, { gag: k => ((gag = k), k && seen.add(k)), lamp: () => lit++, done: () => done++ }))
      a.place(spot)
      for (; !done && time < 20; time += 0.03) {
        a.update(0.03)
        assert.ok(a.x >= 0 && a.x <= 640 && a.y > 48 && a.y <= 296, `${kind} fuori a ${a.x},${a.y}`)
      }
      assert.deepEqual([a.x, a.y, a.hold, gag, lit, done], [spot.x, spot.y, null, null, 1, 1], kind)
      assert.ok(time < 7.2, `${kind}: ${time.toFixed(1)} s`)
      assert.equal(seen.size > 0, kind !== 'walk', kind)
      assert.ok(a.settled || a.busy)
    }
  // interrotta a metà non lascia fogli in aria né mani occupate
  for (const kind of ENTRANCES) {
    const a = new Actor('capo', DOOR)
    let gag = null,
      done = 0
    a.act(entranceSteps(kind, spotOf({ area: 'lead' }), { gag: k => (gag = k), lamp() {}, done: () => done++ }))
    for (let i = 0; i < 90; i++) a.update(0.03)
    a.skip()
    assert.deepEqual([gag, a.hold, done, a.sliding], [null, null, 1, false], kind)
  }
  // la scelta dipende dal codice del messaggio, e capitano tutte
  assert.deepEqual([...new Set(Array.from({ length: 60 }, (_, i) => variantOf(`m${i}`).entrance))].sort(), [...ENTRANCES].sort())
  for (const i of [0, 3, 5]) assert.ok(sheetAt(i, 0).y > sheetAt(i, 0.4).y && sheetAt(i, 2).flat)
})

test('entrate: il messaggio aspetta chi arriva, e il telefono squilla a vuoto', () => {
  for (const phone of [true, false]) {
    const s = makeStage()
    let arriving = true
    s.scenes.stage.arriving = () => arriving
    s.scenes.add({ id: idOf({ phone, after: 'leave' }), type: 'message', to: 'lead' })
    s.run(4)
    assert.deepEqual(s.log, phone ? ['ring'] : [], 'finché non arriva non comincia niente')
    assert.equal(s.scenes.queue.length, 1)
    arriving = false
    s.run(3)
    assert.equal(s.scenes.queue.length, 0)
    assert.ok(phone ? s.log.includes('up') : s.log.includes('entra'), `${s.log}`)
  }
})

test('lavori: le finestre si accendono e si spengono una dopo l’altra, e a riposo non si muove niente', () => {
  const s = site('p/a', 'p/b'),
    light = on => {
      const rows = s.works.rows.map(({ key, group, id }) => ({ key, group, id, on: id === 'a' && on }))
      return now => s.works.sync(rows, [], now)
    },
    glow = () => [0, 1, 2, 3, 4].map(i => glowOf(s.row('a').lit, i, 5))
  assert.deepEqual(glow(), [0, 0, 0, 0, 0])
  light(true)()
  let last = glow(),
    spent = 0
  s.run(9000, t => {
    const g = glow()
    g.forEach((x, i) => {
      assert.ok(x >= last[i] && x - last[i] < 0.06, 'sale piano, senza tornare indietro')
      if (i) assert.ok(x <= g[i - 1], 'da sinistra')
    })
    assert.equal(s.row('b').lit, 0, 'gli altri piani restano fermi')
    last = g
    spent = t
  })
  assert.ok(spent > 2000 && spent < 3000, `${spent}`)
  assert.deepEqual([glow(), s.run(16)], [[1, 1, 1, 1, 1], false])
  light(false)()
  s.run(1250)
  assert.ok(glow()[4] === 0 && glow()[0] === 1, 'si spengono al contrario')
  // aprendo la pagina, a scheda nascosta o con meno movimento la luce è già quella giusta
  light(true)(true)
  assert.deepEqual([glow(), s.run(16)], [[1, 1, 1, 1, 1], false])
  light(false)()
  s.works.finish(s.height)
  assert.deepEqual([glow(), s.run(16)], [[0, 0, 0, 0, 0], false])
})

test('stanza vuota: nella Dimostrazione si svuota e si riempie, e chi non c’è si raggiunge dall’elenco', () => {
  const at = t => floorView(translate(demoState(t, NOW)), 'demo-ricette'),
    empty = t => isEmpty(at(t), placeBodies(at(t), peopleOf(at(t))))
  assert.deepEqual([0, 17, 18, 30, 41, 151, 161, 251, 253].map(empty), [true, true, false, false, false, false, true, true, false])
  const state = at(5),
    people = peopleOf(state),
    bodies = placeBodies(state, people),
    scene = { state, people, bodies, problems: new Map() },
    id = `person:${people[0].id}`
  assert.match(cardOf(id, { ...scene, absent: bodies }, NOW), /In stanza non c’è/)
  assert.doesNotMatch(cardOf(id, scene, NOW), /In stanza non c’è/)
})

// ---- piani fermi

const HOUR = 3600000
/** Un palazzo di piani [codice, stato, ore dall'ultima attività]. */
const quiet = (...list) => ({
  ...makeState(),
  builds: false,
  tower: {
    floors: list.map(([id, status, hours, more], i) => ({
      id,
      name: id,
      project: 'p',
      projectAt: 1,
      created: i,
      at: NOW - hours * HOUR,
      main: false,
      people: [agent(`capo-${id}`, status, { role: 'lead', parent: null })],
      events: [],
      due: [],
      tasks: [],
      ...more,
    })),
  },
})
const restingIds = (raw, current, now = NOW) => [...restingOf(raw, now, current)]

test('piani fermi: solo quelli vuoti da più di tre ore, mai quello che si guarda', () => {
  assert.equal(REST_HOURS, 3)
  const raw = quiet(['a', 'done', 2.9], ['b', 'done', 3.1], ['c', 'done', 50], ['d', 'works', 0])
  assert.deepEqual(restingIds(raw, 'd'), ['b', 'c'])
  assert.deepEqual(restingIds(raw, 'c'), ['b'], 'quello che si guarda resta')
  assert.deepEqual(restingIds(raw, 'd', NOW + 0.2 * HOUR), ['a', 'b', 'c'])
  for (const status of ['works', 'agents', 'queued', 'waits', 'asks', 'error'])
    assert.deepEqual(restingIds(quiet(['a', status, 900], ['b', 'works', 0]), 'b'), [], status)
  // basta un agente che ha ancora da fare
  const helped = quiet(['a', 'done', 9], ['b', 'works', 0])
  helped.tower.floors[0].people.push(agent('uno', 'asks'))
  assert.deepEqual(restingIds(helped, 'b'), [])
  // tutti fermi: resta il più recente, e quello che si guarda
  const all = quiet(['a', 'done', 9], ['b', 'done', 5], ['c', 'done', 7])
  assert.deepEqual(restingIds(all, 'c'), ['a'])
  assert.deepEqual(restingIds(all, 'b'), ['a', 'c'])
  assert.deepEqual(restingIds({ ...raw, tower: null }, 'a'), [])
})

test('piani fermi: il progetto senza piani visibili sparisce, e le scalette restano sensate', () => {
  const tower = { floors: [...quiet(['a', 'done', 1], ['b', 'done', 9]).tower.floors, { ...quiet(['c', 'done', 9]).tower.floors[0], project: 'q', projectAt: 2 }] },
    keys = resting => rowsOf(tower, 'a', NOW, new Set(resting)).map(r => r.key)
  assert.equal(keys([]).length, 5)
  assert.equal(keys(['c']).length, 3)
  assert.deepEqual(keys(['b', 'c']).length, 2)
  assert.ok(keys([]).includes(keys(['b', 'c'])[0]), 'il nome del progetto resta la stessa riga')
  // a → b → d → g, a → f: con b fermo, la scaletta di d non finisce sulla corsia di quella di a
  const all = floorsOf({ floors: [branch('a', 1), branch('b', 2, 'a'), branch('d', 3, 'b'), branch('g', 4, 'd'), branch('f', 5, 'a')] }),
    shown = all.filter(f => f.id !== 'b'),
    ladders = laddersOf(shown, all)
  assert.deepEqual(ladders.map(l => shown[l.bottom].id).sort(), ['a', 'd'])
  assert.notEqual(ladders[0].lane, ladders[1].lane)
  // con l'origine ferma la sua scaletta non c'è
  assert.deepEqual(laddersOf(all.filter(f => f.id !== 'a'), all).map(l => l.stops.length), [1, 1])
})

/** Un palazzo dove si mette via e si riapre: `put` dice chi c'è e chi è fermo. */
function storing(...ids) {
  const s = site(...ids)
  s.works.worth = () => true
  s.put = (here, stowed, on = []) => {
    const rows = here.flatMap((name, i) => {
      const [group, id] = name.split('/')
      return [...(here.findIndex(n => n.startsWith(`${group}/`)) === i ? [{ key: group, group }] : []), { key: name, group, id, on: on.includes(id) }]
    })
    s.works.sync(rows, [], false, new Set(stowed))
  }
  return s
}

test('piani fermi: il portinaio mette via un piano, senza operai né gru', () => {
  const s = storing('p/a', 'q/b')
  s.put(['p/a'], ['b'])
  let last = 0
  s.run(1000, () => assert.ok(s.row('b').wreck === undefined && s.row('b').fold > last - 1 && ((last = s.row('b').fold), true)))
  assert.equal(heightOf(s.row('b')), 1, 'finché scende la serranda il posto resta')
  s.run(FOLD.end - 1100)
  assert.ok(s.row('b') && !s.works.rows.some(r => r.key === 'q'), 'il nome del progetto se ne va con lui')
  s.run(300)
  assert.deepEqual(s.keys(), ['p', 'p/a'])
  assert.equal(s.run(16), false)
  // chi chiude davvero chiama gli operai, anche se ce n'è uno che si mette via
  const c = storing('p/a', 'p/b', 'p/c')
  c.put(['p/a'], ['b'])
  c.run(100)
  assert.ok(c.row('b').fold > 0 && c.row('c').wreck > 0)
})

test('piani fermi: un messaggio a metà fa tornare indietro, e le finestre si accendono solo alla fine', () => {
  const s = storing('p/a', 'p/b')
  s.put(['p/a'], ['b'])
  s.run(2000)
  s.put(['p/a', 'p/b'], [], ['b'])
  const at = s.row('b').fold
  s.run(200)
  assert.ok(s.row('b').fold < at && s.row('b').lit === 0)
  s.run(6000, () => s.row('b').fold !== undefined && assert.equal(s.row('b').lit, 0))
  assert.deepEqual([s.row('b').fold, s.row('b').lit, heightOf(s.row('b'))], [undefined, 1, 1])
})

test('piani fermi: la riapertura è la scena al contrario, poi le luci; più insieme, una sola intera', () => {
  const s = storing('p/a')
  s.put(['p/a'], ['b', 'c'])
  s.put(['p/a', 'p/b', 'p/c'], [], ['b', 'c'])
  s.run(16)
  assert.ok(heightOf(s.row('b')) < 0.01)
  assert.deepEqual([s.row('b').short, s.row('c').short], [false, true])
  let lit = false
  s.run(9000, () => {
    lit ||= s.row('b').lit > 0
    if (lit) assert.equal(s.row('b').fold, undefined)
  })
  assert.ok(lit && s.row('b').woke, 'chi lo guida arriva dopo')
  // senza vederlo si apre e basta; aprendo la pagina è già tutto a posto
  const low = storing('p/a')
  low.works.worth = () => false
  low.put(['p/a'], ['b'])
  low.put(['p/a', 'p/b'], [], ['b'])
  low.run(500)
  assert.ok(low.row('b').fold === undefined && low.row('b').open < 1 && low.row('b').lit === 0)
  low.works.finish(low.height)
  assert.deepEqual([low.row('b').lit, low.run(16)], [1, false])
})

test('piani fermi: serranda, scatolone e portinaio si muovono senza salti', () => {
  assert.deepEqual([shutAt(0), shutAt(FOLD.shut), goneAt(FOLD.shut), goneAt(FOLD.slide), wayAt(FOLD.fold), wayAt(FOLD.slide)], [0, 1, 0, 1, 0, 1])
  let box, man
  for (let t = 0; t <= FOLD.end; t += 16) {
    const b = boxAt(t, 61, 79),
      m = porterAt(t, 61, 79)
    if (b && box) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(b[k] - box[k]) < 10, `${k} a ${t}`)
    if (man) assert.ok(Math.hypot(m.x - man.x, m.y - man.y) < 6, `portinaio a ${t}`)
    box = b
    man = m
  }
  assert.ok(box.y >= 79, 'alla fine è tutto dietro la riga')
  assert.ok(FOLD.end / HASTE.pace < 1500)
})

test('entrata in ritardo: solo se il piano si è riacceso da poco, e chi lo guida è ancora a quel turno', () => {
  const woke = NOW - 30000,
    floor = (status, more = {}, lead = {}) => ({
      woke,
      events: [{ id: 'm1', type: 'message', to: 'capo', at: woke - 1500 }],
      people: [agent('capo', status, { role: 'lead', since: woke - 1000, ...lead })],
      ...more,
    })
  assert.equal(lateCall(floor('works'), [], NOW).call.id, 'm1')
  assert.ok(lateCall(floor('queued'), [], NOW))
  assert.equal(lateCall(floor('works', { events: [] }), [], NOW).call, undefined)
  assert.equal(lateCall(floor('works'), [], woke + LATE * 1000), null)
  assert.equal(lateCall(floor('works', { woke: null }), [], NOW), null, 'non si sa')
  for (const status of ['done', 'asks', 'error', 'waits', 'agents']) assert.equal(lateCall(floor(status), [], NOW), null, status)
  assert.equal(lateCall(floor('works', {}, { since: NOW - 5000 }), [], NOW), null, 'è già un altro turno')
  const answered = { events: [{ id: 'r1', type: 'reply', from: 'capo', at: NOW - 9000 }] }
  assert.equal(lateCall(floor('works', answered), [], NOW), null)
  assert.equal(lateCall(floor('works'), [{ task: { item: { start: woke - 60000 } } }], NOW), null, 'c’era una build')
})

test('piani fermi: la Dimostrazione ne mette via uno e ne riapre un altro', () => {
  const at = t => restingIds(translate(demoState(t, NOW)), 'demo-casa', NOW + t * 1000).sort()
  assert.deepEqual(at(5), ['demo-cartoline', 'demo-etichette', 'demo-semine', 'demo-spesa'])
  assert.ok(!at(65).includes('demo-orari') && at(67).includes('demo-orari'))
  assert.ok(at(169).includes('demo-semine') && !at(171).includes('demo-semine'))
  const { floor } = floorView(translate(demoState(180, NOW)), 'demo-semine')
  assert.equal(variantOf(lateCall(floor, [], NOW + 180000).call.id).entrance, 'coffee')
})

// ---- l'ordine dei piani

const MINUTE = 60000
/** Un piano per le prove dell'ordine: minuti dall'ultima attività, e dall'ultima chiamata se c'è qualcuno che ha da fare. */
const storey = (id, project, at, called, more) => ({
  id,
  project,
  projectAt: project.charCodeAt(0),
  created: 1,
  at: NOW - at * MINUTE,
  called: NOW - (called ?? 9999) * MINUTE,
  idle: called === undefined,
  people: [],
  fork: null,
  ...more,
})
const orderOf = (floors, ranks, now = NOW) =>
  floorsOf({ floors }, ranks, now)
    .map(f => f.id)
    .join('')

test('ordine: ricaricando la pagina i più recenti stanno in alto, dentro i progetti e fra i progetti', () => {
  // fermi: conta l'ultima attività
  assert.equal(orderOf([storey('a', 'p', 600), storey('b', 'p', 43)]), 'ba')
  // accesi sopra i fermi, fra loro conta l'ultima chiamata e non l'attività
  const all = [storey('a', 'p', 5), storey('b', 'p', 0, 90), storey('c', 'q', 1, 30), storey('d', 'q', 400), storey('e', 'r', 2), storey('f', 'r', 300)]
  assert.equal(orderOf(all), 'cdbaef')
  assert.equal(orderOf(all.toReversed()), 'cdbaef')
  // chi ha appena finito resta ancora fra gli accesi, come la stanza che non si è ancora svuotata
  assert.equal(orderOf([storey('a', 'p', 0.5), storey('b', 'p', 0, 9999)]), orderOf([storey('a', 'p', 0, 9999), storey('b', 'p', 0, 9999)]))
  // nessun ricordo delle posizioni di prima
  const s = new Standing()
  s.reset([storey('a', 'p', 1, 5), storey('b', 'p', 1, 9)], NOW)
  const later = [storey('a', 'p', 60), storey('b', 'p', 5)]
  s.follow(later, NOW)
  assert.equal(orderOf(later, s.ranks), 'ab')
  s.reset(later, NOW)
  assert.equal(orderOf(later, s.ranks), 'ba')
})

test('ordine: a pagina aperta sale solo chi si riaccende o riceve un messaggio, gli altri restano com’erano', () => {
  const s = new Standing()
  let floors = [storey('a', 'p', 0, 10), storey('b', 'p', 0, 20), storey('c', 'q', 0, 30), storey('d', 'q', 50), storey('e', 'r', 90)]
  s.reset(floors, NOW)
  const now = () => orderOf(floors, s.ranks),
    change = (id, more) => (floors = floors.map(f => (f.id === id ? { ...f, ...more } : f)))
  assert.equal(now(), 'abcde')
  // mezz'ora di lavoro insieme: l'attività balla, i piani no
  for (let i = 0; i < 600; i++) {
    for (const id of ['a', 'b', 'c']) if ((i * 7 + id.charCodeAt(0)) % 3 === 0) change(id, { at: NOW + i * 3000 })
    assert.deepEqual(s.follow(floors, NOW + i * 3000), [])
    assert.equal(now(), 'abcde')
  }
  // uno finisce e si ferma: resta dov'è
  change('a', { idle: true, at: NOW })
  assert.deepEqual(s.follow(floors, NOW + 20 * MINUTE), [])
  assert.equal(now(), 'abcde')
  // un messaggio a c: sale col suo progetto; d gli resta sotto
  change('c', { called: NOW + 21 * MINUTE })
  assert.deepEqual(s.follow(floors, NOW + 21 * MINUTE), ['c'])
  assert.equal(now(), 'cdabe')
  assert.deepEqual(s.follow(floors, NOW + 21 * MINUTE), [], 'una volta sola')
  // si riaccende e, anche se è chiamato da un'automazione
  change('e', { idle: false, at: NOW + 22 * MINUTE })
  assert.deepEqual(s.follow(floors, NOW + 22 * MINUTE), ['e'])
  assert.equal(now(), 'ecdab')
})

test('ordine: col puntatore sul palazzo si aspetta, e chi compare trova posto senza spostare gli altri', () => {
  const s = new Standing(),
    a = storey('a', 'p', 0, 10),
    b = storey('b', 'p', 60),
    c = storey('c', 'q', 0, 30)
  s.reset([a, b, c], NOW)
  const called = [a, b, { ...c, called: NOW }]
  assert.deepEqual(s.follow(called, NOW, true), [])
  assert.equal(orderOf(called, s.ranks), 'abc')
  // si riapre un piano di q: sta in cima a q, e q resta dov'è
  const more = [...called, storey('d', 'q', 0, 0)]
  assert.deepEqual(s.follow(more, NOW, true), [])
  assert.equal(orderOf(more, s.ranks), 'abdc')
  // il puntatore esce: adesso si sale
  assert.deepEqual(s.follow(more, NOW).sort(), ['c', 'd'])
  assert.match(orderOf(more, s.ranks), /^[cd]{2}ab$/)
  // un piano fermo aperto per guardarlo va dove gli spetta; uno riacceso va dritto in cima
  const idle = [...more, storey('e', 'p', 90)]
  assert.deepEqual(s.follow(idle, NOW), [])
  assert.match(orderOf(idle, s.ranks), /^[cd]{2}abe$/)
  const woken = [...idle, storey('f', 'r', 0, 0)]
  assert.deepEqual(s.follow(woken, NOW), [])
  assert.match(orderOf(woken, s.ranks), /^f/)
})

test('ordine: due progetti con lo stesso nome restano due, e una famiglia sale tutta insieme', () => {
  const twins = [storey('a', 'p', 5), { ...storey('b', 'p', 9), projectAt: 7 }, storey('c', 'p', 60)]
  assert.equal(orderOf(twins), 'acb')
  const fork = from => ({ fork: { from, seed: 'a', depth: 1, merged: null, merging: null } }),
    family = [storey('a', 'p', 0, 1), storey('b', 'p', 80, undefined, fork('a')), storey('x', 'p', 0, 30)]
  assert.equal(orderOf(family), 'bax', 'chi è nato da un altro gli sta sopra, anche se è più vecchio')
})

test('salita: il gancio scende, il piano sale davanti agli altri e si incastra; chi si chiude aspetta', () => {
  assert.deepEqual([raisedAt(RISING.lift), raisedAt(RISING.top), asideAt(0), asideAt(RISING.top), hangAt(0), Math.round(hangAt(RISING.end) * 1e6)], [0, 1, 0, 1, 0, 0])
  let last = 0
  for (let t = 0; t <= RISING.end; t += 16) {
    const y = 300 * (1 - raisedAt(t)) - hangAt(t)
    if (t) assert.ok(Math.abs(y - last) < 8, `salto a ${t}`)
    last = y
    assert.ok(hookAt(t) >= 0 && hookAt(t) <= 1)
  }
  assert.ok(RISING.end <= 3000)
  const s = site('p/a', 'q/b')
  s.works.worth = () => true
  s.row('b').slide = { by: 60, t: 0, lifted: true }
  s.set(['q/b'])
  s.run(RISING.end - 50)
  assert.deepEqual([s.row('a').wreck, s.row('a').dark], [undefined, 0])
  s.run(200)
  assert.ok(s.row('b').slide === null && s.row('a').wreck > 0)
})
