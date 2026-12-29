import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCollector } from './collector.mjs'
import { buildCopies, buildsOf, emulatorsOf, mentionsOf, parseWindows, resolveCopy } from './running.mjs'

const SECRET = 'valore-segreto-di-prova'
const START = 1_800_000_000_000
const line = (pid, parent, name, command) => `proc|${pid}|${parent}|${START}|${name}|${command}`
const listing = (...lines) => [...lines, 'procs ok', ''].join('\r\n')

const wrapper = (copy, args = 'assembleDebug') =>
  `"C:\\b\\tools\\jdk\\bin\\java.exe" -Xmx64m -classpath "C:\\b\\${copy}\\gradle\\wrapper\\gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain ${args}`
const DAEMON = '"C:\\b\\tools\\jdk\\bin\\java.exe" -cp C:\\g\\gradle-daemon-main-8.jar org.gradle.launcher.daemon.bootstrap.GradleDaemon 8'
const EMULATOR = 'C:\\b\\tools\\emulator\\qemu-system-x86_64-headless.exe -avd Pixel -port 5704'

test('una build è chi la chiede: il demone fermo non lo è, e nemmeno «gradlew --stop»', () => {
  const all = parseWindows(
    listing(
      line(1, 0, 'java.exe', wrapper('editor')),
      line(2, 1, 'java.exe', DAEMON),
      line(3, 0, 'java.exe', wrapper('altro', '--stop')),
      line(4, 0, 'java.exe', DAEMON),
    ),
  )
  const builds = buildsOf(all)
  assert.deepEqual(
    builds.map(b => [b.pid, buildCopies(b.line, '/c/b'), b.build.key]),
    [[1, ['editor'], 'assembleDebug']],
  )
  assert.deepEqual(buildsOf(parseWindows(listing(line(4, 0, 'java.exe', DAEMON)))), [])
})

test('un elenco a metà non è un elenco vuoto', () => {
  assert.equal(parseWindows(`${line(1, 0, 'java.exe', 'x')}\r\nprocs failed\r\n`), null)
  assert.equal(parseWindows(''), null)
  assert.equal(parseWindows('procs ok\n').size, 0)
})

test('i valori fra virgolette non diventano compiti', () => {
  const all = parseWindows(listing(line(1, 0, 'java.exe', wrapper('editor', `"-Pk=${SECRET} lint" --opzione "a assembleRelease" clean`))))
  assert.equal(buildsOf(all)[0].build.key, 'clean')
})

test('lanciatore e macchina virtuale sono un emulatore solo', () => {
  const all = parseWindows(
    listing(
      line(1, 0, 'cmd.exe', 'cmd /c emulator.exe -port 5704 > C:\\b\\editor\\emu.log'),
      line(2, 1, 'emulator.exe', 'C:\\b\\tools\\emulator\\emulator.exe -avd Pixel -port 5704'),
      line(3, 2, 'qemu-system-x86_64-headless.exe', EMULATOR),
    ),
  )
  assert.deepEqual(
    emulatorsOf(all).map(e => [e.port, e.line.length]),
    [['5704', 3]],
  )
})

test('una copia è di chi ci entra o ne lancia uno script, non di chi la nomina soltanto', () => {
  const said = command =>
    mentionsOf(parseWindows(listing(line(1, 0, 'ssh.exe', command))), () => 't3-aaaa-1111', [{ id: 'first', host: 'uno', folder: '/c/b' }])
      .copies.map(c => c.name)
  assert.deepEqual(said('ssh uno "cd /c/b/editor && ./gradlew lint"'), ['editor'])
  assert.deepEqual(said('ssh uno "cd /d C:\\b\\editor"'), ['editor'])
  assert.deepEqual(said('ssh uno "\\"C:\\g\\bash.exe\\" /c/b/editor/prove.sh"'), ['editor'])
  assert.deepEqual(said('ssh uno "du -sh /c/b/editor"'), [])
  assert.deepEqual(said('ssh uno "bash /c/b/prove.sh"'), [])
})

test('una copia si riconosce solo se non ci sono dubbi', () => {
  const places = {
    folders: new Set(['t3-aaaa-1111', 't3-bbbb-2222', 'note-list']),
    branches: new Map([
      ['large-text-search', 't3-aaaa-1111'],
      ['nav-documents', 't3-bbbb-2222'],
      ['large-pdf', 't3-bbbb-2222'],
      ['large-pdf-pages', 't3-aaaa-1111'],
    ]),
    learned: new Map([['small', new Set(['note-list'])]]),
  }
  assert.equal(resolveCopy('note-list', places), 'note-list')
  assert.equal(resolveCopy('large-text', places), 't3-aaaa-1111')
  assert.equal(resolveCopy('nav-documen', places), 't3-bbbb-2222')
  assert.equal(resolveCopy('small', places), 'note-list')
  assert.equal(resolveCopy('large', places), null)
  assert.equal(resolveCopy('tools', places), null)
})

/**
 * Una raccolta con tre computer finti. `there[host]` è quello che risponde il computer (null: non risponde), `here` l'elenco di
 * questo PC, `msys` le righe di Git Bash.
 */
async function office(use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-office-')).replaceAll('\\', '/')
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(`${dir}/${name}`), { recursive: true })
    fs.writeFileSync(`${dir}/${name}`, typeof text === 'string' ? text : JSON.stringify(text))
  }
  const world = { there: { uno: listing(), due: listing() }, here: listing(), msys: '' }
  write('settings.json', {
    registry: '',
    limits: { folder: '', accounts: [] },
    builds: `${dir}/builds`,
    projectGit: `${dir}/git`,
    computers: [
      { id: 'first', name: 'Primo', host: 'uno', folder: '/c/b', slots: ['a'], usual: 2 },
      { id: 'second', name: 'Secondo', host: 'due', folder: '/c/b', slots: ['b'], usual: 2 },
      { id: 'here', name: 'Qui', slots: ['qui'] },
    ],
  })
  write('workers.json', { 'large-text': { who: 'Agente del testo', what: 'testi' } })
  const collector = createCollector({
    settingsFile: `${dir}/settings.json`,
    workersFile: `${dir}/workers.json`,
    data: `${dir}/data`,
    native: async () => world.here,
    adb: async () => '',
    run: async (file, args) => {
      if (args[0] === '-c') return `  io 1 0 ? 10:00:00 bash\n${world.msys}`
      const host = args.at(-2)
      if (world.there[host] === null || world.there[host] === undefined) throw new Error('finto')
      return `now ${Date.now() / 1000}\ncpu 1 0 1 8\n${world.there[host]}`
    },
  })
  const read = async () => {
    await collector.once()
    const state = JSON.parse(collector.state())
    return { state, computers: Object.fromEntries(state.computers.map(c => [c.id, c])) }
  }
  try {
    return await use({ world, read, write, collector })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

test('build viva, demone fermo, emulatore e proprietario ignoto, senza che nessuno scriva niente', () =>
  office(async ({ world, read, collector }) => {
    world.there.uno = listing(line(9, 0, 'java.exe', DAEMON))
    world.there.due = listing(
      line(1, 0, 'java.exe', wrapper('large-text', `-Pk=${SECRET} assembleDebug`)),
      line(2, 1, 'java.exe', DAEMON),
      line(3, 0, 'java.exe', wrapper('mai-vista')),
      line(4, 0, 'qemu-system-x86_64-headless.exe', EMULATOR),
    )
    const { state, computers } = await read()
    assert.deepEqual([state.buildCount, state.emulatorCount], [2, 1])
    assert.deepEqual(computers.first.builds, [])
    assert.deepEqual(
      computers.second.builds.map(b => [b.copy, b.who]),
      [
        ['large-text', 'Agente del testo'],
        ['', ''],
      ],
    )
    const [phone] = computers.second.emulators
    assert.deepEqual([phone.port, phone.copy, phone.who, phone.state], ['5704', '', '', 'idle'])
    assert.ok(!collector.state().includes(SECRET))
  }))

test('l’emulatore è di chi lo comanda da questo PC, e resta suo quando il comando è finito', () =>
  office(async ({ world, read }) => {
    world.there.due = listing(line(4, 0, 'qemu-system-x86_64-headless.exe', EMULATOR))
    // il comando parte da una shell di Git Bash, che sta nella cartella di lavoro dell'agente
    world.msys = '  io 50 1 ? 10:00:00 /usr/bin/ssh\n/proc/50/cwd -> /c/u/worktrees/progetto/t3-aaaa-1111\nwin 50 700\n'
    world.here = listing(line(700, 0, 'ssh.exe', 'ssh.exe due "adb -s emulator-5704 shell am instrument"'))
    await read()
    let { computers } = await read()
    const phone = () => computers.second.emulators[0]
    assert.deepEqual([phone().copy, phone().state], ['t3-aaaa-1111', 'busy'])
    world.msys = ''
    world.here = listing()
    ;({ computers } = await read())
    assert.deepEqual([phone().copy, phone().state], ['t3-aaaa-1111', 'busy'])
  }))

test('un computer che non risponde non diventa «0 build»', () =>
  office(async ({ world, read }) => {
    world.there.due = listing(line(1, 0, 'java.exe', wrapper('large-text')))
    let { state, computers } = await read()
    assert.deepEqual([computers.second.off, state.buildCount], [false, 1])
    world.there.due = null
    // una lettura persa non basta: si tiene quella di prima
    ;({ computers } = await read())
    assert.deepEqual([computers.second.off, computers.second.builds.length], [false, 1])
    ;({ computers } = await read())
    assert.deepEqual([computers.second.off, computers.second.builds.length], [true, 0])
    assert.equal(computers.first.off, false)
    world.here = 'procs failed\n'
    await read()
    ;({ computers } = await read())
    assert.deepEqual([computers.here.blind, computers.here.off], [true, false])
  }))

test('un biglietto e il processo dello stesso lavoro contano una volta sola', () =>
  office(async ({ world, read, write }) => {
    write('builds/locks/b/pid', '100')
    write('builds/locks/copy-large-text/pid', '100')
    world.msys = '  io 100 1 ? 10:00:00 bash /x/build.sh assembleDebug\n'
    world.there.due = listing(line(1, 0, 'java.exe', wrapper('large-text')), line(3, 0, 'java.exe', wrapper('mai-vista')))
    const { state, computers } = await read()
    assert.equal(state.buildCount, 2)
    assert.deepEqual(computers.second.builds.map(b => b.copy), ['large-text', ''])
  }))
