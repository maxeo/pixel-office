// Chi c'è in una stanza dove non lavora nessuno, e come ci torna chi guida il piano quando arriva un messaggio. Nessun disegno.
import { DOOR, OFFICE } from './plan.mjs'

/** Finita l'ultima risposta si resta ancora un poco, in secondi: chi scrive di nuovo subito trova tutti al loro posto. */
export const LINGER = 60
/** Corsa e passo svelto, in pixel al secondo. */
export const RUN = 250,
  HURRY = 130
/** Le entrate di chi guida il piano; quale tocca lo dice `variantOf` dal codice del messaggio. */
export const ENTRANCES = ['skid', 'papers', 'coffee', 'lift']

/**
 * Se le persone del piano sono in stanza o sono andate via. `update` si chiama a ogni dato: `empty` se nessuno ha da fare,
 * `called` se è arrivato un messaggio, `first` se la stanza si apre adesso. Rende vero quando chi era via deve tornare.
 */
export class Shift {
  away = false
  since = null

  update({ empty, called, first }, now) {
    if (first) this.away = false
    const back = this.away && (!empty || called)
    if (empty && !called) {
      // aprendo la pagina su una stanza ferma non c'è già nessuno
      if (first) this.away = true
      this.since ??= now
    } else {
      this.away = false
      this.since = empty ? now : null
    }
    return back
  }
  /** È ora di andare. */
  due(now) {
    return !this.away && this.since !== null && now - this.since >= LINGER
  }
}

/** Chi apre un piano riacceso da poco vede ancora l'entrata, in secondi. */
export const LATE = 90
/**
 * Chi guida il piano sta arrivando adesso anche se il piano si è riacceso mentre si guardava altrove: { call } col messaggio che
 * l'ha chiamato, o null. `woke` lo dà il server solo se ha visto il piano fermo e poi acceso; senza, non si sa e niente scena.
 * Se nel frattempo ha già finito il turno, chiesto o dato errore, è già al suo posto.
 */
export function lateCall(floor, bodies, now) {
  const { woke } = floor ?? {},
    lead = floor?.people.find(p => p.role === 'lead')
  if (!woke || !lead || now - woke >= LATE * 1000 || !['works', 'queued'].includes(lead.status)) return null
  // un turno cominciato dopo non è quello che l'ha chiamato
  if (lead.status === 'works' && lead.since > woke + 5000) return null
  if (floor.events.some(e => e.type === 'reply' && e.from === lead.id && e.at >= woke - 5000)) return null
  // una build che girava già: qualcuno in stanza c'era
  if (bodies.some(b => b.task?.item?.start < woke - 5000)) return null
  return { call: floor.events.findLast(e => ['message', 'task'].includes(e.type) && e.to === lead.id && e.at <= woke + 5000 && e.at > woke - 15000) }
}

/** Dove si inciampa: nel corridoio, dove c'è posto sui due tipi di piano. */
const HALL = { x: 410, y: 175, dir: 'right' }
/** Dove finiscono i fogli caduti, in ordine di raccolta. */
export const FALLEN = [
  { x: 454, y: 178 },
  { x: 442, y: 170 },
  { x: 426, y: 179 },
  { x: 414, y: 169 },
  { x: 398, y: 178 },
  { x: 386, y: 171 },
]
/** Da dove parte la tazza e dove la si riprende. */
export const CUP = { from: { x: 422, y: 158 }, to: { x: 462, y: 160 }, high: 26, time: 0.9 }

/**
 * I passi di un'entrata. `spot` è il posto dove si va, `gag(genere)` fa cominciare quello che si vede attorno (fogli, tazza,
 * punto esclamativo) e lo toglie se è null; un genere che non c'è è un'entrata a passo svelto, `lamp()` accende la luce, `done()` dice che è arrivato.
 */
export function entranceSteps(kind, spot, { gag, lamp, done }) {
  const home = [
    { go: spot, hold: null },
    {
      pose: 'stand',
      ms: 200,
      run: () => {
        gag(null)
        done()
      },
    },
  ]
  const start = { pose: 'stand', ms: 150, dir: 'down', speed: RUN, run: lamp }
  // la frenata lunga passa dietro la sua scrivania: se il posto è un altro si inciampa coi fogli
  if (kind === 'skid' && spot.desk === OFFICE.desk)
    return [
      start,
      { go: { x: 524, y: spot.y, dir: 'right' } },
      { pose: 'skid', ms: 800, dir: 'right', slide: { x: 620, y: spot.y }, run: () => gag('dust') },
      { pose: 'stand', ms: 450, dir: 'right', speed: HURRY / 2, run: () => gag('oops') },
      { pose: 'stand', ms: 450, dir: 'left' },
      ...home,
    ]
  if (kind === 'coffee')
    return [
      { ...start, hold: 'cup' },
      { go: HALL },
      { pose: 'skid', ms: 450, dir: 'right', hold: null, slide: { x: 422, y: HALL.y }, speed: 90, run: () => gag('cup') },
      { go: { x: CUP.to.x, y: HALL.y, dir: 'right' } },
      { pose: 'drink', ms: 1000, dir: 'right', hold: 'cup', run: () => gag(null) },
      ...home.map(s => ('hold' in s ? { ...s, hold: 'cup', speed: RUN * 0.7 } : { ...s, hold: null })),
    ]
  if (kind === 'lift')
    return [
      { pose: 'stand', ms: 1300, dir: 'up' },
      { pose: 'stand', ms: 350, dir: 'left' },
      { pose: 'stand', ms: 600, dir: 'down', speed: RUN, run: () => (gag('oops'), lamp()) },
      ...home,
    ]
  if (kind !== 'papers' && kind !== 'skid') return [{ ...start, speed: HURRY }, ...home]
  const gather = (x, left) => [{ go: { x, y: HALL.y, dir: 'left' } }, { pose: 'crouch', ms: 330, dir: 'left', run: () => gag('papers', left) }]
  return [
    { ...start, hold: true },
    { go: HALL },
    { pose: 'skid', ms: 650, dir: 'right', hold: null, slide: { x: 448, y: HALL.y }, speed: HURRY, run: () => gag('papers') },
    { pose: 'crouch', ms: 380, dir: 'left', run: () => gag('papers', 2) },
    ...gather(420, 4),
    ...gather(392, 6),
    ...home.map(s => ('hold' in s ? { ...s, hold: true, speed: RUN } : { ...s, hold: null })),
  ]
}
/** Dove sta un foglio dopo `age` secondi dall'inciampo: vola in alto, poi plana. */
export function sheetAt(i, age) {
  const to = FALLEN[i],
    p = Math.min(1, age / (0.75 + (i % 3) * 0.12)),
    drift = p < 1 ? Math.sin(age * 9 + i) * 4 * p : 0
  return { x: 420 + (to.x - 420) * p + drift, y: 160 + (to.y - 160) * p - Math.sin(Math.PI * p) * (30 + (i % 3) * 9), flat: p >= 1 }
}
/** La tazza in volo, o null se non c'è più. */
export function cupAt(age) {
  const p = age / CUP.time
  return p >= 1 ? null : { x: CUP.from.x + (CUP.to.x - CUP.from.x) * p, y: CUP.from.y + (CUP.to.y - CUP.from.y) * p - Math.sin(Math.PI * p) * CUP.high }
}

/** I passi per andarsene: chi guida il piano esce per ultimo e spegne la luce. `turn` conta chi è già uscito. */
export const exitSteps = (turn, last, { bye, dark, leave }) => [
  { pose: 'stand', ms: 50 + turn * 900, dir: 'down' },
  { pose: 'wave', ms: 1300, dir: 'down', run: bye },
  ...(last ? [{ go: DOOR }, { pose: 'tap', ms: 900, dir: 'up' }, { pose: 'tap', ms: 500, dir: 'up', run: dark }] : []),
  { pose: 'stand', ms: 50, run: leave },
]
