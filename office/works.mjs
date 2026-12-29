// I lavori al palazzo: i piani che si aprono e si chiudono, le scalette che si costruiscono e si ritirano. Solo i conti, passo
// per passo: gli elementi della pagina li muove tower.mjs.
//
// Non c'è una scaletta di tempi: ogni pezzo va verso come deve essere, e aspetta chi viene prima. Così un dato nuovo a metà
// cambia solo la direzione.

import { RISE, asideAt, hangAt, raisedAt } from './hoist.mjs'
import { FOLD, HASTE, goneAt } from './resting.mjs'
import { AT, LATER, UNDO, fallOf, riseOf } from './wreck.mjs'

/** Quanto dura ogni cosa, in millesimi di secondo. */
export const TIMES = { open: 1000, dark: 500, close: 1000, build: 1500, retract: 1200, landing: 300, slide: 900, light: 2500 }
/** Un pezzo di scaletta: un piolo. */
export const PIECE = 6
const smooth = p => p * p * (3 - 2 * p)
const clamp = x => Math.max(0, Math.min(1, x))

/** Quanto è alto un piano, da 0 a 1: lo spazio si apre prima che il piano compaia. */
export const heightOf = row =>
  row.fold !== undefined ? 1 - goneAt(row.fold) : row.wreck === undefined ? smooth(clamp(row.open / 0.75)) : 1 - fallOf(row.wreck)
export const shownOf = row => (row.wreck === undefined ? clamp((row.open - 0.4) / 0.6) : 1)
/** Quanto un piano deve essere aperto per essere alto così: il contrario di `heightOf`. */
function openFor(height) {
  let low = 0,
    high = 0.75
  for (let i = 0; i < 20; i++) {
    const half = (low + high) / 2
    smooth(half / 0.75) < height ? (low = half) : (high = half)
  }
  return low
}
/**
 * Quanto è accesa una finestra, da 0 a 1, con la luce del piano arrivata a `lit`: si accendono una dopo l'altra da sinistra,
 * ognuna salendo piano, e si spengono al contrario.
 */
export const glowOf = (lit, i, windows) => smooth(clamp((lit - (i / windows) * 0.65) / 0.35))
/** Quanto una riga è ancora lontana dal suo posto, in pixel. Con l'argano (`t`) chi sale resta anche appeso un poco più su. */
export const slideOf = ({ slide }) =>
  !slide
    ? 0
    : slide.t === undefined
      ? slide.by * (1 - smooth(slide.p))
      : slide.lifted
        ? slide.by * (1 - raisedAt(slide.t)) - hangAt(slide.t)
        : slide.by * (1 - asideAt(slide.t))

export class Works {
  /** Righe dall'alto: piani e intestazioni dei progetti, comprese quelle che si stanno chiudendo. */
  rows = []
  ladders = new Map()
  landings = new Map()
  wanted = new Map()
  /** Scalette che aspettano chi va ad aprire il piano. */
  held = new Set()
  /**
   * Se la chiusura di un piano si mostra con gli operai e la gru (`wreck.mjs`), o con le luci che si spengono e basta. Lo decide
   * chi vede la pagina, una volta sola per piano.
   */
  worth = () => false
  /** I piani nella riga di quelli fermi: chi ci va si piega in uno scatolone, chi ne esce fa la strada al contrario. */
  stowed = new Set()
  /** È stato chi guarda a cambiare piano: si fa in fretta. */
  brisk = false
  /** Il vuoto lasciato in cima da una scena annullata dopo il colpo, che si richiude. */
  sky = []

  row(id) {
    return this.rows.find(r => r.id === id)
  }
  /**
   * Come deve diventare il palazzo. `next` sono le righe { key, group, id } dall'alto, `ladders` { origin, lane, stops } coi
   * piani d'arrivo dall'alto. Con `now` è subito così, senza lavori. Rende vero se le righe rimaste hanno cambiato ordine.
   */
  sync(next, ladders, now = false, stowed = new Set()) {
    const before = this.stowed
    this.stowed = stowed
    const old = new Map(this.rows.map(r => [r.key, r])),
      keys = new Set(next.map(r => r.key)),
      stay = this.rows.filter(r => keys.has(r.key)).map(r => r.key)
    const rows = next.map(n => Object.assign(old.get(n.key) ?? { open: now ? 1 : 0, dark: 0 }, n, { leaving: false }))
    // un piano nuovo ha già la luce che gli spetta; uno che esce dalla riga dei fermi le accende quando è di nuovo al suo posto
    for (const r of rows) {
      if (!now && r.lit === undefined && before.has(r.id)) Object.assign(r, { lit: 0, waking: true, woke: true, brisk: this.brisk })
      if (r.lit === undefined || now) r.lit = r.on ? 1 : 0
    }
    const moved = rows.filter(r => old.has(r.key)).some((r, i) => r.key !== stay[i])
    if (now) {
      for (const r of rows) Object.assign(r, { open: 1, dark: 0, slide: null })
      this.held.clear()
      this.ladders.clear()
      this.landings.clear()
      this.sky = []
      for (const r of rows) for (const k of ['wreck', 'fold', 'waking', 'woke']) delete r[k]
    } else {
      // chi si chiude resta dov'era, subito sotto a chi aveva sopra
      this.rows.forEach((r, i) => {
        if (keys.has(r.key)) return
        if (!r.leaving) r.brisk = this.brisk
        r.leaving = true
        rows.splice(i ? rows.indexOf(this.rows[i - 1]) + 1 : 0, 0, r)
      })
    }
    this.rows = rows
    this.wanted = new Map(ladders.map(l => [l.origin, l]))
    return moved && !now
  }
  /** Quanto spazio c'è sopra il palazzo, in pixel: quello che cade lascia un vuoto in cima, e sotto non si muove niente. */
  gap() {
    return (
      this.rows.reduce((n, r) => n + (r.wreck === undefined ? 0 : (r.tall ?? 0) * fallOf(r.wreck) * (1 - riseOf(r.wreck))), 0) +
      this.sky.reduce((n, s) => n + s.px * (1 - smooth(s.p)), 0)
    )
  }
  /**
   * Comincia una scena. Quella intera è una per volta: chi si chiude intanto ha solo la gru, un colpo dopo l'altro.
   */
  raze(r) {
    const others = this.rows.filter(o => o !== r && o.id !== undefined && o.wreck !== undefined)
    r.short = others.length > 0
    r.later = r.short ? Math.min(LATER.most, others.filter(o => o.short && o.wreck < AT.hit).length * LATER.step) : 0
    r.wreck = r.short ? AT.short : 0
  }
  /** Comincia a mettere via un piano (da 0) o a riaprirlo (dalla fine). La scena intera è una per volta. */
  stow(r, from) {
    const others = this.rows.filter(o => o !== r && o.fold !== undefined)
    r.short = r.brisk || others.length > 0
    r.later = others.length ? Math.min(HASTE.most, others.length * HASTE.step) : 0
    r.fold = from
  }
  /** La conversazione è tornata: prima del colpo si rimette tutto a posto, dopo il piano si riapre da dove si era. */
  restore(r, ms) {
    if (r.wreck < AT.hit) {
      r.wreck -= ms * UNDO
      if (r.wreck <= (r.short ? AT.short : 0)) delete r.wreck
      return
    }
    const height = heightOf(r),
      px = (r.tall ?? 0) * fallOf(r.wreck) * (1 - riseOf(r.wreck))
    delete r.wreck
    r.open = openFor(height)
    if (px) this.sky.push({ px, p: 0 })
  }
  /** Un piano ha ancora la scaletta attaccata: si chiude dopo. */
  tied(id) {
    return (
      this.landings.has(id) || [...this.ladders.values()].some(l => l.origin === id || l.goal === id || (l.p < 1 && l.before === id))
    )
  }
  /**
   * Un passo di `ms`. `height(origine, piano)` dice in pixel quanto è lunga la scaletta fra i due. Rende vero finché c'è
   * qualcosa da muovere.
   */
  step(ms, height) {
    let busy = false
    const toward = (value, to, time) => {
      if (value === to) return value
      busy = true
      return to > value ? Math.min(to, value + ms / time) : Math.max(to, value - ms / time)
    }
    const closing = r => r.leaving && r.wreck === undefined && (r.dark >= 1 || r.fold >= FOLD.shut),
      folds = (r, way) => {
        if (r.later > 0) r.later -= ms
        else r.fold = Math.max(0, r.fold + way * ms * (r.short ? HASTE.pace : 1))
      }
    for (const s of this.sky) s.p += ms / (AT.end - AT.calm)
    this.sky = this.sky.filter(s => s.p < 1)
    busy ||= this.sky.length > 0
    // una scena per volta: chi si chiude o si riapre aspetta che il piano sull'argano sia arrivato
    const lifting = this.rows.some(r => r.slide?.lifted)
    for (const r of this.rows) {
      if (r.id !== undefined && !r.leaving && r.open === 1 && r.fold === undefined) r.lit = toward(r.lit, r.on ? 1 : 0, TIMES.light)
      if (r.slide) {
        busy = true
        if (r.slide.t === undefined ? (r.slide.p += ms / TIMES.slide) >= 1 : (r.slide.t += ms) >= RISE.end) r.slide = null
      }
      if (!r.leaving) {
        r.dark = 0
        delete r.fades
        if (r.waking && lifting) {
          busy = true
          continue
        }
        if (r.waking) {
          r.waking = false
          if (this.worth(r)) {
            r.open = 1
            this.stow(r, FOLD.end)
          }
        }
        if (r.fold !== undefined) {
          busy = true
          folds(r, -1)
          if (!r.fold && !(r.later > 0)) delete r.fold
          continue
        }
        if (r.wreck !== undefined) this.restore(r, ms)
        if (r.wreck !== undefined) busy = true
        else r.open = toward(r.open, 1, TIMES.open)
      } else if (lifting && r.wreck === undefined && r.fold === undefined && !r.dark) {
        busy = true
      } else if (r.id === undefined) {
        // l'intestazione si chiude col suo ultimo piano
        busy = true
        // con l'ultimo piano la gru porta via anche il nome del progetto
        const floors = this.rows.filter(o => o.group === r.group && o.id !== undefined),
          hits = floors.filter(o => o.wreck !== undefined).map(o => o.wreck)
        if (r.wreck !== undefined) {
          r.wreck += ms
          continue
        }
        if (hits.length) {
          const last = Math.min(...hits)
          if (last < AT.hit && last + ms >= AT.hit && floors.every(o => o.leaving && (o.wreck !== undefined || closing(o)))) r.wreck = last + ms
          continue
        }
        if (this.rows.every(o => o.group !== r.group || o.id === undefined || closing(o))) r.dark = 1
        if (closing(r)) r.open = toward(r.open, 0, TIMES.close)
      } else {
        busy = true
        if (r.fold !== undefined) {
          folds(r, 1)
          continue
        }
        if (r.wreck === undefined && this.tied(r.id)) continue
        r.fades ??= r.open < 1 || r.dark > 0 || !this.worth(r)
        if (!r.fades && r.wreck === undefined && this.stowed.has(r.id)) {
          this.stow(r, 0)
          continue
        }
        if (!r.fades) {
          if (r.wreck === undefined) this.raze(r)
          if (r.later > 0) r.later -= ms
          else r.wreck += ms
          continue
        }
        if (r.dark < 1) r.dark = toward(r.dark, 1, TIMES.dark)
        else r.open = toward(r.open, 0, TIMES.close)
      }
    }
    this.rows = this.rows.filter(
      r => !r.leaving || (r.fold !== undefined ? r.fold < FOLD.end : r.wreck === undefined ? r.open > 0 : r.wreck < AT.end),
    )
    const ready = id => {
      const r = this.row(id)
      return r?.open === 1 && !r.leaving && r.wreck === undefined && r.fold === undefined
    }
    for (const [origin, w] of this.wanted)
      if (!this.ladders.has(origin)) this.ladders.set(origin, { origin, lane: w.lane, goal: null, before: null, from: 0, len: 0, p: 1 })
    const stopsOf = origin => (ready(origin) && this.wanted.get(origin)?.stops.filter(id => ready(id) && !this.held.has(id))) || []
    for (const l of this.ladders.values()) {
      l.lane = this.wanted.get(l.origin)?.lane ?? l.lane
      const goal = stopsOf(l.origin)[0] ?? null
      if (goal !== l.goal) Object.assign(l, { before: l.goal, goal, from: l.len, p: 0 })
      const end = goal === null ? 0 : height(l.origin, goal)
      if (l.p < 1) l.p = Math.min(1, toward(l.p, 1, end >= l.from ? TIMES.build : TIMES.retract))
      // un pezzo per volta, coi pioli sempre fermi al loro posto
      const pieces = Math.abs(end - l.from) / PIECE
      l.len =
        l.p >= 1
          ? end
          : end >= l.from
            ? Math.max(l.from, end - PIECE * Math.ceil((1 - l.p) * pieces))
            : Math.max(end, l.from - PIECE * Math.floor(l.p * pieces))
      if (l.p >= 1 && goal === null && !this.wanted.has(l.origin)) this.ladders.delete(l.origin)
    }
    const reached = new Map()
    for (const l of this.ladders.values()) for (const id of stopsOf(l.origin)) if (height(l.origin, id) <= l.len + 1) reached.set(id, l.origin)
    for (const [id, origin] of reached) if (!this.landings.has(id)) this.landings.set(id, { id, origin, open: 0 })
    for (const s of this.landings.values()) {
      s.origin = reached.get(s.id) ?? s.origin
      s.open = toward(s.open, reached.has(s.id) ? 1 : 0, TIMES.landing)
      if (!s.open && !reached.has(s.id)) this.landings.delete(s.id)
    }
    return busy
  }
  /** Finisce tutto adesso. */
  finish(height) {
    for (let i = 0; i < 9 && this.step(1e6, height); i++);
  }
}
