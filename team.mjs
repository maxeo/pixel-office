// Chi c'è in squadra, da workers.json. Le chiavi sono le cartelle di lavoro; oltre a who e what una voce può avere:
//   "helper": "Nome corto"  la cartella è di un aiutante di who, che nell'ufficio ha il suo omino
//   "lead": true            chi coordina tutti; non è una cartella

const capital = t => t && t[0].toUpperCase() + t.slice(1)
const shortName = who => capital(who.replace(/^Agente\s+(della\s+|delle\s+|dei\s+|del\s+|di\s+)?|\s+agent$/gi, ''))

/** Persone in ordine: chi coordina, poi ogni agente principale seguito dai suoi aiutanti. */
export function buildTeam(workers) {
  const mains = new Map()
  const helpers = []
  for (const [copy, w] of Object.entries(workers ?? {})) {
    if (!w?.who) continue
    let m = mains.get(w.who)
    if (!m)
      mains.set(
        w.who,
        (m = { id: `agent:${w.who}`, name: w.who, short: shortName(w.who), what: [], role: 'main', parent: null, copies: [] }),
      )
    if (w.lead) {
      m.role = 'lead'
      m.what.push(w.what)
    } else if (w.helper)
      helpers.push({
        id: `copy:${copy}`,
        name: w.helper,
        short: capital(String(w.helper)),
        what: w.what ?? '',
        role: 'helper',
        parent: m.id,
        copies: [copy],
      })
    else {
      m.copies.push(copy)
      if (w.what) m.what.push(w.what)
    }
  }
  const lead = [...mains.values()].find(m => m.role === 'lead')
  const out = lead ? [lead] : []
  for (const m of mains.values()) {
    if (m !== lead) {
      m.parent = lead?.id ?? null
      out.push(m)
    }
    out.push(...helpers.filter(h => h.parent === m.id))
  }
  return out.map(m => ({ ...m, what: Array.isArray(m.what) ? m.what.filter(Boolean).join(', ') : m.what }))
}

/** L'ultimo commit scritto nel registro di HEAD di una cartella di lavoro, in millisecondi; null se non c'è. */
export function lastCommit(log) {
  const line = (log ?? '')
    .trimEnd()
    .split('\n')
    .findLast(l => /\tcommit( \(.*?\))?: /.test(l))
  const m = /> (\d+) [+-]\d{4}\t/.exec(line ?? '')
  return m ? m[1] * 1000 : null
}

/** I percorsi cambiati in `git status --porcelain -z`; di una rinomina conta il nome nuovo. */
export function changedPaths(text) {
  const parts = text.split('\0'),
    out = []
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].length < 4) continue
    out.push(parts[i].slice(3))
    if (/^[RC]|^.[RC]/.test(parts[i])) i++
  }
  return out
}
