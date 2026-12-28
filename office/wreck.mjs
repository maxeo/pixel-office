// Lo smantellamento di un piano: che cosa succede a ogni istante, dalle luci spente all'ultima polvere. Solo conti, niente
// disegni: la stessa scena si può guardare anche all'indietro, se la conversazione riapre.
//
// Le misure sono quelle di un piano largo 264, con le finestre nei primi 44 pixel e la targa sotto.

export const WIDE = 264
/** I momenti della scena, in millesimi di secondo. La versione breve comincia da `short`, quando arriva la gru. */
export const AT = { dark: 500, stop: 3300, short: 3500, crane: 3700, hit: 5150, gone: 5900, land: 6350, calm: 6650, end: 7400 }
/** Quanto si va più in fretta all'indietro, quando gli operai rimettono a posto. */
export const UNDO = 3
/** Fra un colpo e l'altro, quando si chiudono più piani insieme; oltre `most` si comincia tutti. */
export const LATER = { step: 350, most: 2100 }

const clamp = x => Math.max(0, Math.min(1, x)),
  smooth = p => p * p * (3 - 2 * p),
  part = (t, from, to) => clamp((t - from) / (to - from)),
  mixed = (a, b, p) => a + (b - a) * p

/** Quanto è venuto giù quello che stava sopra, da 0 a 1: cade, e rimbalza una volta sola. */
export const fallOf = t =>
  t < AT.land ? part(t, AT.gone, AT.land) ** 2 : 1 - 0.13 * Math.sin(Math.PI * part(t, AT.land, AT.calm)) * (t < AT.calm ? 1 : 0)
/** Caduti i piani, in cima resta un vuoto: il palazzo intero torna su piano. */
export const riseOf = t => smooth(part(t, AT.calm, AT.end))
/** Dov'è il piano colpito: di lato, prima un po' in su e poi in giù. Null finché sta al suo posto. */
export function flightOf(t) {
  if (t < AT.hit) return null
  // un attimo fermi: il colpo si sente di più
  const p = part(t, AT.hit + 70, AT.gone)
  return { x: -6 - 330 * p ** 1.35, y: -9 * Math.sin(Math.PI * Math.min(1, p * 1.15)), turn: -8 * p, gone: p >= 1 }
}

/** Le finestre, da sinistra: a che ora ognuna non c'è più. La terza e la seconda le porta via un operaio. */
const WINDOW_GONE = [3150, 2500, 1500, 2350, 1750]
export const windowsAt = t => WINDOW_GONE.map(at => t >= at)
/** Le picconate, e fin dove arriva il muro dopo ognuna. */
const PICKS = [1350, 1750, 2150, 2550, 2950]
const EDGES = [WIDE, 254, 244, 234, 224, 214]
export const edgeAt = t => EDGES[PICKS.filter(at => t >= at).length]

const FEET = 41
const walk = (t, from, to, a, b) => ({
  x: mixed(a, b, part(t, from, to)),
  y: FEET,
  pose: 'walk',
  dir: b > a ? 'right' : 'left',
  frame: Math.floor(t / 90) % 4,
})
const stay = (x, dir, pose = 'stand', more) => ({ x, y: FEET, dir, pose, frame: 0, ...more })

/** Chi picconando butta giù il muro di destra. */
function picker(t) {
  if (t < 400 || t > 4050) return null
  if (t < 1200) return walk(t, 400, 1200, -16, 238)
  if (t >= AT.stop + 100) return walk(t, AT.stop + 100, 4050, 196, -16)
  const edge = edgeAt(t),
    next = PICKS.find(at => at > t),
    // il piccone sale piano e scende di colpo
    down = next === undefined ? 0 : clamp((t - (next - 90)) / 90),
    just = PICKS.some(at => t >= at && t - at < 130)
  return stay(edge - 20, 'right', next || just ? 'wave' : 'stand', { pick: just ? 1 : down })
}
/** Chi porta via le finestre: due viaggi. */
function carrier(t) {
  const trips = [
    [600, 1500, 2100, 168],
    [2150, 2500, 3300, 130],
  ]
  for (const [i, [come, take, out, x]] of trips.entries()) {
    if (t < come || t > out) continue
    if (t < take - 200) return walk(t, come, take - 200, -16, x)
    if (t < take) return stay(x, 'right', 'lift')
    return { ...walk(t, take, out, x, -16), load: i ? 'plant' : 'window' }
  }
  return null
}
/** Chi si gode il lavoro degli altri, col caffè. Si accorge tardi della palla, e finisce per cavalcarla. */
function idler(t) {
  if (t < 900 || t > AT.gone + 200) return null
  if (t < 1700) return { ...walk(t, 900, 1700, -16, 96), cup: true }
  if (t < 3050) return stay(96, 'right', 'drink', { frame: Math.floor(t / 450) % 2, cup: true })
  if (t < 3800) return { ...walk(t, 3050, 3800, 96, 238), cup: true }
  if (t < 4250) return stay(238, 'left', 'drink', { frame: Math.floor(t / 300) % 2, cup: true })
  if (t < 4550) return stay(238, 'right', 'stand', { y: FEET - 7 * Math.sin(Math.PI * part(t, 4250, 4450)), fear: true })
  const b = ballAt(t)
  // la palla gli arriva sotto: lui salta, e ci resta a cavalcioni
  if (t < 4980 || (t < AT.hit && b.x > 238))
    return stay(238, 'down', 'cheer', { y: FEET - 13 * smooth(part(t, 4850, 5040)), fear: t < 4850, frame: t < 4850 ? Math.floor(t / 110) % 2 : 0 })
  return b && { x: b.x, y: b.y - 1, dir: 'down', pose: 'cheer', frame: 0, rides: true }
}
/** Chi comanda: alza la paletta e se ne va. */
function foreman(t) {
  if (t < 2700 || t > 4350) return null
  if (t < AT.stop) return walk(t, 2700, AT.stop - 100, -16, 58)
  if (t < 3850) return stay(58, 'right', 'wave', { frame: 0, paddle: true })
  return { ...walk(t, 3850, 4350, 58, -16), paddle: true }
}
/** Chi c'è in scena, da dietro a davanti. */
export const crewAt = t =>
  Object.entries({ foreman, carrier, picker, idler }).flatMap(([who, at]) => {
    const a = at(t)
    return a ? [{ who, ...a }] : []
  })

const ROPE = 25,
  BEAM = 5
/** La palla: entra, dondola, prende la rincorsa, colpisce e se ne torna via. `beam` è dove finisce il braccio della gru. */
export function ballAt(t) {
  if (t < AT.crane || t > AT.gone + 200) return null
  let x, lean
  if (t < 4250) {
    const p = smooth(part(t, AT.crane, 4250))
    x = mixed(306, 262, p)
    lean = 0.85 - 1.15 * p
  } else if (t < 4760) {
    const p = smooth(part(t, 4250, 4650))
    x = mixed(262, 264, p)
    lean = mixed(-0.3, 1.2, p)
  } else if (t < AT.hit) {
    const p = part(t, 4760, AT.hit) ** 1.8
    x = mixed(264, 233, p)
    lean = mixed(1.2, -0.55, p)
  } else {
    const p = part(t, AT.hit + 70, AT.gone + 200)
    x = mixed(233, 325, p ** 1.7)
    lean = -0.55 + 1.3 * Math.sin((Math.PI / 2) * Math.min(1, p * 1.6))
  }
  return { x: x + ROPE * Math.sin(lean), y: BEAM + ROPE * Math.cos(lean), beam: x, top: BEAM }
}
/** La tazza di chi si è spaventato: vola via e si rompe per terra. */
export function cupAt(t) {
  const s = (t - 4250) / 1000
  return s < 0 || s > 0.62 ? null : { x: 228 - 62 * s, y: 24 - 95 * s + 200 * s * s, turn: s * 13 }
}
/** Le transenne: scendono all'inizio e volano via col colpo. */
export function fencesAt(t) {
  if (t < 250 || t > AT.gone) return []
  const down = part(t, 250, 480) ** 2,
    off = part(t, AT.hit, AT.gone)
  return [18, 238].map((x, i) => ({ x: x - off * (60 + 170 * i), y: 47 - 26 * (1 - down) - 34 * Math.sin(Math.PI * off), turn: off * (i ? 5 : 3) }))
}

/** Un numero sempre uguale per lo stesso pezzo, da 0 a 1. */
const chance = n => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
/** I calcinacci: del piccone, delle finestre che cadono e del colpo. `kind` sceglie il colore. */
export function bitsAt(t, tall) {
  const out = []
  const burst = (at, n, x, y, wide, force, life, kinds) => {
    const age = t - at
    if (age < 0 || age > life) return
    for (let i = 0; i < n; i++) {
      const r = k => chance(at + i * 7.3 + k),
        s = age / 1000,
        px = x + (r(1) - 0.5) * wide + (r(2) - 0.62) * force * s,
        py = y + (r(3) - 0.5) * 22 - (0.25 + r(4)) * force * 0.55 * s + 330 * s * s
      if (py < tall) out.push({ x: px, y: py, size: r(5) > 0.6 ? 4 : r(5) > 0.25 ? 3 : 2, kind: kinds[i % kinds.length] })
    }
  }
  PICKS.forEach((at, i) => burst(at, 7, EDGES[i] - 4, 24, 8, 90, 480, ['wall', 'ink', 'wall']))
  for (const [i, at] of WINDOW_GONE.entries()) if (![1, 2].includes(i)) burst(at, 6, 92 + i * 38, 22, 26, 50, 520, ['glass', 'frame'])
  burst(4870, 5, 189, 38, 6, 60, 300, ['frame', 'glass'])
  burst(AT.hit, 34, 190, 24, 90, 260, 800, ['wall', 'frame', 'ink', 'wall', 'yellow'])
  return out
}
/** Gli sbuffi di polvere: dove si piccona, dove si colpisce e dove atterrano i piani di sopra. */
export function dustAt(t, tall) {
  const out = []
  const puff = (at, life, x, y, big, drift, i) => {
    const p = (t - at) / life
    if (p >= 0 && p < 1) out.push({ x: x + drift * smooth(p), y: y - 5 * p, r: big * Math.min(0.5 + p * 2, 1, (1 - p) * 1.9) })
  }
  PICKS.forEach((at, i) => [0, 1].forEach(k => puff(at, 520, EDGES[i] - 4 + k * 7, 36, 5, k ? 9 : -9, i + k)))
  for (let i = 0; i < 7; i++) puff(AT.hit + i * 18, 650, 218 - i * 5, 12 + 26 * chance(i), 9, 16 - 34 * chance(i + 9), i)
  for (let i = 0; i < 26; i++)
    puff(AT.land + 60 * chance(i), 420 + 380 * chance(i + 3), 264 * chance(i * 1.7 + 2), tall + 5 + 6 * chance(i + 8), 3 + 7 * chance(i + 5) ** 2, 34 * (chance(i * 1.7 + 2) - 0.5), i)
  return out
}
