// Build ed emulatori riconosciuti da quello che gira davvero: l'elenco dei processi di Windows di ogni computer. Gli agenti non
// devono fare né scrivere niente. Le righe di comando non si conservano. Provato in running.test.mjs.
import { spawn } from 'node:child_process'
import { copyIn, readBuild } from './parsers.mjs'

const escape = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// ---- la lettura

/** Gli altri computer: chi può essere una build o un emulatore, chi l'ha acceso e chi lo sta usando. */
const THERE = ['java.exe', 'javaw.exe', 'cmd.exe', 'emulator.exe', 'adb.exe']
/** Questo PC: anche le shell e ssh, che dicono quale agente sta lavorando dove. */
const HERE = [...THERE, 'bash.exe', 'sh.exe', 'ssh.exe']

/**
 * Uno script di PowerShell, di sola lettura: una riga «proc|numero|chi l'ha avviato|inizio|nome|comando» per processo, e in fondo
 * «procs ok». Senza quella riga l'elenco non vale: non si sa che cosa gira, che è diverso da «non gira niente».
 */
function script(names) {
  const where = [...names.map(n => `Name='${n}'`), "Name LIKE 'qemu-system%'"].join(' OR ')
  return `$ProgressPreference = 'SilentlyContinue'
try {
  $epoch = [datetime]'1970-01-01'
  Get-CimInstance -Query "SELECT ProcessId,ParentProcessId,Name,CreationDate,CommandLine FROM Win32_Process WHERE ${where}" -ErrorAction Stop | ForEach-Object {
    $line = [string]$_.CommandLine -replace '\\s+', ' '
    # un emulatore avviato senza «-port»: la porta è quella su cui ascolta
    if ($_.Name -like 'qemu-system*' -and $line -notmatch ' -ports? \\d') {
      $open = netstat -ano -p tcp | Select-String ('^\\s*TCP\\s+127\\.0\\.0\\.1:(55[5-9]\\d|5[6-7]\\d\\d)\\s.*\\s' + $_.ProcessId + '$') | ForEach-Object { [int]$_.Matches[0].Groups[1].Value } | Where-Object { $_ % 2 -eq 0 } | Sort-Object | Select-Object -First 1
      if ($open) { $line = "$line -port $open" }
    }
    [Console]::Out.WriteLine(('proc|{0}|{1}|{2}|{3}|{4}' -f $_.ProcessId, $_.ParentProcessId, [int64]($_.CreationDate.ToUniversalTime() - $epoch).TotalMilliseconds, $_.Name, $line))
  }
  [Console]::Out.WriteLine('procs ok')
} catch { [Console]::Out.WriteLine('procs failed') }`
}
const encode = text => Buffer.from(text, 'utf16le').toString('base64')

/** La riga da aggiungere allo script che va sugli altri computer: la stessa connessione, niente in più. */
export const REMOTE_PROCESSES = `powershell -NoProfile -NonInteractive -EncodedCommand ${encode(script(THERE))} < /dev/null 2> /dev/null\n`

/**
 * L'elenco di questo PC, da un PowerShell che resta aperto e risponde a ogni riga che riceve: avviarne uno ogni volta
 * costerebbe quasi cento volte tanto.
 */
export class ProcessReader {
  constructor(program) {
    this.program = program
    this.child = null
  }
  read = () =>
    new Promise((resolve, reject) => {
      const child = this.start()
      let out = ''
      const done = error => {
        clearTimeout(timer)
        child.stdout.off('data', data)
        child.off('close', closed)
        child.off('error', done)
        if (!error) return resolve(out)
        this.stop()
        reject(error)
      }
      const data = d => {
        out += d
        if (/^procs (ok|failed)\r?$/m.test(out)) done()
      }
      const closed = () => done(new Error('reader closed'))
      const timer = setTimeout(() => done(new Error('timeout')), 20000)
      child.stdout.on('data', data)
      child.on('close', closed)
      child.on('error', done)
      child.stdin.write('\n')
    })
  start() {
    if (this.child && this.child.exitCode === null) return this.child
    const loop = `while ($null -ne [Console]::In.ReadLine()) {\n${script(HERE)}\n}`
    this.child = spawn(this.program, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encode(loop)], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    this.child.stdout.setEncoding('utf8')
    this.child.stdin.on('error', () => {})
    this.child.on('error', () => {})
    // da solo non tiene acceso node: mentre si aspetta una risposta ci pensa il tempo massimo
    for (const x of [this.child, this.child.stdin, this.child.stdout]) x.unref()
    return this.child
  }
  stop() {
    this.child?.kill()
    this.child = null
  }
}

/** Numero → processo; null se l'elenco non è arrivato per intero. `shift` porta gli istanti sull'orologio di qui. */
export function parseWindows(text, shift = 0) {
  if (!/^procs ok\r?$/m.test(text)) return null
  const all = new Map()
  for (const m of text.matchAll(/^proc\|(\d+)\|(\d+)\|(\d+)\|([^|\r\n]+)\|(.*?)\r?$/gm))
    all.set(+m[1], { pid: +m[1], parent: +m[2], start: +m[3] + shift, name: m[4].toLowerCase(), command: m[5] })
  return all
}

// ---- che cosa gira

/** Il processo e chi sta sopra di lui. Un numero riusato non fa girare in tondo. */
function lineOf(p, all) {
  const out = []
  for (let x = p; x && out.length < 12 && !out.includes(x); x = all.get(x.parent)) out.push(x)
  return out
}
/** Le parole di una riga di comando. Quello che fra virgolette ha degli spazi è un valore: non se ne tiene niente. */
function words(text) {
  return (text.match(/(?:"[^"]*"|[^\s"])+/g) ?? []).map(word => {
    const w = word.replaceAll('"', '')
    if (!/\s/.test(w)) return w
    return w.startsWith('-') ? `${w.split(/[\s=]/)[0]}=x` : 'x'
  })
}
/**
 * Una build in corso è il programma che la chiede (`gradlew`): vive quanto la build. Il demone di Gradle resta acceso anche dopo,
 * ad aspettare: da solo non è una build.
 */
const ASKING = /^.*(?:org\.gradle\.wrapper\.GradleWrapperMain|org\.gradle\.launcher\.GradleMain|gradle-wrapper\.jar"?)/
const NOT_BUILDING = /^(--stop|--status|--version|--help|-v|-h|-\?)$/
export function buildsOf(processes) {
  const out = []
  for (const p of processes.values()) {
    if (!/^javaw?\.exe$/.test(p.name) || !ASKING.test(p.command)) continue
    const args = words(p.command.replace(ASKING, ''))
    if (args.some(a => NOT_BUILDING.test(a))) continue
    out.push({ pid: p.pid, start: p.start, build: readBuild(args.join(' ')), line: lineOf(p, processes) })
  }
  return out
}
/** Gli emulatori accesi, uno per porta: il lanciatore e la macchina virtuale sono lo stesso. */
export function emulatorsOf(processes) {
  const ports = new Map()
  for (const p of processes.values()) {
    if (p.name !== 'emulator.exe' && !p.name.startsWith('qemu-system')) continue
    const port = / -ports? (\d+)/.exec(p.command)?.[1]
    if (!port) continue
    const line = lineOf(p, processes),
      old = ports.get(port)
    // si tiene la catena più lunga, quella che risale fino a chi l'ha acceso
    if (!old || line.length > old.line.length)
      ports.set(port, { port, start: Math.min(p.start, old?.start ?? p.start), line })
  }
  return [...ports.values()]
}

// ---- di chi è

/**
 * Le cartelle di build nominate in una riga di comando. `folder` è quella delle impostazioni (`/c/builds`): conta solo il suo
 * ultimo nome, perché in una riga la stessa cartella si scrive in tanti modi.
 */
export function copiesNamed(command, folder) {
  const base = folder?.split(/[\\/]/).filter(Boolean).at(-1)
  if (!base) return []
  return [...new Set([...command.matchAll(new RegExp(`${escape(base)}[\\\\/]+([\\w.-]+)`, 'g'))].map(m => m[1]))]
}
/** La copia di una build: quella da cui parte il suo `gradlew`, se c'è; se no l'unica nominata da lui o da chi l'ha avviato. */
export function buildCopies(line, folder) {
  const base = folder?.split(/[\\/]/).filter(Boolean).at(-1),
    jar = base && new RegExp(`${escape(base)}[\\\\/]+([\\w.-]+)[\\\\/]+gradle[\\\\/]+wrapper`).exec(line[0].command)?.[1]
  if (jar) return [jar]
  return [...new Set(line.flatMap(p => copiesNamed(p.command, folder)))]
}
/**
 * Che cosa dicono i comandi di questo PC: quale cartella di lavoro nomina quale emulatore o quale copia di un altro computer.
 * `copyOfPid` dà la cartella di lavoro di un processo, o null.
 */
export function mentionsOf(processes, copyOfPid, computers) {
  const ports = [],
    copies = []
  for (const p of processes.values()) {
    const found = [...new Set([...p.command.matchAll(/emulator-(\d+)/g)].map(m => m[1]))],
      // entrarci, scriverci o lanciare uno script che sta lì dentro: nominarla soltanto non vuol dire che è la propria
      own = computers.flatMap(c => {
        const base = c.folder?.split(/[\\/]/).filter(Boolean).at(-1)
        if (!base) return []
        const inside = `[^"'\\s;&|]*${escape(base)}[\\\\/]+([\\w.-]+)`,
          into = new RegExp(`(?:\\bcd(?:\\s+/d)?|\\s-C)\\s+\\\\?["']?${inside}`, 'g'),
          from = new RegExp(`(?:\\bbash(?:\\.exe)?\\\\*["']?|\\s-File)\\s+\\\\*["']?${inside}[\\\\/]`, 'g')
        return [into, from].flatMap(pattern => [...p.command.matchAll(pattern)].map(m => m[1]))
      })
    // chi ne nomina tanti li sta solo contando
    if (found.length !== 1 && !own.length) continue
    const line = lineOf(p, processes),
      copy = line.map(x => copyIn(x.command) ?? copyOfPid(x.pid)).find(Boolean)
    if (!copy) continue
    if (found.length === 1) {
      const hosts = computers.filter(c => c.host && new RegExp(`(^|[\\s@])${escape(c.host)}($|[\\s"'])`).test(p.command))
      ports.push({ port: found[0], copy, hosts: hosts.map(c => c.id), install: /\binstall\b/.test(p.command), instrument: p.command.includes('am instrument') })
    }
    if (new Set(own).size === 1) copies.push({ name: own[0], copy })
  }
  return { ports, copies }
}
/**
 * Il nome di una cartella di build → la cartella di lavoro di questo PC, o null. Vale solo se non ci sono dubbi: la stessa
 * cartella, il suo ramo, quello che dicono i comandi di qui, o un nome accorciato che va bene a una sola.
 * `folders` sono le cartelle di lavoro, `branches` ramo → cartella, `learned` nome → insieme di cartelle.
 */
export function resolveCopy(name, { folders, branches, learned }) {
  if (folders.has(name)) return name
  if (branches.has(name)) return branches.get(name)
  const said = learned.get(name)
  if (said) return said.size === 1 ? [...said][0] : null
  // chi copia i sorgenti a volte taglia il nome a undici lettere, o ne tiene solo le prime parole
  const fits = full => full.startsWith(name) && (name.length >= 11 || (name.length >= 8 && full[name.length] === '-')),
    found = new Set([...[...folders].filter(fits), ...[...branches].filter(([b]) => fits(b)).map(([, f]) => f)])
  return found.size === 1 ? [...found][0] : null
}
