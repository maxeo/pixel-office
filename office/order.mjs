// In che ordine stanno i piani: i più recenti in alto, raccolti per progetto. Solo conti.
//
// Aprendo la pagina l'ordine si calcola dai dati (`compareFloors`). Poi resta com'è: sale in cima solo il piano che si riaccende o a cui
// si scrive, e gli altri si spostano solo per fargli posto (`Standing`).
import { LINGER } from './entrance.mjs'

/** C'è qualcuno che ha da fare, o ha appena finito e chi guida il piano è ancora in stanza. */
const awake = (f, now) => f.idle === false || now - (f.at ?? 0) < LINGER * 1000
/** L'ultima volta che qualcuno l'ha chiamato: un messaggio scritto a mano, o quando si è riacceso. Il lavoro da solo non conta. */
const calledAt = f => Math.max(f.called ?? 0, f.woke ?? 0)
/** Chi sta più in alto: prima chi è acceso, dall'ultima chiamata; poi chi è fermo, dall'ultima attività. */
export const compareFloors = now => (a, b) =>
  awake(b, now) - awake(a, now) ||
  (awake(a, now) ? calledAt(b) - calledAt(a) : (b.at ?? 0) - (a.at ?? 0)) ||
  b.created - a.created ||
  (a.id < b.id ? 1 : -1)

export class Standing {
  /** Piano → la sua altezza: conta solo chi ce l'ha più grande. */
  ranks = new Map()
  /** Come stava ogni piano l'ultima volta che si è guardato chi deve salire. */
  seen = new Map()

  /** Tutto da capo, dai dati. */
  reset(floors, now) {
    const sorted = floors.toSorted(compareFloors(now))
    this.ranks = new Map(sorted.map((f, i) => [f.id, sorted.length - i]))
    this.note(floors, now)
  }
  note(floors, now) {
    this.seen = new Map(floors.map(f => [f.id, { awake: awake(f, now), called: calledAt(f) }]))
  }
  top = () => Math.max(0, ...this.ranks.values()) + 1
  /**
   * Gli stessi piani con un dato nuovo: rende chi è salito, da ultimo il più in alto. Con `still` non si muove nessuno, e chi doveva salire
   * lo farà la prossima volta; chi non c'era trova comunque un posto, dentro il suo progetto se il progetto si vede già.
   */
  follow(floors, now, still = false) {
    const here = new Set(floors.map(f => f.id)),
      raised = []
    for (const id of this.ranks.keys()) if (!here.has(id)) this.ranks.delete(id)
    for (const f of floors.toSorted((a, b) => calledAt(a) - calledAt(b) || a.created - b.created)) {
      const was = this.seen.get(f.id),
        placed = this.ranks.has(f.id)
      if (!placed) this.ranks.set(f.id, this.placeOf(f, floors, now, still))
      else if (!still && ((awake(f, now) && !was?.awake) || calledAt(f) > (was?.called ?? 0))) {
        this.ranks.set(f.id, this.top())
        raised.push(f.id)
      }
      // chi è entrato senza salire salirà appena si può
      if (!still) this.seen.set(f.id, { awake: awake(f, now), called: calledAt(f) })
      else if (!placed) this.seen.set(f.id, { awake: !awake(f, now), called: 0 })
    }
    for (const id of this.seen.keys()) if (!here.has(id)) this.seen.delete(id)
    return raised
  }
  /** Il posto di chi compare: in cima se è acceso; se è fermo (lo si è aperto per guardarlo) dove gli spetta. */
  placeOf(f, floors, now, still) {
    const others = floors.filter(o => this.ranks.has(o.id)).sort((a, b) => this.ranks.get(b.id) - this.ranks.get(a.id)),
      mine = still ? others.filter(o => sameProject(o, f)) : [],
      list = mine.length ? mine : others
    if (awake(f, now) && !mine.length) return this.top()
    const under = awake(f, now) ? list[0] : list.find(o => compareFloors(now)(f, o) < 0),
      over = others[others.indexOf(under) - 1]
    if (!under) return (this.ranks.get(list.at(-1)?.id) ?? 1) - 1e-3
    return (this.ranks.get(under.id) + (over ? this.ranks.get(over.id) : this.ranks.get(under.id) + 1)) / 2
  }
}

/** Due progetti possono avere lo stesso nome. */
export const projectKey = f => `${f.projectAt}:${f.project}`
const sameProject = (a, b) => projectKey(a) === projectKey(b)

/**
 * I piani dall'alto, raccolti per progetto: un progetto sta dove sta il suo piano più in alto, e così una famiglia di piani nati uno
 * dall'altro. Dentro la famiglia ognuno sta subito sopra a quello da cui è nato, anche se quello è più recente: le scalette salgono
 * sempre. Senza `ranks` l'ordine è quello dei dati.
 */
export function floorsOf(tower, ranks, now = Date.now()) {
  const sorted = ranks
      ? tower.floors.toSorted((a, b) => (ranks.get(b.id) ?? 0) - (ranks.get(a.id) ?? 0) || compareFloors(now)(a, b))
      : tower.floors.toSorted(compareFloors(now)),
    projects = Map.groupBy(sorted, projectKey)
  return [...projects.values()].flatMap(list => [...Map.groupBy(list, f => f.fork?.seed ?? f.id).values()].flatMap(tree))
}
/** `list` va dal più in alto; restano vicini anche se il piano d'origine è chiuso. */
function tree(list) {
  const here = new Set(list.map(f => f.id)),
    kids = Map.groupBy(list, f => (here.has(f.fork?.from) ? f.fork.from : null)),
    seen = new Set(),
    /** Il ramo di un piano, dall'alto, col posto del suo piano più recente. */
    branch = f => {
      seen.add(f.id)
      const above = (kids.get(f.id) ?? []).filter(x => !seen.has(x.id)).map(branch)
      return { floors: [...above.sort((a, b) => a.best - b.best).flatMap(b => b.floors), f], best: Math.min(list.indexOf(f), ...above.map(b => b.best)) }
    }
  const out = (kids.get(null) ?? [])
    .map(branch)
    .sort((a, b) => a.best - b.best)
    .flatMap(b => b.floors)
  // in un giro impossibile nei dati nessuno sarebbe l'origine: si vedono lo stesso
  return [...list.filter(f => !seen.has(f.id)), ...out]
}
