import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCollector, readSettings } from './collector.mjs'
import { History, cleanHistory } from './history.mjs'

const SECRET = 'valore-segreto-di-prova'
/** Una cartella che sparisce a fine prova. */
async function withFolder(use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-office-')).replaceAll('\\', '/')
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(`${dir}/${name}`), { recursive: true })
    fs.writeFileSync(`${dir}/${name}`, typeof text === 'string' ? text : JSON.stringify(text))
  }
  try {
    return await use(dir, write)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
/** Una raccolta coi comandi finti: `ps` è l'elenco dei processi, `calls` i programmi chiesti. */
function collectorIn(dir, ps, calls = []) {
  const run = async (file, args) => {
    calls.push([file, ...args].join(' '))
    if (args[0] === '-c') return ps()
    throw new Error('finto')
  }
  return createCollector({
    settingsFile: `${dir}/settings.json`,
    workersFile: `${dir}/workers.json`,
    data: `${dir}/data`,
    run,
    native: async () => 'procs ok\n',
    adb: async () => '',
  })
}
const NOTHING = { registry: '', limits: { folder: '', accounts: [] } }

test('i valori delle opzioni di una build non arrivano né in pagina, né in coda, né su disco', () =>
  withFolder(async (dir, write) => {
    const forms = [
      `-Pk=${SECRET}`,
      `-P k=${SECRET}`,
      `-Dk=${SECRET}`,
      `-D k=${SECRET}`,
      `--opzione ${SECRET}`,
      `--opzione=${SECRET}`,
      `--tests ${SECRET}`,
      `-x ${SECRET}`,
      SECRET,
      `:${SECRET}:${SECRET}`,
    ]
    write('settings.json', { ...NOTHING, builds: `${dir}/builds`, computers: [{ id: 'here', name: 'PC', slots: ['qui'] }] })
    write('workers.json', {})
    let lines = ''
    const collector = collectorIn(dir, () => `  io 1 0 ? 10:00:00 bash\n${lines}`)
    for (const [i, form] of forms.entries()) {
      const pid = 100 + i * 2,
        started = Date.now()
      write('builds/locks/qui/pid', `${pid}`)
      write('builds/locks/copy-foto/pid', `${pid}`)
      write(`builds/queue/1700000000000000000-${pid + 1}`, '')
      lines = `  io ${pid} 1 ? 10:00:00 bash /x/build.sh assembleDebug ${form} testDebugUnitTest\n  io ${pid + 1} 1 ? 10:00:00 bash /x/build.sh lint ${form}\n`
      write('builds/status/foto', {
        started,
        updated: started,
        tasksDone: 3,
        tasksTotal: 9,
        task: 'compileDebugKotlin',
        testsDone: 0,
        testsFailed: 0,
        failed: [],
        result: null,
      })
      await collector.once()
      const state = JSON.parse(collector.state())
      assert.equal(state.buildCount, 1, form)
      assert.equal(state.queue.length, 1, form)
      assert.ok(state.computers[0].builds[0].text[0][1].includes('app'), form)
      assert.ok(!collector.state().includes(SECRET), form)
      // riuscita: la durata va nella storia e la storia sul disco
      write('builds/status/foto', {
        started,
        updated: started,
        tasksDone: 9,
        tasksTotal: 9,
        testsDone: 4,
        testsFailed: 0,
        failed: [],
        result: 'ok',
      })
      lines = ''
      fs.rmSync(`${dir}/builds/queue/1700000000000000000-${pid + 1}`)
      await collector.once()
      assert.ok(!collector.state().includes(SECRET), form)
    }
    const saved = fs.readFileSync(`${dir}/data/history.json`, 'utf8'),
      history = JSON.parse(saved)
    assert.ok(!saved.includes(SECRET))
    assert.ok(history.recent.length > 0 && history.recent.every(x => x.result === 'ok' && x.tests === 4))
    assert.ok(Object.keys(history.durations).every(k => k.startsWith('assembleDebug')))
    assert.deepEqual(new History(`${dir}/data/history.json`).durations, history.durations)
  }))

test('una storia di prima perde i valori e tiene le durate', () =>
  withFolder((dir, write) => {
    write('history.json', {
      recent: [{ id: 'a', kind: 'build', text: `prove (solo ${SECRET})`, start: 1, end: 2 }],
      durations: { [`assembleDebug -Pk=${SECRET}`]: 1234, [`lint --opzione ${SECRET}`]: 5 },
      testTotals: { full: 90, [`testDebugUnitTest --tests ${SECRET}`]: 7 },
    })
    const history = new History(`${dir}/history.json`)
    history.save()
    const saved = fs.readFileSync(`${dir}/history.json`, 'utf8')
    assert.ok(!saved.includes(SECRET))
    assert.deepEqual(JSON.parse(saved).durations, { assembleDebug: 1234, lint: 5 })
    assert.deepEqual(JSON.parse(saved).testTotals, { full: 90, 'testDebugUnitTest filters:1': 7 })
    assert.deepEqual(cleanHistory(JSON.parse(saved)), JSON.parse(saved))
  }))

test('le impostazioni: BOM accettato, file rotto detto e non indovinato', t =>
  withFolder((dir, write) => {
    t.mock.method(console, 'error', () => {})
    const file = `${dir}/settings.json`
    write('settings.json', `\uFEFF${JSON.stringify({ port: 9, registry: '~/x.sqlite' })}`)
    const good = readSettings(file)
    assert.deepEqual([good.port, good.broken, good.registry], [9, false, `${os.homedir().replaceAll('\\', '/')}/x.sqlite`])
    write('settings.json', '{ "registry": "C:\\Users\\x" }')
    assert.deepEqual([readSettings(file).broken, readSettings(file).registry], [true, ''])
    // cambiato male a pagina accesa: restano quelle di prima
    assert.deepEqual([readSettings(file, good).broken, readSettings(file, good).registry], [true, good.registry])
    assert.equal(console.error.mock.callCount(), 4)
    assert.equal(readSettings(`${dir}/manca.json`).broken, false)
  }))

test('un valore del tipo sbagliato non ferma la raccolta, né all’avvio né dopo', t =>
  withFolder(async (dir, write) => {
    t.mock.method(console, 'error', () => {})
    write('settings.json', { ...NOTHING, limits: { folder: 5 }, computers: { id: 'here' }, port: 99999 })
    write('workers.json', { a: { who: 5 }, b: { who: 'Uno', what: 'x' } })
    const collector = collectorIn(dir, () => '')
    const read = async () => {
      await collector.once()
      await collector.readRegistry()
      collector.readLimits()
      return JSON.parse(collector.state())
    }
    let state = await read()
    assert.deepEqual(state.settingsWrong, ['limits.folder', 'computers', 'port'])
    assert.deepEqual([state.workersWrong, state.team.map(p => p.name)], [['a.who'], ['Uno']])
    assert.equal(state.computers.length, 1)
    // cambiati male a server acceso: la data del file deve cambiare
    write('settings.json', { ...NOTHING, limits: { folder: ['x'], accounts: 'codex' } })
    write('workers.json', { b: { who: ['x'] }, c: { who: 'Due' } })
    for (const f of ['settings.json', 'workers.json']) fs.utimesSync(`${dir}/${f}`, 1e9, 1e9)
    await collector.readRegistry()
    state = await read()
    assert.deepEqual([state.settingsWrong, state.workersWrong], [['limits.folder', 'limits.accounts'], ['b.who']])
    assert.deepEqual(state.team.map(p => p.name), ['Due'])
  }))

test('git si legge sempre senza lucchetti, così non dà fastidio a chi lavora', () =>
  withFolder(async (dir, write) => {
    const calls = []
    write('settings.json', { ...NOTHING, projectGit: `${dir}/git` })
    write('copia/.git', '')
    write('git/worktrees/copia/gitdir', `${dir}/copia/.git\n`)
    write('git/worktrees/copia/HEAD', 'ref: refs/heads/ramo\n')
    await collectorIn(dir, () => '', calls).once()
    const git = calls.filter(c => /git\.exe/.test(c))
    assert.equal(git.length, 1)
    for (const c of git) assert.match(c, /git\.exe --no-optional-locks /)
  }))

test('senza build, GitHub e registro non parte nessun comando, e la pagina lo sa', () =>
  withFolder(async (dir, write) => {
    const calls = []
    write('settings.json', { ...NOTHING, computers: [{ id: 'first', host: 'altro', folder: '/c/x' }, { id: 'here' }] })
    const collector = collectorIn(dir, () => '', calls)
    await collector.once()
    await collector.readRegistry()
    const state = JSON.parse(collector.state())
    assert.deepEqual(
      calls.filter(c => /ssh|gh\.exe|bash/.test(c)),
      [],
    )
    assert.deepEqual(
      [state.builds, state.repository, state.registry, state.settingsBroken, state.workersBroken],
      [false, false, 'off', false, false],
    )
  }))

test('questo PC c’è sempre, col suo carico e senza posti inventati', () =>
  withFolder(async (dir, write) => {
    for (const computers of [undefined, [], [{ id: 'first', name: 'Altro', slots: ['a'] }]]) {
      write('settings.json', { ...NOTHING, computers })
      const collector = collectorIn(dir, () => '')
      await collector.once()
      const here = JSON.parse(collector.state()).computers.at(-1)
      assert.deepEqual([here.id, here.name, here.off, here.free], ['here', '', false, null])
      assert.ok(here.memory.total > 0 && here.memory.used > 0)
    }
  }))
