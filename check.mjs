// Le impostazioni di questo PC, controllate voce per voce: una voce del tipo sbagliato si mette da parte e si dice, il resto
// vale. Funzioni pure.

const text = x => typeof x === 'string',
  flag = x => typeof x === 'boolean',
  plain = x => !!x && typeof x === 'object' && !Array.isArray(x),
  texts = x => Array.isArray(x) && x.every(text)
export const isPlain = plain
/** Una porta vera, anche scritta fra virgolette. */
export const isPort = x => /^\d{1,5}$/.test(String(x)) && +x > 0 && +x < 65536

/** Tiene di `value` i campi di forma giusta; i percorsi degli altri finiscono in `wrong`. Le voci che non si conoscono passano. */
function keep(value, shape, wrong, at = '') {
  const out = {}
  for (const [key, x] of Object.entries(value)) {
    const rule = Object.hasOwn(shape, key) ? shape[key] : shape['*'],
      name = `${at}${key}`
    // una voce vuota vale come assente
    if (x === null) continue
    if (!rule) out[key] = x
    else if (typeof rule === 'function') rule(x) ? (out[key] = x) : wrong.push(name)
    else if (Array.isArray(rule)) {
      if (!Array.isArray(x)) wrong.push(name)
      else
        out[key] = x.flatMap((v, i) => (plain(v) ? [keep(v, rule[0], wrong, `${name}[${i}].`)] : (wrong.push(`${name}[${i}]`), [])))
    } else if (plain(x)) out[key] = keep(x, rule, wrong, `${name}.`)
    else wrong.push(name)
  }
  return out
}

const SETTINGS = {
  ...Object.fromEntries(
    ['language', 'person', 'registry', 'main', 'python', 'builds', 'buildScript', 'projectGit', 'repository'].map(k => [k, text]),
  ),
  port: isPort,
  limits: { folder: text, accounts: texts },
  floors: { '*': text },
  threads: { '*': text },
  moved: { '*': text },
  programs: { '*': text },
  computers: [{ id: text, name: text, host: text, folder: text, slots: texts, usual: Number.isFinite }],
}
const WORKER = { who: text, what: text, helper: text, lead: flag, folders: texts }

/** Le impostazioni buone e i nomi delle voci scartate. */
export function checkSettings(own) {
  const wrong = []
  return { good: keep(own, SETTINGS, wrong), wrong }
}
/** Lo stesso per workers.json: una cartella → chi ci lavora. */
export function checkWorkers(own) {
  const wrong = []
  return { good: keep(own, { '*': WORKER }, wrong), wrong }
}
