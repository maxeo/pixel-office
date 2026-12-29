// Dallo stato a chi sta dove: funzioni pure, provate in office.test.mjs.
import { T } from '../lang/index.mjs'
import { LOUNGE_SIZE, SEATS } from './plan.mjs'

/** Una modifica più vecchia di così non vuol dire che sta scrivendo adesso. */
export const WRITING = 10 * 60000
const RECENT = 30 * 60000

/** Nessuna conversazione aperta: resta un piano vuoto. */
const VACANT = () => ({
  id: 'vacant',
  name: T.page.office,
  project: '',
  projectAt: 0,
  pullCount: 0,
  title: '',
  main: false,
  created: 0,
  at: 0,
  snoozed: false,
  settled: true,
  people: [],
  events: [],
  due: [],
  tasks: [],
})

/**
 * Questo PC visto da un piano senza build: nome e carico, che è di tutto il computer. Le build e gli emulatori sono di un altro
 * piano: qui se ne sa solo il numero.
 */
const thisPc = raw =>
  raw.computers
    .filter(c => c.id === 'here')
    .map(c => ({ ...c, shared: true, elsewhere: c.builds.length, builds: [], emulators: [] }))
/**
 * Lo stato visto da un piano. Il piano principale ha tutti i computer, bacheca e PR, se le build sono collegate; gli altri solo
 * questo PC, le loro persone e le PR collegate.
 * Senza registro resta la stanza di sempre, con la squadra di workers.json.
 */
export function floorView(raw, id) {
  const { tower } = raw,
    floor = tower && (tower.floors.find(f => f.id === id) ?? tower.floors.find(f => f.main) ?? tower.floors.at(-1) ?? VACANT())
  const alone = raw.builds === false
  // niente registro e niente build: un piano semplice, con chi c'è in workers.json
  if (!floor)
    return alone
      ? {
          ...raw,
          workers: [],
          computers: thisPc(raw),
          floor: {
            id: 'alone',
            name: T.page.office,
            project: '',
            alone: true,
            main: false,
            settled: false,
            people: [],
            events: [],
            due: [],
            tasks: [],
          },
        }
      : { ...raw, workers: raw.team, floor: null }
  const main = floor.main && !alone,
    own = { ...raw, floor: { ...floor, main }, team: floor.people, talk: { events: floor.events } }
  if (main) return { ...own, workers: raw.team }
  // il piano principale di chi segue un progetto su GitHub senza build tiene le PR vere
  if (floor.main && raw.repository) return { ...own, workers: [], computers: thisPc(raw), recent: [], activity: {} }
  const pulls = (floor.people[0]?.pulls ?? []).map(p => ({
    ...p,
    title: T.card.linkedTitle,
    branch: '',
    copy: '',
    ok: 0,
    failed: 0,
    pending: 0,
    bare: true,
  }))
  const nothing = { workers: [], queue: [], ending: [], recent: [], merged: [], activity: {} }
  return { ...own, ...nothing, computers: thisPc(raw), pulls, pullsAge: 0 }
}
/** Il piano dove è successo qualcosa per ultimo. */
export const latestFloor = tower => tower?.floors.reduce((a, f) => (!a || f.at > a.at ? f : a), null)?.id ?? null

export const taskKey = {
  build: (host, b) => `build-${host}-${b.copy}-${Math.round(b.start)}`,
  test: port => `test-${port}`,
  queue: q => `queue-${q.copy}-${q.text}`,
}

const lastTouch = (state, copy) => {
  const a = state.activity?.[copy]
  return a ? Math.max(a.edited ?? 0, a.committed ?? 0) || null : null
}

/** La squadra più chi compare solo con una cartella: prende il nome da workers.json, o quello della cartella. */
export function peopleOf(state) {
  const people = (state.team ?? []).map(p => ({ ...p }))
  const known = new Set(people.flatMap(p => p.copies)),
    lead = people.find(p => p.role === 'lead')
  const add = copy => {
    if (!copy || known.has(copy)) return
    known.add(copy)
    const w = state.workers?.find(p => p.copies.includes(copy))
    if (w) {
      w.copies.forEach(c => known.add(c))
      return people.push({ ...w, role: 'guest', parent: lead?.id ?? null })
    }
    people.push({
      id: `copy:${copy}`,
      name: copy,
      short: copy,
      what: '',
      role: 'guest',
      parent: lead?.id ?? null,
      copies: [copy],
    })
  }
  // la cartella di chi si è trasferito conta solo se qualcosa ci gira adesso
  const away = new Set(state.floor?.away),
    addPast = copy => away.has(copy) || add(copy)
  for (const c of state.computers) {
    c.builds.forEach(b => add(b.copy))
    c.emulators.forEach(e => add(e.copy))
  }
  for (const q of [...state.queue, ...(state.ending ?? [])]) add(q.copy)
  for (const x of state.recent) if (state.now - x.end < RECENT) addPast(x.copy)
  for (const copy of Object.keys(state.activity ?? {})) if (state.now - (lastTouch(state, copy) ?? 0) < RECENT) addPast(copy)
  return people
}

/** Che cosa ha in mano ogni persona, dalla cosa più importante. */
export function tasksOf(state, people) {
  const owner = new Map(people.flatMap(p => p.copies.map(c => [c, p.id])))
  const tasks = new Map(people.map(p => [p.id, []]))
  const add = (copy, task) => tasks.get(owner.get(copy))?.push(task)
  for (const c of state.computers)
    for (const b of c.builds) add(b.copy, { key: taskKey.build(c.id, b), kind: 'build', host: c.id, item: b })
  for (const c of state.computers) {
    const phones = c.emulators
    phones.forEach((e, index) => {
      if (e.state === 'busy')
        add(e.copy, { key: taskKey.test(e.port), kind: 'test', host: c.id, index, count: phones.length, item: e })
    })
  }
  for (const b of state.ending ?? []) add(b.copy, { key: taskKey.build(b.host, b), kind: 'result', host: b.host, item: b })
  state.queue.forEach((q, index) => add(q.copy, { key: taskKey.queue(q), kind: 'queue', index, item: q }))
  return tasks
}

/** Chi usa il browser interno adesso o l'ha usato poco fa, da chi ha cominciato prima. */
export const browsersOf = people => people.filter(p => p.browser).sort((a, b) => a.browser.since - b.browser.since)

/** Che cosa fa chi non ha finito, secondo il registro. Chi non è qui non ha niente da fare. */
const BUSY = { works: 'work', agents: 'follow', asks: 'asks', error: 'error', queued: 'waits', waits: 'waits' }
/**
 * La stanza è vuota: di chi sta sul piano nessuno lavora, aspetta, chiede o è in errore, e nessuno ha una build o delle prove.
 * Senza il registro non si sa chi ha finito: restano tutti.
 */
export const isEmpty = (state, bodies) => !!state.floor && !state.floor.alone && bodies.length > 0 && bodies.every(b => b.work === 'idle')

/** Che cosa fa chi non ha build, prove o attese: scrive, segue i suoi aiutanti, coordina o è libero. */
export function quietWork(state, person, tasks, people) {
  // lo stato vero, se il registro c'è
  if (person.status) {
    if (person.status === 'works') return person.awaiting ? 'answer' : 'work'
    if (person.status === 'agents' && person.role === 'lead') return 'lead'
    return BUSY[person.status] ?? 'idle'
  }
  if (person.role === 'lead') return 'lead'
  const touches = person.copies.map(c => lastTouch(state, c)).filter(Boolean)
  if (touches.some(t => state.now - t < WRITING)) return 'writing'
  if (people.some(p => p.parent === person.id && (tasks.get(p.id).length || quietWork(state, p, tasks, people) === 'writing')))
    return 'follow'
  return 'idle'
}
/** L'ultima volta che ha toccato i file, o null se non si sa. */
export const lastTouchOf = (state, person) => Math.max(0, ...person.copies.map(c => lastTouch(state, c) ?? 0)) || null

/**
 * Gli omini e il loro posto. Ogni persona ne ha uno; per ogni lavoro in più compare un aiutante uguale e più piccolo.
 * `before` è il risultato precedente: chi continua lo stesso lavoro resta la stessa figura, allo stesso posto.
 */
export function placeBodies(state, people, before = []) {
  const tasks = tasksOf(state, people),
    old = new Map(before.map(b => [b.id, b])),
    bodies = []
  for (const p of people) {
    const mine = tasks.get(p.id),
      free = new Set(mine.map(t => t.key)),
      got = new Map()
    const ids = [p.id, ...before.filter(b => b.double && b.person === p.id).map(b => b.id)]
    for (const id of ids) {
      const key = old.get(id)?.task?.key
      if (free.delete(key)) got.set(id, key)
    }
    if (!got.has(p.id) && mine.length) {
      // la figura principale non resta mai senza: prende un lavoro nuovo, o quello del suo aiutante
      const key = mine.find(t => free.has(t.key))?.key ?? mine[0].key
      if (!free.delete(key)) for (const [id, k] of got) if (k === key) got.delete(id)
      got.set(p.id, key)
    }
    for (let n = 2; free.size; n++) {
      const id = `${p.id}~${n}`
      if (got.has(id)) continue
      const key = mine.find(t => free.has(t.key)).key
      free.delete(key)
      got.set(id, key)
    }
    const task = key => mine.find(t => t.key === key) ?? null,
      seen = { operation: p.operation, asks: p.status === 'asks' }
    bodies.push({
      ...seen,
      id: p.id,
      person: p.id,
      double: false,
      task: task(got.get(p.id)),
      work: mine.length ? task(got.get(p.id)).kind : quietWork(state, p, tasks, people),
    })
    for (const [id, key] of got)
      if (id !== p.id) bodies.push({ id, person: p.id, double: true, task: task(key), work: task(key).kind })
  }
  const tables = tablesOf(people),
    used = new Set(),
    leads = new Set(people.filter(p => p.role === 'lead').map(p => p.id))
  const take = (b, area, host, size) => {
    const was = old.get(b.id)?.place,
      name = i => `${area}/${host ?? ''}/${i}`
    let index = was?.area === area && was.host === host && !used.has(name(was.index)) ? was.index : 0
    while (used.has(name(index)) && index < size + 20) index++
    used.add(name(index))
    return { area, host, index }
  }
  // prima chi è già seduto, così chi arriva non gli prende la sedia
  const stays = b => b.task && old.get(b.id)?.task?.key === b.task.key
  for (const b of [...bodies].sort((x, y) => stays(y) - stays(x) || !!old.get(y.id) - !!old.get(x.id))) {
    if (b.work === 'build' || b.work === 'result') b.place = take(b, 'desk', b.task.host, 3)
    else if (b.work === 'test') b.place = { area: 'phone', host: b.task.host, index: b.task.index, count: b.task.count }
    else if (b.work === 'queue') b.place = { area: 'queue', index: b.task.index }
    else if (leads.has(b.person)) b.place = { area: 'lead', index: 0 }
    else if (b.work !== 'idle' && tables.has(b.person)) b.place = tables.get(b.person)
    else {
      // zona del caffè piena: chi è libero resta al suo tavolo
      b.place = take(b, 'lounge', undefined, LOUNGE_SIZE)
      if (b.place.index >= LOUNGE_SIZE && tables.has(b.person)) b.place = tables.get(b.person)
    }
  }
  return bodies
}

/** Il tavolo di ognuno; chi arriva quando sono finiti sta nella zona del caffè. */
export function tablesOf(people) {
  const out = new Map(),
    free = Object.fromEntries(Object.entries(SEATS).map(([area, list]) => [area, [...list.keys()]]))
  const give = (p, areas) => {
    for (const area of [...areas, 'more']) if (free[area].length) return out.set(p.id, { area, index: free[area].shift() })
  }
  for (const p of people) if (p.role === 'main') give(p, ['big', 'small'])
  for (const p of people) if (p.role === 'helper') give(p, ['small', 'big'])
  for (const p of people) if (p.role === 'guest') give(p, ['small', 'big'])
  return out
}

/**
 * Gli errori ancora aperti: `person:<id>`, `phone:<porta>` → { text, names }. Una prova caduta conta finché
 * la stessa cartella (o lo stesso telefono, se non si sa di chi è) non ne finisce bene un'altra dello stesso tipo.
 */
export function openProblems(state, people) {
  const owner = new Map(people.flatMap(p => p.copies.map(c => [c, p.id]))),
    out = new Map(),
    settled = new Set()
  const add = (copy, port, x) => {
    const key = owner.has(copy) ? `person:${owner.get(copy)}` : port ? `phone:${port}` : null
    if (key && !out.has(key)) out.set(key, { text: x.text, names: x.names ?? [], failed: x.failed })
  }
  for (const p of people) if (p.status === 'error') out.set(`person:${p.id}`, { text: T.card.turnFailed, names: [], turn: true })
  for (const c of state.computers) {
    for (const b of c.builds) if (b.failed) add(b.copy, null, b)
    for (const e of c.emulators) if (e.failed) add(e.copy, e.port, e)
  }
  for (const x of [...state.recent].sort((a, b) => b.end - a.end)) {
    if (x.result !== 'ok' && x.result !== 'failed') continue
    const key = `${x.kind === 'build'}|${x.copy || `porta ${x.port}`}`
    if (settled.has(key)) continue
    settled.add(key)
    if (x.result === 'failed') add(x.copy, x.port, x)
  }
  return out
}

/** La fase in corso secondo il passo letto dal server; null se il passo non la dice. */
export const phaseOf = build => build?.phase ?? null
