// Quando è partito qualcosa verso GitHub: lo dicono i registri che git tiene sul disco, senza rete e senza lanciare git. Ogni
// riga contiene anche nome ed email di chi ha scritto: da qui escono solo le ore.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Quello che è successo prima non si racconta: un registro fermo da più di così non si apre nemmeno. */
const RECENT = 10 * 60000
/** Una cartella senza git si ricerca solo dopo un po': può averlo ricevuto nel frattempo. */
const AGAIN = 60000
const readText = f => {
  try {
    return fs.readFileSync(f, 'utf8')
  } catch {
    return ''
  }
}

/** L'ora dell'ultimo push riuscito scritto in un registro, in millisecondi; null se non c'è. I fetch non contano. */
export function lastPush(log) {
  let last = null
  for (const [, seconds] of log.matchAll(/> (\d+) [+-]\d{4}\tupdate by push\r?$/gm)) last = Math.max(last ?? 0, seconds * 1000)
  return last
}
/** I nomi dei remoti che stanno su GitHub. Degli indirizzi, che possono contenere una chiave, non esce niente. */
export function githubRemotes(config) {
  const names = new Set()
  let remote = null
  for (const line of config.split('\n')) {
    const section = /^\s*\[(.*)\]\s*$/.exec(line)
    if (section) remote = /^remote "(.+)"$/.exec(section[1])?.[1] ?? null
    else if (remote && /^\s*(push)?url\s*=\s*"?([a-z+]+:\/\/)?([^/@\s]*@)?(ssh\.)?github\.com[:/]/i.test(line)) names.add(remote)
  }
  return [...names].filter(n => !n.split(/[\\/]/).includes('..'))
}
/** La cartella git comune di una cartella di lavoro: le copie (`worktree`) scrivono tutte lì. Null se non è un progetto git. */
export function gitFolderOf(folder) {
  const git = path.join(folder, '.git')
  try {
    if (fs.statSync(git).isDirectory()) return path.resolve(git)
  } catch {
    return null
  }
  const own = /^gitdir: (.+)/.exec(readText(git))?.[1].trim()
  if (!own) return null
  const dir = path.resolve(folder, own),
    common = readText(path.join(dir, 'commondir')).trim()
  return common ? path.resolve(dir, common) : dir
}
/**
 * La cartella git di un progetto, che può essere una sottocartella del repository: si sale come fa git. Ci si ferma alla
 * cartella personale: se è un repository, non è di tutti i progetti che ci stanno dentro. Una cartella di rete non si guarda,
 * perché da spenta fermerebbe il server.
 */
export function gitFolderAbove(folder, home = os.homedir()) {
  if (typeof folder !== 'string' || !path.isAbsolute(folder) || /^[\\/]{2}/.test(folder)) return null
  const start = path.resolve(folder)
  if (!fs.statSync(start, { throwIfNoEntry: false })?.isDirectory()) return null
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (dir !== start && path.relative(home, dir) === '') return null
    const git = gitFolderOf(dir)
    if (git || dir === path.dirname(dir)) return git
  }
}

/** L'ultimo push di ogni progetto, un giro per volta: si aprono solo i registri appena toccati. */
export class Pushes {
  constructor() {
    Object.assign(this, { last: new Map(), read: new Map(), folders: new Map(), missing: new Map() })
  }
  /**
   * La cartella git di una cartella di lavoro o, con `gitFolderAbove`, di un progetto. Quelle trovate non si cercano più, le
   * altre ogni tanto.
   */
  gitOf(folder, find = gitFolderOf, now = Date.now()) {
    const known = this.folders.get(folder)
    if (known || now - this.missing.get(folder) < AGAIN) return known ?? null
    let git = null
    try {
      git = find(folder)
    } catch {
      // una cartella che non si può leggere vale come una senza git; l'errore conterrebbe il percorso
    }
    if (git) this.folders.set(folder, git)
    else this.missing.set(folder, now)
    return git
  }
  /** Guarda le cartelle git date e ricorda l'ora dell'ultimo push di ognuna. */
  look(gits, now) {
    for (const git of this.last.keys()) if (!gits.has(git)) this.last.delete(git)
    for (const file of this.read.keys()) if (now - this.read.get(file) > RECENT) this.read.delete(file)
    for (const git of gits)
      for (const remote of githubRemotes(readText(path.join(git, 'config'))))
        this.walk(git, path.join(git, 'logs/refs/remotes', remote), now)
  }
  /** I rami con la barra nel nome sono cartelle dentro cartelle. */
  walk(git, dir, now) {
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const file = path.join(dir, e.name)
      if (e.isDirectory()) this.walk(git, file, now)
      else if (e.isFile()) {
        let time = 0
        try {
          time = fs.statSync(file).mtimeMs
        } catch {
          // sparito o vietato: si salta, senza un errore che direbbe il percorso
        }
        if (now - time > RECENT || this.read.get(file) === time) continue
        this.read.set(file, time)
        const at = lastPush(readText(file))
        if (at && now - at < RECENT) this.last.set(git, Math.max(this.last.get(git) ?? 0, at))
      }
    }
  }
}
