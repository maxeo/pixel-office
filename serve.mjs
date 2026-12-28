// Il servizio: solo letture, solo a chi apre la pagina da questo PC. Chi lo avvia gli dà i dati e le impostazioni.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { safe } from './cards.mjs'
import { T } from './lang/index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PAGES = { '/': 'office.html', '/office': 'office.html', '/cards.mjs': 'cards.mjs' }
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript' }
const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}
/** Il file di un indirizzo: la pagina e i suoi moduli, nient'altro. */
export const fileOf = p => PAGES[p] ?? (/^\/(office|lang)\/[a-z]+\.mjs$/.test(p) ? p.slice(1) : null)

/**
 * Se una richiesta viene da questo PC e da questa pagina. Ascoltare su 127.0.0.1 non basta: un sito può far puntare il proprio
 * nome a quell'indirizzo
 * (DNS rebinding) e leggere i dati come se fossero suoi, ma nell'intestazione Host resta il suo nome.
 */
export function allowed({ host, origin, 'sec-fetch-site': site }, port, pathname) {
  const names = ['127.0.0.1', 'localhost', '[::1]'].map(n => `${n}:${port}`)
  if (!names.includes(host?.toLowerCase())) return false
  if (origin !== undefined && !names.some(n => origin === `http://${n}`)) return false
  // i dati li chiede solo la pagina stessa, o chi scrive l'indirizzo a mano
  return pathname !== '/state.json' || site === undefined || site === 'same-origin' || site === 'none'
}

/** La lingua e il nome scelti nelle impostazioni arrivano alla pagina come attributi: così il primo testo è già giusto. */
const withSettings = (html, { language, person }) =>
  // con una funzione: in un testo «$'» vorrebbe dire «tutto quello che segue»
  html.replace('<html>', () => `<html data-language="${safe(language)}" data-person="${safe(person)}">`)

/** `state` dà il testo dei dati, `settings` le impostazioni di adesso. */
export function createServer(state, settings = () => ({})) {
  const server = http.createServer((request, response) => {
    const send = (code, type, text) =>
      response
        .writeHead(code, { 'content-type': `${type}; charset=utf-8`, ...HEADERS })
        .end(request.method === 'HEAD' ? undefined : text)
    const pathname = request.url.split('?')[0]
    if (!allowed(request.headers, server.address()?.port, pathname)) return send(403, 'text/plain', T.http.forbidden)
    if (!['GET', 'HEAD'].includes(request.method)) return send(405, 'text/plain', T.http.readOnly)
    if (pathname === '/state.json') return send(200, 'application/json', state())
    const file = fileOf(pathname)
    let text = null
    try {
      text = file && fs.readFileSync(path.join(HERE, file), 'utf8')
    } catch {
      /* tolto o in riscrittura: come se non ci fosse */
    }
    if (text) return send(200, TYPES[path.extname(file)], file.endsWith('.html') ? withSettings(text, settings()) : text)
    send(404, 'text/plain', T.http.missing)
  })
  return server
}
