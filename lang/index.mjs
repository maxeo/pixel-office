// La lingua della pagina. I testi stanno solo in it.mjs ed en.mjs, con le stesse chiavi; chi li usa legge `T`, che cambia con
// la lingua.
import { IT } from './it.mjs'
import { EN } from './en.mjs'

/** Il nome del progetto: a schermo viene solo da qui. */
export const NAME = 'Pixel Office'
export const LANGUAGES = { it: IT, en: EN }
export let T = IT
/** Il nome di chi scrive agli agenti, dalle impostazioni; vuoto se non c'è, e allora i testi restano neutri. */
export let person = ''
export function setLanguage(language, who = '') {
  T = LANGUAGES[language] ?? EN
  person = who
}

/** Un testo del server: una stringa così com'è (un nome), oppure pezzi [chiave, ...dati] da dire in questa lingua. */
export const words = x =>
  Array.isArray(x)
    ? x
        .map(([key, ...args]) => T.say[key]?.(...args) ?? '')
        .filter(Boolean)
        .join(' · ')
    : (x ?? '')

/**
 * Il titolo di chi guida un piano. Dipende solo dal codice della conversazione: non cambia con gli altri piani, coi riavvii o
 * con la lingua. Toccare il conto o la lunghezza dell'elenco cambierebbe i titoli di tutti.
 */
export function titleOf(id) {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return T.people.titles[((h ^ (h >>> 13)) >>> 0) % T.people.titles.length]
}

/** Lo stato del server coi testi in questa lingua. Il resto della pagina non sa che esistono i codici. */
export function translate(state) {
  const item = x => {
    const out = { ...x }
    for (const k of ['text', 'detail', 'note']) if (k in x) out[k] = words(x[k])
    if (x.unit) out.unit = T.units[x.unit] ?? ''
    if (x.where === '') out.where = T.cards.thisPc
    return out
  }
  const task = t => ({ ...t, project: t.project || T.people.noProject })
  const floor = f => ({
    ...f,
    project: f.project || T.people.noProject,
    tasks: (f.tasks ?? []).map(task),
    people: f.people.map(p => ({
      ...p,
      name: p.name || titleOf(f.id),
      short: p.short || p.name || titleOf(f.id),
    })),
  })
  const { tower } = state
  return {
    ...state,
    computers: state.computers.map(c => ({
      ...c,
      name: c.name || T.cards.thisPc,
      builds: c.builds.map(item),
      emulators: c.emulators.map(item),
    })),
    queue: state.queue.map(item),
    ending: state.ending.map(item),
    recent: state.recent.map(item),
    late: state.late.map(l => ({ ...l, name: words(l.name) })),
    tower: tower && { ...tower, floors: tower.floors.map(floor), lodge: (tower.lodge ?? []).map(task) },
  }
}

const query = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search)
/** Il collegamento all'altra pagina; una lingua scelta nell'indirizzo passa di là. */
export const link = path =>
  query.has('lang') ? `${path}${path.includes('?') ? '&' : '?'}lang=${encodeURIComponent(query.get('lang'))}` : path
/** Riempie i testi fissi: `data-t` è il contenuto, `data-t-label` e `data-t-title` gli attributi. */
export function fillPage() {
  const read = key => {
    const x = key.split('.').reduce((o, k) => o[k], T)
    return typeof x === 'function' ? x(person) : x
  }
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = read(e.dataset.t)
  for (const e of document.querySelectorAll('[data-t-label]')) e.setAttribute('aria-label', read(e.dataset.tLabel))
  for (const e of document.querySelectorAll('[data-t-title]')) e.title = read(e.dataset.tTitle)
  for (const e of document.querySelectorAll('a[href^="/"]')) e.setAttribute('href', link(e.getAttribute('href')))
}
if (typeof document !== 'undefined') {
  // prima l'indirizzo (?lang=en), poi le impostazioni, poi il browser; la Dimostrazione non usa il nome di nessuno
  const root = document.documentElement,
    wanted = [query.get('lang'), root.dataset.language, ...navigator.languages].map(l => (l ?? '').slice(0, 2).toLowerCase())
  const language = wanted.find(l => LANGUAGES[l]) ?? 'en'
  setLanguage(language, query.has('demo') ? '' : (root.dataset.person ?? ''))
  root.lang = language
}
