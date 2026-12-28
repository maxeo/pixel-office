// Lettura dei registri: solo funzioni pure, provate in parsers.test.mjs.

const escape = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Il nome della copia di lavoro in un percorso o in un comando, o null. `aliases` dà le copie fuori da worktrees:
 * nome di una cartella → copia (le cartelle di prova sotto scratchpad).
 */
export function copyIn(text, aliases = {}) {
  if (!text) return null
  // le copie fatte da T3 Code stanno un livello più giù, sotto la cartella del progetto
  const direct = (/[\\/]worktrees[\\/][^\\/]+[\\/](t3-[\w-]+)/.exec(text) ?? /[\\/]worktrees[\\/]([\w.-]+)/.exec(text))?.[1]
  if (direct) return direct
  for (const [folder, copy] of Object.entries(aliases))
    if (new RegExp(`(?:scratchpad/(?:[\\w.-]+/)?|^\\S*bash )${escape(folder)}/`).test(text + '/')) return copy
  return null
}

/** Opzioni di Gradle che non prendono un valore: la parola dopo può essere un compito. */
const FLAGS =
  /^(-[aqwidsSm]|--(continue|quiet|warn|info|debug|stacktrace|full-stacktrace|offline|rerun-tasks|refresh-dependencies|parallel|no-parallel|daemon|no-daemon|build-cache|no-build-cache|configuration-cache|no-configuration-cache|configure-on-demand|profile|scan|no-scan|dry-run|no-rebuild|continuous))$/
/** I compiti che si riconoscono, e che cosa fanno: codici da tradurre (vedi `say.build` in lang/). */
const TASKS = [
  [/^connected([A-Z]\w*)?$/, 'deviceTests'],
  [/^compile[A-Z]\w*$/, 'check'],
  [/^(test([A-Z]\w*)?|check)$/, 'unitTests'],
  [/^assemble\w*AndroidTest$/, 'testApp'],
  [/^assembleRelease$/, 'release'],
  [/^((assemble|install|package)([A-Z]\w*)?|build)$/, 'app'],
  [/^bundle([A-Z]\w*)?$/, 'bundle'],
  [/^lint([A-Z]\w*)?$/, 'lint'],
  [/^clean$/, 'clean'],
]
/**
 * Quello che si tiene degli argomenti di una build. I valori delle opzioni possono essere password: da qui non escono mai,
 * nemmeno accorciati o trasformati.
 * Escono solo i compiti riconosciuti; `key` li mette in fila con quanti filtri `--tests` ci sono, perché cambiano la durata.
 * `stored` si usa solo per rileggere una `key` dal disco, e dà la stessa `key`: il suo «filters:N» in una riga di comando vera
 * sarebbe il valore di qualcuno.
 */
export function readBuild(args, stored = false) {
  const names = [],
    does = [],
    words = (args ?? '').split(/\s+/).filter(Boolean)
  let filters = 0,
    other = false
  for (let i = 0; i < words.length; i++) {
    const word = words[i],
      kept = stored && /^filters:(\d+)$/.exec(word)
    if (kept) {
      filters += +kept[1]
      continue
    }
    if (word.startsWith('-')) {
      if (/^--tests(=|$)/.test(word)) filters++
      // tranne le opzioni che si sa essere da sole, la parola dopo può essere un valore; «-Pnome» e «-Dnome» il loro ce l'hanno
      // attaccato
      if (!word.includes('=') && !FLAGS.test(word) && !/^-[PD]./.test(word)) i++
      continue
    }
    const name = word.split(':').pop(),
      kind = TASKS.find(([pattern]) => pattern.test(name))?.[1]
    if (!kind) {
      other = true
      continue
    }
    if (!names.includes(name)) names.push(name)
    if (!does.includes(kind)) does.push(kind)
  }
  if (other) does.push('other')
  return {
    key: [...names, ...(other ? ['other'] : []), ...(filters ? [`filters:${filters}`] : [])].join(' '),
    text: [['build', does, filters > 0]],
    full: names.some(n => /^testDebugUnitTest$/.test(n)) && !filters,
  }
}

/**
 * Quello che serve sapere di un processo, ricavato dalla sua riga di comando; la riga non si conserva. `script` è il nome dello
 * script delle build.
 */
function readCommand(command, script, aliases) {
  const build = new RegExp(`^(?:\\S*/)?bash(?:\\.exe)? (?:\\S*/)?${escape(script)}(?:\\s+(.*))?$`).exec(command)
  const watching = !/^\S*bash(\.exe)? -c /.test(command) && !/logcat/.test(command),
    ports = watching ? [...new Set([...command.matchAll(/emulator-(\d+)/g)].map(m => m[1]))] : []
  return {
    build: build ? readBuild(build[1]) : null,
    copy: copyIn(command, aliases),
    ports,
    instrument: ports.length > 0 && command.includes('am instrument'),
    install: ports.length > 0 && /\binstall\b/.test(command),
  }
}
/** `ps -ef` di Git Bash: i comandi su più righe tengono solo la prima. */
export function parseProcesses(text, script = 'build.sh', aliases = {}) {
  const all = new Map()
  for (const line of text.split('\n')) {
    const m = /^\s*\S+\s+(\d+)\s+(\d+)\s+\S+\s+(?:\d\d:\d\d:\d\d|[A-Z][a-z]{2}\s+\d+)\s(.*)$/.exec(line)
    if (m) all.set(+m[1], { pid: +m[1], parent: +m[2], ...readCommand(m[3].trim(), script, aliases) })
  }
  return all
}
/** `ls -l /proc/<pid>/cwd`: la copia di lavoro in cui sta ogni processo; le altre cartelle non si conservano. */
export function parseFolders(text, aliases = {}) {
  const all = new Map()
  for (const m of text.matchAll(/\/proc\/(\d+)\/cwd -> (.+)/g)) {
    const copy = copyIn(m[2].trim(), aliases)
    if (copy) all.set(+m[1], copy)
  }
  return all
}
/** La copia di chi ha lanciato un processo: prima i comandi dal più vicino, poi le cartelle. */
export function copyOf(pid, processes, folders) {
  const line = []
  for (let p = processes.get(pid); p && line.length < 12; p = processes.get(p.parent)) line.push(p)
  return line.find(p => p.copy)?.copy ?? line.map(p => folders.get(p.pid)).find(Boolean) ?? null
}

/** Le righe di TestRunner del logcat (`-v epoch`) come eventi. */
export function parseTestLog(text) {
  const events = []
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+\.\d+)\s+\d+\s+\d+\s+\w\s+TestRunner\s*: (.*)$/.exec(line.trimEnd())
    if (!m) continue
    const at = Math.round(m[1] * 1000),
      t = m[2]
    let x
    if ((x = /^run started: (\d+) tests?/.exec(t))) events.push({ at, type: 'runStarted', total: +x[1] })
    else if (/^run finished: /.test(t)) events.push({ at, type: 'runFinished' })
    else if ((x = /^(started|finished|failed|ignored|assumption failed): (.+)\(([\w.$]+)\)$/.exec(t)))
      events.push({ at, type: x[1] === 'assumption failed' ? 'assumption' : x[1], name: x[2], className: x[3].split('.').pop() })
  }
  return events
}

/** Chi lancia una prova per volta fa tanti giri da uno: entro questo tempo sono la stessa sequenza. */
export const SEQUENCE_GAP = 120_000

export const newTracker = () => ({ run: null, sequence: null, finished: [] })

function closeSequence(t) {
  const s = t.sequence
  if (s?.done)
    t.finished.push({
      kind: 'sequence',
      start: s.start,
      end: s.last,
      done: s.done,
      failed: s.failed,
      names: s.names,
      className: s.className,
      copy: s.copy,
    })
  t.sequence = null
}

/** Chiude il giro aperto; `aborted` se non è arrivata la riga di fine. */
export function closeRun(t, at, aborted) {
  const r = t.run
  if (!r) return
  t.run = null
  if (r.total === 1) {
    const s = t.sequence
    s.last = at
    s.done++
    s.copy = r.copy ?? s.copy
    if (r.failed || aborted) {
      s.failed++
      if (r.current) s.names.push(r.current)
    }
  } else
    t.finished.push({
      kind: 'run',
      start: r.start,
      end: at,
      total: r.total,
      done: r.done,
      failed: r.failed,
      names: r.names,
      className: r.className,
      aborted: !!aborted,
      copy: r.copy,
    })
}

/** Aggiorna lo stato di un emulatore con gli eventi nuovi. */
export function track(t, events) {
  for (const e of events) {
    if (e.type === 'runStarted') {
      closeRun(t, t.run?.last ?? e.at, true)
      if (t.sequence && (e.total !== 1 || e.at - t.sequence.last > SEQUENCE_GAP)) closeSequence(t)
      if (e.total === 1) t.sequence ??= { start: e.at, last: e.at, done: 0, failed: 0, names: [], className: '', copy: null }
      t.run = { start: e.at, last: e.at, total: e.total, done: 0, failed: 0, names: [], current: '', className: '', copy: null }
      continue
    }
    const r = t.run
    if (!r) continue
    r.last = e.at
    if (e.name) {
      r.current = e.name
      r.className = e.className
      if (r.total === 1) t.sequence.className = e.className
    }
    if (e.type === 'finished' || e.type === 'ignored') r.done++
    else if (e.type === 'failed') {
      r.failed++
      r.names.push(e.name)
    } else if (e.type === 'runFinished') closeRun(t, e.at, false)
  }
  return t
}

/** Chiude la sequenza rimasta ferma. */
export function settle(t, now) {
  if (!t.run && t.sequence && now - t.sequence.last > SEQUENCE_GAP) closeSequence(t)
}

/** I controlli di una PR contati per esito. */
export function countChecks(rollup) {
  const c = { ok: 0, failed: 0, pending: 0 }
  for (const x of rollup ?? []) {
    const v = x.conclusion || x.state || x.status
    if (/^(SUCCESS|NEUTRAL|SKIPPED)$/.test(v)) c.ok++
    else if (/^(FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED|STARTUP_FAILURE|STALE)$/.test(v)) c.failed++
    else c.pending++
  }
  return c
}

/** Il passo di Gradle in corso, come codice da tradurre; vuoto se non dice niente a chi legge. */
export function describeStep(task) {
  // conta l'ordine: «packageDebugResources» prepara le risorse, «packageDebug» il pacchetto
  if (/^(lint|analyze)|LintModel$|LintVital/.test(task)) return 'quality'
  if (/^(minify|shrink|optimize|convertShrunk)/.test(task)) return 'shrink'
  if (/sign/i.test(task) && !/design/i.test(task)) return 'sign'
  if (/JavaRes|NativeLibs|JniLib|NativeSymbol|DebugSymbols|NativeDebugMetadata/.test(task)) return 'libraries'
  if (/dex|desugar/i.test(task)) return 'dex'
  if (
    /ArtProfile|StartupProfile|^compress|AppMetadata|DependencyData|ApkListing|ModuleMetadata/.test(task) ||
    /^(package|assemble|install)(?!.*Resources)/.test(task) ||
    /^bundle(?!.*(Classes|Jar))/.test(task)
  )
    return 'package'
  if (
    /^(ksp|kapt|hilt|compile|javaPreCompile|transform|bundle|jar$|classes$|check|collect|dataBinding)|Kotlin|Classes/.test(task)
  )
    return 'compile'
  if (/^test|UnitTest$/.test(task)) return 'runTests'
  if (/resource|assets|manifest|shaders|^(pre|generate|process|merge|map|parse|extract|create|write|copy)/i.test(task))
    return 'resources'
  return ''
}

/** La fase di un passo: quale delle quattro icone si accende. */
export const phaseOfStep = step =>
  ({
    quality: 'code',
    compile: 'code',
    resources: 'code',
    shrink: 'package',
    sign: 'package',
    libraries: 'package',
    dex: 'package',
    package: 'package',
    runTests: 'tests',
  })[step] ?? null

/** «gpu uso%, MB usati, MB totali»; totale 0 se la scheda usa la memoria del computer. */
export function parseGpu(line) {
  const m = /^gpu (\d+), (\d+), (\d+)/.exec(line)
  return m && { load: Math.min(100, +m[1]), used: m[2] / 1024, total: m[3] / 1024 }
}
