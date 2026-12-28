// Che cosa è cambiato fra due stati di fila. Solo fatti: le battute stanno altrove.
/** Un foglio della bacheca: lo stato non dà un codice, lo fanno i suoi dati. */
export const doneKey = x => [x.kind, x.host, x.port ?? '', x.copy, Math.round(x.start)].join('|')
/** Dopo una pausa lunga non si recita tutto l'arretrato. */
const FRESH = 3 * 60000

const running = state =>
  new Map(
    state.computers.flatMap(c => [
      ...c.builds.map(b => [`b|${c.id}|${b.copy}|${Math.round(b.start)}`, b]),
      ...c.emulators.filter(e => e.state === 'busy').map(e => [`e|${e.port}|${e.start}`, e]),
    ]),
  )

const MARKS = [25, 50, 75, 90]
/** Le piccole operazioni fra due stati: file scritti e prove finite. `n` è quanto è avanzato. */
export function operationsBetween(before, after) {
  if (!before?.computers || !after?.computers) return []
  const out = [],
    was = running(before)
  for (const [key, x] of running(after)) {
    const old = was.get(key)
    if (!old) continue
    const n = (x.tests ?? 0) - (old.tests ?? Infinity)
    if (n > 0) out.push({ kind: 'tests', copy: x.copy, port: x.port, start: x.start, n })
  }
  for (const [copy, a] of Object.entries(after.activity ?? {})) {
    const old = before.activity?.[copy]
    if (old && a.edited > (old.edited ?? after.now - FRESH))
      out.push({ kind: 'files', copy, n: Math.max(0, a.changed - (old.changed ?? a.changed)) })
  }
  return out
}

/**
 * Chi ha cambiato piano fra due palazzi di fila: chi → { from, to }, e `alone` se non segue nessuno. Aprendo la pagina non c'è un
 * prima: chi si è già trasferito si trova al suo posto, senza scene.
 */
export function movesBetween(before, after) {
  const moves = new Map()
  if (!before || !after) return moves
  const was = new Map(before.floors.flatMap(f => f.people.map(p => [p.id, f])))
  for (const to of after.floors)
    for (const p of to.people) {
      const from = was.get(p.id)
      if (from && from.id !== to.id) moves.set(p.id, { person: p, from, to, alone: !moves.has(p.parent) })
    }
  return moves
}

/** Più di così fra due dati è un vuoto, non un cambio visto accadere. */
const GAP = 30000
const accountOf = ({ instance, provider, account, color, model }) => ({ instance, provider, account, color, model })
/**
 * Chi ha cambiato fornitore o abbonamento fra due stati di fila dello stesso piano: elenco di { id, from, to }. Conta solo il
 * codice `instance`: un nome o un colore nuovo non è un cambio, e nemmeno un codice che prima mancava.
 */
export function switchesBetween(before, after) {
  if (!before?.floor || before.floor.id !== after?.floor?.id) return []
  if (before.registry !== 'ok' || after.registry !== 'ok' || !(after.now - before.now < GAP)) return []
  const was = new Map(before.team.map(p => [p.id, p]))
  return after.team.flatMap(p => {
    const old = was.get(p.id)
    return old?.instance && p.instance && old.instance !== p.instance ? [{ id: p.id, from: accountOf(old), to: accountOf(p) }] : []
  })
}

/** L'ultimo push del progetto di questo piano; senza il registro, quello del progetto delle impostazioni. */
const pushedOf = state => (state.floor && !state.floor.alone ? state.floor.pushed : state.pushed) ?? 0
/**
 * Se fra due stati di fila dello stesso piano il suo progetto è stato pubblicato su GitHub. `opened` è quando si è aperta la
 * pagina: quello che è partito prima non si racconta.
 */
export function publishedBetween(before, after, opened) {
  if (!before || !after || before.floor?.id !== after.floor?.id || !(after.now - before.now < GAP)) return false
  const at = pushedOf(after)
  return at > pushedOf(before) && at > opened && after.now - at < JUST
}

/** Una nascita o una riunione si recita solo se è di adesso: chi riapre una conversazione, o la pagina, non la rivede. */
const JUST = 2 * 60000
const originOf = (tower, f) => tower.floors.find(o => o.id === f.fork.from)
/** I piani nati adesso da un altro che si vede ancora: elenco di { from, to }. */
export function forksBetween(before, after, now) {
  if (!before || !after) return []
  const known = new Set(before.floors.map(f => f.id))
  return after.floors
    .filter(f => f.fork && !known.has(f.id) && now - f.created < JUST)
    .map(to => ({ id: `fork-${to.id}`, to, from: originOf(after, to) }))
    .filter(o => o.from)
}
/** Le riunioni consegnate adesso: elenco di { from, to }, dal piano nato a quello d'origine. */
export function mergesBetween(before, after, now) {
  if (!before || !after) return []
  const was = new Map(before.floors.map(f => [f.id, f]))
  return after.floors
    .filter(f => f.fork?.merged && was.has(f.id) && was.get(f.id).fork?.merged?.id !== f.fork.merged.id && now - f.fork.merged.at < JUST)
    .map(from => ({ id: `merge-${from.fork.merged.id}`, from, to: originOf(after, from) }))
    .filter(o => o.to)
}

export function compareStates(before, after) {
  if (!before?.computers || !after?.computers) return []
  const events = []
  const was = running(before)
  for (const [key, x] of running(after)) {
    const old = was.get(key)
    // un giro mai visto con prove già cadute è successo adesso solo se è cominciato da poco
    const fallen = x.failed - (old?.failed ?? (after.now - x.start < FRESH ? 0 : x.failed))
    if (!old && key[0] === 'b' && after.now - x.start < FRESH)
      events.push({
        type: 'started',
        copy: x.copy,
        host: key.split('|')[1],
        where: after.computers.find(c => c.id === key.split('|')[1])?.name,
        item: x,
      })
    // un traguardo conta solo se si misura la stessa cosa: dai passi alle prove la percentuale riparte
    const mark =
      old &&
      old.unit === x.unit &&
      old.percent !== null &&
      x.percent !== null &&
      MARKS.findLast(m => old.percent < m && x.percent >= m)
    if (mark && !fallen) events.push({ type: 'progress', copy: x.copy, port: x.port, mark, item: x })
    if (fallen > 0)
      events.push({
        type: 'testFailed',
        copy: x.copy,
        port: x.port,
        count: fallen,
        names: (x.names ?? []).filter(n => !old?.names?.includes(n)),
      })
  }
  const known = new Set(before.recent.map(doneKey))
  for (const x of [...after.recent].reverse())
    if (!known.has(doneKey(x)) && after.now - x.end < FRESH)
      events.push({ type: 'finished', copy: x.copy, port: x.port, key: doneKey(x), item: x })
  for (const [copy, a] of Object.entries(after.activity ?? {})) {
    const old = before.activity?.[copy]
    if (old && a.committed > (old.committed ?? 0) && after.now - a.committed < FRESH)
      events.push({ type: 'committed', copy, at: a.committed })
  }
  // il primo elenco di GitHub arriva dopo l'avvio: non sono PR nuove
  if (before.pullsAge !== null) {
    const pulls = new Map(before.pulls.map(p => [p.number, p])),
      open = new Set(after.pulls.map(p => p.number))
    for (const p of after.pulls) {
      const old = pulls.get(p.number)
      if (!old) events.push({ type: 'pullOpened', copy: p.copy, pull: p })
      else if (p.failed > old.failed) events.push({ type: 'checksFailed', copy: p.copy, pull: p })
      else if (p.ok && !p.pending && !p.failed && (old.pending || old.failed || !old.ok))
        events.push({ type: 'checksPassed', copy: p.copy, pull: p })
    }
    const merged = new Set((before.merged ?? []).map(p => p.number))
    for (const p of after.merged ?? [])
      if (!merged.has(p.number) && !open.has(p.number) && after.now - p.at < 5 * FRESH)
        events.push({ type: 'pullMerged', copy: pulls.get(p.number)?.copy ?? '', pull: p })
  }
  return events
}

/** Gli eventi nuovi della conversazione con la Regia; all'apertura solo quelli degli ultimi secondi. */
export function talkNews(before, after) {
  const events = after?.talk?.events ?? []
  if (!before?.talk) return events.filter(e => after.now - e.at < 15000)
  const known = new Set(before.talk.events.map(e => e.id))
  return events.filter(e => !known.has(e.id) && after.now - e.at < FRESH)
}
