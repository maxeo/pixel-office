// Il giro dei dati: chiede, mostra, e se qualcosa va storto lo dice e continua a chiedere.
/**
 * `read` chiede lo stato, `show` lo mostra (o dice `false` se è ancora vuoto), `failed` riceve l'errore, l'ultimo stato
 * mostrato bene (o null) e se una risposta era arrivata. Qualunque cosa succeda il giro dopo riparte: una risposta che non si
 * riesce a usare non ferma la pagina.
 */
export function createFeed({ read, show, failed }) {
  let busy = false,
    good = null
  return async () => {
    if (busy) return
    busy = true
    let next = null
    try {
      next = await read()
      if ((await show(next)) !== false) good = next
    } catch (e) {
      failed(e, good, next !== null)
    } finally {
      busy = false
    }
  }
}
