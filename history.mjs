// La storia: le cose finite, quanto durano le build e quante prove avevano l'ultima volta. Sta in un file solo, su questo PC.
import fs from 'node:fs'
import path from 'node:path'
import { readBuild } from './parsers.mjs'

const KEEP = 60
/**
 * Una storia letta dal disco: le chiavi passano di nuovo da `readBuild`, così un file di prima perde i valori delle opzioni e
 * tiene le durate.
 */
export function cleanHistory(raw) {
  const keys = table =>
    Object.fromEntries(
      Object.entries(table ?? {})
        .filter(([, n]) => Number.isFinite(n))
        .map(([k, n]) => [k === 'full' ? k : readBuild(k, true).key, n]),
    )
  const text = x => (x.kind === 'build' && !Array.isArray(x.text) ? [['build', []]] : x.text)
  return {
    recent: (Array.isArray(raw?.recent) ? raw.recent : []).map(x => ({ ...x, text: text(x) })),
    durations: keys(raw?.durations),
    testTotals: keys(raw?.testTotals),
  }
}

export class History {
  constructor(file) {
    let text = null,
      raw = null
    this.file = file
    try {
      raw = JSON.parse((text = fs.readFileSync(file, 'utf8')))
    } catch {
      /* la prima volta non c'è */
    }
    const { recent, ...rest } = cleanHistory(raw)
    Object.assign(this, rest, { recent: [], changed: false })
    // ripassa le cose salvate con la regola di `remember`: dei doppioni resta il primo
    for (const x of recent.sort((a, b) => a.start - b.start)) this.remember(x)
    // si riscrive subito solo se la pulizia ha cambiato qualcosa
    this.changed = text !== null && text !== this.text()
  }
  text() {
    return JSON.stringify({ recent: this.recent, durations: this.durations, testTotals: this.testTotals })
  }
  remember(item) {
    // dopo un riavvio il logcat si rilegge, e lo stesso giro può cominciare da una riga diversa
    if (
      this.recent.some(x => x.id === item.id || (item.port && x.port === item.port && x.start < item.end && item.start < x.end))
    )
      return
    this.recent = [...this.recent, item].sort((a, b) => b.end - a.end).slice(0, KEEP)
    this.changed = true
  }
  /** Una build riuscita: quanto è durata e quante prove ha fatto. */
  learn(build, time, tests) {
    this.durations[build.key] = time
    if (tests) this.testTotals[build.full ? 'full' : build.key] = tests
    this.changed = true
  }
  last(build) {
    return this.durations[build.key]
  }
  tests(build) {
    return this.testTotals[build.full ? 'full' : build.key]
  }
  save() {
    if (!this.changed) return
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    fs.writeFileSync(`${this.file}.tmp`, this.text())
    fs.renameSync(`${this.file}.tmp`, this.file)
    this.changed = false
  }
}
