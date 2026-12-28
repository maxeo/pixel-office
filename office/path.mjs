// Il percorso più corto sulla griglia (A*), in quattro direzioni e con poche curve.
import { COLS, GRID, ROWS, TILE } from './plan.mjs'

const TURN = 0.4
const tile = p => ({
  c: Math.min(COLS - 1, Math.max(0, Math.floor(p.x / TILE))),
  r: Math.min(ROWS - 1, Math.max(0, Math.floor(p.y / TILE))),
})
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

/**
 * I punti da toccare per andare da `from` a `to`, senza la partenza: solo tratti dritti.
 * Null se non si arriva. Partenza e arrivo valgono anche se il loro quadretto è occupato.
 */
export function findPath(from, to, grid = GRID, cols = COLS, rows = ROWS) {
  const a = tile(from),
    b = tile(to),
    goal = b.r * cols + b.c,
    start = a.r * cols + a.c
  const cost = new Map([[start, 0]]),
    came = new Map(),
    way = new Map(),
    open = [{ id: start, f: 0 }],
    closed = new Set()
  while (open.length) {
    let best = 0
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i
    const { id } = open.splice(best, 1)[0]
    if (id === goal) return corners(goal, came, cols, from, to)
    if (closed.has(id)) continue
    closed.add(id)
    const c = id % cols,
      r = (id - c) / cols
    STEPS.forEach(([dc, dr], d) => {
      const nc = c + dc,
        nr = r + dr,
        next = nr * cols + nc
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || (grid[next] && next !== goal) || closed.has(next)) return
      const g = cost.get(id) + 1 + (way.has(id) && way.get(id) !== d ? TURN : 0)
      if (g >= (cost.get(next) ?? Infinity)) return
      cost.set(next, g)
      came.set(next, id)
      way.set(next, d)
      open.push({ id: next, f: g + Math.abs(nc - b.c) + Math.abs(nr - b.r) })
    })
  }
  return null
}

function corners(goal, came, cols, from, to) {
  const ids = [goal]
  while (came.has(ids[0])) ids.unshift(came.get(ids[0]))
  const points = ids.map(id => ({ x: (id % cols) * TILE + 4, y: Math.floor(id / cols) * TILE + 7 }))
  // il primo e l'ultimo tratto partono e arrivano al punto esatto, sempre in linea retta
  const out = []
  let last = { x: from.x, y: from.y }
  const add = p => {
    if (p.x !== last.x || p.y !== last.y) out.push((last = p))
  }
  for (const p of points) {
    if (p.x !== last.x && p.y !== last.y) add({ x: p.x, y: last.y })
    add(p)
  }
  if (to.x !== last.x) add({ x: to.x, y: last.y })
  if (to.y !== last.y) add({ x: to.x, y: to.y })
  return out.filter((p, i) => {
    const before = out[i - 1] ?? from,
      after = out[i + 1]
    return !after || !((before.x === p.x && p.x === after.x) || (before.y === p.y && p.y === after.y))
  })
}
