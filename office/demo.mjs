// Dati finti per la dimostrazione: un minuto di build, poi le scene del capo e gli altri piani del palazzo. Funzione pura del
// tempo, in secondi.
// Ha la stessa forma di /state.json, coi codici da tradurre; i nomi inventati stanno in lang/.
import { T, titleOf } from '../lang/index.mjs'
import { variantOf } from './boss.mjs'
import { REST_HOURS } from './resting.mjs'

/** Come nel server: la fase di ogni passo. */
const phaseOfStep = step => ({ compile: 'code', dex: 'package', package: 'package' })[step]

export const DEMO_LENGTH = 280
const MIN = 60000
/** Un codice che faccia recitare proprio quella variante. */
const idFor = (type, at, want) => {
  for (let n = 0; ; n++) {
    const id = `${type}-${at}-${n}`,
      v = variantOf(id)
    if (Object.entries(want).every(([k, x]) => v[k] === x)) return id
  }
}
/** Chi scrive a chi sul piano principale: secondo, tipo, da, a, variante. */
const TALK = [
  [62, 'message', null, 'regia', { phone: false, after: 'stay' }],
  [80, 'reply', 'regia', null, { coffee: false }], // di persona, aspetta e riceve il foglio
  [96, 'message', null, 'regia', { phone: true }],
  [110, 'reply', 'regia', null, {}], // al telefono, andata e ritorno
  [118, 'send', 'regia', 'foto', { walk: false }],
  [122, 'delivery', 'sicurezza', 'regia', {}],
  [130, 'message', null, 'archivio', { phone: false, after: 'stay' }],
  [142, 'reply', 'archivio', null, { coffee: false }], // va dritto da un agente
  [152, 'message', null, 'regia', { phone: false, after: 'coffee' }],
  [162, 'message', null, 'regia', { phone: false, after: 'coffee' }],
  [176, 'reply', 'regia', null, {}], // scrive due volte, poi caffè
]
/** Su un altro piano: la stanza è vuota, arriva un messaggio, e più tardi si svuota di nuovo e ne arriva un altro. */
const CALLS = [
  [18, 'message', null, 'capo-ricette', { phone: false, after: 'leave', entrance: 'papers' }],
  [150, 'message', null, 'capo-ricette', { phone: false, after: 'leave' }],
  [160, 'reply', 'capo-ricette', null, { coffee: false }],
  [252, 'message', null, 'capo-ricette', { phone: true, entrance: 'skid' }],
  [170, 'message', null, 'capo-semine', { phone: false, after: 'leave', entrance: 'coffee' }],
]
const DOING = ['write', 'command', 'think', 'read', 'search', 'write', 'agent', 'tool']
/** Chi c'è: codice, ruolo, chi l'ha chiamato e le sue cartelle. */
const PEOPLE = [
  ['regia', 'lead', null, []],
  ['foto', 'main', 'regia', ['photo-export']],
  ['archivio', 'main', 'regia', ['archive-items']],
  ['schermate', 'helper', 'archivio', ['archive-screens']],
  ['copie', 'helper', 'archivio', ['archive-backup']],
  ['video', 'main', 'regia', ['videospeed']],
  ['dispositivi', 'helper', 'video', ['devtests']],
  ['esportazione', 'helper', 'video', ['video-export']],
  ['sicurezza', 'main', 'regia', ['sec-rest']],
]
const named = id => {
  const [name, short] = T.demo.people[id] ?? [titleOf('demo-casa'), titleOf('demo-casa')]
  return { name, short }
}
/** Gli abbonamenti finti; gli ultimi tre non hanno un colore. */
const accounts = () =>
  ['#f2d35c', '#4a1d63', '#5fa6e0', null, null, null].map((color, i) => ({
    instance: `demo-${i}`,
    provider: ['Codex', 'OpenCode', 'Antigravity'][i - 3] ?? 'Claude',
    account: T.demo.accounts[i] ?? '',
    color,
  }))
const teamOf = () => PEOPLE.map(([id, role, parent, copies]) => ({ id, ...named(id), role, parent, copies, what: '' }))

/** Un'automazione finta; quella della scena scatta a `RING` e aspetta fino a `START` che la Regia si liberi. */
const nextAt = (base, h, m) => {
  const d = new Date(base)
  d.setHours(h, m, 0, 0)
  if (+d <= base) d.setDate(d.getDate() + 1)
  return +d
}
const RING = 14,
  START = 30,
  /** Quando la sicurezza riprende a lavorare, e quando cambia piano. */
  BACK = 132,
  MOVE = 146,
  /** Da qui il portatile è spento: questo PC no, la pagina gira qui. */
  LAPTOP_OFF = 86,
  /** Dal piano principale ne nascono due, e dal primo un altro; poi il primo si riunisce, prima in attesa e poi consegnato. */
  FORK = 192,
  TWIN = 214,
  GRANDCHILD = 230,
  MERGING = 238,
  MERGED = 246,
  /** Due conversazioni che si chiudono: una da sola, presto, e un fork con la sua scaletta. */
  CLOSE = 24,
  CLOSE_TWIN = 262,
  /** Chi usa il browser interno, e quando: due insieme, poi uno solo più avanti; [chi, da, a]. */
  BROWSING = [
    ['regia', 5, 34],
    ['foto', 20, 44],
    ['disegno', 8, 70],
    ['schermate', 152, 176],
    ['disegno', 200, 240],
  ]
/** Chi cambia abbonamento: [chi, da quando, quale]. Il direttore, poi un agente, e uno su un altro piano. */
const SWITCHING = [
  ['regia', 7, 1],
  ['disegno', 16, 0],
  ['esportazione', 49, 3],
]
/** I modelli: [chi, da quando, quale]. Chi non c'è ne usa uno senza grado; uno cambia solo modello, un altro anche fornitore. */
const MODELS = [
  ['regia', 0, 'claude-fable-5-2'],
  ['foto', 0, 'claude-opus-5-6'],
  ['video', 0, 'claude-opus-5-6'],
  ['archivio', 0, 'claude-sonnet-5-6'],
  ['archivio', 100, 'claude-opus-5-6'],
  ['schermate', 0, 'claude-haiku-5-5'],
  ['esportazione', 0, 'claude-haiku-5-5'],
  ['esportazione', 49, 'gpt-6.2-sol'],
  ['capo-cuffie', 0, 'claude-opus-5-6'],
  ['disegno', 0, 'claude-sonnet-5-6'],
]
/** Quando un progetto pubblica su GitHub: [progetto, secondi]. Due push vicini fanno un pacco solo. */
const PUSHING = [
  ['print', 26],
  ['example', 34],
  ['example', 37],
]
/** Un piano compie le tre ore da fermo sotto gli occhi di chi guarda, un altro ne esce. */
const REST_AT = 66,
  WAKE = 170
const task = (id, schedule, more) => ({
  id,
  title: T.demo.example(T.demo.tasks[id]),
  short: T.demo.tasks[id][0].toUpperCase() + T.demo.tasks[id].slice(1),
  project: T.demo.projects.example,
  enabled: true,
  next: null,
  last: null,
  result: 'never',
  runs: 0,
  schedule,
  ...more,
})

/** I progetti dal più vecchio, cioè dal più basso nel palazzo. */
const ORDER = ['club', 'garden', 'example', 'recipes', 'print', '']
/** Il palazzo della dimostrazione: un piano per ogni stato che può avere. */
function demoTower(t, base) {
  const now = base + t * 1000,
    on = (a, b = 999) => t >= a && t < b,
    ACCOUNTS = accounts(),
    projects = T.demo.projects
  const talk = [...TALK, ...CALLS].filter(e => e[0] <= t).map(([at, type, from, to, want]) => ({
    id: idFor(type, at, want),
    type,
    at: base + at * 1000,
    ...(from && { from }),
    ...(to && { to }),
  }))
  const of = who => e => (e.to ?? e.from) === who,
    /** Quello che succede sugli altri piani. */
    elsewhere = e => ['capo-ricette', 'capo-semine'].some(who => of(who)(e))
  const floorOf = id => (id === 'regia' ? 'casa' : id.replace('capo-', ''))
  const awaiting = id => {
    const last = talk.findLast(e => (e.type === 'message' && e.to === id) || (e.type === 'reply' && e.from === id))
    return last?.type === 'message' ? last.at : null
  }
  /** Una chiamata di pochi secondi, poi una pausa: il telo resta giù. */
  const browserOf = id => {
    const turn = BROWSING.find(([who, from, to]) => who === id && on(from, to))
    return turn ? { since: base + turn[1] * 1000, last: now - (Math.floor(t) % 8 < 4 ? 0 : (Math.floor(t) % 4) * 1000), open: Math.floor(t) % 8 < 4, more: false } : null
  }
  const person = (p, status, more) => ({
    what: '',
    copies: [],
    parent: null,
    role: 'lead',
    title: T.demo.example((p.role === 'lead' || !p.name ? T.demo.floors[floorOf(p.id)] : p.name).toLowerCase()),
    status,
    operation: null,
    since: base - 6 * MIN,
    last: now - 2000,
    awaiting: null,
    ...ACCOUNTS[SWITCHING.find(([who, at]) => who === p.id && on(at))?.[2] ?? p.id.length % 3],
    model: MODELS.findLast(([who, at]) => who === p.id && on(at))?.[2] ?? T.demo.model,
    effort: 'medium',
    pulls: [],
    browser: browserOf(p.id),
    ...p,
    ...more,
    ...(status === 'done' && more?.since && { last: more.since }),
    ...(status === 'works' && browserOf(p.id) && { operation: 'browser' }),
  })
  // chi guida non ha un nome suo: il titolo glielo dà la pagina, dal codice del piano
  const lead = (short, status, more) => person({ id: `capo-${short}`, name: '', short: '' }, status, more)
  const helper = (id, floor, status, more) => person({ id, ...named(id), role: 'main', parent: `capo-${floor}` }, status, more)
  const floor = (id, project, age, people, more) => ({
    id: `demo-${id}`,
    name: T.demo.floors[id],
    project: projects[project] ?? '',
    projectAt: ORDER.indexOf(project),
    pullCount: people[0]?.pulls.length ?? 0,
    pushed: PUSHING.findLast(([p, at]) => p === project && on(at))?.[1] * 1000 + base || null,
    title: T.demo.example(T.demo.floors[id].toLowerCase()),
    main: false,
    created: base - age * MIN,
    // l'ultimo messaggio scritto a mano, a chi guida il piano o a un suo agente
    called: base - age * MIN,
    at: now - 20 * MIN,
    snoozed: false,
    settled: false,
    people,
    events: [],
    due: [],
    tasks: [],
    ...more,
  })
  const errand = { id: 'm-demo-sveglia', type: 'task', at: base + RING * 1000, to: 'regia', task: 'giro' }
  /** Turno chiuso, ma aspetta: un comando in background, o i suoi agenti. */
  const waits = (agents, at, jobs = agents.length ? [] : [{ kind: 'command', n: 1 }]) => [
    'waits',
    { since: base + at * 1000, waiting: { since: base + at * 1000, jobs, agents } },
  ]
  // la sicurezza riprende a lavorare con un aiutante, poi si trasferiscono insieme al piano appena nato
  const calledBy = id => PEOPLE.filter(([x, , parent]) => parent === id && x !== 'sicurezza').map(([x]) => x)
  const working = i => ({ operation: DOING[(Math.floor(t / 8) + i) % DOING.length] })
  const state = (p, i) => {
    if (awaiting(p.id)) return ['works', { awaiting: awaiting(p.id), operation: 'think' }]
    if (p.id === 'regia')
      return on(0, START)
        ? ['works', { operation: 'read' }]
        : on(START, 48)
          ? ['works', { operation: 'command', since: base + START * 1000 }]
          : on(48, 120)
            ? waits(calledBy('regia'), 48)
            : on(MERGED, MERGED + 22)
              ? ['works', { operation: 'read', since: base + MERGED * 1000 }]
            : on(BACK)
              ? waits(['sicurezza'], BACK)
              : ['agents']
    if (p.id === 'copie' && on(64, 88)) return ['asks', { since: base + 64000 }]
    if (p.id === 'sicurezza')
      return on(88, 108)
        ? ['error', { since: base + 88000 }]
        : on(108, 122)
          ? ['works', working(i)]
          : on(BACK)
            ? ['works', { ...working(i), since: base + BACK * 1000 }]
            : ['done', { since: base - 2 * MIN }]
    if (p.id === 'esportazione' && t >= 150) return ['done', { since: base + 150000 }]
    if (p.id === 'dispositivi' || (p.id === 'schermate' && t < 26)) return waits([], -90)
    return p.id === 'archivio' ? ['agents'] : ['works', working(i)]
  }
  const team = PEOPLE.filter(([id]) => !(id === 'esportazione' && (t < 30 || t >= 172))).map(([id, role, parent, copies], i) => {
    const p = { id, ...named(id), role, parent, copies }
    return person(p, ...state(p, i))
  })
  if (on(BACK))
    team.push(
      person(
        { id: 'chiavi', ...named('chiavi'), role: 'helper', parent: 'sicurezza' },
        'works',
        { ...working(4), since: base + BACK * 1000 },
      ),
    )
  const travels = p => on(MOVE) && ['sicurezza', 'chiavi'].includes(p.id),
    movers = team.filter(travels).map(p => ({
      ...p,
      copies: [],
      ...(p.id === 'sicurezza' && { parent: 'capo-nuovo', from: { id: 'demo-casa', name: T.demo.floors.casa } }),
    }))
  const open = [
    floor(
      'cuffie',
      'print',
      9000,
      [
        lead('cuffie', 'works', { ...working(3), pulls: [{ number: 12, url: 'https://example.com/12' }] }),
        helper('disegno', 'cuffie', 'works', working(1)),
        helper('misure', 'cuffie', ...(on(70) ? waits([], 70) : ['works', working(5)])),
      ],
      { at: now - 3000, called: on(184) ? base + 184000 : base - 2 * MIN },
    ),
    floor('ricette', 'recipes', 7000, [
      on(40, 150)
        ? lead('ricette', 'asks', { since: base + 40000 })
        : awaiting('capo-ricette')
          ? lead('ricette', 'works', { ...working(4), awaiting: awaiting('capo-ricette'), since: awaiting('capo-ricette') })
          : lead('ricette', 'done', { since: on(160) ? base + 160000 : base - 90 * MIN }),
    ], {
      at: on(160, 252) ? base + 160000 : on(18) ? now : base - 90 * MIN,
      events: talk.filter(of('capo-ricette')),
      called: talk.findLast(e => e.type === 'message' && of('capo-ricette')(e))?.at ?? base - 90 * MIN,
      woke: on(252) ? base + 252000 : on(18, 160) ? base + 18000 : null,
    }),
    floor('casa', 'example', 6000, team.filter(p => !travels(p)), {
      main: true,
      called: talk.findLast(e => e.type === 'message' && !elsewhere(e))?.at ?? base - 5 * MIN,
      away: on(MOVE) ? ['sec-rest'] : [],
      at: now - 1000,
      events: [...(on(RING) ? [errand] : []), ...talk.filter(e => !elsewhere(e))].filter(e => now - e.at < 5 * MIN),
      due: on(RING, START) ? [errand] : [],
      tasks: [
        task(
          'giro',
          { type: 'interval', every: 45 * MIN },
          {
            next: base + RING * 1000 + (on(RING) ? 45 * MIN : 0),
            last: on(RING) ? base + RING * 1000 : base - 45 * MIN,
            result: on(RING, 48) ? 'running' : 'succeeded',
            runs: 7,
          },
        ),
        task(
          'turni',
          { type: 'fixed_time', time: '09:00', days: [1, 2, 3, 4, 5] },
          { enabled: false, last: base - 3000 * MIN, result: 'succeeded', runs: 3 },
        ),
      ],
    }),
    floor('sito', 'club', 3000, [lead('sito', 'error', { since: base - 12 * MIN }), helper('grafica', 'sito', 'done')], {
      tasks: [
        task(
          'copia',
          { type: 'fixed_time', time: '07:30', days: null },
          { next: nextAt(base, 7, 30), last: nextAt(base, 7, 30) - 1440 * MIN, result: 'failed', runs: 12 },
        ),
        task('foto', { type: 'fixed_time', time: '18:15', days: null }, { next: nextAt(base, 18, 15) }),
        task('soci', { type: 'interval', every: 60 * MIN }, { enabled: false }),
      ],
    }),
    floor('vacanze', '', 2000, [lead('vacanze', 'done', { since: base - 100 * MIN })], {
      snoozed: true,
      at: base - 100 * MIN,
      tasks: [task('voli', { type: 'interval', every: 720 * MIN }, { enabled: false })],
    }),
    // fermi da molto: stanno nella riga in basso
    ...[
      ['orari', 'club', 2500, base - REST_HOURS * 60 * MIN + REST_AT * 1000],
      ['etichette', 'example', 3500, base - 320 * MIN],
      ['spesa', 'recipes', 5000, base - 1600 * MIN],
      ['cartoline', 'print', 6500, base - 4500 * MIN],
    ].map(([id, project, age, at]) => floor(id, project, age, [lead(id, 'done', { since: at })], { at })),
    floor(
      'semine',
      'garden',
      4500,
      [
        on(WAKE)
          ? lead('semine', 'works', { ...working(1), awaiting: awaiting('capo-semine'), since: base + WAKE * 1000 })
          : lead('semine', 'done', { since: base - 700 * MIN }),
      ],
      { at: on(WAKE) ? now : base - 700 * MIN, called: talk.findLast(of('capo-semine'))?.at ?? base - 700 * MIN, events: talk.filter(of('capo-semine')), woke: on(WAKE) ? base + WAKE * 1000 : null },
    ),
  ]
  const moving = floor('garage', '', 4000, [lead('garage', 'done')], { at: base - 30 * MIN })
  if (on(120)) open.push(floor('nuovo', 'club', -2, [lead('nuovo', 'works', working(2)), ...movers], { created: base + 120000, called: base + 120000, at: now }))
  const forkOf = (from, depth, more) => ({ from: `demo-${from}`, name: T.demo.floors[from], seed: 'demo-casa', depth, merged: null, merging: null, ...more })
  if (on(FORK))
    open.push(
      floor('nonni', 'example', 0, [lead('nonni', 'works', working(3))], {
        created: base + FORK * 1000,
        called: base + FORK * 1000,
        at: now,
        fork: forkOf('casa', 1, {
          merging: on(MERGING, MERGED) ? base + MERGING * 1000 : null,
          merged: on(MERGED) ? { id: 'demo', at: base + MERGED * 1000 } : null,
        }),
      }),
    )
  if (on(TWIN, CLOSE_TWIN))
    open.push(floor('stampa', 'example', 0, [lead('stampa', 'works', working(4))], { created: base + TWIN * 1000, called: base + TWIN * 1000, at: now, fork: forkOf('casa', 1) }))
  if (on(GRANDCHILD))
    open.push(floor('cornici', 'example', 0, [lead('cornici', 'works', working(6))], { created: base + GRANDCHILD * 1000, called: base + GRANDCHILD * 1000, at: now, fork: forkOf('nonni', 2) }))
  // una conversazione si chiude: il suo piano sparisce e il conto in basso sale
  if (!on(CLOSE)) open.push(moving)
  return {
    floors: open.sort((a, b) => a.created - b.created),
    closed: 17 + on(CLOSE) + on(CLOSE_TWIN),
    lodge: [
      task('posta', { type: 'fixed_time', time: '09:00', days: null }, { project: projects.recipes, next: nextAt(base, 9, 0) }),
      task('moduli', { type: 'webhook' }, { project: projects.club, last: base - 90 * MIN, result: 'succeeded', runs: 4 }),
    ],
    boss: on(184) ? 'demo-cuffie' : on(18, 62) ? 'demo-ricette' : 'demo-casa',
    ms: 0,
  }
}

/** Lo stato al secondo `t`, o null quando si finge che il programma non risponda. */
export function demoState(t, base) {
  if (t >= 56 && t < 61) return null
  const now = base + t * 1000,
    on = (a, b = 999) => t >= a && t < b
  const team = teamOf(),
    who = Object.fromEntries(
      team.flatMap(p =>
        p.copies.map(c => [
          c,
          { copy: c, who: p.role === 'helper' ? team.find(m => m.id === p.parent).name : p.name, what: p.what },
        ]),
      ),
    )
  const person = copy => who[copy] ?? { copy, who: '', what: '' }
  const ramp = (from, a, b, to = 99) => Math.min(to, Math.floor(from + ((to - from) * Math.max(0, t - a)) / (b - a)))
  const does = (...kinds) => [['build', kinds]]
  const build = (copy, text, since, percent, more) => {
    const step = percent < 40 ? 'compile' : percent < 75 ? 'dex' : 'package'
    return {
      ...person(copy),
      text,
      start: base - since,
      last: 12 * MIN,
      percent,
      unit: 'steps',
      phase: percent === null ? 'prepare' : phaseOfStep(step),
      detail:
        percent === null
          ? [['preparing']]
          : [
              ['step', step],
              ['steps', percent, 100],
            ],
      failed: 0,
      names: [],
      tests: 0,
      ...more,
    }
  }
  const phone = (port, more) => ({
    port,
    copy: '',
    who: '',
    what: '',
    text: [['free']],
    start: 0,
    percent: null,
    unit: '',
    detail: '',
    failed: 0,
    names: [],
    state: 'idle',
    age: 1000,
    ...more,
  })
  const done = (kind, copy, host, text, result, ago, more) => ({
    kind,
    ...person(copy),
    host,
    where: T.demo.computers[host],
    text,
    start: base - ago - 9 * MIN,
    end: base - ago,
    result,
    tests: 40,
    total: 40,
    failed: result === 'failed' ? 1 : 0,
    names: [],
    ...more,
  })
  const FALLEN = T.demo.fallen

  const first = [],
    second = [],
    here = [],
    queue = [],
    ending = [],
    recent = []
  if (on(0, 16)) first.push(build('photo-export', does('unitTests', 'app'), 9 * MIN, ramp(70, 0, 16)))
  if (on(16, 18))
    ending.push({
      ...person('photo-export'),
      host: 'first',
      text: does('unitTests', 'app'),
      start: base - 9 * MIN,
      end: base + 16000,
    })
  if (on(0, 26))
    first.push(
      build('archive-screens', does('unitTests'), 6 * MIN, ramp(30, 0, 26), {
        unit: 'tests',
        ...(on(8) ? { failed: 1, names: [FALLEN] } : {}),
      }),
    )
  if (on(0, 84)) first.push(build('sec-rest', does('release'), 4 * MIN, ramp(12, 0, 64, 70)))
  if (on(0)) second.push(build('videospeed', does('unitTests'), 3 * MIN, ramp(20, 0, 64, 90)))
  if (on(30)) second.push(build('videospeed', does('app'), -30000, ramp(2, 32, 64, 60)))
  if (on(0, 44)) here.push(build('archive-items', does('check'), MIN, on(5) ? ramp(5, 5, 44) : null))
  if (on(0, 18)) queue.push({ ...person('archive-backup'), text: does('unitTests'), since: base - 2 * MIN, note: '' })
  if (on(18, 62)) first.push(build('archive-backup', does('unitTests'), -18000, ramp(1, 20, 64, 50)))
  if (on(0)) queue.push({ ...person(T.demo.newFolder), text: does('app'), since: base - MIN, note: '' })

  if (on(44)) recent.push(done('build', 'archive-items', 'here', does('check'), 'ok', -44000, { tests: 0 }))
  if (on(37))
    recent.push(done('run', '', 'first', 'PlayerDeviceTest', 'failed', -37000, { port: '5690', names: [T.demo.playerTest] }))
  if (on(27)) recent.push(done('build', 'archive-screens', 'first', does('unitTests'), 'failed', -27000, { names: [FALLEN] }))
  if (on(18)) recent.push(done('build', 'photo-export', 'first', does('unitTests', 'app'), 'ok', -18000, { tests: 812 }))
  recent.push(
    done('build', 'sec-rest', 'second', does('unitTests'), 'ok', 5 * MIN),
    done('run', 'devtests', 'second', 'AlbumDeviceTest', 'aborted', 12 * MIN, { port: '5692' }),
    done('build', 'videospeed', 'second', does('app'), 'ok', 20 * MIN),
    done('build', 'photo-export', 'first', does('lint'), 'ok', 31 * MIN),
  )

  const pulls = [
    {
      number: 902,
      title: T.demo.example(T.demo.pulls[902]),
      url: 'https://example.com/902',
      branch: 'archive-items',
      copy: 'archive-items',
      ok: on(24) ? 4 : 2,
      failed: 0,
      pending: on(24) ? 0 : 2,
    },
  ]
  if (on(0, 41))
    pulls.push({
      number: 901,
      title: T.demo.example(T.demo.pulls[901]),
      url: 'https://example.com/901',
      branch: 'photo-export',
      copy: 'photo-export',
      ok: 4,
      failed: 0,
      pending: 0,
    })
  if (on(12))
    pulls.unshift({
      number: 903,
      title: T.demo.example(T.demo.pulls[903]),
      url: 'https://example.com/903',
      branch: 'videospeed',
      copy: 'videospeed',
      ok: on(32) ? 3 : 0,
      failed: on(32) ? 1 : 0,
      pending: on(32) ? 0 : 4,
    })
  const computer = (id, name, load, memory, gpu, builds, emulators, free, more) => ({
    id,
    name,
    off: false,
    load,
    memory,
    gpu,
    age: 2000,
    free,
    builds,
    emulators,
    ...more,
  })
  const test = on(0, 58)
    ? {
        ...person('devtests'),
        text: 'AlbumDeviceTest',
        start: base - MIN,
        percent: ramp(20, 0, 58),
        unit: 'tests',
        tests: 8,
        detail: [['testsOf', 8, 12]],
        state: 'busy',
      }
    : {}
  const lost = on(34, 37)
    ? {
        text: 'PlayerDeviceTest',
        start: base - 30000,
        percent: 60,
        unit: 'tests',
        tests: 3,
        detail: [['testsOf', 3, 5]],
        state: 'busy',
        failed: 1,
        names: [T.demo.playerTest],
      }
    : on(0, 34)
      ? {
          text: 'PlayerDeviceTest',
          start: base - 30000,
          percent: ramp(5, 0, 34, 60),
          unit: 'tests',
          tests: 2,
          detail: [['testsOf', 2, 5]],
          state: 'busy',
        }
      : {}
  return {
    now,
    dataAt: now,
    buildCount: first.length + second.length + here.length,
    emulatorCount: on(LAPTOP_OFF) ? 2 : 4,
    queue,
    ending,
    recent,
    pulls,
    pullsAge: 1000,
    late: [],
    workersBroken: false,
    registry: 'ok',
    settingsBroken: false,
    builds: true,
    repository: true,
    title: '',
    team,
    limits: [
      [82, 64],
      [21, 47],
      [7, 18],
      [100, 96],
      [100, 56],
      [null, 0],
    ].map(([session, week], i) => ({
      ...accounts()[i],
      // uno ha un dato vecchio, e a metà scena le sue 5 ore si azzerano
      checkedAt: i === 3 ? base - 40 * MIN : now,
      stale: i === 3,
      windows: [
        { label: 'Sessione', minutes: 300, left: session, resetsAt: i === 3 ? base + 100000 : base + (70 + i * 45) * MIN },
        { label: 'Settimana', minutes: 10080, left: week, resetsAt: base + (3000 + i * 900) * MIN },
        ...(i === 4 ? [{ label: 'Monthly', minutes: 43200, length: 44640, left: 58, resetsAt: base + 23.6 * 1440 * MIN }] : []),
      ].filter(w => w.left !== null),
    })),
    tower: demoTower(t, base),
    merged: on(41) ? [{ number: 901, title: T.demo.example(T.demo.pulls[901]), branch: 'photo-export', at: base + 41000 }] : [],
    activity: {
      'video-export': { edited: base + Math.floor(t / 8) * 8000 - 9000, committed: null, changed: 6 + Math.floor(t / 16) },
      'sec-rest': { edited: null, committed: base - 90 * MIN, changed: 0 },
      'photo-export': {
        edited: on(26) ? base + Math.floor(t / 11) * 11000 - 9000 : null,
        committed: base - 40 * MIN,
        changed: 2,
      },
      'archive-screens': { edited: on(26) ? base + Math.floor(t / 7) * 7000 - 9000 : null, committed: null, changed: 3 },
    },
    activityAge: 1000,
    computers: [
      on(LAPTOP_OFF)
        ? computer('first', T.demo.computers.first, null, null, null, [], [], 2, { off: true, age: 300000 })
        : computer(
            'first',
            T.demo.computers.first,
            on(20) ? 100 : 76,
            { used: 25, total: 32 },
            { load: 12, used: 1.9, total: 0 },
            first,
            [phone('5684', { state: 'idle', text: [['starting']], age: null }), phone('5690', lost)],
            0,
          ),
      computer(
        'second',
        T.demo.computers.second,
        58,
        { used: 31, total: 64 },
        { load: 71, used: 2.8, total: 4 },
        second,
        [phone('5692', test)],
        1,
      ),
      computer(
        'here',
        T.demo.computers.here,
        here.length ? 41 : 17,
        { used: 18, total: 32 },
        { load: 4, used: 2, total: 8 },
        here,
        [phone('5686')],
        here.length ? 0 : 1,
      ),
    ],
  }
}
