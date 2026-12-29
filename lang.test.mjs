import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { LANGUAGES, NAME, T, setLanguage, titleOf, translate } from './lang/index.mjs'
import { DEMO_LENGTH, demoState } from './office/demo.mjs'
import { fit, known, textWidth } from './office/font.mjs'
import { OFFICE } from './office/plan.mjs'
import { joke } from './office/phrases.mjs'

const { it, en } = LANGUAGES
/** Tutte le voci di un dizionario, coi loro percorsi. */
const flat = (x, at = '') =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x).flatMap(([k, v]) => flat(v, `${at}.${k}`)) : [[at, x]]

test('le due lingue hanno le stesse voci, dello stesso genere', () => {
  const kind = x => (Array.isArray(x) ? 'elenco' : typeof x === 'function' ? `funzione di ${x.length}` : typeof x)
  assert.deepEqual(
    flat(en)
      .map(([k, v]) => `${k}: ${kind(v)}`)
      .sort(),
    flat(it)
      .map(([k, v]) => `${k}: ${kind(v)}`)
      .sort(),
  )
  for (const [k, v] of [...flat(it), ...flat(en)]) assert.ok(typeof v === 'function' || v.length, `${k} è vuota`)
})

test('le scritte sulla tela hanno tutti i segni e stanno nel loro cartello', () => {
  const room = {
    queue: 34,
    vacant: 42,
    noData: 60,
    off: 60,
    tasks: 62,
    onCall: 62,
    pulls: 62,
    pullsUnknown: 62,
    noPulls: 62,
    result: 30,
  }
  for (const [language, { room: texts, people, demo }] of Object.entries(LANGUAGES)) {
    for (const [key, width] of Object.entries(room))
      assert.ok(textWidth(texts[key]) <= width, `${language} ${key}: ${textWidth(texts[key])} su ${width}`)
    assert.ok(textWidth(texts.at('23:45')) <= 62 && textWidth(texts.more(12)) <= 62, language)
    // la targa di chi guida è larga quanto la sua scrivania
    for (const title of people.titles) assert.ok(textWidth(title) <= OFFICE.desk.w, `${language} ${title}: ${textWidth(title)}`)
    const all = [
      ...Object.values(texts).map(t => (typeof t === 'function' ? t(12) : t)),
      ...Object.values(people).flat(),
      ...Object.values(demo.people).flat(),
      ...Object.values(demo.computers),
      ...Object.values(demo.floors),
      ...Object.values(demo.tasks),
    ]
    for (const text of all) for (const c of text) assert.ok(known(c), `${language}: manca «${c}» in «${text}»`)
  }
  // un titolo può contenere altri segni comuni
  for (const c of 'abcxyzABCXYZ0189&"\'“”‘’«»–—…·()[]/%#+=*@:;,.!?àèìòùéüçñ') assert.ok(known(c), c)
  assert.ok(textWidth(fit('x'.repeat(200), 50)) <= 50)
})

test('senza nome i testi restano neutri; con il nome lo dicono', t => {
  t.after(() => setLanguage('it'))
  for (const language of ['it', 'en']) {
    setLanguage(language)
    const said = [
      T.page.calls('x', ''),
      T.page.legend.asks(''),
      T.card.work.asks(''),
      T.card.work.answer(''),
      T.card.bossIs(''),
      T.card.awaiting('x', ''),
      T.card.since.asks('x', ''),
      T.tower.asks('x', ''),
      T.tower.waiting(1, ''),
      T.tower.bossHere(''),
      T.bubbles.answering(''),
      T.bubbles.bossOnPhone(''),
    ]
    for (const text of said) assert.ok(text && !/undefined|null|  |\bfor\b *$/.test(text), text)
    setLanguage(language, 'Sam')
    assert.ok([T.page.calls('x', 'Sam'), T.bubbles.bossOnPhone('Sam'), T.tower.bossHere('Sam')].every(x => x.includes('Sam')))
    assert.ok(Array.from({ length: 8 }, () => joke('asks')).some(x => x.startsWith('Sam')))
    assert.ok(Array.from({ length: 8 }, () => joke('boss')).some(x => x.startsWith('Sam')))
  }
})

test('la Dimostrazione è tutta nella lingua scelta', t => {
  t.after(() => setLanguage('it'))
  setLanguage('en')
  for (let at = 0; at < DEMO_LENGTH; at += 3) {
    const made = demoState(at, 1e12)
    if (!made) continue
    const text = JSON.stringify(translate(made), (k, v) =>
      ['id', 'copy', 'copies', 'parent', 'from', 'to', 'task', 'boss'].includes(k) ? undefined : v,
    )
    assert.doesNotMatch(text, /undefined|[àèìòù]|\b(prove|passi|Esempio|Agente|della?|codice|Senza|libero)\b/)
  }
})

test('il titolo di chi guida è fisso per ogni piano, e un nome scritto a mano vince', t => {
  t.after(() => setLanguage('it'))
  setLanguage('it')
  assert.equal(it.people.titles.length, en.people.titles.length)
  // valori scritti qui apposta: se cambiano, cambiano i titoli di chi usa già la pagina
  const FIXED = {
    'demo-cuffie': 'Supervisore',
    'demo-casa': 'Coordinatore',
    'demo-garage': 'Project manager',
    '00000000-0000-0000-0000-000000000001': 'Team leader',
  }
  for (const [id, title] of Object.entries(FIXED)) assert.equal(titleOf(id), title, id)
  const lead = (id, name = '') => ({ id, main: false, people: [{ id: 'x', role: 'lead', name, short: name }] })
  const titles = (...floors) =>
    Object.fromEntries(
      translate({ computers: [], queue: [], ending: [], recent: [], late: [], tower: { floors } }).tower.floors.map(f => [
        f.id,
        f.people[0].short,
      ]),
    )
  const [a, b] = Object.keys(FIXED)
  assert.equal(titles(lead(a), lead(b))[a], titles(lead('nuovo'), lead(b), lead(a))[a])
  assert.equal(titles({ ...lead(a), main: true })[a], FIXED[a])
  assert.equal(titles(lead(a, 'Studio'))[a], 'Studio')
  setLanguage('en')
  assert.equal(titleOf(a), en.people.titles[it.people.titles.indexOf(FIXED[a])])
  // piani diversi, titoli diversi: tutti escono, più o meno alla pari
  const seen = Map.groupBy(Array.from({ length: 1000 }, (_, i) => titleOf(`piano-${i}`)), x => x)
  assert.equal(seen.size, 10)
  for (const [title, list] of seen) assert.ok(list.length > 60, `${title}: ${list.length}`)
})

test('ogni testo usato dalla pagina esiste', () => {
  for (const f of ['cards.mjs', 'collector.mjs', ...fs.readdirSync('office').map(f => `office/${f}`)])
    for (const [, part, key] of fs.readFileSync(f, 'utf8').matchAll(/\bT\.(\w+)\.(\w+)/g)) assert.ok(key in it[part], `${f}: T.${part}.${key}`)
})

test('testi e nomi stanno in un posto solo', () => {
  const files = [
    'cards.mjs',
    'collector.mjs',
    'serve.mjs',
    'registry.mjs',
    'parsers.mjs',
    'office.html',
    ...fs.readdirSync('office').map(f => `office/${f}`),
  ]
  for (const f of files) {
    // via i commenti: quelli restano in italiano
    const code = fs
      .readFileSync(f, 'utf8')
      .replace(/^\s*\/\*\*.*\*\/$/gm, '')
      .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '')
      .replace(/(^|\s)\/\/.*$/gm, '')
    assert.ok(!code.includes(NAME), `${f} scrive il nome del progetto`)
    assert.doesNotMatch(
      code,
      /[>'"`][^'"`<>{}]*\b(aspetta|nessun[oa]?|della|lavoro|ultima|errore|waiting for|nobody)\b [^'"`<>{}]*[<'"`]/i,
      f,
    )
  }
})
