// I piani fermi da molto, che dal palazzo passano nella riga in basso: chi sono, e la scenetta con cui il portinaio li mette via.
// Solo conti; la stessa scena all'indietro è la riapertura. I disegni stanno in parcels.mjs.
import { floorView, isEmpty, peopleOf, placeBodies } from './scene.mjs'

/** Un piano vuoto si mette via dopo queste ore dall'ultima attività. */
export const REST_HOURS = 3
const REST = REST_HOURS * 3600000

/** Segna su ogni piano se è vuoto (`idle`): lo dice una volta sola per dato, e lo usano ordine e piani fermi. */
export function markIdle(raw) {
  for (const f of raw.tower?.floors ?? []) f.idle = emptyFloor(raw, f.id)
}
/** Lo stesso criterio della stanza vuota, guardando un piano da fuori. */
function emptyFloor(raw, id) {
  const state = floorView(raw, id)
  return isEmpty(state, placeBodies(state, peopleOf(state)))
}
/**
 * I piani da tenere nella riga in basso. Quello che si guarda (`current`) resta al suo posto; se sono fermi tutti resta anche il
 * più recente, così il palazzo non è mai vuoto.
 */
export function restingOf(raw, now, current) {
  const floors = raw?.tower?.floors ?? [],
    out = floors.filter(f => now - f.at > REST && (f.idle ?? emptyFloor(raw, f.id))),
    latest = out.length === floors.length && out.reduce((a, f) => (!a || f.at > a.at ? f : a), null)
  return new Set(out.filter(f => f !== latest && f.id !== current).map(f => f.id))
}

/** I momenti della scena, in millesimi di secondo: serranda giù, piano piegato in uno scatolone, arrivo alla riga, fine. */
export const FOLD = { shut: 1500, fold: 2200, slide: 3200, end: 3500 }
/** Quando se ne mettono via più insieme la scena intera è una: gli altri vanno più in fretta, uno dopo l'altro. */
export const HASTE = { pace: 2.5, step: 180, most: 1400 }

const clamp = x => Math.max(0, Math.min(1, x)),
  smooth = p => p * p * (3 - 2 * p),
  part = (t, from, to) => clamp((t - from) / (to - from)),
  mixed = (a, b, p) => a + (b - a) * p

/** Quanto è giù la serranda, da 0 a 1. */
export const shutAt = t => smooth(part(t, 600, 1350))
/** Quanto si è chiuso il posto del piano, da 0 a 1: si chiude quando lo scatolone è già piccolo. */
export const goneAt = t => smooth(part(t, 1850, 2800))
/** Quanta strada ha fatto lo scatolone verso la riga, da 0 a 1. */
export const wayAt = t => smooth(part(t, FOLD.fold, FOLD.slide))

const FEET = 41,
  BOX = { x: 2, w: 30, h: 24, base: 44 }
/**
 * Lo scatolone: largo come il piano, poi sempre più piccolo dentro il vano dell'ascensore; alla fine scende dietro la riga.
 * `tall` è l'altezza del piano, `bottom` il bordo sotto cui non si vede più.
 */
export function boxAt(t, tall, bottom) {
  if (t < FOLD.shut) return null
  const s = smooth(part(t, FOLD.shut, FOLD.fold)),
    h = mixed(tall, BOX.h, s),
    base = mixed(mixed(tall, BOX.base, s), bottom, wayAt(t)) + 62 * part(t, FOLD.slide, FOLD.end)
  return { x: mixed(0, BOX.x, s), y: base - h, w: mixed(264, BOX.w, s), h, folded: s }
}
/** Il portinaio: esce dall'ascensore, tira giù la serranda, salta sullo scatolone e ci scende a cavalluccio. */
export function porterAt(t, tall, bottom, back) {
  const at = 58
  if (t < 450) return { x: mixed(16, at, t / 450), y: FEET, pose: 'walk', dir: back ? 'left' : 'right', frame: Math.floor(t / 90) % 4 }
  if (t < 1400) {
    const pull = shutAt(t)
    return { x: at, y: FEET, pose: 'wave', dir: 'right', frame: Math.floor(t / 160) % 2, cord: t > 520 && t < 1380 ? pull : undefined }
  }
  if (t < FOLD.shut) return { x: at, y: FEET, pose: 'stand', dir: 'down', frame: 0 }
  const b = boxAt(t, tall, bottom),
    p = part(t, FOLD.shut + 100, FOLD.fold)
  return {
    x: mixed(at, BOX.x + BOX.w / 2, smooth(p)),
    y: (p < 1 ? mixed(FEET, BOX.base - BOX.h, smooth(p)) - 13 * Math.sin(Math.PI * p) : b.y) + 2,
    pose: p > 0 && p < 1 ? 'cheer' : 'stand',
    dir: 'down',
    frame: 0,
  }
}
