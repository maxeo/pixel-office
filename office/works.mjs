// I lavori al palazzo: i piani che si aprono e si chiudono, le scalette che si costruiscono e si ritirano. Solo i conti, passo
// per passo: gli elementi della pagina li muove tower.mjs.
//
// Non c'è una scaletta di tempi: ogni pezzo va verso come deve essere, e aspetta chi viene prima. Così un dato nuovo a metà
// cambia solo la direzione.

/** Quanto dura ogni cosa, in millesimi di secondo. */
export const TIMES = { open: 1000, dark: 500, close: 1000, build: 1500, retract: 1200, landing: 300, slide: 900 }
/** Un pezzo di scaletta: un piolo. */
export const PIECE = 6
const smooth = p => p * p * (3 - 2 * p)
const clamp = x => Math.max(0, Math.min(1, x))

/** Quanto è alto un piano, da 0 a 1: lo spazio si apre prima che il piano compaia. */
export const heightOf = row => smooth(clamp(row.open / 0.75))
export const shownOf = row => clamp((row.open - 0.4) / 0.6)
export const slideOf = row => (row.slide ? row.slide.by * (1 - smooth(row.slide.p)) : 0)

export class Works {
  /** Righe dall'alto: piani e intestazioni dei progetti, comprese quelle che si stanno chiudendo. */
  rows = []
  ladders = new Map()
  landings = new Map()
  wanted = new Map()
  /** Scalette che aspettano chi va ad aprire il piano. */
  held = new Set()

  row(id) {
    return this.rows.find(r => r.id === id)
  }
  /**
   * Come deve diventare il palazzo. `next` sono le righe { key, group, id } dall'alto, `ladders` { origin, lane, stops } coi
   * piani d'arrivo dall'alto. Con `now` è subito così, senza lavori. Rende vero se le righe rimaste hanno cambiato ordine.
   */
  sync(next, ladders, now = false) {
    const old = new Map(this.rows.map(r => [r.key, r])),
      keys = new Set(next.map(r => r.key)),
      stay = this.rows.filter(r => keys.has(r.key)).map(r => r.key)
    const rows = next.map(n => Object.assign(old.get(n.key) ?? { open: now ? 1 : 0, dark: 0 }, n, { leaving: false }))
    const moved = rows.filter(r => old.has(r.key)).some((r, i) => r.key !== stay[i])
    if (now) {
      for (const r of rows) Object.assign(r, { open: 1, dark: 0, slide: null })
      this.held.clear()
      this.ladders.clear()
      this.landings.clear()
    } else {
      // chi si chiude resta dov'era, subito sotto a chi aveva sopra
      this.rows.forEach((r, i) => {
        if (keys.has(r.key)) return
        r.leaving = true
        rows.splice(i ? rows.indexOf(this.rows[i - 1]) + 1 : 0, 0, r)
      })
    }
    this.rows = rows
    this.wanted = new Map(ladders.map(l => [l.origin, l]))
    return moved && !now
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
    const closing = r => r.leaving && r.dark >= 1
    for (const r of this.rows) {
      if (r.slide) {
        busy = true
        if ((r.slide.p += ms / TIMES.slide) >= 1) r.slide = null
      }
      if (!r.leaving) {
        r.dark = 0
        r.open = toward(r.open, 1, TIMES.open)
      } else if (r.id === undefined) {
        // l'intestazione si chiude col suo ultimo piano
        busy = true
        if (this.rows.every(o => o.group !== r.group || o.id === undefined || closing(o))) r.dark = 1
        if (closing(r)) r.open = toward(r.open, 0, TIMES.close)
      } else {
        busy = true
        if (this.tied(r.id)) continue
        if (r.dark < 1) r.dark = toward(r.dark, 1, TIMES.dark)
        else r.open = toward(r.open, 0, TIMES.close)
      }
    }
    this.rows = this.rows.filter(r => !r.leaving || r.open > 0)
    const ready = id => {
      const r = this.row(id)
      return r?.open === 1 && !r.leaving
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
