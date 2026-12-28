import test from 'node:test'
import assert from 'node:assert/strict'
import { checkSettings, checkWorkers, isPort } from './check.mjs'
import { createFeed } from './office/feed.mjs'
import { Recent } from './office/sprites.mjs'

test('impostazioni: si scarta solo la voce sbagliata, e si dice quale', () => {
  const { good, wrong } = checkSettings({
    port: 'abc',
    person: 5,
    main: null,
    limits: { folder: 5, accounts: ['codex'] },
    floors: { a: 'Uno', b: 2 },
    moved: { x: 'casa', y: 3 },
    computers: [{ id: 'here', slots: 'a', name: 'PC' }, 7],
    programs: [],
    nuova: { x: 1 },
  })
  assert.deepEqual(good, {
    limits: { accounts: ['codex'] },
    floors: { a: 'Uno' },
    moved: { x: 'casa' },
    computers: [{ id: 'here', name: 'PC' }],
    nuova: { x: 1 },
  })
  assert.deepEqual(wrong, ['port', 'person', 'limits.folder', 'floors.b', 'moved.y', 'computers[0].slots', 'computers[1]', 'programs'])
  assert.deepEqual([8790, '8790', 0, 99999, 1.5, 'abc', -1].map(isPort), [true, true, false, false, false, false, false])
  const team = checkWorkers({ a: { who: 5, what: 'x' }, b: 'no', c: { who: 'Uno', folders: ['d'] }, e: null })
  assert.deepEqual([team.good, team.wrong], [{ a: { what: 'x' }, c: { who: 'Uno', folders: ['d'] } }, ['a.who', 'b']])
})

test('la pagina continua a chiedere dopo una risposta che non si riesce a usare', async () => {
  const answers = [{ n: 1 }, { rotta: true }, { n: 3 }, new Error('rete'), { n: 5 }],
    log = []
  let asked = 0
  const feed = createFeed({
    read: async () => {
      const x = answers[asked++]
      if (x instanceof Error) throw x
      return x
    },
    show: async x => {
      if (x.rotta) throw new Error('forma sbagliata')
      log.push(`mostra ${x.n}`)
    },
    failed: (error, good, arrived) => log.push(`avviso, torna a ${good.n}, ${arrived ? 'illeggibile' : 'nessuna risposta'}`),
  })
  // due giri insieme: il secondo aspetta
  await Promise.all([feed(), feed()])
  assert.equal(asked, 1)
  for (let i = 0; i < 4; i++) await feed()
  assert.deepEqual(log, [
    'mostra 1',
    'avviso, torna a 1, illeggibile',
    'mostra 3',
    'avviso, torna a 3, nessuna risposta',
    'mostra 5',
  ])
})

test('le raccolte di disegni non crescono per sempre, e quelli in uso restano gli stessi', () => {
  const r = new Recent(10),
    mine = {}
  r.set('mio', mine)
  for (let i = 0; i < 500; i++) {
    r.set(i, {})
    assert.equal(r.get('mio'), mine)
  }
  assert.equal(r.size, 10)
})
