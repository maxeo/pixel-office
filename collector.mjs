// La raccolta: build, emulatori, PR, registro di T3 Code e consumi diventano lo stato che la pagina legge. Solo letture.
// Un solo ciclo per tutti: le schede aperte leggono l'ultimo dato, non fanno partire niente.
import net from 'node:net'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { checkSettings, checkWorkers, isPlain } from './check.mjs'
import { buildTeam, changedPaths, lastCommit } from './team.mjs'
import { T } from './lang/index.mjs'
import { History } from './history.mjs'
import { NO_PROJECT, Registry, Wakes, buildFloors, limitsOf } from './registry.mjs'
import { Pushes, gitFolderAbove } from './pushes.mjs'
import {
  ProcessReader,
  REMOTE_PROCESSES,
  buildCopies,
  buildsOf,
  copiesNamed,
  emulatorsOf,
  mentionsOf,
  parseWindows,
  resolveCopy,
} from './running.mjs'
import {
  closeRun,
  copyIn,
  copyOf,
  countChecks,
  describeStep,
  phaseOfStep,
  newTracker,
  parseFolders,
  parseProcesses,
  parseTestLog,
  settle,
  parseGpu,
  track,
} from './parsers.mjs'

const readText = f => {
  try {
    return fs.readFileSync(f, 'utf8')
  } catch {
    return null
  }
}
const list = d => {
  try {
    return fs.readdirSync(d)
  } catch {
    return []
  }
}
const mtime = f => {
  try {
    return fs.statSync(f).mtimeMs
  } catch {
    return 0
  }
}
// il Blocco note e PowerShell mettono spesso un segno invisibile (BOM) all'inizio: non è un errore
const parse = t => {
  try {
    return JSON.parse(t.replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
}

// ---- impostazioni: tutto quello che riguarda questo PC sta in settings.json, che non va su GitHub

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  HOME = os.homedir().replaceAll('\\', '/')
/** Un percorso delle impostazioni: `~/` è la cartella di chi usa il PC. */
const place = p => (p?.startsWith?.('~/') ? `${HOME}/${p.slice(2)}` : (p ?? ''))
const REGISTRY = '~/.t3/userdata/statev2.sqlite',
  CACHES = '~/.t3/caches',
  ACCOUNTS = ['claudeAgent', 'codex', 'opencode', 'antigravity', 'cursor', 'grok']
/**
 * Le impostazioni, con quello che manca già deciso. Senza file, o senza la voce, si guarda dove T3 Code tiene i suoi dati; una
 * voce vuota spegne quella parte.
 * Un file scritto male non si indovina: valgono quelle di prima, o niente, e `broken` lo fa dire alla pagina. Se è sbagliata
 * solo qualche voce, si scarta quella: i nomi vanno in `wrong`.
 */
export function readSettings(file, before) {
  const text = readText(file),
    found = text === null ? {} : parse(text),
    time = mtime(file)
  if (!isPlain(found)) {
    console.error(T.console.settings)
    return { ...(before ?? { registry: '', limits: { folder: '', accounts: [] } }), broken: true, wrong: [], time }
  }
  const { good: own, wrong } = checkSettings(found)
  if (wrong.length) console.error(T.console.wrong('settings.json', wrong.join(', ')))
  const accounts = own.limits?.accounts
  return {
    ...own,
    broken: false,
    wrong,
    time,
    registry: place(own.registry ?? (mtime(place(REGISTRY)) ? REGISTRY : '')),
    limits: {
      folder: place(own.limits?.folder ?? CACHES),
      accounts: Array.isArray(accounts) ? accounts : ACCOUNTS,
      chosen: Array.isArray(accounts),
    },
  }
}

/** Un comando esterno con un tempo massimo; `input` va sullo standard input. */
function runProgram(file, args, { timeout, input, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const out = []
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('timeout'))
    }, timeout)
    child.stdout.on('data', d => out.push(d))
    child.stdin.on('error', () => {})
    child.on('error', e => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', code => {
      clearTimeout(timer)
      code === 0 ? resolve(Buffer.concat(out).toString('utf8')) : reject(new Error(`exit ${code}`))
    })
    child.stdin.end(input ?? '')
  })
}

/** Un comando su un emulatore parlando direttamente col server adb: niente processi, e il server non si avvia mai da qui. */
function adbShell(port, command) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(5037, '127.0.0.1')
    let buffer = Buffer.alloc(0),
      step = 0
    const send = t => socket.write(Buffer.byteLength(t).toString(16).padStart(4, '0') + t)
    const timer = setTimeout(() => socket.destroy(new Error('timeout')), 8000)
    socket.on('connect', () => send(`host:transport:emulator-${port}`))
    socket.on('data', d => {
      buffer = Buffer.concat([buffer, d])
      while (step < 2 && buffer.length >= 4) {
        if (buffer.toString('latin1', 0, 4) !== 'OKAY') return socket.destroy(new Error('no answer'))
        buffer = buffer.subarray(4)
        if (++step === 1) send(`shell:${command}`)
      }
    })
    socket.on('error', e => {
      clearTimeout(timer)
      reject(e)
    })
    socket.on('close', () => {
      clearTimeout(timer)
      step === 2 ? resolve(buffer.toString('utf8')) : reject(new Error('closed'))
    })
  })
}

const NVIDIA_QUERY = ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits']
/** Quello che si chiede a un altro computer: solo letture. */
const remoteScript = folder => `cd '${folder}' || exit 1
echo "now $EPOCHREALTIME"
read -r l < /proc/stat; echo "$l"
while read -r k v _; do case $k in MemTotal:|MemFree:) echo "$k $v";; esac; done < /proc/meminfo
for p in */.lab/pid; do a=; read -r a < "$p"; [ -n "$a" ] && [ -d "/proc/$a" ] && echo "live \${p%%/*}"; done
for f in */.lab/status; do [ -f "$f" ] || continue; l=; IFS= read -r l < "$f"; echo "status \${f%%/*} $l"; done
`
// NVIDIA risponde subito; altrove si leggono i contatori di Windows, come fa Gestione attività: il motore più occupato
const REMOTE_GPU = `if command -v nvidia-smi > /dev/null; then echo "gpu $(timeout 8 nvidia-smi ${NVIDIA_QUERY.join(' ')} 2> /dev/null)"
else timeout 15 powershell -NoProfile -Command '$e = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | group { $_.Name -replace "^.*_luid", "luid" } | % { ($_.Group | measure UtilizationPercentage -Sum).Sum } | measure -Maximum; $m = (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory | measure SharedUsage -Sum).Sum; "gpu {0}, {1}, 0" -f [int]$e.Maximum, [int]($m / 1MB)' < /dev/null
fi
exit 0
`
/** Dopo tante letture andate a vuoto di fila quello che si sapeva di un computer non vale più. */
const LOST = 2
/** Per quanto vale quello che un comando di qui ha detto di una copia. */
const SAID = 30 * 60000
/**
 * La raccolta, ferma finché non si chiama `start`. `settingsFile`, `workersFile` e `data` sono i file di questo PC; `run` e
 * `adb` lanciano i comandi, `native` elenca i processi di Windows, e nelle prove sono finti.
 */
export function createCollector({
  settingsFile = path.join(HERE, 'settings.json'),
  workersFile = path.join(HERE, 'workers.json'),
  data = path.join(HERE, '.data'),
  run = runProgram,
  adb = adbShell,
  native,
} = {}) {
  let settings = readSettings(settingsFile)
  const { repository: REPOSITORY = '', buildScript: SCRIPT = 'build.sh' } = settings,
    BUILDS = place(settings.builds),
    PROJECT_GIT = place(settings.projectGit)
  const PROGRAMS = {
    bash: 'C:/Program Files/Git/bin/bash.exe',
    ssh: 'C:/Program Files/Git/usr/bin/ssh.exe',
    git: 'C:/Program Files/Git/mingw64/bin/git.exe',
    gh: 'C:/Program Files/GitHub CLI/gh.exe',
    nvidia: 'C:/Windows/System32/nvidia-smi.exe',
    powershell: 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
    ...settings.programs,
  }
  /** I computer, nell'ordine della stanza: `first` e `second` si raggiungono via ssh, `here` è questo. */
  const chosen = (settings.computers ?? []).filter(c => ['first', 'second', 'here'].includes(c.id))
  // questo PC c'è sempre, anche se nessuno lo ha descritto: gli agenti lavorano qui
  const COMPUTERS = (chosen.some(c => c.id === 'here') ? chosen : [...chosen, { id: 'here' }])
    .map(c => ({ name: '', slots: [], usual: 1, ...c }))
  const REMOTES = COMPUTERS.filter(c => c.id !== 'here' && c.host && c.folder)
  const SLOT_HOST = Object.fromEntries(COMPUTERS.flatMap(c => c.slots.map(s => [s, c.id])))
  const nameOf = id => COMPUTERS.find(c => c.id === id)?.name ?? ''

  const reader = native ? null : new ProcessReader(PROGRAMS.powershell)
  native ??= reader.read

  const history = new History(path.join(data, 'history.json'))
  function saveHistory() {
    try {
      history.save()
    } catch (e) {
      console.error(T.console.history, e.message)
    }
  }

  // ---- chi: si rilegge quando cambia

  let workers = {},
    workersTime = 0,
    workersBroken = false,
    workersWrong = []
  function readWorkers() {
    const time = mtime(workersFile)
    if (time === workersTime) return
    workersTime = time
    const next = parse(readText(workersFile))
    workersBroken = !isPlain(next)
    if (workersBroken) return
    const { good, wrong } = checkWorkers(next)
    if (wrong.length) console.error(T.console.wrong('workers.json', wrong.join(', ')))
    workers = good
    workersWrong = wrong
  }
  /** Le cartelle fuori da worktrees da cui si riconosce una copia. */
  const aliases = () =>
    Object.fromEntries(
      Object.entries(workers)
        .filter(([, w]) => !w.lead)
        .flatMap(([copy, w]) => [copy, ...(w.folders ?? [])].map(f => [f, copy])),
    )
  const person = copy => ({ copy: copy ?? '', who: workers[copy]?.who ?? '', what: workers[copy]?.what ?? '' })

  // ---- fonti

  // si raccoglie solo quello che le impostazioni descrivono
  const sources = {
    ...(BUILDS && {
      processes: { name: [['source', 'processes']], every: 5000 },
      windows: { name: [['source', 'processes']], every: 10000 },
      emulators: { name: [['source', 'emulators']], every: 5000 },
    }),
    ...Object.fromEntries((BUILDS ? REMOTES : []).map(c => [c.id, { name: c.name, every: 15000 }])),
    ...(mtime(PROGRAMS.nvidia) && { gpu: { name: [['source', 'gpu']], every: 15000 } }),
    ...(REPOSITORY && { github: { name: [['source', 'github']], every: 60000 } }),
    activity: { name: [['source', 'activity']], every: 45000 },
  }
  for (const s of Object.values(sources)) Object.assign(s, { at: 0, tried: 0, busy: false, fails: 0 })
  const succeeded = s => Object.assign(s, { at: Date.now(), fails: 0 }),
    failedRead = (s, e) => Object.assign(s, { error: e.message, fails: s.fails + 1 })
  /** Di un computer non si sa che cosa gira: le ultime letture sono andate a vuoto. */
  const lost = id => {
    const s = sources[id === 'here' ? 'windows' : id]
    return !!s && (s.fails >= LOST || (s.fails > 0 && !s.at))
  }

  let processes = new Map(),
    folders = new Map(),
    pulls = []
  let hereGpu = null
  let merged = [],
    askMerged = true // ultime PR unite, e se vanno richieste
  let activity = {} // cartella → ultima modifica e ultimo commit
  let branches = new Map() // ramo → cartella
  const remotes = {} // computer → { live, status, load, memory }
  const builds = new Map() // posto → build in corso
  const ending = [] // build finite di cui manca ancora l'esito
  let waiting = []
  const emulators = new Map() // porta → stato
  // quello che gira davvero
  let windows = new Map() // i processi di Windows di questo PC
  let msys = new Map() // numero di Windows → numero di Git Bash
  let mentions = { ports: [], copies: [] } // che cosa nominano i comandi di qui
  const said = new Map() // copia di un altro computer → cartella di lavoro → quando
  const owners = new Map() // «computer:porta:inizio» → cartella di lavoro
  let folderNames = new Set() // le cartelle di lavoro che ci sono

  const collect = {
    async processes() {
      const text = await run(
        PROGRAMS.bash,
        [
          '-c',
          'ps -ef; ls -l /proc/[0-9]*/cwd 2>/dev/null; for p in /proc/[0-9]*; do read -r w < $p/winpid && echo "win ${p#/proc/} $w"; done 2>/dev/null; echo fine',
        ],
        { timeout: 15000 },
      )
      const names = aliases(),
        next = parseProcesses(text, SCRIPT, names)
      if (!next.size) throw new Error('no processes')
      processes = next
      folders = parseFolders(text, names)
      msys = new Map([...text.matchAll(/^win (\d+) (\d+)\r?$/gm)].map(m => [+m[2], +m[1]]))
      readBuilds()
      readQueue()
    },
    async windows() {
      const all = parseWindows(await native())
      if (!all) throw new Error('no processes')
      windows = all
      mentions = mentionsOf(all, pid => (msys.has(pid) ? copyOf(msys.get(pid), processes, folders) : null), REMOTES)
      const now = Date.now()
      for (const { name, copy } of mentions.copies) said.set(name, (said.get(name) ?? new Map()).set(copy, now))
      for (const [name, copies] of said) {
        for (const [copy, at] of copies) if (now - at > SAID) copies.delete(copy)
        if (!copies.size) said.delete(name)
      }
    },
    async gpu() {
      hereGpu = parseGpu(`gpu ${await run(PROGRAMS.nvidia, NVIDIA_QUERY, { timeout: 10000 })}`)
    },
    ...Object.fromEntries(REMOTES.map(c => [c.id, () => collectRemote(c)])),
    async emulators() {
      const dir = `${BUILDS}/emulators`
      const tickets = list(dir).filter(p => /^\d+$/.test(p))
      // di quelli di questo PC si leggono anche le prove, biglietto o no; di quelli degli altri, senza biglietto, niente
      const local = lost('here') ? [] : emulatorsOf(windows).map(e => e.port)
      const ports = [...new Set([...tickets, ...local])]
      for (const port of emulators.keys()) if (!ports.includes(port)) dropEmulator(port)
      await Promise.all(ports.map(port => readEmulator(port, tickets.includes(port) ? `${dir}/${port}` : null)))
    },
    async github() {
      const text = await run(
        PROGRAMS.gh,
        ['pr', 'list', '-R', REPOSITORY, '--json', 'number,title,url,headRefName,statusCheckRollup'],
        { timeout: 30000 },
      )
      const before = pulls
      pulls = JSON.parse(text).map(p => ({
        number: p.number,
        title: p.title,
        url: p.url,
        branch: p.headRefName,
        ...countChecks(p.statusCheckRollup),
      }))
      // una PR sparita dall'elenco può essere unita o solo chiusa: si chiede, non si indovina
      askMerged ||= before.some(p => !pulls.some(q => q.number === p.number))
      if (!askMerged) return
      merged = JSON.parse(
        await run(
          PROGRAMS.gh,
          ['pr', 'list', '-R', REPOSITORY, '--state', 'merged', '--limit', '10', '--json', 'number,title,headRefName,mergedAt'],
          { timeout: 30000 },
        ),
      ).map(p => ({ number: p.number, title: p.title, branch: p.headRefName, at: Date.parse(p.mergedAt) }))
      askMerged = false
    },
  }

  /** Le cartelle di lavoro del progetto, lette dai file di git, più quella di questa pagina se workers.json la conosce. */
  function workFolders() {
    const own = path.basename(HERE),
      out = workers[own] ? [{ copy: own, folder: HERE, git: null }] : []
    for (const name of PROJECT_GIT ? list(`${PROJECT_GIT}/worktrees`) : []) {
      const git = `${PROJECT_GIT}/worktrees/${name}`,
        folder = path.dirname((readText(`${git}/gitdir`) ?? '').trim())
      if (folder !== '.') out.push({ copy: path.basename(folder), folder, git })
    }
    return out
  }
  /** Quando si è toccato qualcosa: una cartella per volta e senza lock, così non dà fastidio a chi ci lavora. */
  collect.activity = async () => {
    const next = {},
      nextBranches = new Map()
    for (const { copy, folder, git } of workFolders()) {
      const branch = git && /^ref: refs\/heads\/(.+)/.exec(readText(`${git}/HEAD`) ?? '')?.[1].trim()
      if (branch) nextBranches.set(branch, copy)
      const seen = (next[copy] = {
        edited: null,
        committed: git ? lastCommit(readText(`${git}/logs/HEAD`)) : null,
        changed: null,
      })
      try {
        const files = changedPaths(
          await run(PROGRAMS.git, ['--no-optional-locks', 'status', '--porcelain', '-z', '.'], { timeout: 20000, cwd: folder }),
        )
        seen.changed = files.length
        seen.edited = files.slice(0, 400).reduce((last, f) => Math.max(last, mtime(path.join(folder, f))), 0) || null
      } catch {
        /* cartella appena tolta o git troppo lento: resta «non si sa» */
      }
    }
    activity = next
    branches = nextBranches
    folderNames = new Set(Object.keys(next))
  }

  /** Quando è cominciato un processo di là, secondo l'orologio di qui: deciso la prima volta, se no ballerebbe a ogni lettura. */
  function steady(processes, before) {
    for (const p of processes?.values() ?? []) {
      const old = before?.get(p.pid)
      if (old && Math.abs(old.start - p.start) < 30000) p.start = old.start
    }
    return processes
  }
  async function collectRemote({ id, host, folder }) {
    const withGpu = Date.now() - (remotes[id]?.gpu?.at ?? 0) > 28000
    const text = await run(
      PROGRAMS.ssh,
      ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', host, '"C:\\Program Files\\Git\\bin\\bash.exe" -s'],
      { timeout: 40000, input: remoteScript(folder) + REMOTE_PROCESSES + (withGpu ? REMOTE_GPU : 'exit 0\n') },
    )
    const now = Date.now(),
      r = { live: new Set(), status: {}, cpu: null, load: remotes[id]?.load ?? null, memory: null, gpu: remotes[id]?.gpu ?? null }
    let clock = 0,
      total = 0,
      free = 0
    for (const line of text.split('\n')) {
      const w = line.trim().split(/\s+/)
      if (w[0] === 'now') clock = now - parseFloat(w[1].replace(',', '.')) * 1000
      else if (w[0] === 'cpu') r.cpu = { busy: +w[1] + +w[2] + +w[3], idle: +w[4] }
      else if (w[0] === 'MemTotal:') total = +w[1]
      else if (w[0] === 'MemFree:') free = +w[1]
      else if (w[0] === 'gpu') {
        const g = parseGpu(line)
        if (g) r.gpu = { ...g, at: now }
      } else if (w[0] === 'live') r.live.add(w[1])
      else if (w[0] === 'status') {
        const s = parse(line.slice(line.indexOf('{')))
        // l'orologio di là può non essere quello di qui
        if (s) r.status[w[1]] = { ...s, started: s.started + clock, updated: s.updated + clock }
      }
    }
    if (!r.cpu) throw new Error('bad answer')
    // senza l'elenco non si sa che cosa gira: meglio dirlo che mostrare niente
    r.processes = steady(parseWindows(text, clock), remotes[id]?.processes)
    if (!r.processes) throw new Error('no processes')
    const before = remotes[id]?.cpu
    if (before) {
      const busy = r.cpu.busy - before.busy,
        all = busy + r.cpu.idle - before.idle
      if (all > 0) r.load = Math.max(0, Math.min(100, Math.round((100 * busy) / all)))
    }
    if (total) r.memory = { used: (total - free) / 1048576, total: total / 1048576 }
    remotes[id] = r
  }

  // ---- il registro di T3 Code: solo lettura, da un processo a parte (registry.py)

  let settingsTime = settings.time,
    registry = null,
    rows = null,
    rowsAt = 0
  /**
   * Come va la lettura: off (non configurato), wait, ok, oppure perché non riesce: python, missing, journal, format, reader,
   * busy.
   */
  let registryState = settings.registry ? 'wait' : 'off'
  async function readRegistry() {
    if (mtime(settingsFile) !== settingsTime) {
      settingsTime = mtime(settingsFile)
      settings = readSettings(settingsFile, settings)
      registry?.stop()
      registry = null
    }
    if (!settings.registry) {
      registry?.stop()
      registry = rows = null
      registryState = 'off'
      return
    }
    registry ??= new Registry(settings.python || 'python', path.join(HERE, 'registry.py'), settings.registry)
    const out = await registry.read(settings.moved)
    if (out.threads) {
      rows = out
      rowsAt = Date.now()
      registryState = 'ok'
      publish()
    }
    // occupato: si salta il giro; per il resto la pagina torna a quello che sa da sola, e dice perché
    else if (out.error !== 'busy' || Date.now() - rowsAt > 60000) {
      if (rows || registryState !== 'wait' || out.error !== 'busy') registryState = out.error
      rows = null
      publish()
    }
  }
  /**
   * I progetti e le loro cartelle git: si riconoscono dalla cartella del progetto e da quelle di lavoro delle conversazioni
   * aperte, e quello del piano principale anche da `projectGit`. Chi è «Senza progetto» non ha una cartella sua.
   */
  const pushes = new Pushes()
  let gitsOf = new Map()
  function readPushes() {
    const next = new Map(),
      add = (project, git) => next.set(project, (next.get(project) ?? new Set()).add(git))
    for (const t of rows?.threads ?? []) {
      const git = t.folder && pushes.gitOf(t.folder)
      if (git) add(t.project, git)
    }
    for (const [project, folder] of Object.entries(rows?.folders ?? {})) {
      const git = folder && rows.projects[project]?.title !== NO_PROJECT && pushes.gitOf(folder, gitFolderAbove)
      if (git) add(project, git)
    }
    const main = rows?.threads.find(t => t.id === settings.main)
    if (PROJECT_GIT && (main || !rows)) add(main?.project ?? '', path.resolve(PROJECT_GIT))
    gitsOf = next
    pushes.look(new Set([...next.values()].flatMap(s => [...s])), Date.now())
  }
  /** L'ultimo push recente di un progetto, o null. */
  const pushedAt = project => Math.max(0, ...[...(gitsOf.get(project) ?? [])].map(g => pushes.last.get(g) ?? 0)) || null
  /** Nome, colore e quanto resta di ogni abbonamento: T3 riscrive questi file da solo ogni pochi minuti. */
  const limits = new Map()
  function readLimits() {
    for (const id of settings.limits.accounts) {
      const text = readText(path.join(settings.limits.folder, `${id}.json`)),
        next = text && limitsOf(text, id, Date.now())
      if (next) limits.set(id, next)
    }
  }
  // chi non sceglie gli abbonamenti vede solo quelli che hanno dei dati
  const limitsView = now =>
    settings.limits.accounts
      .filter(id => limits.has(id) && (settings.limits.chosen || limits.get(id).windows.length))
      .map(id => {
        const l = limits.get(id)
        return { ...l, stale: l.stale || now - l.checkedAt > 30 * 60000 }
      })
  const wakes = new Wakes()
  function towerView(team, now) {
    if (!rows) return null
    try {
      const tower = buildFloors(rows, {
        settings,
        team,
        branches,
        pulls: [...merged, ...pulls],
        accounts: Object.fromEntries([...limits].map(([id, l]) => [id, { name: l.account || l.provider, color: l.color }])),
        pushedAt,
        now,
      })
      return { ...tower, floors: wakes.look(tower.floors, rowsAt) }
    } catch (e) {
      console.error(e.message)
      registryState = 'format'
      return null
    }
  }

  // ---- build

  const lockPid = name => +(readText(`${BUILDS}/locks/${name}/pid`) ?? 0) || 0

  /** Lo stato lo scrive un altro programma: numeri e nomi si prendono solo se lo sono. */
  const cleanStatus = s => ({
    ...s,
    ...Object.fromEntries(['tasksDone', 'tasksTotal', 'testsDone', 'testsFailed'].map(k => [k, Math.max(0, +s[k] || 0)])),
    task: /^[\w.-]{1,80}$/.test(s.task) ? s.task : '',
    failed: Array.isArray(s.failed) ? s.failed.map(String).slice(0, 20) : [],
    result: ['ok', 'failed', 'aborted'].includes(s.result) ? s.result : s.result ? 'unknown' : null,
  })
  function statusOf(b) {
    const s = b.host === 'here' ? parse(readText(`${BUILDS}/status/${b.copy}`)) : remotes[b.host]?.status[b.copy.slice(0, 11)]
    return s && s.started >= b.start - 5000 && (!b.end || s.started <= b.end) ? cleanStatus(s) : null
  }

  function readBuilds() {
    const now = Date.now()
    const copies = new Map()
    for (const name of list(`${BUILDS}/locks`)) if (name.startsWith('copy-')) copies.set(lockPid(name), name.slice(5))
    for (const slot of Object.keys(SLOT_HOST)) {
      const pid = lockPid(slot),
        build = processes.get(pid)?.build ?? null,
        alive = build !== null
      const old = builds.get(slot)
      // un pid preso dopo la lettura dei processi non è ancora in elenco: si aspetta il giro dopo
      if (old && (old.pid !== pid || !alive)) {
        builds.delete(slot)
        ending.push({ ...old, end: now })
      }
      if (alive && !builds.has(slot))
        builds.set(slot, {
          slot,
          pid,
          host: SLOT_HOST[slot],
          build,
          copy: copies.get(pid) ?? '',
          start: mtime(`${BUILDS}/locks/${slot}/pid`) || now,
        })
    }
  }

  /** Le build finite aspettano l'ultimo stato dal loro computer, poi vanno nella storia. */
  function finishBuilds() {
    const now = Date.now()
    for (let i = ending.length - 1; i >= 0; i--) {
      const b = ending[i],
        s = statusOf(b)
      if (!s?.result && now - b.end < 45000) continue
      ending.splice(i, 1)
      const time = b.end - b.start
      // chi trova il computer spento lascia il posto subito e torna in fila: non è una build finita
      if (!s && time < 20000) continue
      if (s?.result === 'ok') history.learn(b.build, time, s.testsDone)
      history.remember({
        id: `build-${b.slot}-${Math.round(b.start)}`,
        kind: 'build',
        copy: b.copy,
        host: b.host,
        text: b.build.text,
        start: b.start,
        end: b.end,
        result: s?.result ?? (s ? 'aborted' : 'unknown'),
        tests: s?.testsDone ?? 0,
        failed: s?.testsFailed ?? 0,
        names: s?.failed ?? [],
      })
    }
  }

  function readQueue() {
    const copies = new Map(),
      seen = new Set(),
      out = []
    for (const name of list(`${BUILDS}/locks`)) if (name.startsWith('copy-')) copies.set(lockPid(name), name.slice(5))
    for (const b of builds.values()) seen.add(b.pid)
    for (const ticket of list(`${BUILDS}/queue`).sort()) {
      const [stamp, pid] = ticket.split('-'),
        build = processes.get(+pid)?.build
      if (!build) continue
      seen.add(+pid)
      out.push({ copy: copies.get(+pid) ?? '', text: build.text, since: +stamp / 1e6 || 0, note: '' })
    }
    // chi aspetta che finisca un'altra build della stessa copia non ha ancora il biglietto
    for (const p of processes.values()) {
      if (!p.build || seen.has(p.pid) || copies.has(p.pid) || processes.get(p.parent)?.build) continue
      const copy = copyOf(p.pid, processes, folders)
      if ([...copies].some(([pid, name]) => name === copy && processes.has(pid)))
        out.push({ copy, text: p.build.text, since: 0, note: [['sameCopy']] })
    }
    waiting = out
  }

  function buildView(b, now) {
    const s = statusOf(b),
      last = history.last(b.build)
    const v = {
      ...person(b.copy),
      text: b.build.text,
      start: b.start,
      last: last ?? 0,
      percent: null,
      unit: '',
      detail: '',
      failed: 0,
      names: [],
      phase: null,
      tests: 0,
    }
    const at = (phase, ...detail) => Object.assign(v, { phase, detail })
    if (!s)
      return b.host !== 'here' && now - b.start < 60000
        ? at('prepare', ['copying'])
        : Object.assign(at(null, ['silent']), { silent: true })
    v.failed = s.testsFailed
    v.names = s.failed
    v.tests = s.testsDone
    if (s.result) return at('tests', ['results'])
    if (!s.tasksTotal) return at('prepare', ['preparing'])
    const steps = ['steps', s.tasksDone, s.tasksTotal]
    if (s.testing) {
      const total = history.tests(b.build)
      at('tests', ['testsDone', s.testsDone, total ? Math.max(total, s.testsDone) : 0], steps)
      if (total) Object.assign(v, { percent: Math.min(99, Math.floor((100 * s.testsDone) / total)), unit: 'tests', about: true })
    } else {
      const step = describeStep(s.task)
      at(
        phaseOfStep(step),
        ...(step ? [['step', step]] : s.task ? [['task', s.task]] : []),
        steps,
        ...(s.testsDone ? [['testsDone', s.testsDone]] : []),
      )
      Object.assign(v, { percent: Math.min(99, Math.floor((100 * s.tasksDone) / s.tasksTotal)), unit: 'steps' })
    }
    return v
  }

  // ---- emulatori

  function dropEmulator(port) {
    const e = emulators.get(port)
    closeRun(e.tracker, e.tracker.run?.last, true)
    settle(e.tracker, Infinity)
    keepRuns(port, e)
    emulators.delete(port)
  }

  function keepRuns(port, e) {
    for (const r of e.tracker.finished.splice(0))
      history.remember({
        id: `run-${port}-${r.start}`,
        kind: r.kind,
        copy: r.copy ?? '',
        host: e.host,
        port,
        text: r.className,
        start: r.start,
        end: r.end,
        result: r.aborted ? 'aborted' : r.failed ? 'failed' : 'ok',
        tests: r.done,
        total: r.total ?? r.done,
        failed: r.failed,
        names: r.names.slice(0, 5),
      })
  }

  async function readEmulator(port, dir) {
    const now = Date.now()
    let e = emulators.get(port)
    if (!e) emulators.set(port, (e = { tracker: newTracker(), lastAt: 0, seen: new Set(), ok: 0, instrument: 0 }))
    const host = dir ? (readText(`${dir}/host`) ?? '').trim() : 'here'
    e.host = (COMPUTERS.find(c => c.id === host || c.host === host) ?? COMPUTERS[0])?.id
    e.pid = dir ? +(readText(`${dir}/pid`) ?? 0) : 0
    // chi lo sta usando: il lancio di una prova, o qualunque comando che lo nomina
    const users = [...processes.values()].filter(p => p.ports.includes(port)),
      instrument = users.find(p => p.instrument)
    const user = instrument ?? users[0]
    e.using = user ? { copy: copyOf(user.pid, processes, folders), install: user.install } : null
    if (instrument) e.instrument = now
    try {
      const since = e.lastAt ? (e.lastAt / 1000).toFixed(3) : ((now - 7200000) / 1000).toFixed(3)
      const text = await adb(port, `logcat -d -v epoch -T ${since} -s TestRunner:V`)
      e.ok = Date.now()
      const events = parseTestLog(text).filter(x => x.at > e.lastAt || (x.at === e.lastAt && !e.seen.has(x.type + x.name)))
      if (events.length) {
        const last = events.at(-1).at
        if (last !== e.lastAt) e.seen.clear()
        e.lastAt = last
        for (const x of events) if (x.at === last) e.seen.add(x.type + x.name)
        track(e.tracker, events)
      }
    } catch {
      /* spento, in accensione o troppo occupato: si vede dall'età del dato */
    }
    const r = e.tracker.run
    if (r) {
      if (e.using?.copy) r.copy = e.using.copy
      // processo sparito senza la riga di fine: il giro è stato interrotto
      const watched = e.instrument > r.start
      if (watched ? now - e.instrument > 30000 && now - r.last > 30000 : now - r.last > 900000) closeRun(e.tracker, r.last, true)
    }
    settle(e.tracker, now)
    keepRuns(port, e)
  }

  function emulatorView(port, e, now) {
    const r = e.tracker.run,
      s = e.tracker.sequence
    const v = {
      port,
      ...person(r?.copy ?? e.using?.copy ?? s?.copy),
      text: '',
      start: 0,
      percent: null,
      unit: '',
      detail: '',
      failed: 0,
      names: [],
      state: 'busy',
      tests: 0,
      age: e.ok ? now - e.ok : null,
    }
    if (!e.ok) {
      v.state = 'idle'
      v.text = [['starting']]
      return v
    }
    if (r && r.total > 1) {
      Object.assign(v, {
        text: r.className,
        start: r.start,
        percent: Math.floor((100 * r.done) / r.total),
        unit: 'tests',
        tests: r.done,
        detail: [['testsOf', r.done, r.total], ...(r.current ? [['current', r.current]] : [])],
        failed: r.failed,
        names: r.names,
      })
    } else if (r || s) {
      const done = s?.done ?? 0,
        failed = (s?.failed ?? 0) + (r?.failed ?? 0)
      Object.assign(v, {
        text: r?.className || s?.className || '',
        start: s?.start ?? r.start,
        failed,
        tests: done,
        names: [...(s?.names ?? []), ...(r?.names ?? [])],
        detail: [r ? ['raw', r.current] : ['between'], ['oneByOne', done]],
      })
    } else if (e.using) v.text = [[e.using.install ? 'installing' : 'inUse']]
    else {
      v.state = 'idle'
      v.text = [['free']]
    }
    v.names = [...new Set(v.names)].slice(0, 5)
    return v
  }

  // ---- quello che gira davvero

  /** La cartella di lavoro di un nome di copia visto su un altro computer, o null. */
  const copyNamed = name =>
    resolveCopy(name, {
      folders: new Set([...folderNames, ...Object.entries(workers).flatMap(([copy, w]) => (w.lead ? [] : [copy]))]),
      branches,
      learned: new Map([...said].map(([n, copies]) => [n, new Set(copies.keys())])),
    })
  /** La cartella di lavoro di un gruppo di nomi, se ne indicano una sola. */
  const oneOf = names => {
    const found = new Set(names.map(copyNamed).filter(Boolean))
    return found.size === 1 ? [...found][0] : null
  }
  const processesOn = id => (lost(id) ? new Map() : id === 'here' ? windows : (remotes[id]?.processes ?? new Map()))

  /** Le build che girano su un computer e che nessun biglietto racconta già. */
  function seenBuilds(c, tickets) {
    const found = buildsOf(processesOn(c.id)).map(b => {
      const names = c.id === 'here' ? [] : buildCopies(b.line, c.folder),
        copy =
          c.id === 'here'
            ? (b.line.map(p => copyIn(p.command, aliases()) ?? (msys.has(p.pid) ? copyOf(msys.get(p.pid), processes, folders) : null)).find(Boolean) ?? '')
            : (oneOf(names) ?? '')
      return { ...b, copy, names }
    })
    // lo stesso lavoro non si conta due volte: a ogni biglietto se ne toglie uno, prima quello della stessa copia
    for (const t of tickets) {
      const same = b => t.copy && (b.copy === t.copy || b.names.includes(t.copy) || b.names.includes(t.copy.slice(0, 11)))
      let i = found.findIndex(same)
      if (i < 0) i = found.findIndex(b => !t.copy || !b.copy)
      if (i >= 0) found.splice(i, 1)
    }
    return found
  }
  const seenBuildView = b => ({
    ...person(b.copy),
    text: b.build.text,
    start: b.start,
    last: history.last(b.build) ?? 0,
    percent: null,
    unit: '',
    detail: [['silent']],
    failed: 0,
    names: [],
    phase: null,
    tests: 0,
  })

  /** Chi sta usando un emulatore adesso, secondo i comandi di qui e quelli del suo computer. */
  function usersOf(c, port) {
    const here = mentions.ports.filter(m => m.port === port && (!m.hosts.length || m.hosts.includes(c.id))),
      naming = new RegExp(`emulator-${port}(?!\\d)`),
      all = processesOn(c.id),
      there =
        c.id === 'here'
          ? []
          : [...all.values()]
              .filter(p => naming.test(p.command))
              .map(p => {
                const line = [p, all.get(p.parent), all.get(all.get(p.parent)?.parent)].filter(Boolean)
                return {
                  copy: oneOf(line.flatMap(x => copiesNamed(x.command, c.folder))),
                  install: /\binstall\b/.test(p.command),
                  instrument: p.command.includes('am instrument'),
                }
              })
    return [...here, ...there]
  }
  /** Di chi è un emulatore: chi lo usa; se adesso non lo usa nessuno, chi l'ha usato per ultimo o l'ha acceso. */
  function ownerOf(c, e, users) {
    const key = `${c.id}:${e.port}:${e.start}`,
      before = owners.get(key),
      testing = users.find(u => u.instrument && u.copy)?.copy,
      using = new Set(users.map(u => u.copy).filter(Boolean))
    let copy = testing
    if (!copy && using.size === 1) copy = [...using][0]
    else if (!copy && using.size > 1) copy = using.has(before) ? before : ''
    else if (!copy) copy = before || (c.id === 'here' ? '' : (oneOf(e.line.flatMap(p => copiesNamed(p.command, c.folder))) ?? ''))
    if (copy) owners.set(key, copy)
    return copy
  }
  /** Un emulatore di un altro computer senza biglietto: si sa che è acceso e, forse, di chi è. Le prove non si leggono. */
  function seenEmulatorView(c, e, now) {
    const users = usersOf(c, e.port),
      copy = ownerOf(c, e, users),
      install = users.some(u => u.install)
    return {
      port: e.port,
      ...person(copy),
      text: [[install ? 'installing' : users.length ? 'inUse' : 'on']],
      start: e.start,
      percent: null,
      unit: '',
      detail: '',
      failed: 0,
      names: [],
      state: copy || users.length ? 'busy' : 'idle',
      tests: 0,
      age: now - sources[c.id].at,
    }
  }
  /** Gli emulatori di ogni computer: quelli che girano e quelli dei biglietti, una volta sola. */
  function emulatorsByComputer(now) {
    const seen = new Map(COMPUTERS.map(c => [c.id, emulatorsOf(processesOn(c.id))])),
      tickets = [...emulators].filter(([, e]) => processes.has(e.pid))
    const out = new Map(COMPUTERS.map(c => [c.id, []])),
      told = new Set()
    for (const [port, e] of tickets) {
      // se gira da una parte sola, è lì che sta, qualunque cosa dica il biglietto
      const where = COMPUTERS.filter(c => seen.get(c.id).some(x => x.port === port)),
        c = where.find(c => c.id === e.host) ?? (where.length === 1 ? where[0] : COMPUTERS.find(c => c.id === e.host))
      const view = emulatorView(port, e, now),
        running = seen.get(c.id).find(x => x.port === port)
      told.add(`${c.id}:${port}`)
      out.get(c.id).push(view.copy || !running ? view : { ...view, ...person(ownerOf(c, running, usersOf(c, port))) })
    }
    for (const c of COMPUTERS)
      for (const x of seen.get(c.id)) {
        if (told.has(`${c.id}:${x.port}`)) continue
        const local = c.id === 'here' && emulators.get(x.port)
        if (!local) {
          if (c.id !== 'here') out.get(c.id).push(seenEmulatorView(c, x, now))
          continue
        }
        const view = emulatorView(x.port, local, now),
          copy = view.copy || ownerOf(c, x, usersOf(c, x.port))
        out.get(c.id).push({ ...view, ...person(copy), ...(copy && view.state === 'idle' && local.ok ? { state: 'busy', text: [['on']], start: x.start } : {}) })
      }
    for (const list of out.values()) list.sort((a, b) => a.port - b.port)
    return out
  }

  // ---- stato da servire

  let cpuBefore = null,
    hereLoad = null
  function readHere() {
    const t = os.cpus().reduce(
      (a, c) => {
        const all = Object.values(c.times).reduce((x, y) => x + y, 0)
        return { all: a.all + all, idle: a.idle + c.times.idle }
      },
      { all: 0, idle: 0 },
    )
    if (cpuBefore && t.all > cpuBefore.all) hereLoad = Math.round(100 * (1 - (t.idle - cpuBefore.idle) / (t.all - cpuBefore.all)))
    cpuBefore = t
  }

  let body = '{}'
  function publish() {
    const now = Date.now(),
      all = [...builds.values()]
    const age = s => (sources[s]?.at ? now - sources[s].at : null)
    const phones = emulatorsByComputer(now)
    // un computer spento lascia un segno con la data accanto ai posti
    const off = c => !!c.host && now - mtime(`${BUILDS}/locks/.${c.host}-off`) < 600000
    const computers = COMPUTERS.map(c => {
      const tickets = all.filter(b => b.host === c.id),
        mine = [...tickets.map(b => buildView(b, now)), ...seenBuilds(c, tickets).map(seenBuildView)],
        r = remotes[c.id]
      return {
        id: c.id,
        name: c.name,
        off: !mine.length && (off(c) || (c.id !== 'here' && lost(c.id))),
        // di questo PC: è acceso, ma l'elenco dei processi non si legge
        blind: c.id === 'here' && lost(c.id),
        load: c.id === 'here' ? hereLoad : (r?.load ?? null),
        memory:
          c.id === 'here'
            ? { used: (os.totalmem() - os.freemem()) / 2 ** 30, total: os.totalmem() / 2 ** 30 }
            : (r?.memory ?? null),
        gpu: c.id === 'here' ? hereGpu : r?.gpu && now - r.gpu.at < 180000 ? r.gpu : null,
        age: c.id === 'here' ? 0 : age(c.id),
        free: c.slots.length ? Math.max(0, c.usual - mine.length) : null,
        builds: mine,
        emulators: phones.get(c.id),
      }
    })
    const team = buildTeam(workers)
    body = JSON.stringify({
      now,
      computers,
      buildCount: computers.reduce((n, c) => n + c.builds.length, 0),
      emulatorCount: computers.reduce((n, c) => n + c.emulators.length, 0),
      queue: waiting.map(q => ({ ...q, ...person(q.copy) })),
      ending: ending.map(b => ({ ...person(b.copy), host: b.host, text: b.build.text, start: b.start, end: b.end })),
      tower: towerView(team, now),
      limits: limitsView(now),
      // senza il registro non ci sono piani: resta il progetto delle impostazioni
      pushed: pushedAt(''),
      registry: registryState,
      settingsBroken: settings.broken,
      settingsWrong: settings.wrong,
      team,
      activity,
      activityAge: age('activity'),
      merged,
      pulls: pulls.map(p => ({ ...p, copy: branches.get(p.branch) ?? (activity[p.branch] ? p.branch : '') })),
      pullsAge: age('github'),
      dataAt: sources.processes ? sources.processes.at : now,
      // che cosa è collegato: il resto non lascia un posto vuoto nella pagina
      builds: !!BUILDS,
      repository: !!REPOSITORY,
      late: Object.values(sources)
        .filter(s => now - (s.at || started) > Math.max(30000, s.every * 2.5))
        .map(s => ({ name: s.name, age: s.at ? now - s.at : null })),
      workersBroken,
      workersWrong,
      recent: !BUILDS
        ? []
        : history.recent.slice(0, 15).map(({ id, ...x }) => ({ ...x, ...person(x.copy), where: nameOf(x.host) })),
    })
  }

  const started = Date.now()
  function tick() {
    const now = Date.now()
    readWorkers()
    readHere()
    for (const [name, s] of Object.entries(sources)) {
      if (s.busy || now - s.tried < s.every - 500) continue
      s.busy = true
      s.tried = now
      collect[name]()
        .then(
          () => succeeded(s),
          e => failedRead(s, e),
        )
        .finally(() => {
          s.busy = false
          publish()
        })
    }
    finishBuilds()
    saveHistory()
    publish()
  }

  const timers = []
  let complaint = ''
  /** Un giro andato male si scrive nel registro, una volta sola, e non spegne il server: quello dopo riprova. */
  const guarded = turn => () => {
    try {
      turn()
    } catch (e) {
      if (e.stack !== complaint) console.error(e)
      complaint = e.stack
    }
  }
  return {
    tick,
    readRegistry,
    readLimits,
    readPushes,
    state: () => body,
    settings: () => settings,
    history,
    /** Un giro completo delle fonti, una volta sola: per le prove. */
    async once() {
      readWorkers()
      readHere()
      for (const [name, s] of Object.entries(sources))
        try {
          await collect[name]()
          succeeded(s)
        } catch (e) {
          failedRead(s, e)
        }
      finishBuilds()
      saveHistory()
      publish()
    },
    start() {
      for (const [turn, every] of [
        [tick, 5000],
        [readRegistry, 2000],
        [readPushes, 3000],
        [readLimits, 30000],
      ]) {
        const go = guarded(turn)
        go()
        timers.push(setInterval(go, every))
      }
    },
    stop() {
      timers.splice(0).forEach(clearInterval)
      registry?.stop()
      reader?.stop()
    },
  }
}
