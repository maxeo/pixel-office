// I disegni tenuti da parte: dove stanno e quando si buttano.
/**
 * Un disegno tenuto da parte. Sta nella memoria normale e non sulla scheda grafica (è quello che ottiene
 * `willReadFrequently`): lì il browser può perderlo, e la copia verrebbe vuota.
 */
export function picture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw?.(canvas.getContext('2d', { willReadFrequently: true }))
  return canvas
}

const drops = []
/** Ogni raccolta di disegni dice qui come si svuota. */
export const onForget = drop => drops.push(drop)
/** Butta tutti i disegni tenuti da parte: il prossimo fotogramma li rifà. */
export const forget = () => drops.forEach(drop => drop())
