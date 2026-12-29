// Il movimento degli omini: camminano al loro posto e recitano una breve scaletta quando succede qualcosa. Nessun disegno.
import { DOOR } from './plan.mjs'
import { findPath } from './path.mjs'

export const SPEED = 58 // pixel al secondo
/** Che cosa si fa una volta arrivati. */
const REST = {
  build: 'type',
  result: 'stand',
  test: 'tap',
  queue: 'stand',
  writing: 'type',
  follow: 'board',
  lead: 'type',
  answer: 'type',
  idle: 'drink',
  boss: 'drink',
  courier: 'sheet',
  asks: 'raise',
  error: 'think',
  waits: 'stand',
  work: 'type',
}
/** Come si lavora, secondo il tipo di operazione. */
const DOING = { read: 'board', think: 'think', agent: 'phone', browser: 'remote', wait: 'stand' }
const RATE = { type: 5, tap: 3, drink: 0.5, cheer: 5, angry: 6, notes: 4, wave: 5, nod: 4 }

export class Actor {
  constructor(id, start) {
    Object.assign(this, {
      id,
      x: start.x,
      y: start.y,
      dir: start.dir ?? 'down',
      path: [],
      spot: start,
      script: [],
      step: null,
      left: 0,
      walked: 0,
      clock: Math.random() * 9,
      hold: null,
      talking: 0,
      alert: 0,
      speed: SPEED,
      leaving: false,
      gone: false,
      /** Sta raccogliendo le sue cose: fra poco va via. */
      packing: false,
    })
  }

  get walking() {
    return this.path.length > 0
  }
  /** Scivola: si sposta senza camminare. */
  get sliding() {
    return !!this.step?.slide
  }
  get busy() {
    return this.step !== null || this.script.length > 0
  }
  /** È sceso a un altro piano, e sta per tornare. */
  get hidden() {
    return !this.walking && !!this.step?.hidden
  }
  /** Al suo posto, anche se sta esultando o si arrabbia. */
  get home() {
    return !this.walking && this.x === this.spot.x && this.y === this.spot.y
  }
  /** Al suo posto e senza niente da recitare. */
  get settled() {
    return this.home && !this.busy
  }

  /** Il posto dove deve stare; `now` ce lo mette subito. */
  place(spot, now) {
    const moved = this.spot.x !== spot.x || this.spot.y !== spot.y
    this.spot = spot
    if (now) {
      this.x = spot.x
      this.y = spot.y
      this.dir = spot.dir
      this.path = []
      return
    }
    if (moved && !this.busy) this.go(spot)
  }
  go(spot) {
    this.at = spot // dove sta andando, o dove si è fermato
    this.path = findPath(this, spot) ?? []
    if (!this.path.length) {
      this.x = spot.x
      this.y = spot.y
      this.dir = spot.dir
    }
  }
  /** Passa il capo: ci si raddrizza e si guarda da quella parte. */
  notice(x) {
    this.alert = 0.6
    this.alertDir = x > this.x + 4 ? 'right' : x < this.x - 4 ? 'left' : 'down'
  }
  leave(hold = null) {
    this.skip()
    this.hold = hold
    this.leaving = true
    this.spot = DOOR
    this.go(DOOR)
  }
  /**
   * Una scaletta di passi { go } o { pose, ms, dir, face }; `run` si esegue quando il passo comincia, `hold` mette in mano un
   * foglio, lo scatolone ('box'), la cartellina ('folder') o la tazza ('cup'); con `hidden` è fuori dalla stanza; `speed` cambia
   * il passo e `slide` lo fa scivolare fino a un punto mentre il passo dura.
   */
  act(steps) {
    this.script.push(...steps)
  }
  /** Fa subito quello che la scaletta avrebbe fatto, senza muoversi. */
  skip() {
    for (const s of [this.step, ...this.script])
      if (s && !s.done) {
        s.done = true
        s.run?.()
      }
    this.script = []
    this.step = null
    this.hold = null
  }

  /** Per quanti secondi parla: muove la bocca e guarda verso di noi. */
  talk(seconds) {
    this.talking = seconds
  }

  update(dt) {
    this.clock += dt
    this.talking = Math.max(0, this.talking - dt)
    this.alert = Math.max(0, this.alert - dt)
    if (this.walking) return this.walk(dt)
    if (this.leaving) {
      this.gone = true
      return
    }
    if (this.step) {
      this.left -= dt * 1000
      if (this.sliding) this.slip()
      if (this.left > 0) return
    }
    this.step = this.script.shift() ?? null
    if (this.step) {
      this.left = this.step.ms ?? 0
      if (this.step.dir) this.dir = this.step.dir
      if ('hold' in this.step) this.hold = this.step.hold
      if (this.step.speed) this.speed = this.step.speed
      if (this.sliding) this.from = { x: this.x, y: this.y }
      if (this.step.go) this.go(this.step.go)
      this.step.done = true
      this.step.run?.()
    } else if (this.x !== this.spot.x || this.y !== this.spot.y) this.go(this.spot)
  }
  /** Parte in fretta e si ferma piano. */
  slip() {
    const { slide, ms } = this.step,
      p = 1 - (Math.max(0, this.left) / ms) ** 2
    this.x = this.from.x + (slide.x - this.from.x) * p
    this.y = this.from.y + (slide.y - this.from.y) * p
  }
  walk(dt) {
    let rest = this.speed * dt
    this.walked += rest
    while (rest > 0 && this.path.length) {
      const p = this.path[0],
        dx = p.x - this.x,
        dy = p.y - this.y,
        far = Math.abs(dx) + Math.abs(dy)
      if (far) this.dir = dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
      if (far > rest) {
        this.x += Math.sign(dx) * rest
        this.y += Math.sign(dy) * rest
        return
      }
      this.x = p.x
      this.y = p.y
      rest -= far
      this.path.shift()
    }
    if (!this.path.length) {
      this.dir = (this.step?.go ?? this.spot).dir ?? 'down'
      this.clock = 0.2
    } // da qui si conta quello che fa al suo posto
  }

  /** Posa e fotogramma da disegnare. */
  look(work, still, operation) {
    if (this.walking) return { pose: this.hold === true ? 'sheet' : (this.hold ?? 'walk'), dir: this.dir, frame: Math.floor(this.walked / (this.speed > 150 ? 14 : 5)) % 4 }
    let pose = this.step?.pose ?? (this.settled ? (work === 'work' && DOING[operation]) || REST[work] : 'stand')
    if (pose === 'raise') return { pose: 'wave', dir: 'down', frame: still ? 0 : Math.floor(this.clock * 1.6) % 2 }
    if (pose === 'type' && this.dir !== 'down') pose = 'stand'
    if (this.talking && !this.walking && ['stand', 'type', 'tap', 'drink', 'board', 'remote'].includes(pose)) {
      const beat = still ? 0 : Math.floor(this.clock * 6)
      return { pose: 'talk', dir: this.step?.face ?? 'down', frame: (beat >> 2) % 2, talk: beat % 3 > 0 }
    }
    if (this.alert && !this.step && work === 'idle') return { pose: 'stand', dir: this.alertDir, frame: 0 }
    // al banco del caffè: di spalle prende la tazza, poi si gira verso di noi e beve
    if (pose === 'drink' && this.dir === 'up')
      return !still && this.clock % 16 < 1.8
        ? { pose: 'tap', dir: 'up', frame: 0 }
        : { pose, dir: 'down', frame: still ? 0 : Math.floor(this.clock * RATE.drink) % 2 }
    // la Regia che risponde: pensa, scrive, prende appunti
    if (work === 'answer' && pose === 'type') {
      const k = this.clock % 13
      pose = k < 5 ? 'think' : k < 10 ? 'type' : 'notes'
    }
    if (work === 'lead' && !this.step && this.clock % 14 > 9) pose = 'board'
    const rate = RATE[pose] * (this.alert && pose === 'type' ? 2 : 1),
      frame = still || !rate ? 0 : Math.floor(this.clock * rate) % 2
    if (pose === 'stand' || pose === 'board') return { pose, dir: this.dir, frame: !still && this.clock % 4 < 0.16 ? 'blink' : 0 }
    return { pose, dir: this.dir, frame }
  }
}
