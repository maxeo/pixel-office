// Che cosa dicono i fumetti: una battuta, che non dice niente di vero o falso, e sotto il fatto preso dai dati. Le parole
// stanno in lang/.
import { span } from '../cards.mjs'
import { T, person } from '../lang/index.mjs'

const turns = {}
/** A giro, così la stessa battuta non esce due volte di fila. */
export const joke = kind => {
  const own = T.jokes[kind],
    byName = person && { asks: T.askByName, boss: T.bossByName }[kind],
    list = byName ? [byName(person), ...own.slice(1)] : own
  turns[kind] = (turns[kind] ?? Math.floor(Math.random() * list.length)) + 1
  return list[turns[kind] % list.length]
}

/** I nomi di due abbonamenti, brevi; se non bastano a distinguerli si dice anche il fornitore. */
export function accountNames(...two) {
  const names = two.map(a => a.account || a.provider)
  return names[0] === names[1] ? two.map(a => [a.provider, a.account].filter(Boolean).join(' ')) : names
}

/** I nomi delle prove sono lunghi: si va a capo fra una parola e l'altra. */
const breakable = n => n.replace(/([.a-zà-ù])(?=[A-Z])|(\.)/g, '$&\u200b')
const fallen = (count, names) => T.bubbles.fallen(count, names?.length ? breakable(names[0]) : '')
const progress = x => T.bubbles.progress(x.percent, x.unit, x.about, x.detail?.split(' · ')[0])
const pr = p => `PR #${p.number}`

/** Il fatto e il tono di un evento. */
export function factOf(e) {
  const x = e.item,
    B = T.bubbles
  switch (e.type) {
    case 'testFailed':
      return { kind: 'failed', fact: fallen(e.count, e.names) }
    case 'finished': {
      const build = x.kind === 'build'
      if (x.result === 'ok') return { kind: 'ok', fact: build ? B.buildOk(x.tests) : B.testsOk(x.text, x.tests) }
      if (x.result === 'failed')
        return { kind: 'failed', fact: x.failed ? fallen(x.failed, x.names) : build ? B.buildFailed : B.testsFailed(x.text) }
      return x.result === 'aborted'
        ? { kind: 'aborted', fact: build ? B.buildAborted : B.testsAborted(x.text) }
        : { kind: 'unknown', fact: build ? B.buildUnknown : B.testsUnknown }
    }
    case 'started':
      return { kind: 'started', fact: B.buildStarted(e.where, x.text) }
    case 'progress':
      return { kind: e.mark, fact: progress(x) }
    case 'committed':
      return { kind: 'committed', fact: B.committed }
    case 'pullOpened':
      return { kind: 'opened', fact: B.opened(pr(e.pull), e.pull.title) }
    case 'checksPassed':
      return { kind: 'passed', fact: B.passed(pr(e.pull)) }
    case 'checksFailed':
      return { kind: 'red', fact: B.red(pr(e.pull), e.pull.failed) }
    case 'pullMerged':
      return { kind: 'merged', fact: B.merged(pr(e.pull), e.pull.title) }
  }
}
/** Il tono di ogni genere di frase; quelli che mancano sono neutri. */
export const TONE = {
  ok: 'good',
  passed: 'good',
  merged: 'good',
  opened: 'good',
  failed: 'bad',
  red: 'bad',
  broken: 'bad',
  asks: 'warn',
}

/** Il cartellino che si alza quando succede una piccola cosa. */
export const operationText = (kind, n) => T.room[kind](n)
/**
 * Quello che una figura può raccontare di sé adesso, preso dai dati: un elenco di { kind, fact }, vuoto se non c'è niente di
 * vero da dire.
 * `touched` è l'ultima modifica ai suoi file, `problem` il suo errore aperto.
 */
export function remarksOf(state, body, { touched, problem, person: who } = {}) {
  const x = body.task?.item,
    now = state.now,
    out = [],
    B = T.bubbles
  const add = (kind, fact) => out.push({ kind, fact })
  if (body.work === 'build') {
    const c = state.computers.find(c => c.id === body.task.host),
      time = now - x.start
    if (x.percent !== null) add('working', progress(x))
    if (x.last && time > x.last * 1.15) add('slow', B.slow(span(time), span(x.last)))
    else if (x.last) add('working', B.onTime(span(time), span(x.last)))
    if (c?.load >= 95) add('hot', B.hot(c.name, c.load))
  } else if (body.work === 'test') {
    if (x.detail) add('testing', x.detail.split(' · ')[0])
  } else if (body.work === 'queue') {
    if (x.since) add('waiting', B.queued(span(now - x.since)))
  } else if (body.work === 'writing') {
    if (touched) add('writing', B.touched(span(now - touched)))
  } else if ((body.work === 'lead' || (body.work === 'waits' && who?.role === 'lead')) && state.pulls.length) {
    const ready = state.pulls.filter(p => p.ok && !p.pending && !p.failed).length
    add('full', B.pullsReady(state.pulls.length, ready))
  }
  if (who?.since && !body.task) {
    const time = span(now - who.since)
    if (body.work === 'work' || body.work === 'answer') add('working', B.working(time))
    if (body.work === 'waits') add('waiting', B.waitingResult(time))
    if (body.work === 'asks') add('asks', B.waitingAnswer(time))
  }
  if (problem)
    add('broken', problem.turn ? B.lastTurnFailed : problem.failed ? fallen(problem.failed, problem.names) : B.lastBuildFailed)
  return out
}
