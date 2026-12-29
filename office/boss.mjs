// Le scene fra il capo (chi scrive agli agenti), chi guida il piano e gli agenti: una per volta, nell'ordine in cui sono
// successe. Nessun disegno.
import { ENTRANCES } from './entrance.mjs'
import { AT_COFFEE, AT_COPIER, COPY_OUT, DOOR, AT_REGIA, DELIVERY_SPOT, ERRAND_SPOT, HANDOVER, nearOf } from './plan.mjs'

/** Come si recita un evento dipende solo dal suo codice: lo stesso evento va sempre allo stesso modo. */
export function variantOf(id) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = (h ^ (h >>> 15)) >>> 0
  return {
    phone: h % 5 < 2,
    after: ['stay', 'coffee', 'leave'][(h >>> 4) % 3],
    walk: (h >>> 8) % 3 === 0,
    coffee: (h >>> 10) % 2 === 0,
    entrance: ENTRANCES[(h >>> 12) % ENTRANCES.length],
  }
}
/** Quanto aspetta la risposta, in secondi, prima di andarsene da solo. */
const PATIENCE = { stay: 35, coffee: 80 }
const LONGEST = 45

/**
 * `stage` è quello che le scene possono toccare: lead(), agent(id), boss(), enter() danno le figure (o null);
 * dots(figura), dotsOnPhone(), joke(figura, genere) parlano; phone(stato) muove il telefono di chi guida; fly(da, a) lancia un
 * foglietto; answering() dice se si sta rispondendo a chi ha scritto;
 * ring(evento) fa suonare la sveglia, courier() chiama il fattorino e due(codice) dice se quel compito aspetta ancora che
 * l'agente si liberi; arriving() dice se chi guida il piano sta arrivando di corsa.
 */
export class BossScenes {
  constructor(stage) {
    Object.assign(this, { stage, queue: [], current: null, leaveAt: 0, turn: 0, now: 0, errand: null })
  }

  add(e) {
    this.queue.push(e)
    // se c'è arretrato, il viavai dei foglietti è la prima cosa che si salta
    if (this.queue.length > 4) {
      const i = this.queue.findIndex(x => x.type === 'send' || x.type === 'delivery')
      this.queue.splice(Math.max(0, i), 1)
    }
  }
  /** Cambio di piano: qui non c'è più niente da finire. */
  reset() {
    Object.assign(this, { queue: [], current: null, leaveAt: 0, errand: null })
    this.turn++
  }
  update(now) {
    this.now = now
    if (this.current && (this.current.done || now > this.current.limit)) {
      this.current = null
      this.stage.phone('')
    }
    // chi guida il piano sta arrivando: il messaggio lo aspetta, e se è una telefonata il telefono squilla a vuoto
    if (!this.current && this.stage.arriving?.()) {
      const e = this.queue[0]
      if (e?.type === 'message' && !e.rung && variantOf(e.id).phone && !this.stage.boss() && this.stage.agent(e.to) === this.stage.lead()) {
        this.queue[0] = { ...e, rung: true }
        this.stage.phone('ring')
      }
      return
    }
    while (!this.current && this.queue.length) {
      const e = this.queue.shift(),
        scene = (this.current = { done: false, limit: now + LONGEST })
      if (
        !this[e.type]?.(e, () => {
          scene.done = true
        })
      )
        this.current = null
    }
    const o = this.errand
    if (o?.there && !o.courier.busy && !this.waiting) this.handOver(o)
    const boss = this.stage.boss()
    if (!this.current && boss && !boss.leaving && !boss.busy && this.leaveAt && now > this.leaveAt) this.goodbye(boss)
  }
  /** L'ultimo messaggio è arrivato su un altro piano: il capo prende l'ascensore appena ha finito qui. */
  called() {
    if (this.stage.boss()) this.leaveAt = Math.min(this.leaveAt || Infinity, this.now + 1)
  }

  /** Ferma quello che una figura stava recitando; i passi annullati del capo non lo fanno uscire. */
  free(actor) {
    if (actor === this.stage.boss()) this.turn++
    actor.skip()
    return actor
  }
  goodbye(boss, before = [], done) {
    this.leaveAt = 0
    const turn = this.turn
    boss.act([
      ...before,
      {
        pose: 'wave',
        ms: 1500,
        dir: 'down',
        run: () => {
          this.stage.joke(boss, 'bye')
          done?.()
        },
      },
      {
        pose: 'stand',
        ms: 50,
        run: () => {
          if (turn === this.turn) boss.leave()
        },
      },
    ])
  }
  /** Dove si mette il capo per parlare con qualcuno. */
  spotFor(actor) {
    return actor === this.stage.lead() ? { ...AT_REGIA, face: 'right' } : nearOf(actor.spot)
  }

  message(e, done) {
    const { stage } = this,
      target = stage.agent(e.to),
      here = stage.boss() && !stage.boss().leaving,
      v = variantOf(e.id)
    if (!target) return false
    if (v.phone && !here && target === stage.lead()) {
      this.free(target).act([
        { go: target.spot },
        { pose: 'stand', ms: e.rung ? 500 : 2400, dir: 'down', run: () => stage.phone('ring') },
        {
          pose: 'phone',
          ms: 4600,
          dir: 'down',
          run: () => {
            stage.phone('up')
            stage.dotsOnPhone()
          },
        },
        {
          pose: 'notes',
          ms: 1500,
          dir: 'down',
          run: () => {
            stage.phone('')
            done()
          },
        },
      ])
      return true
    }
    if (e.rung) stage.phone('')
    const boss = this.free(stage.enter()),
      spot = this.spotFor(target)
    this.leaveAt = 0
    boss.place(spot)
    boss.act([
      { go: spot },
      {
        pose: 'stand',
        ms: 4400,
        dir: spot.dir,
        face: spot.face ?? spot.dir,
        run: () => {
          stage.dots(boss)
          this.free(target).act([{ go: target.spot }, { pose: 'notes', ms: 4600, dir: 'down' }])
        },
      },
      {
        pose: 'nod',
        ms: 900,
        dir: spot.face ?? spot.dir,
        run: () => {
          done()
          if (v.after === 'leave') return this.goodbye(boss)
          this.leaveAt = this.now + PATIENCE[v.after]
          if (v.after === 'coffee') boss.place(AT_COFFEE)
        },
      },
    ])
    return true
  }

  reply(e, done) {
    const { stage } = this,
      from = stage.agent(e.from),
      boss = stage.boss(),
      here = boss && !boss.leaving,
      v = variantOf(e.id)
    if (!from) return false
    const isLead = from === stage.lead(),
      spot = this.spotFor(from)
    const nod = { pose: 'nod', ms: 1500 },
      coffee = v.coffee ? [{ go: AT_COFFEE }, { pose: 'tap', ms: 1500, dir: 'up' }, { pose: 'drink', ms: 5000, dir: 'down' }] : []
    if (here && Math.hypot(boss.x - spot.x, boss.y - spot.y) < 12) {
      this.leaveAt = 0
      this.free(from).act([
        { go: isLead ? HANDOVER : from.spot, hold: true },
        { pose: 'sheet', ms: 3200, dir: isLead ? 'left' : 'down', run: () => stage.dots(from) },
        {
          pose: 'stand',
          ms: 300,
          hold: null,
          run: () => {
            this.goodbye(this.free(boss), [{ ...nod, dir: spot.face ?? spot.dir }, ...coffee])
            done()
          },
        },
      ])
      return true
    }
    this.free(from).act([
      { go: from.spot },
      {
        pose: 'phone',
        ms: 4400,
        dir: 'down',
        run: () => {
          if (isLead) stage.phone('up')
          stage.dots(from)
          if (here)
            this.goodbye(this.free(boss), [
              { pose: 'phone', ms: 4200, dir: 'down' },
              { ...nod, dir: 'down' },
            ])
        },
      },
      {
        pose: 'stand',
        ms: 200,
        dir: 'down',
        run: () => {
          stage.phone('')
          done()
        },
      },
    ])
    return true
  }

  send(e, done) {
    const { stage } = this,
      from = stage.agent(e.from),
      to = stage.agent(e.to)
    if (!from || !to || from === to) return false
    const spot = nearOf(to.spot)
    if (variantOf(e.id).walk && to.home && from.settled && !stage.boss() && !stage.answering()) {
      from.act([
        { go: spot },
        { pose: 'stand', ms: 3400, dir: spot.dir, face: spot.face, run: () => stage.dots(from) },
        {
          pose: 'stand',
          ms: 100,
          run: () => {
            if (to.home) to.act([{ pose: 'nod', ms: 1200, dir: 'down' }])
            done()
          },
        },
      ])
      return true
    }
    from.act([
      { pose: 'wave', ms: 900, dir: 'down', run: () => stage.fly(from, to) },
      { pose: 'stand', ms: 1300, dir: 'down' },
      {
        pose: 'stand',
        ms: 50,
        run: () => {
          if (!to.walking) to.act([{ pose: 'sheet', ms: 1500, dir: 'down' }])
          done()
        },
      },
    ])
    return true
  }

  /** Il fattorino è arrivato, ma l'agente sta ancora finendo altro. */
  get waiting() {
    return !!this.errand?.there && this.errand.all.some(e => this.stage.due(e.id))
  }
  /** Scatta un'automazione: suona la sveglia e un fattorino porta il compito. Il capo non c'entra. */
  task(e, done) {
    const { stage } = this,
      to = stage.agent(e.to)
    if (!to) return false
    stage.ring(e)
    if (this.errand) {
      this.errand.all.push(e)
      return false
    }
    const spot = to === stage.lead() ? ERRAND_SPOT : nearOf(to.spot, 'right'),
      courier = stage.courier(),
      errand = (this.errand = { all: [e], to, courier, spot, there: false })
    courier.act([
      { go: spot, hold: true },
      {
        pose: 'sheet',
        ms: 900,
        dir: spot.dir,
        run: () => {
          errand.there = true
          done()
        },
      },
    ])
    courier.spot = spot
    return true
  }
  handOver({ to, courier, spot }) {
    this.errand = null
    courier.act([
      {
        pose: 'sheet',
        ms: 2200,
        dir: spot.dir,
        run: () => {
          this.stage.joke(courier, 'errand')
          if (!to.busy)
            to.act([
              { pose: 'nod', ms: 1000, dir: 'down' },
              { pose: 'notes', ms: 2600, dir: 'down' },
            ])
        },
      },
      { pose: 'stand', ms: 500, dir: spot.dir, hold: null },
      { pose: 'stand', ms: 50, run: () => courier.leave() },
    ])
  }

  /** Nasce un piano da questo: chi lo guida fa una copia di sé, che prende i documenti e va ad aprirlo. */
  fork(e, done) {
    const { stage } = this,
      lead = stage.lead()
    if (!lead) return false
    this.free(lead).act([
      { go: AT_COPIER, hold: true },
      { pose: 'tap', ms: 3400, dir: 'up', hold: null, run: () => stage.copier(true) },
      {
        pose: 'stand',
        ms: 3800,
        dir: 'left',
        run: () => {
          stage.copier(false)
          const copy = stage.copy(e)
          copy.place(COPY_OUT, true)
          copy.act([
            { pose: 'stand', ms: 2000, dir: 'down' },
            { pose: 'wave', ms: 2400, dir: 'down', run: () => stage.tellFork(copy, 'copied', e) },
            { pose: 'sheet', ms: 700, dir: 'down', hold: true },
            {
              pose: 'sheet',
              ms: 50,
              run: () => {
                copy.leave(true)
                done()
              },
            },
          ])
        },
      },
      { pose: 'nod', ms: 1500, dir: 'left' },
    ])
    return true
  }

  /** Un piano nato da questo si riunisce: chi lo guida porta la cartellina, la consegna e torna su. */
  merge(e, done) {
    const { stage } = this,
      lead = stage.lead()
    if (!lead) return false
    const guest = stage.visitor(e)
    guest.act([
      { go: DELIVERY_SPOT, hold: 'folder' },
      {
        pose: 'folder',
        ms: 4200,
        dir: DELIVERY_SPOT.dir,
        run: () => {
          stage.tellFork(guest, 'rejoins', e)
          if (!lead.walking) this.free(lead).act([{ go: lead.spot }, { pose: 'nod', ms: 1500, dir: 'down' }])
        },
      },
      {
        pose: 'stand',
        ms: 900,
        dir: DELIVERY_SPOT.dir,
        hold: null,
        run: () => {
          if (!lead.busy) lead.act([{ pose: 'folder', ms: 2600, dir: 'down' }])
        },
      },
      {
        pose: 'stand',
        ms: 50,
        run: () => {
          guest.leave()
          done()
        },
      },
    ])
    return true
  }
  /** Lo stesso, visto dal piano che si riunisce: chi lo guida scende con la cartellina e dopo un po' ritorna. */
  carry(e, done) {
    const { stage } = this,
      lead = stage.lead()
    if (!lead) return false
    this.free(lead).act([
      { pose: 'folder', ms: 2600, dir: 'down', hold: 'folder', run: () => stage.tellFork(lead, 'rejoins', e) },
      { go: DOOR },
      {
        pose: 'stand',
        ms: 9500,
        hold: null,
        hidden: true,
        run: () => {
          stage.carried(e)
          done()
        },
      },
      { go: lead.spot },
    ])
    return true
  }

  delivery(e, done) {
    const { stage } = this,
      from = stage.agent(e.from),
      to = stage.agent(e.to)
    if (!from || !to || from === to) return false
    const spot = to === stage.lead() ? { ...DELIVERY_SPOT } : nearOf(to.spot, 'right')
    from.act([
      { go: spot, hold: true },
      {
        pose: 'sheet',
        ms: 2600,
        dir: spot.dir,
        run: () => {
          stage.joke(from, 'delivery')
          to.act([{ pose: 'nod', ms: 2200, dir: 'down' }])
        },
      },
      { pose: 'stand', ms: 100, hold: null, run: done },
    ])
    return true
  }
}
