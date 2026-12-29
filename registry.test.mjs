import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCollector } from './collector.mjs'
import { Registry, Wakes, buildFloors, limitsOf, matchThreads, operationOf, providerOf, shortId, shortTitle } from './registry.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  LOCAL = path.join(HERE, 'settings.json'),
  PYTHON = (fs.existsSync(LOCAL) && JSON.parse(fs.readFileSync(LOCAL, 'utf8')).python) || 'python'
const NOW = Date.now(),
  ago = s => new Date(NOW - s * 1000).toISOString()
/** Senza Python queste prove si saltano, e si legge perché. In una CI invece devono girare: lì la mancanza è un errore. */
const NO_PYTHON = (() => {
  try {
    execFileSync(PYTHON, ['-c', 'import sqlite3'], { stdio: 'ignore' })
    return false
  } catch {
    return process.env.CI ? false : `Python non trovato («${PYTHON}»): prova saltata`
  }
})()
const SECRET = 'TESTO-RISERVATO'

/** Un registro finto: stesse tabelle, contenuto inventato. */
function fakeDatabase(file, more, { transfersTable = true, runColumn = true, root } = {}) {
  const threads = [],
    transfers = [],
    runs = [],
    subagents = [],
    messages = [],
    items = [],
    requests = [],
    sessions = [],
    background = []
  const thread = (id, title, created, more = {}) =>
    threads.push([
      id,
      'p1',
      title,
      ago(created),
      ago(more.updated ?? created),
      'claudeAgent',
      JSON.stringify({
        modelSelection: { model: 'modello-1', options: [{ id: 'effort', value: 'high' }] },
        lineage: {
          parentThreadId: more.parent ?? null,
          relationshipToParent: more.fork ? 'fork' : more.parent ? 'subagent' : null,
          rootThreadId: more.root ?? id,
          ...(more.side && { sideChat: true }),
        },
        settledOverride: more.settled ? 'settled' : null,
        settledAt: more.settled ? ago(more.settled) : null,
        snoozedUntil: more.snoozed ?? null,
        pullRequests: more.pulls ?? [],
        segreto: SECRET,
      }),
    ])
  const run = (thread, n, status, from, to) =>
    runs.push([`${thread}-run${n}`, thread, n, 'claudeAgent', status, ago(from), to === undefined ? null : ago(to), '{}'])
  const item = (thread, n, type, status, tool) =>
    items.push([
      `${thread}-i${n}`,
      thread,
      n,
      type,
      status,
      ago(2),
      JSON.stringify({ toolName: tool, input: SECRET, output: SECRET }),
    ])
  /** Una chiamata a uno strumento: [strumento, stato, cominciata e finita quanti secondi fa]. */
  const calls = (thread, turn, ...list) =>
    list.forEach(([tool, status, started, ended]) => {
      const n = 100 + items.length
      items.push([
        `${thread}-c${n}`,
        thread,
        n,
        'dynamic_tool',
        status,
        ago(ended ?? started),
        JSON.stringify({ toolName: tool, startedAt: ago(started), input: { url: SECRET }, output: SECRET, title: SECRET }),
        `${thread}-run${turn}`,
      ])
    })
  const message = (id, thread, run, when, payload) =>
    messages.push([id, thread, run, 'user', ago(when), ago(when), JSON.stringify({ text: SECRET, ...payload })])
  const agent = (id, parent, child, status, started = 100, updated = started) =>
    subagents.push([id, parent, child, status, ago(started), ago(updated), JSON.stringify({ prompt: SECRET })])
  /** I lavori lasciati in background da un thread: [genere, atteso, da quanti secondi]. */
  const leaves = (thread, session, ...jobs) => {
    sessions.push([`s-${thread}`, session])
    const list = jobs.map(([kind, awaited, since], n) => {
      items.push([
        `${thread}-b${n}`,
        thread,
        n,
        'command_execution',
        'completed',
        ago(since),
        JSON.stringify({ startedAt: ago(since), input: SECRET }),
      ])
      return { kind, ...(awaited && { awaited }), itemId: `${thread}-b${n}`, taskId: SECRET, command: SECRET, description: SECRET }
    })
    background.push([`p-${thread}`, thread, `s-${thread}`, JSON.stringify({ pendingBackgroundTasks: list })])
  }
  thread('casa', 'Casa', 9000, {
    pulls: [{ number: 7, repository: 'x/y', url: 'https://example.com/7', linkedAt: ago(5), snapshot: { title: SECRET } }],
  })
  run('casa', 1, 'completed', 60, 20)
  thread('t:foto', 'Casa 0.4: editor di foto', 8000, { parent: 'casa', root: 'casa' })
  agent('a1', 'casa', 't:foto', 'running')
  run('t:foto', 1, 'running', 50)
  item('t:foto', 1, 'dynamic_tool', 'running', 'Edit')
  thread('t:prove', 'Casa: prove', 7000, { parent: 't:foto', root: 'casa' })
  agent('a2', 't:foto', 't:prove', 'running')
  run('t:prove', 1, 'completed', 90, 70)
  thread('t:chiede', 'Casa: chiede', 6000, { parent: 'casa', root: 'casa' })
  agent('a3', 'casa', 't:chiede', 'running')
  run('t:chiede', 1, 'running', 50)
  requests.push(['q1', 't:chiede', 'user_input', 'pending', ago(30), JSON.stringify({ answers: { [SECRET]: SECRET } })])
  thread('t:vecchio', 'Casa: finito da un pezzo', 5000, { parent: 'casa', root: 'casa' })
  agent('a4', 'casa', 't:vecchio', 'completed')
  run('t:vecchio', 1, 'completed', 4000, 3000)
  message('m1', 'casa', 'casa-run1', 60, { createdBy: 'user' })
  message('m2', 'casa', 'casa-run1', 50, { createdBy: 'user', scheduledTaskId: 's1' })
  message('m3', 'casa', null, 40, { createdBy: 'agent', delegatedCompletion: { taskIds: ['a2', 'ignoto'] } })
  message('m4', 'casa', null, 35, { createdBy: 'agent', notification: { summary: SECRET } })
  message('m5', 't:foto', null, 30, { createdBy: 'agent', senderThreadId: 'casa' })
  thread('altro', 'Un altro lavoro', 4000, { snoozed: ago(-900) })
  run('altro', 1, 'failed', 300, 200)
  message('m6', 'altro', 'altro-run1', 300, { createdBy: 'user' })
  for (let i = 0; i < 5; i++) thread(`chiuso${i}`, `Chiuso ${i}`, 90000, { settled: 1000 * (i + 1) })
  // una partenza che aspetta la fine del turno
  runs.push([
    'foto-coda',
    't:foto',
    2,
    'claudeAgent',
    'queued',
    ago(9),
    null,
    JSON.stringify({ userMessageId: 'm7', segreto: SECRET }),
  ])
  message('m7', 't:foto', 'foto-coda', 9, { createdBy: 'agent', scheduledTaskId: 'task:giro' })
  const tasks = [],
    task = (id, enabled, schedule, thread, next, last, result) =>
      tasks.push([
        `task:${id}`,
        `Esempio ${id}`,
        SECRET,
        enabled,
        JSON.stringify(schedule),
        'p1',
        thread,
        next && ago(next),
        last && ago(last),
        result,
        SECRET,
        3,
        ago(10),
        SECRET,
        SECRET,
        SECRET,
      ])
  task('giro', 1, { type: 'interval', everyMs: 2700000 }, 'casa', -600, 60, 'succeeded')
  task('fermo', 0, { type: 'fixed_time', timeOfDay: '09:00', weekdays: [1, 2] }, 't:foto', null, null, 'never')
  task('sola', 1, { type: 'webhook', signature: { secret: SECRET }, filters: [{ value: SECRET }] }, null, null, null, 'never')
  task('chiusa', 1, { type: 'once', runAt: ago(-60) }, 'chiuso4', -60, null, 'never')
  /** Una riga dei passaggi di contesto, con lo schema vero: il testo di un errore non deve uscire. */
  const transfer = (id, type, from, to, status, updated, error = null) =>
    transfers.push([
      id,
      from,
      to,
      null,
      type,
      status,
      'claudeAgent',
      'claudeAgent',
      ago(updated),
      JSON.stringify({ id, type, status, error, sourcePoint: { threadId: SECRET }, consumedAt: null }),
      'claudeAgent',
      'claudeAgent',
    ])
  more?.({ thread, run, agent, leaves, transfer, calls })
  const P = 'orchestration_v2_projection_'
  const script = `import json,sqlite3,sys
d=json.load(sys.stdin); db=sqlite3.connect(sys.argv[1]); P='${P}'
db.execute('PRAGMA journal_mode=WAL')
db.executescript(f'''
CREATE TABLE {P}threads(thread_id TEXT PRIMARY KEY,project_id,title,created_at,updated_at,provider_instance_id,payload_json,archived_at,deleted_at);
CREATE TABLE {P}runs(run_id TEXT PRIMARY KEY,thread_id,ordinal,provider,status,requested_at,completed_at,payload_json);
CREATE TABLE {P}subagents(subagent_id TEXT PRIMARY KEY,thread_id,child_thread_id,status,started_at,updated_at,payload_json);
CREATE TABLE {P}provider_sessions(provider_session_id TEXT PRIMARY KEY,status);
CREATE TABLE {P}provider_threads(provider_thread_id TEXT PRIMARY KEY,thread_id,provider_session_id,payload_json);
CREATE TABLE {P}messages(message_id TEXT PRIMARY KEY,thread_id,run_id,role,created_at,updated_at,payload_json);
CREATE TABLE {P}turn_items(turn_item_id TEXT PRIMARY KEY,thread_id,ordinal,type,status,updated_at,payload_json${runColumn ? ',run_id' : ''});
CREATE TABLE {P}runtime_requests(runtime_request_id TEXT PRIMARY KEY,thread_id,kind,status,created_at,payload_json);
${
    transfersTable
      ? `CREATE TABLE {P}context_transfers(context_transfer_id TEXT PRIMARY KEY,source_thread_id TEXT NOT NULL,target_thread_id TEXT NOT NULL,target_run_id TEXT,type TEXT NOT NULL,status TEXT NOT NULL,source_provider TEXT,target_provider TEXT,updated_at TEXT NOT NULL,payload_json TEXT NOT NULL,source_provider_instance_id TEXT,target_provider_instance_id TEXT);
CREATE INDEX {P}context_transfers_source_thread_status_idx ON {P}context_transfers(source_thread_id,status);`
      : ''
  }
CREATE TABLE scheduled_tasks(task_id,title,prompt,enabled,schedule_json,project_id,thread_id,next_run_at,last_run_at,last_run_status,last_run_error,run_count,updated_at,webhook_token,webhook_secret,gate_script);
CREATE TABLE projection_projects(project_id TEXT PRIMARY KEY,title,created_at); INSERT INTO projection_projects VALUES('p1','progetto','2026-01-01T00:00:00.000Z');''')
if d['root']:
    # una versione di T3 che dice anche dov'è il progetto; il secondo non ha conversazioni
    for c in ('workspace_root','scripts_json'): db.execute(f'ALTER TABLE projection_projects ADD COLUMN {c}')
    db.execute("INSERT INTO projection_projects(project_id,title,created_at) VALUES('p2','altro','2026-01-01T00:00:00.000Z')")
    db.execute('UPDATE projection_projects SET workspace_root=?, scripts_json=?',(d['root'],'${SECRET}'))
del d['root']
for t,rows in d.items():
    for r in rows: db.execute(f"INSERT INTO {'' if t=='scheduled_tasks' else P}{t} VALUES({','.join('?'*len(r))}{',NULL,NULL' if t=='threads' else ''})",r)
db.commit(); db.close()`
  execFileSync(PYTHON, ['-c', script, file], {
    input: JSON.stringify({
      root: root ?? null,
      threads,
      runs,
      subagents,
      messages,
      turn_items: items.map(r => (runColumn ? [...r.slice(0, 7), r[7] ?? null] : r.slice(0, 7))),
      runtime_requests: requests,
      provider_sessions: sessions,
      provider_threads: background,
      scheduled_tasks: tasks,
      ...(transfersTable && { context_transfers: transfers }),
    }),
    env: { ...process.env, PYTHONUTF8: '1' },
  })
}

/** Col computer carico la lettura si interrompe da sola e risponde «busy»: la pagina riprova al giro dopo, e così le prove. */
async function readCalmly(registry, moved) {
  let out
  for (let i = 0; i < 20; i++) {
    out = await registry.read(moved)
    if (out.error !== 'busy') break
    await new Promise(r => setTimeout(r, 100))
  }
  return out
}

test('registro finto: persone, stati, messaggi e nessun testo riservato', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    file = path.join(folder, 'finto.sqlite').replaceAll('\\', '/')
  const registry = new Registry(PYTHON, path.join(HERE, 'registry.py'), file)
  t.after(async () => {
    const gone = new Promise(r => registry.child?.once('exit', r) ?? r())
    registry.stop()
    await gone
    fs.rmSync(folder, { recursive: true, force: true })
  })
  fakeDatabase(file)
  const before = fs.readFileSync(file)
  const raw = await readCalmly(registry)
  assert.ok(raw.threads, JSON.stringify(raw))
  assert.ok(!JSON.stringify(raw).includes(SECRET))
  assert.deepEqual(fs.readFileSync(file), before)
  const team = [
    { role: 'lead', name: 'Regia', short: 'Regia', copies: [] },
    { role: 'main', name: 'Agente foto', short: 'Foto', what: 'foto', copies: ['foto-1'] },
  ]
  const tower = buildFloors(raw, {
    settings: { main: 'casa', floors: { casa: 'Casa bella' }, threads: { foto: 'Agente foto' } },
    team,
    now: NOW,
  })
  assert.deepEqual(
    tower.floors.map(f => [f.name, f.main, f.snoozed, f.project]),
    [
      ['Casa bella', true, false, 'progetto'],
      ['Un altro lavoro', false, true, 'progetto'],
    ],
  )
  const [casa, altro] = tower.floors
  // chi ha finito da un pezzo è uscito; ognuno è legato a chi l'ha chiamato davvero
  assert.deepEqual(
    casa.people.map(p => [p.short, p.role, p.parent, p.status, p.operation]),
    [
      ['Regia', 'lead', null, 'waits', null],
      ['Foto', 'main', 'casa', 'works', 'write'],
      ['Prove', 'helper', 'foto', 'waits', null],
      ['Chiede', 'main', 'casa', 'asks', null],
    ],
  )
  assert.deepEqual(casa.people[0].waiting, { since: NOW - 100000, jobs: [], agents: ['foto', 'chiede'] })
  assert.deepEqual(casa.people[1].copies, ['foto-1'])
  // il turno in coda ha già un altro abbonamento: finché lavora quello di prima conta quello di prima
  const using = more => {
    const threads = raw.threads.map(t => (shortId(t.id) === 'foto' ? { ...t, ...more } : t))
    const floors = buildFloors({ ...raw, threads }, { settings: { main: 'casa' }, team, now: NOW }).floors
    return floors.flatMap(f => f.people).find(p => p.id === 'foto').instance
  }
  // l'ultimo push è del progetto: ce l'hanno tutti i suoi piani, e nessuna persona
  const asked = []
  const pushed = buildFloors(raw, { settings: { main: 'casa' }, team, now: NOW, pushedAt: id => (asked.push(id), NOW - 1000) })
  assert.deepEqual(pushed.floors.map(f => f.pushed), [NOW - 1000, NOW - 1000])
  assert.deepEqual([...new Set(asked)], ['p1'])
  assert.ok(!JSON.stringify(pushed.floors.map(f => f.people)).includes('pushed'))
  const { live, run } = raw.threads.find(t => shortId(t.id) === 'foto')
  assert.equal(using({ live: { ...live, provider: 'codex' }, run: { ...run, provider: 'claudeAgent_2' } }), 'codex')
  assert.equal(using({ live: null, run: { ...run, provider: 'claudeAgent_2' } }), 'claudeAgent_2')
  assert.deepEqual(casa.people[0].pulls, [{ number: 7, url: 'https://example.com/7' }])
  assert.equal(altro.people[0].status, 'error')
  assert.deepEqual([casa.people[1].provider, casa.people[1].model, casa.people[1].effort], ['Claude', 'modello-1', 'high'])
  // il giro dopo usa quello che ha già letto e dice le stesse cose
  const again = await readCalmly(registry)
  assert.deepEqual({ ...again, ms: 0 }, { ...raw, ms: 0 })
  // il messaggio programmato e la notifica non sono scritti a mano; la consegna di uno sconosciuto non conta
  assert.deepEqual(
    casa.events.map(e => [e.type, e.from ?? null, e.to ?? null]),
    [
      ['message', null, 'casa'],
      ['task', null, 'casa'],
      ['delivery', 'prove', 'casa'],
      ['send', 'casa', 'foto'],
      ['reply', 'casa', null],
      ['task', null, 'foto'],
    ],
  )
  assert.deepEqual(
    casa.due.map(e => [e.id, e.task, e.to]),
    [['m-m7', 'giro', 'foto']],
  )
  // le automazioni: sul piano della loro conversazione, o in portineria
  assert.deepEqual(
    casa.tasks.map(t => [t.id, t.enabled, t.next, t.schedule.type]),
    [
      ['giro', true, NOW + 600000, 'interval'],
      ['fermo', false, null, 'fixed_time'],
    ],
  )
  assert.deepEqual(casa.tasks[1].schedule.days, [1, 2])
  assert.deepEqual(
    tower.lodge.map(t => [t.id, t.closed, t.project]),
    [
      ['sola', false, 'progetto'],
      ['chiusa', true, 'progetto'],
    ],
  )
  assert.equal(tower.boss, 'casa')
  assert.deepEqual([tower.closed, tower.floors.some(f => f.name.startsWith('Chiuso')), 'free' in tower], [5, false, false])
})

test('chi ha chiuso il turno ma aspetta un comando o un agente è in attesa, finché T3 lo aspetta', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
  const look = async (name, more) => {
    const file = path.join(folder, name).replaceAll('\\', '/')
    fakeDatabase(file, more)
    const registry = new Registry(PYTHON, path.join(HERE, 'registry.py'), file)
    const raw = await readCalmly(registry),
      gone = new Promise(r => registry.child.once('exit', r))
    registry.stop()
    await gone
    assert.ok(raw.threads, JSON.stringify(raw))
    assert.ok(!JSON.stringify(raw).includes(SECRET))
    const { floors } = buildFloors(raw, { now: NOW })
    return id => floors.flatMap(f => f.people).find(p => p.id === id)
  }
  // il capo aspetta l'ufficio, che ha finito il turno e aspetta un comando; il server di prova acceso non conta
  const scene =
    (session, jobs, open) =>
    ({ thread, run, agent, leaves }) => {
      thread('capo', 'Capo', 900)
      run('capo', 1, 'completed', 700, 600)
      thread('t:ufficio', 'Ufficio', 800, { parent: 'capo', root: 'capo' })
      run('t:ufficio', 1, 'completed', 500, 90)
      // la consegna del compito di prima è stata toccata dopo l'inizio di quello nuovo
      agent('u1', 'capo', 't:ufficio', 'completed', 800, 500)
      agent('u2', 'capo', 't:ufficio', open ? 'running' : 'completed', 510, 510)
      leaves('t:ufficio', session, ...jobs)
      thread('solo', 'Da solo', 700)
      run('solo', 1, 'completed', 400, 300)
      leaves('solo', session, ...jobs.map(([kind, , since]) => [kind, false, since]))
    }
  let who = await look('attesa.sqlite', scene('ready', [['command', true, 95], ['command', false, 400]], true))
  assert.deepEqual([who('capo').status, who('capo').waiting], ['waits', { since: NOW - 510000, jobs: [], agents: ['ufficio'] }])
  assert.deepEqual(
    [who('ufficio').status, who('ufficio').waiting, who('ufficio').since],
    ['waits', { since: NOW - 95000, jobs: [{ kind: 'command', n: 1 }], agents: [] }, NOW - 95000],
  )
  assert.deepEqual([who('solo').status, who('solo').waiting], ['done', null])
  // un aiutante interno si aspetta sempre, anche se nessuno lo ha detto
  who = await look('aiutante.sqlite', scene('ready', [['subagent', true, 95]], true))
  assert.equal(who('solo').status, 'waits')
  // finito il lavoro e chiuso il compito, l'attesa sparisce
  who = await look('finita.sqlite', scene('ready', [], false))
  assert.deepEqual([who('capo').status, who('ufficio').status, who('capo').waiting], ['done', 'done', null])
  // e anche se la sessione si è chiusa lasciando l'elenco pieno
  who = await look('chiusa.sqlite', scene('stopped', [['command', true, 95]], false))
  assert.deepEqual([who('capo').status, who('ufficio').status], ['done', 'done'])
})

test('chi si trasferisce cambia piano coi suoi agenti, e chi gli ha dato il compito lo aspetta ancora', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    file = path.join(folder, 'trasloco.sqlite').replaceAll('\\', '/')
  fakeDatabase(file, ({ thread, run, agent }) => {
    thread('capo', 'Lavoro: vecchia casa', 900)
    run('capo', 1, 'completed', 700, 600)
    thread('nuova', 'Lavoro: casa nuova', 850)
    thread('t:ufficio', 'Ufficio', 800, { parent: 'capo', root: 'capo' })
    run('t:ufficio', 1, 'running', 500)
    agent('u1', 'capo', 't:ufficio', 'running', 510)
    thread('t:aiuto', 'Aiuto', 700, { parent: 't:ufficio', root: 'capo' })
    run('t:aiuto', 1, 'running', 400)
    agent('u2', 't:ufficio', 't:aiuto', 'running', 410)
    // la sua conversazione è chiusa: senza trasloco non si vede
    thread('finita', 'Finita', 950, { settled: 100 })
    thread('t:rimasto', 'Rimasto', 650, { parent: 'finita', root: 'finita' })
    run('t:rimasto', 1, 'running', 300)
    agent('u3', 'finita', 't:rimasto', 'running', 310)
  })
  const registry = new Registry(PYTHON, path.join(HERE, 'registry.py'), file)
  t.after(async () => {
    const gone = new Promise(r => registry.child?.once('exit', r) ?? r())
    registry.stop()
    await gone
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
  })
  let raw
  const look = async (moved, more = {}) => {
    raw = await readCalmly(registry, moved)
    assert.ok(raw.threads, JSON.stringify(raw))
    assert.ok(!JSON.stringify(raw).includes(SECRET))
    return buildFloors(raw, { settings: { ...more, moved }, now: NOW })
  }
  const where = tower =>
    tower.floors
      .filter(f => ['capo', 'nuova'].includes(f.id))
      .map(f => f.people.map(p => [p.id, p.role, p.parent, p.status]))
  const still = [
    [['capo', 'lead', null, 'waits'], ['ufficio', 'main', 'capo', 'works'], ['aiuto', 'helper', 'ufficio', 'works']],
    [['nuova', 'lead', null, 'done']],
  ]
  assert.deepEqual(where(await look({})), still)
  let tower = await look({ 't:ufficio': 'nuova', 't:rimasto': 'nuova' }, { floors: { capo: 'Casa di prima' } })
  assert.deepEqual(where(tower), [
    [['capo', 'lead', null, 'waits']],
    [
      ['nuova', 'lead', null, 'done'],
      ['ufficio', 'main', 'nuova', 'works'],
      ['aiuto', 'helper', 'ufficio', 'works'],
      ['rimasto', 'main', 'nuova', 'works'],
    ],
  ])
  const people = tower.floors.flatMap(f => f.people),
    who = id => people.find(p => p.id === id)
  assert.deepEqual(who('capo').waiting, { since: NOW - 510000, jobs: [], agents: ['ufficio'] })
  assert.deepEqual(who('ufficio').from, { id: 'capo', name: 'Casa di prima' })
  assert.deepEqual(who('rimasto').from, { id: 'finita', name: 'Finita' })
  assert.ok(!('from' in who('aiuto')) && !tower.strays.length)
  // dal piano delle build ci si porta il nome, non le cartelle: quelle non devono far ricomparire nessuno
  const team = [{ role: 'main', name: 'Agente 7', short: 'Sette', what: '', copies: ['cartella-7'] }]
  tower = buildFloors(raw, { settings: { main: 'capo', threads: { ufficio: 'Agente 7' }, moved: { 't:ufficio': 'nuova' } }, team, now: NOW })
  assert.deepEqual(tower.floors.find(f => f.id === 'capo').away, ['cartella-7'])
  assert.deepEqual(
    tower.floors.flatMap(f => f.people).filter(p => p.id === 'ufficio').map(p => [p.short, p.copies]),
    [['Sette', []]],
  )
  // voci che non portano da nessuna parte, anche se si rincorrono: ognuno resta dov'è, e si dice quali
  tower = await look({ 't:sparito%': 'nuova', 't:ufficio': 't:aiuto', 't:aiuto': 't:ufficio', nuova: 'capo', 't:rimasto': 'mai-vista' })
  assert.deepEqual(where(tower), still)
  assert.deepEqual(tower.strays, ['sparito%', 'ufficio', 'aiuto', 'nuova', 'rimasto'])
  // già a casa sua: non è un trasloco. Voce appena scritta e non ancora cercata: si aspetta senza lamentarsi
  tower = await look({ 't:ufficio': 'capo' })
  assert.deepEqual([where(tower), tower.strays], [still, []])
  tower = buildFloors({ ...raw, places: {} }, { settings: { moved: { 't:ufficio': 'nuova' } }, now: NOW })
  assert.deepEqual([where(tower), tower.strays], [still, []])
})

/** Una famiglia di fork: casa → uno → nipote, casa → due; e una chat laterale, che non è un piano. */
const family = ({ thread, run, agent, transfer }) => {
  thread('origine', 'Lavoro: origine', 900)
  run('origine', 1, 'completed', 700, 600)
  thread('t:resta', 'Resta qui', 850, { parent: 'origine', root: 'origine' })
  run('t:resta', 1, 'running', 500)
  agent('r1', 'origine', 't:resta', 'running', 510)
  thread('uno', 'Lavoro: uno', 400, { parent: 'origine', root: 'origine', fork: true })
  run('uno', 1, 'completed', 390, 300)
  // il registro dà agli agenti di un fork la radice della prima conversazione
  thread('t:suo', 'Suo agente', 380, { parent: 'uno', root: 'origine' })
  run('t:suo', 1, 'running', 370)
  agent('s1', 'uno', 't:suo', 'running', 375)
  thread('due', 'Lavoro: due', 350, { parent: 'origine', root: 'origine', fork: true })
  thread('nipote', 'Lavoro: nipote', 200, { parent: 'uno', root: 'origine', fork: true })
  thread('laterale', 'Una domanda al volo', 100, { parent: 'origine', root: 'origine', fork: true, side: true })
  thread('spenta', 'Lavoro: spenta', 9000, { settled: 50 })
  thread('orfano', 'Lavoro: orfano', 150, { parent: 'spenta', root: 'spenta', fork: true })
  thread('perso', 'Lavoro: perso', 140, { parent: 'mai-vista', root: 'mai-vista', fork: true })
  transfer('x1', 'fork', 'origine', 'uno', 'consumed', 390)
  transfer('x2', 'merge_back', 'uno', 'origine', 'superseded', 90)
  transfer('x3', 'merge_back', 'uno', 'origine', 'consumed', 80)
  transfer('x4', 'merge_back', 'uno', 'origine', 'pending', 20)
  // un passaggio con un'altra conversazione, uno di altro genere e uno che non si può consegnare: non sono riunioni
  transfer('x5', 'merge_back', 'due', 'altro', 'consumed', 70)
  transfer('x6', 'subagent_result', 'due', 'origine', 'consumed', 60)
  transfer('x7', 'merge_back', 'due', 'origine', 'pending', 50, SECRET)
  transfer('x8', 'merge_back', 'due', 'origine', 'failed', 40)
}

test('un fork: da dove è nato, la riunione in attesa e quella consegnata; una chat laterale non è un piano', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
  const look = async (name, moved, options) => {
    const file = path.join(folder, name).replaceAll('\\', '/')
    fakeDatabase(file, family, options)
    const registry = new Registry(PYTHON, path.join(HERE, 'registry.py'), file),
      raw = await readCalmly(registry, moved),
      gone = new Promise(r => registry.child.once('exit', r))
    registry.stop()
    await gone
    assert.ok(raw.threads, JSON.stringify(raw))
    assert.ok(!JSON.stringify(raw).includes(SECRET))
    return raw
  }
  const raw = await look('famiglia.sqlite'),
    tower = buildFloors(raw, { settings: { floors: { origine: 'Bella origine' } }, now: NOW }),
    floor = id => tower.floors.find(f => f.id === id),
    ids = id => floor(id).people.map(p => p.id)
  assert.ok(!floor('laterale') && !JSON.stringify(raw).includes('Una domanda al volo'))
  assert.equal(floor('origine').fork, null)
  assert.deepEqual(floor('uno').fork, {
    from: 'origine',
    name: 'Bella origine',
    seed: 'origine',
    depth: 1,
    merged: { id: 'x3', at: NOW - 80000 },
    merging: NOW - 20000,
  })
  assert.deepEqual([floor('due').fork.merged, floor('due').fork.merging], [null, null])
  assert.deepEqual([floor('nipote').fork.from, floor('nipote').fork.seed, floor('nipote').fork.depth], ['uno', 'origine', 2])
  // conversazione d'origine chiusa: se ne sa il nome; eliminata: nemmeno quello
  assert.deepEqual([floor('orfano').fork.from, floor('orfano').fork.name], ['spenta', 'Spenta'])
  assert.deepEqual([floor('perso').fork.from, floor('perso').fork.name], ['mai-vista', ''])
  // gli agenti restano dove sono: quelli di prima all'origine, quelli del fork sul suo piano
  assert.deepEqual([ids('origine'), ids('uno')], [['origine', 'resta'], ['uno', 'suo']])
  assert.deepEqual([floor('origine').people[0].waiting.agents, floor('uno').people[0].waiting.agents], [['resta'], ['suo']])
  // anche l'agente di un fork si può trasferire, e si sa da dove arriva davvero
  const moved = { 't:suo': 'due' },
    after = buildFloors(await look('trasloco.sqlite', moved), { settings: { moved }, now: NOW }),
    people = after.floors.find(f => f.id === 'due').people
  assert.deepEqual(people.map(p => [p.id, p.from?.id ?? null]), [['due', null], ['suo', 'uno']])
  assert.deepEqual(after.floors.find(f => f.id === 'uno').people[0].waiting.agents, ['suo'])
  assert.deepEqual(after.strays, [])
  // T3 senza la tabella delle riunioni: il palazzo c'è lo stesso, e il fork dice da dove viene
  const old = buildFloors(await look('vecchio.sqlite', {}, { transfersTable: false }), { now: NOW }).floors.find(f => f.id === 'uno')
  assert.deepEqual([old.fork.from, old.fork.merged, old.fork.merging], ['origine', null, null])
})

test('browser interno: chi lo usa, la tenuta fra due chiamate, la chiusura e la fine del turno', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-'))
  const readers = []
  t.after(async () => {
    for (const r of readers) {
      const gone = new Promise(done => r.child?.once('exit', done) ?? done())
      r.stop()
      await gone
    }
    fs.rmSync(folder, { recursive: true, force: true })
  })
  const T3 = 'mcp__t3-code__',
    open = `${T3}preview_open`,
    act = `${T3}preview_act`,
    snap = `${T3}preview_snapshot`
  const now = Date.now(),
    late = (now - NOW) / 1000 // `ago` conta da quando è partito il file
  const from = s => s - late
  /** Caso → turno, stato del turno e chiamate; quello che si aspetta sta sotto. */
  const cases = {
    'una chiamata in corso': ['running', [open, 'running', from(3)]],
    'fra due chiamate': ['running', [open, 'completed', from(90), from(88)], [act, 'completed', from(50), from(47)], ['Read', 'completed', from(30), from(29)]],
    'una pausa lunga ricomincia': ['running', [open, 'completed', from(300), from(298)], [act, 'completed', from(20), from(18)]],
    'passato più di un minuto': ['running', [open, 'completed', from(90), from(85)]],
    chiuso: ['running', [open, 'completed', from(30), from(28)], [`${T3}t3_preview_close`, 'completed', from(5), from(4)]],
    'riaperto dopo la chiusura': ['running', [open, 'completed', from(30), from(28)], [`${T3}t3_preview_close`, 'completed', from(20), from(19)], [open, 'completed', from(9), from(8)]],
    'turno finito': ['completed', [open, 'completed', from(8), from(5)]],
    'del turno prima': ['running', [open, 'completed', from(8), from(5), 0]],
    'solo sguardi': ['running', [`${T3}preview_status`, 'completed', from(5), from(4)], [`${T3}t3_preview_list`, 'completed', from(3), from(2)]],
    'altri strumenti': ['running', [`${T3}html_preview`, 'completed', from(9), from(8)], [`${T3}html_render`, 'completed', from(7), from(6)], ['mcp__claude-in-chrome__navigate', 'completed', from(5), from(4)], ['mcp__claude-in-chrome__computer', 'running', from(3)]],
    'andata male': ['running', [open, 'failed', from(5), from(4)]],
    'un altro prefisso': ['running', ['t3-code.preview_navigate', 'completed', from(5), from(4)]],
    'tante righe': ['running', ...Array.from({ length: 60 }, (_, i) => [snap, 'completed', from(130 - i * 2), from(129 - i * 2)])],
  }
  const build = (file, options) =>
    fakeDatabase(
      file,
      ({ thread, run, agent, calls }) =>
        Object.entries(cases).forEach(([name, [state, ...list]], i) => {
          const id = `t:b${i}`
          thread(id, name, 1000 - i, { parent: 'casa', root: 'casa' })
          agent(`b${i}`, 'casa', id, state)
          run(id, 1, state, from(400), state === 'completed' ? from(2) : undefined)
          for (const [tool, status, started, ended, turn = 1] of list) calls(id, turn, [tool, status, started, ended])
        }),
      options,
    )
  const look = async (file, times = 1) => {
    const r = new Registry(PYTHON, path.join(HERE, 'registry.py'), file)
    readers.push(r)
    let raw
    // il primo giro può essere lento su un computer occupato: si riprova, come fa la pagina
    for (let i = 0, good = 0; i < 12 && good < times; i++) (raw = await r.read()).threads && good++
    assert.ok(raw.threads, JSON.stringify(raw))
    assert.ok(!JSON.stringify(raw).includes(SECRET))
    const { floors } = buildFloors(raw, { settings: { main: 'casa' }, now: Date.now() })
    assert.ok(!JSON.stringify(floors).includes(SECRET))
    return Object.fromEntries(floors.flatMap(f => f.people).map(p => [p.title, p]))
  }
  const file = path.join(folder, 'browser.sqlite').replaceAll('\\', '/')
  build(file)
  // letto una volta o tre, il risultato è lo stesso: le righe già viste non si contano due volte
  for (const times of [1, 3]) {
    const people = await look(file, times),
      near = (name, field, seconds) => {
        const got = (Date.now() - people[name].browser[field]) / 1000
        assert.ok(Math.abs(got - seconds) < 6, `${name} ${field}: ${got}`)
      }
    for (const name of ['passato più di un minuto', 'chiuso', 'turno finito', 'del turno prima', 'solo sguardi', 'altri strumenti', 'andata male'])
      assert.equal(people[name]?.browser ?? null, null, name)
    assert.deepEqual(Object.keys(people['una chiamata in corso'].browser).sort(), ['last', 'more', 'open', 'since'])
    assert.equal(people['una chiamata in corso'].browser.open, true)
    assert.equal(people['una chiamata in corso'].operation, 'browser')
    near('una chiamata in corso', 'since', 3)
    assert.equal(people['fra due chiamate'].browser.open, false)
    near('fra due chiamate', 'since', 90)
    near('fra due chiamate', 'last', 47)
    near('una pausa lunga ricomincia', 'since', 20)
    near('riaperto dopo la chiusura', 'since', 9)
    near('un altro prefisso', 'since', 5)
    // più in là delle ultime righe non si guarda: lo si dice
    assert.equal(people['tante righe'].browser.more, true)
    assert.equal(people['fra due chiamate'].browser.more, false)
  }
  // uno schema senza la colonna del turno: niente proiettore, ma il resto c'è
  const old = path.join(folder, 'vecchio.sqlite').replaceAll('\\', '/')
  build(old, { runColumn: false })
  const people = await look(old)
  assert.equal(people['una chiamata in corso'].browser, null)
  assert.equal(people['una chiamata in corso'].status, 'works')
})

test('la chiamata al browser che finisce fra due giri, e la chiusura che arriva dopo', { skip: NO_PYTHON }, () => {
  const script = `import json,sys
sys.path.insert(0,sys.argv[1]); sys.dont_write_bytecode=True
from registry import browse
iso=lambda s:'2026-01-01T00:%02d:%02d.000Z'%(s//60,s%60)
from registry import moment
zero=moment(iso(0))
row=lambda n,name,status,start,end:{'ordinal':n,'run':'r','status':status,'updated':iso(end),'tool':1,'name':name,'started':iso(start)}
was,out=browse(None,[row(1,'x_preview_open','completed',0,2),row(2,'x_preview_wait_for','running',10,10)],'r',zero+90)
a=[was['after'],out['open'],out['since']==zero*1000]
was,out=browse(was,[row(2,'x_preview_wait_for','completed',10,100)],'r',zero+120)
a+=[was['after'],out['open'],out['last']==(zero+100)*1000,out['since']==zero*1000]
kept,out=browse(was,[],'r',zero+161)
a+=[out]
kept,out=browse(was,[row(3,'x_preview_close','completed',121,122)],'r',zero+123)
a+=[out]
kept,out=browse(was,[],'r2',zero+123)
a+=[out]
print(json.dumps(a))`
  const got = JSON.parse(execFileSync(PYTHON, ['-B', '-c', script, HERE], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } }))
  assert.deepEqual(got, [1, true, true, 2, false, true, true, null, null, null])
})

test('la cartella del progetto serve al server per i push, e non esce da lì', { skip: NO_PYTHON }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    // il progetto è una sottocartella del repository, e ha un nome che si riconosce
    repository = path.join(dir, 'CARTELLA-RISERVATA'),
    root = path.join(repository, 'pezzo'),
    logs = path.join(repository, '.git/logs/refs/remotes/origin'),
    at = Math.floor(Date.now() / 1000) - 2
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))
  for (const d of [root, logs]) fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(repository, '.git/config'), '[remote "origin"]\n\turl = https://github.com/esempio/prova.git\n')
  fs.writeFileSync(path.join(logs, 'main'), `0 0 Prova <prova@example.com> ${at} +0100\tupdate by push\n`)
  const printed = ['log', 'warn', 'error'].map(k => t.mock.method(console, k, () => {}))
  const look = async (name, options) => {
    const home = path.join(dir, name),
      file = path.join(home, 'finto.sqlite')
    fs.mkdirSync(home)
    fakeDatabase(file, null, options)
    fs.writeFileSync(
      path.join(home, 'settings.json'),
      JSON.stringify({ registry: file, python: PYTHON, limits: { folder: '', accounts: [] } }),
    )
    fs.writeFileSync(path.join(home, 'workers.json'), '{}')
    const collector = createCollector({
      settingsFile: path.join(home, 'settings.json'),
      workersFile: path.join(home, 'workers.json'),
      data: path.join(home, 'data'),
      run: async () => {
        throw new Error('finto')
      },
      adb: async () => '',
    })
    let state
    for (let i = 0; i < 20 && !state?.tower; i++) {
      if (i) await new Promise(r => setTimeout(r, 100))
      await collector.readRegistry()
      state = JSON.parse(collector.state() || '{}')
    }
    collector.readPushes()
    await collector.once()
    collector.stop()
    const text = collector.state()
    for (const word of ['CARTELLA-RISERVATA', SECRET]) {
      assert.ok(!text.includes(word))
      assert.ok(!JSON.stringify(printed.flatMap(m => m.mock.calls.map(c => c.arguments.map(String)))).includes(word))
      const data = path.join(home, 'data')
      for (const f of fs.existsSync(data) ? fs.readdirSync(data) : [])
        assert.ok(!fs.readFileSync(path.join(data, f), 'utf8').includes(word), f)
    }
    return JSON.parse(text).tower.floors.map(f => f.pushed)
  }
  const [known, unknown] = [await look('nuovo', { root }), await look('vecchio')]
  assert.ok(known.length && known.every(p => p === at * 1000), String(known))
  assert.ok(unknown.length && unknown.every(p => !p), 'senza la colonna la pagina va come prima')

  const registry = new Registry(PYTHON, path.join(HERE, 'registry.py'), path.join(dir, 'nuovo/finto.sqlite')),
    raw = await readCalmly(registry),
    gone = new Promise(r => registry.child.once('exit', r))
  registry.stop()
  await gone
  assert.deepEqual(raw.folders, { p1: root }, 'solo i progetti con una conversazione aperta')
})

test('registro con uno schema diverso o assente: un errore, non un blocco', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    file = path.join(folder, 'altro.sqlite').replaceAll('\\', '/')
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }))
  execFileSync(PYTHON, [
    '-c',
    "import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute('PRAGMA journal_mode=WAL'); d.execute('create table x(y)'); d.commit(); d.close()",
    file,
  ])
  const plain = `${file}-senza-wal`,
    text = `${file}-testo`
  execFileSync(PYTHON, [
    '-c',
    "import sqlite3,sys; d=sqlite3.connect(sys.argv[1]); d.execute('create table x(y)'); d.commit()",
    plain,
  ])
  fs.writeFileSync(text, 'non è un database, ma è più lungo di venti byte')
  // ogni causa ha il suo nome, così la pagina può dire che cosa fare
  for (const [python, database, error] of [
    [PYTHON, file, 'format'],
    [PYTHON, text, 'format'],
    [PYTHON, plain, 'journal'],
    [PYTHON, `${file}-manca`, 'missing'],
    ['python-che-non-esiste', file, 'python'],
  ]) {
    const r = new Registry(python, path.join(HERE, 'registry.py'), database),
      out = await r.read()
    assert.equal(out.error, error, database)
    // un file aperto non si può cancellare: si aspetta che chi legge sia uscito
    const gone = new Promise(done => (r.child ? r.child.once('exit', done) : done()))
    r.stop()
    await gone
  }
  assert.ok(!fs.existsSync(`${file}-manca`))
})

test('residuo degli abbonamenti: solo i campi previsti', () => {
  const text = JSON.stringify({
    auth: { email: SECRET, token: SECRET },
    displayName: 'Due',
    accentColor: '#54115d',
    usageLimits: {
      checkedAt: ago(60),
      resetCredits: SECRET,
      windows: [
        { label: 'Session', windowDurationMins: 300, usedPercent: 12.4, resetsAt: ago(-60), altro: SECRET },
        { label: 'rotta' },
      ],
    },
  })
  const l = limitsOf(text, 'claudeAgent_2', NOW)
  assert.deepEqual(l, {
    instance: 'claudeAgent_2',
    provider: 'Claude',
    account: 'Due',
    color: '#54115d',
    checkedAt: NOW - 60000,
    windows: [{ label: 'Session', minutes: 300, left: 88, resetsAt: NOW + 60000 }],
    stale: false,
  })
  assert.equal(limitsOf(text, 'x', NOW + 31 * 60000).stale, true)
  assert.equal(limitsOf('{}', 'codex', NOW).stale, true)
  // il mese non dichiara la durata: si conta quello di calendario, anche corto
  const month = resetsAt =>
    limitsOf(
      JSON.stringify({ usageLimits: { checkedAt: ago(1), windows: [{ label: 'Monthly', usedPercent: 42, resetsAt }] } }),
      'opencode',
      NOW,
    ).windows[0]
  assert.deepEqual(
    ['2027-01-20T14:00:00Z', '2027-03-31T00:00:00Z'].map(d => [month(d).minutes, month(d).length / 1440]),
    [
      [43200, 31],
      [43200, 31],
    ],
  )
  // un colore scritto male non arriva mai nella pagina
  assert.equal(limitsOf('{"accentColor":"red;x:url(y)"}', 'codex', NOW).color, null)
  assert.equal(limitsOf('{"usageLim', 'codex', NOW), undefined)
})

test('agenti nuovi: abbinati da soli solo quando è uno solo', () => {
  const p = (name, role, parent, copies, what = '') => ({ id: name, name, role, parent, copies, what })
  const team = [
    p('Regia', 'lead', null, []),
    p('Agente editor foto', 'main', 'Regia', ['foto-1']),
    p('Agente documenti e video', 'main', 'Regia', []),
    p('Esportazione', 'helper', 'Agente documenti e video', ['video-1'], 'esportazione video'),
    p('Importazione', 'helper', 'Agente documenti e video', ['progetti-1'], 'apre i progetti di altri editor'),
    p('Agente sicurezza', 'main', 'Regia', ['sicura-1']),
  ]
  const t = (id, title, parent, more) => ({
    id,
    title,
    parent,
    root: 'casa',
    relation: parent && 'subagent',
    pulls: [],
    branch: 'main',
    folder: null,
    ...more,
  })
  const match = (threads, more) =>
    Object.fromEntries(
      [...matchThreads({ threads: [t('casa', 'Casa', null), ...threads] }, { settings: { main: 'casa' }, team, ...more })].map(
        ([k, v]) => [k, v.name ?? v.copies[0]],
      ),
    )
  assert.deepEqual(
    match([
      t('a', 'Casa 1: editor di foto', 'casa'),
      t('b', 'Casa 1: prove, documenti e video', 'casa'),
      t('c', 'Casa: «Salva come…» per i video', 'b'),
      t('d', 'Casa: aprire i progetti di altri editor video', 'b'),
      t('e', 'Casa: tutt’altro', 'casa'),
      t('f', 'Sicurezza: resto della revisione', 'casa'),
    ]),
    { a: 'Agente editor foto', b: 'Agente documenti e video', c: 'Esportazione', d: 'Importazione', f: 'Agente sicurezza' },
  )
  // il nome del progetto non conta come somiglianza
  assert.deepEqual(
    [
      ...matchThreads(
        { threads: [t('casa', 'Casa', null), t('a', 'Sicurezza: tutt’altro', 'casa')] },
        { settings: { main: 'casa', floors: { casa: 'Sicurezza' } }, team },
      ),
    ],
    [],
  )
  // due con lo stesso titolo: nessuno dei due
  assert.deepEqual(match([t('a', 'Casa: editor di foto', 'casa'), t('b', 'Casa: foto e disegni', 'casa')]), {})
  // cartella, ramo e PR valgono più del titolo; una cartella sconosciuta si lega lo stesso
  const branches = new Map([
    ['ramo-sicuro', 'sicura-1'],
    ['ramo-nuovo', 'nuova-1'],
  ])
  assert.deepEqual(
    match(
      [
        t('a', 'Casa: editor di foto', 'casa', { folder: 'D:\\x\\sicura-1' }),
        t('b', 'Casa: boh', 'casa', { pulls: [{ number: 5 }] }),
      ],
      { branches, pulls: [{ number: 5, branch: 'ramo-nuovo' }] },
    ),
    { a: 'Agente sicurezza', b: 'nuova-1' },
  )
})

test('fornitore e abbonamento', () => {
  assert.deepEqual(providerOf('claudeAgent_2', { claudeAgent_2: { name: 'Due', color: '#112233' } }), {
    instance: 'claudeAgent_2',
    provider: 'Claude',
    account: 'Due',
    color: '#112233',
  })
  assert.deepEqual(providerOf('claudeAgent_x'), { instance: 'claudeAgent_x', provider: 'Claude', account: 'x', color: null })
  assert.equal(providerOf('codex', { codex: { name: 'Codex' } }).account, '')
  assert.deepEqual([providerOf('codex').provider, providerOf('nuovo').provider], ['Codex', 'nuovo'])
})

test('titoli, codici e operazioni', () => {
  assert.equal(shortTitle('Progetto 1.2: editor di foto'), 'Editor di foto')
  assert.equal(shortTitle('Prova del tablet'), 'Prova del tablet')
  assert.equal(shortId('thread:delegated-task:command%3Amcp%3Aabc%3Adelegate-task%3Axyz-1'), 'xyz-1')
  assert.deepEqual(
    [
      { type: 'command_execution' },
      { type: 'dynamic_tool', tool: 'Read' },
      { type: 'dynamic_tool', tool: 'mcp__t3-code__t3_background_wait' },
      { type: 'dynamic_tool', tool: 'mcp__t3-code__preview_act' },
      { type: 'dynamic_tool', tool: 'mcp__t3-code__preview_status' },
      { type: 'dynamic_tool', tool: 'mcp__t3-code__html_preview' },
      { type: 'dynamic_tool', tool: 'mcp__altro__cosa' },
      { type: 'reasoning' },
      null,
    ].map(operationOf),
    ['command', 'read', 'wait', 'browser', 'tool', 'tool', 'tool', 'think', 'think'],
  )
})

/** Esegue qualche riga di Python con registry.py già importato e `path` come percorso. */
const python = (code, file) =>
  execFileSync(
    PYTHON,
    ['-c', `import sys; sys.path.insert(0, sys.argv[1]); import registry, json; path = sys.argv[2]\n${code}`, HERE, file],
    { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' } },
  ).trim()

test('nel registro non si può scrivere, nemmeno volendo', { skip: NO_PYTHON }, t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    file = path.join(folder, 'finto.sqlite')
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fakeDatabase(file)
  const tried = python(
    `db = registry.connect(path)
out = []
for off in (False, True):
    # le due difese valgono ognuna da sola: anche senza query_only resta il file aperto in sola lettura
    if off: db.execute('PRAGMA query_only = 0')
    for q in ("CREATE TABLE z(a)", "DELETE FROM scheduled_tasks", "UPDATE projection_projects SET title = 'x'"):
        try: db.execute(q); out.append('scritto')
        except registry.sqlite3.OperationalError as e: out.append('readonly' if 'readonly' in str(e) else str(e))
print(json.dumps(out)); print(registry.connect(path).execute('PRAGMA query_only').fetchone()[0])`,
    file,
  ).split(/\r?\n/)
  assert.deepEqual(JSON.parse(tried[0]), Array(6).fill('readonly'))
  assert.equal(tried[1], '1')
})

test('una lettura troppo lunga si interrompe da sola', { skip: NO_PYTHON }, t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-')),
    file = path.join(folder, 'finto.sqlite')
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fakeDatabase(file)
  const [limit, took, error] = JSON.parse(
    python(
      `registry.QUERIES['open'] = 'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60000000) SELECT count(*) FROM n'
start = registry.time.perf_counter()
try: registry.read(path); error = ''
except registry.sqlite3.OperationalError as e: error = str(e)
print(json.dumps([registry.LIMIT, registry.time.perf_counter() - start, error]))`,
      file,
    ),
  )
  assert.equal(error, 'interrupted')
  assert.ok(limit <= 0.05, `limite di ${limit} secondi`)
  assert.ok(took < 1, `${took} secondi`)
})

test('il percorso del registro può avere cancelletti, percentuali e spazi', { skip: NO_PYTHON }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'registry-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  for (const name of ['a#b', 'c%20d', 'e f', 'è & più']) {
    const inside = path.join(folder, name),
      file = path.join(inside, 'finto.sqlite')
    fs.mkdirSync(inside)
    fakeDatabase(file)
    for (const p of [file, file.replaceAll('\\', '/')]) {
      const r = new Registry(PYTHON, path.join(HERE, 'registry.py'), p),
        out = await readCalmly(r),
        gone = new Promise(done => r.child.once('exit', done))
      r.stop()
      await gone
      assert.ok(out.threads?.length, `${p}: ${out.error}`)
    }
  }
  // nessun file nato per sbaglio da un percorso tagliato
  assert.deepEqual(fs.readdirSync(folder).sort(), ['a#b', 'c%20d', 'e f', 'è & più'].sort())
})

test('un piano riacceso: si sa solo se lo si è visto fermo, e per almeno un minuto', () => {
  const NOW = 1e12,
    look = (w, s, status, at = NOW - 9e6) => w.look([{ id: 'a', at, people: [{ status }] }], NOW + s * 1000)[0].woke,
    w = new Wakes()
  assert.equal(look(w, 0, 'works'), null, 'il server è appena partito')
  assert.equal(look(w, 2, 'done'), null)
  assert.equal(look(w, 10, 'works'), null, 'ha appena finito: era ancora in stanza')
  for (let s = 12; s <= 80; s += 2) look(w, s, 'done')
  assert.equal(look(w, 82, 'queued', NOW + 81000), NOW + 82000)
  assert.equal(look(w, 82, 'queued'), NOW + 82000, 'la stessa lettura')
  assert.equal(look(w, 84, 'works'), NOW + 82000)
  assert.equal(look(w, 86, 'done'), null)
  // già fermo da ore quando il server parte
  const v = new Wakes()
  look(v, 0, 'done')
  assert.equal(look(v, 2, 'works'), NOW + 2000)
  // un buco fra le letture: non si sa quando
  const u = new Wakes()
  look(u, 0, 'done')
  assert.equal(look(u, 40, 'works'), null)
})
