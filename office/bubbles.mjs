// Dove mettere i fumetti perché non si coprano, in pixel della finestra.
const GAP = 6
const hit = (a, b) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP

/**
 * `seen` è la parte di stanza che si vede davvero: sul telefono scorre la pagina. `heads` sono i volti da non coprire, se si può. `items`: { x, y, w, h }, con x e y la punta. Rende { x, y, tail } nello
 * stesso ordine, o null se non c'è posto.
 */
export function placeBubbles(items, whole, heads = [], seen = whole) {
  const placed = []
  return items.map(b => {
    // chi è fuori dallo schermo parla dov'è: il suo fumetto non resta attaccato al bordo
    const bounds = b.y >= seen.y && b.y <= seen.y + seen.h && b.h + 8 < seen.h ? seen : whole
    const clampX = x => Math.max(bounds.x + 4, Math.min(bounds.x + bounds.w - b.w - 4, x))
    const top = bounds.y + 4,
      bottom = bounds.y + bounds.h - b.h - 4
    let best = null
    const shifts = [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.4, -1.4]
    for (let up = -7; up < 8; up++)
      for (const s of shifts) {
        const x = clampX(b.x - b.w / 2 + s * b.w),
          y = Math.max(top, Math.min(bottom, b.y - b.h - 8 - up * 22))
        const box = { x, y, w: b.w, h: b.h }
        if (placed.some(p => hit(p, box))) continue
        // sotto la testa si va solo se sopra è tutto preso
        const far =
          Math.abs(x + b.w / 2 - b.x) +
          Math.abs(b.y - 8 - y - b.h) * (up < 0 ? 4 : 1.2) +
          260 * heads.filter(o => o.x < x + b.w && x < o.x + o.w && o.y < y + b.h && y < o.y + o.h).length
        if (!best || far < best.far) best = { ...box, far }
      }
    if (!best) return null
    placed.push(best)
    return { x: best.x, y: best.y, tail: Math.max(12, Math.min(b.w - 12, b.x - best.x)) }
  })
}
