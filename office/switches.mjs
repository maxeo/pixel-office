// Chi cambia fornitore o abbonamento: si toglie il cartellino vecchio e mostra quello nuovo. Un cambio per volta; fino ad allora
// sulla scrivania resta quello vecchio. Nessun disegno.

/** Dopo tanti secondi che non si libera, o non viene il suo turno, il cartellino cambia da solo. */
const PATIENCE = 30
/** Che cosa fa il cartellino in ogni passo, e quanto dura (ms). */
const UP = 700,
  SHOW_OLD = 900,
  AWAY = 500,
  EMPTY = 200,
  OUT = 500,
  SHOW_NEW = 1400,
  DOWN = 500

/**
 * `stage`: actor(id) dà la figura (o null); reduced(id) dice se il cambio si fa senza scena; blocked() se qualcun altro sta
 * recitando; tell(id, da, a) lo dice nel fumetto; changed() fa ridisegnare la stanza.
 */
export class Switches {
  constructor(stage) {
    Object.assign(this, { stage, waiting: new Map(), current: null, now: 0 })
  }

  /** `changes`: { id, from, to }, coi due abbonamenti come li dà `providerOf`. Conta sempre l'ultimo. */
  add(changes) {
    for (const { id, from, to } of changes) {
      const w = this.waiting.get(id)
      if (!w) this.waiting.set(id, { id, from, to, since: this.now, renewed: false })
      // il nuovo è già in mostra: si finisce, poi se ne riparla
      else if (w.renewed) w.next = to
      else if (to.instance === w.from.instance) this.forget(w)
      else w.to = to
    }
  }
  /** Restano solo i cambi di chi c'è ancora. */
  keep(ids) {
    for (const w of this.waiting.values()) if (!ids.has(w.id)) this.forget(w)
  }
  /** Lascia perdere tutto: si vedono i cartellini giusti e basta. */
  drop() {
    for (const w of this.waiting.values()) this.forget(w)
  }
  forget(w) {
    this.waiting.delete(w.id)
    if (this.current?.w === w) {
      const { actor } = this.current
      this.current = null
      actor.skip()
    }
    this.stage.changed()
  }

  update(now) {
    this.now = now
    const c = this.current
    // la figura non c'è più, o qualcuno le ha tolto la scaletta
    if (c && (c.actor !== this.stage.actor(c.w.id) || !c.actor.busy)) this.forget(c.w)
    for (const w of this.waiting.values()) {
      if (this.current?.w === w) continue
      const actor = this.stage.actor(w.id)
      if (!actor) this.forget(w)
      else if (this.stage.reduced(w.id) || now - w.since > PATIENCE) {
        this.forget(w)
        this.stage.tell(w.id, w.from, w.to)
      } else if (!this.current && actor.settled && !this.stage.blocked()) this.play(w, actor)
    }
  }
  play(w, actor) {
    this.current = { w, actor }
    const mine = f => () => this.waiting.get(w.id) === w && f()
    actor.act([
      { pose: 'lift', ms: UP, dir: 'down', tag: 'up' },
      { pose: 'lift', ms: SHOW_OLD, dir: 'down', tag: 'show' },
      { pose: 'stand', ms: AWAY, dir: 'down', tag: 'away' },
      { pose: 'stand', ms: EMPTY, dir: 'down', tag: 'none' },
      {
        pose: 'stand',
        ms: OUT,
        dir: 'down',
        tag: 'out',
        run: mine(() => {
          w.renewed = true
          this.stage.changed()
        }),
      },
      { pose: 'sheet', ms: SHOW_NEW, dir: 'down', tag: 'wear', run: mine(() => this.stage.tell(w.id, w.from, w.to)) },
      { pose: 'stand', ms: DOWN, dir: 'down', tag: 'down' },
      { pose: 'stand', ms: 30, dir: 'down', tag: 'none', run: mine(() => this.finish(w)) },
    ])
    this.stage.changed()
  }
  finish(w) {
    this.waiting.delete(w.id)
    this.current = null
    if (w.next && w.next.instance !== w.to.instance) this.add([{ id: w.id, from: w.to, to: w.next }])
    this.stage.changed()
  }

  /** Il cartellino da mettere sulla scrivania: `null` se lo ha in mano. `main` è la figura che recita, non il suo aiutante. */
  tagOf(id, own, main) {
    const w = this.waiting.get(id)
    if (!w) return own
    if (main && this.current?.w === w) return null
    return w.renewed ? w.to : w.from
  }
  /** Quello che ha in mano adesso, e a che punto è il passo (da 0 a 1). */
  get held() {
    if (!this.current) return null
    const { w, actor } = this.current,
      { step } = actor
    if (!step?.tag || step.tag === 'none') return null
    return { actor, tag: w.renewed ? w.to : w.from, move: step.tag, done: Math.max(0, Math.min(1, 1 - actor.left / step.ms)) }
  }
}
