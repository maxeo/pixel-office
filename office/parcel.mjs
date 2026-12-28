// Qualcosa è stato pubblicato su GitHub: un pacco si chiude, si gonfia un palloncino e se ne va dal soffitto. Non lo porta
// nessuno, perché git non dice chi è stato. Nessun disegno.
import { DISPATCH } from './plan.mjs'

/** I tempi, in secondi: arriva il pacco, si gonfia il palloncino, sale. */
export const PACK = 0.7,
  INFLATE = 0.9,
  RISE = 3.6
const LENGTH = PACK + INFLATE + RISE,
  /** Quando parla: il palloncino è già più in alto del fumetto. */
  TELL = PACK + INFLATE + 1.7,
  /** Altri push entro questo tempo dall'ultima partenza sono la stessa notizia. */
  TOGETHER = 30,
  /** Se in tanti secondi non c'è posto per il fumetto, lo si dice e basta. */
  PATIENCE = 20

/** `stage`: blocked() se conviene aspettare, tell() lo dice nel fumetto, calm() se si vuole meno movimento. */
export class Parcel {
  constructor(stage) {
    Object.assign(this, { stage, born: null, told: false, since: null, last: -Infinity, now: 0 })
  }
  /** Un push appena visto. Quelli vicini fanno una scena sola. */
  add(now) {
    if (now - this.last < TOGETHER || this.since !== null) return
    this.since = now
    this.update(now)
  }
  update(now) {
    this.now = now
    if (this.since !== null) {
      const plain = this.stage.calm() || now - this.since > PATIENCE
      if (!plain && this.stage.blocked()) return
      this.since = null
      this.last = now
      if (plain) return this.stage.tell()
      this.born = now
      this.told = false
    }
    if (this.born === null) return
    if (!this.told && now - this.born >= TELL) {
      this.told = true
      this.stage.tell()
    }
    if (now - this.born >= LENGTH) this.born = null
  }
  /** Cambiando piano o dopo un vuoto non resta niente da finire. */
  drop() {
    this.born = this.since = null
  }
  get flying() {
    return this.born !== null
  }
  /** Dov'è adesso: quanto è pronto il pacco, quanto è gonfio il palloncino, di quanto è salito. */
  get look() {
    if (!this.flying) return null
    const age = this.now - this.born,
      part = (from, time) => Math.max(0, Math.min(1, (age - from) / time)),
      up = part(PACK + INFLATE, RISE)
    return {
      box: part(0, PACK),
      balloon: part(PACK, INFLATE),
      x: DISPATCH.x + Math.round(Math.sin(up * 7) * 4),
      y: DISPATCH.y - Math.round(up ** 1.35 * (DISPATCH.y + 8)),
      up,
    }
  }
}
