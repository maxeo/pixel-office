// La parte HTML sopra la tela: scheda, fumetti, schema degli agenti ed elenco per tastiera e lettori di schermo.
import {
  bar,
  build,
  checks,
  clock,
  done,
  emulator,
  fallen,
  meters,
  old,
  pull,
  pullLink,
  queued,
  safe,
  show,
  span,
} from '../cards.mjs'
import { T, person } from '../lang/index.mjs'
import { placeBubbles } from './bubbles.mjs'
import { browsersOf, lastTouchOf, phaseOf } from './scene.mjs'
import { ACCENT, OPERATION_ICONS, PHASE_ICONS, isOver, paceOf, timeLeft } from './furniture.mjs'
import { chipOf } from './sprites.mjs'
import { HIGHEST, gradeOf } from './grades.mjs'
import { alarmOf, failed, leftText, scheduleText, whenText } from './schedule.mjs'
import { doneKey } from './events.mjs'

const $ = id => document.getElementById(id)
const written = {}
/** Tocca la pagina solo se il testo è cambiato. */
const write = (id, html) => {
  if (written[id] !== html) show(id, (written[id] = html))
}

// ---- testi

const roleText = (p, people) => {
  const R = T.card.role,
    above = people.find(x => x.id === p.parent)?.name
  return {
    lead: p.status ? R.lead : R.director,
    // chi si è trasferito non l'ha chiamato chi guida questo piano
    main: above && !p.from ? R.calledBy(above) : R.main,
    guest: R.guest,
    helper: R.helper(above),
  }[p.role]
}
/** Una voce di `T.card.work`: qualcuna dice il nome di chi scrive. */
const workWord = work => (typeof T.card.work[work] === 'function' ? T.card.work[work](person) : T.card.work[work])

/** Se non lavora a niente e non c'è nemmeno un dato sui suoi file, non si può dire che è fermo. */
const unknown = (state, p, work) => (!p.status && work === 'lead') || (!p.status && work === 'idle' && !lastTouchOf(state, p))
/** Che cosa aspetta, con le parole del registro: «un comando in background», «l'agente Ufficio». */
const waitText = ({ jobs, agents }, people) =>
  T.card.waitsFor([
    ...jobs.map(j => (T.card.waitsJob[j.kind] ?? T.card.waitsJob.background_task)(j.n)),
    ...(agents.length ? [T.card.waitsAgents(agents.map(id => people.find(x => x.id === id)?.short))] : []),
  ])
export const workText = (state, p, work, people = []) =>
  p.status === 'asks'
    ? workWord('asks')
    : p.role !== 'lead' && unknown(state, p, work)
      ? T.card.unknownWork
      : work === 'work' && p.operation
        ? T.card.operations[p.operation]
        : work === 'waits' && p.waiting
          ? waitText(p.waiting, [...people, ...(state.tower?.floors.flatMap(f => f.people) ?? [])])
          : p.status === 'done' && work === 'idle'
            ? T.card.finished
            : workWord(work)

function filesHtml(state, p, now) {
  if (p.status && !p.copies.length) return ''
  if (p.role === 'lead') return `<div class="item small">${T.card.noOwnData}</div>`
  const seen = p.copies.filter(c => state.activity?.[c])
  if (!seen.length) return `<div class="item small">${p.copies.length ? T.card.filesUnknown : T.card.throughHelpers}</div>`
  return seen
    .map(c => {
      const a = state.activity[c]
      const edited = a.edited
        ? `${T.card.edited(span(now - a.edited))}${a.changed ? `, ${T.card.changed(a.changed)}` : ''}`
        : a.changed === 0
          ? T.card.nothingPending
          : T.card.editedUnknown
      return `<div class="item small">${T.card.folder(safe(c))}${edited}${a.committed ? T.card.committed(span(now - a.committed)) : ''}</div>`
    })
    .join('')
}
/** Il cartellino di fornitore e abbonamento: lo stesso, in piccolo, sta sulla scrivania. */
const badge = p => {
  const c = chipOf(p)
  return c
    ? `<i class="chip" style="background:${c.back};color:${c.ink};border-color:${c.edge}" title="${safe([p.provider, p.account].filter(Boolean).join(' '))}">${safe(c.text)}</i>`
    : ''
}
const until = (at, now) => {
  const m = Math.max(0, Math.round((at - now) / 60000))
  return m < 60
    ? `${m} min`
    : m < 1440
      ? `${Math.floor(m / 60)} h ${m % 60} min`
      : `${Math.floor(m / 1440)} ${T.card.day} ${Math.floor((m % 1440) / 60)} h`
}
const PACE = { on: 'ok', near: 'warn', off: 'bad' }
/** Di quando è un dato vecchio; niente se è fresco o se non c'è mai stato. */
const ageOf = (l, now) => (l.stale && l.windows.length ? (l.checkedAt ? T.card.dataAge(span(now - l.checkedAt)) : T.card.stale) : '')
/** Il residuo di un abbonamento, una riga per periodo; quelli oltre i due soliti portano il loro nome. */
function limitHtml(l, now) {
  const rows = l.windows.map((w, i) => {
    const name =
        l.windows.findIndex(x => x.minutes === w.minutes) === i
          ? (T.card.windows[w.minutes] ?? (/month/i.test(w.label) ? T.card.windows[43200] : w.label))
          : w.label,
      level = w.left < 10 ? 'bad' : w.left < 25 ? 'warn' : ''
    if (isOver(l, w, now))
      return `<div class="row small"><span>${safe(name)}</span><span><b>–</b> · ${T.card.reset}</span></div><div class="bar"></div>`
    const pace = paceOf(w, now),
      [tone, word] = l.stale ? [] : !w.left ? ['bad', T.card.pace.out] : pace ? [PACE[pace], T.card.pace[pace]] : []
    return `<div class="row small"><span>${safe(name)}${word ? ` <span class="${tone}">${word}</span>` : ''}</span><span><b class="${level}">${w.left}%</b>${w.resetsAt > now ? ` · ${T.card.resets(until(w.resetsAt, now))}` : ''}</span></div><div class="bar ${level}${l.stale ? ' old' : ''}"><i style="width:${w.left}%"></i>${!l.stale && w.resetsAt > now && timeLeft(w, now) !== null ? `<u style="left:${timeLeft(w, now).toFixed(1)}%"></u>` : ''}</div>`
  })
  return `<div class="item"><div>${badge(l)} ${safe([l.provider, l.account].filter(Boolean).join(' '))}${ageOf(l, now) ? ` · <span class="warn">${ageOf(l, now)}</span>` : ''}</div>${rows.join('') || `<div class="small">${T.card.noLimits}</div>`}</div>`
}
/** Il modello per intero e il suo grado, con le stesse tacche che si vedono in stanza. */
function modelHtml(p) {
  if (!p.model) return ''
  const g = gradeOf(p.model)
  return `<br>${T.card.model}: ${safe(p.model)}<br>${g ? `<span class="grade${g.grade === HIGHEST ? ' top' : ''}" aria-hidden="true">${'▮'.repeat(g.grade)}</span> ${T.card.grade(g.grade, HIGHEST)}${g.guess ? ` (${T.card.gradeGuess})` : ''}` : T.card.gradeUnknown}`
}
/** Quello che dice il registro: da quanto, con chi, l'ultima attività e le PR. */
function registryHtml(p, now, before) {
  if (!p.status) return ''
  const pulls = p.pulls
    .filter(x => x.url)
    .map(pullLink)
    .join(' ')
  return `${p.from ? `<div class="item small">${T.card.cameFrom(safe(p.from.name))}</div>` : ''}<div class="item small">${p.since ? (T.card.since[p.status]?.(span(now - p.since), safe(person)) ?? '') : ''}${p.awaiting ? ` · ${T.card.awaiting(span(now - p.awaiting), safe(person))}` : ''}<br>${T.card.lastActivity(span(now - p.last))}<br>${badge(p)} ${safe([[p.provider, p.account].filter(Boolean).join(' '), p.effort && T.card.effort(p.effort)].filter(Boolean).join(' · '))}${modelHtml(p)}${before ? `<br>${T.card.usedBefore(safe(before.name), span(now - before.at))}` : ''}${pulls ? `<br>${T.card.linkedPulls}: ${pulls}` : ''}</div>${p.title && p.title !== p.name ? `<div class="item small">${T.card.conversation(safe(p.title))}</div>` : ''}`
}
/** In breve, nella scheda di chi usa quell'abbonamento. */
function leftHtml(state, p, now) {
  const l = p.provider && state.limits?.find(l => l.instance === p.instance)
  return l
    ? `<div class="item small">${T.card.left}: ${
        l.windows
          .filter(w => T.card.windows[w.minutes])
          .filter((w, i, all) => all.findIndex(x => x.minutes === w.minutes) === i)
          .map(w =>
            isOver(l, w, now)
              ? `<b>–</b> ${T.card.inWindow[w.minutes]}`
              : `<b class="${w.left < 10 ? 'bad' : w.left < 25 ? 'warn' : ''}">${w.left}%</b> ${T.card.inWindow[w.minutes]}`,
          )
          .join(', ') || T.card.unknown
      }${ageOf(l, now) ? ` <span class="warn">(${ageOf(l, now)})</span>` : ''}</div>`
    : ''
}
/** Un'icona della stanza, uguale pixel per pixel, dentro una scheda. */
const icon = (rows, color, size = 2) =>
  `<svg class="pixels" width="${rows[0].length * size}" height="${rows.length * size}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true"><path fill="${color}" d="${rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></svg>`
const PHASES = ['prepare', 'code', 'package', 'tests']
/** L'etichetta breve al passaggio del mouse. */
export const phaseLabel = p =>
  p.task.kind === 'result'
    ? T.card.phaseEnded
    : p.phase
      ? T.card[p.sure ? 'phase' : 'lastPhase'](T.card.phases[p.phase][0])
      : p.task.item.silent
        ? T.card.phaseSilent
        : T.card.phaseUnknown
/** La scheda della striscia: che cosa vuol dire ogni icona, qual è quella in corso e di chi è il lavoro. */
function phaseCard(p, { state, people }, now) {
  const { item, kind } = p.task,
    who = people.find(x => x.id === p.person),
    ended = kind === 'result',
    where = state.computers.find(c => c.id === p.host)?.name
  const rows = PHASES.map(k => {
    const [name, what] = T.card.phases[k],
      on = k === p.phase && !ended
    return `<li class="${on ? 'now' : ''}"><span class="tile"${on ? ` style="background:${ACCENT[p.host]}"` : ''}>${icon(PHASE_ICONS[k], on ? '#0b1211' : '#8fa5a1', 3)}</span><div><b>${name}</b>${on ? ` <span class="ok">${p.sure ? T.card.running : T.card.lastRead}</span>` : ''}<div class="small">${what}</div></div></li>`
  }).join('')
  const time = ended ? T.card.endedFrom(span(now - item.end)) : T.cards.from(span(now - item.start)),
    percent =
      ended || item.percent == null
        ? ''
        : `<span class="percent">${item.about ? T.cards.about : ''}${+item.percent}% ${safe(item.unit)}</span>`
  return `<h2>${T.card.phaseTitle}</h2><div class="row"><span><b>${safe(who?.name ?? item.copy)}</b></span>${percent || '<span></span>'}</div><div class="small">${[where && T.card.on(safe(where)), time, safe(item.text)].filter(Boolean).join(' · ')}</div>${percent && bar(item)}${ended ? '' : fallen(item)}
<div class="work">${phaseLabel(p)}</div>${p.sure && !ended ? `<div class="small">${T.card.now(safe(item.detail))}</div>` : ''}${p.sure || ended ? '' : `<div class="small">${item.silent ? T.card.noNews : T.card.noPhase(safe(item.detail))}</div>`}<ul class="phases">${rows}</ul>${p.phase && !ended ? `<div class="small">${T.card.phaseNote}</div>` : ''}`
}
/** Spiega anche le quattro icone sopra la scrivania. */
const phaseHtml = b => {
  const now = phaseOf(b)
  return `<div class="small">${T.card.phaseWord}: ${PHASES.map(k => [k, T.card.phases[k][0]])
    .map(
      ([k, name]) =>
        `<span class="phase">${icon(PHASE_ICONS[k], k === now ? '#84cf92' : '#8fa5a1')} ${k === now ? `<b class="ok">${name}</b>` : name}</span>`,
    )
    .join(' ')}${now ? '' : ` (${T.card.noNewsShort})`}</div>`
}
function taskHtml(t, now) {
  if (t.kind === 'build') return build(t.item, now) + phaseHtml(t.item)
  if (t.kind === 'test') return emulator(t.item, now)
  if (t.kind === 'queue') return queued(t.item, t.index, now)
  return `<div class="item"><div>${safe(t.item.text)}</div><div class="small">${T.card.endedWaits(span(now - t.item.end))}</div></div>`
}

/** Un'automazione, nella scheda dell'agenda e in portineria. */
export function taskLine(t, now, more = '') {
  const next =
    t.enabled &&
    (t.next
      ? t.next > now
        ? T.card.nextIn(leftText(t.next - now), whenText(t.next, now))
        : T.card.aboutToStart
      : t.schedule.type === 'webhook'
        ? T.card.onCall
        : T.card.nextUnknown)
  const last = t.last
    ? `${T.card.last(whenText(t.last, now), `<span class="${failed(t) ? 'bad' : t.result === 'succeeded' ? 'ok' : ''}">${T.card.results[t.result] ?? T.card.resultUnknown}</span>`)}${t.runs > 1 ? T.card.times(+t.runs) : ''}`
    : T.card.never
  return `<div class="item"><div class="row"><span class="who">${safe(t.title)}</span><span class="small ${t.enabled ? 'ok' : ''}">${t.enabled ? T.card.on_ : T.card.paused}</span></div><div class="small">${more}${safe(scheduleText(t.schedule, now))}</div>${next ? `<div class="small">${next}</div>` : ''}<div class="small">${last}</div></div>`
}
/** Quante automazioni e quando, in una riga. */
export function alarmText(tasks, now) {
  const { on, paused, next, bad } = alarmOf(tasks)
  return [
    on && `${T.card.tasksOn(on)}${next ? (next > now ? T.card.tasksNext(leftText(next - now)) : T.card.tasksSoon) : ''}`,
    paused && (on ? T.card.tasksPaused(paused) : T.card.onlyPaused(paused)),
    bad && T.card.tasksBad,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** La stessa icona che sta accanto alla testa, col suo significato di fianco. */
const signOf = (p, work) => {
  const name = work === 'work' ? (p.operation ?? 'tool') : { waits: 'wait', error: 'error' }[work]
  return name && p.status !== 'asks'
    ? `${icon(OPERATION_ICONS[name], { waits: '#e6b45c', error: '#ff7f73' }[work] ?? '#4cc2b5')} `
    : ''
}

/** Il browser interno, per chi lo usa: da quando, o quanto fa. */
const browserText = ({ since, last, open, more }, now) =>
  `${T.card.browsing(span(now - since), more)}${open ? '' : ` · ${T.card.browsed(span(now - last))}`}`
/** Da dove è nato un piano, se si è riunito e da quanto, o se la riunione aspetta: una riga per cosa. */
export function forkLines({ fork }, now) {
  if (!fork) return []
  const { name, merged, merging } = fork,
    W = T.tower
  return [
    name ? W.bornFrom(name) : W.bornGone,
    merged && W.mergedInto(name, span(now - merged.at)),
    merging && W.merging(name, span(now - merging)),
  ].filter(Boolean)
}
/** Il contenuto della scheda di un elemento, o null se non c'è più. */
export function cardOf(id, { state, people, bodies, problems, phases = [], visitors, used, absent = [] }, now) {
  const [kind, ...rest] = id.split(':'),
    key = rest.join(':')
  if (id === 'person:boss') {
    const last = state.talk?.events.findLast(e => e.type === 'message'),
      busy = people.find(p => p.awaiting)
    return `<h2>${safe(person || T.card.boss)}</h2><div class="small">${T.card.bossIs(safe(person))}</div>${last ? `<div class="item small">${T.card.lastMessage(span(now - last.at))}${busy ? ` · ${T.card.answering(safe(busy.name))}` : ''}</div>` : ''}`
  }
  if (kind === 'person' && visitors?.has(key))
    return `<h2>${safe(visitors.get(key).short)}</h2><div class="small">${T.card.visitor}</div>`
  if (id === 'person:courier') return `<h2>${T.card.courier}</h2><div class="small">${T.card.courierIs}</div>`
  if (kind === 'tasks') {
    const tasks = state.floor?.tasks ?? []
    return tasks.length
      ? `<h2>${T.card.tasks}</h2><div class="small">${safe(alarmText(tasks, now))}</div>${tasks.map(t => taskLine(t, now)).join('')}`
      : null
  }
  if (kind === 'person') {
    const p = people.find(x => x.id === key),
      mine = bodies.filter(b => b.person === key),
      problem = problems.get(id)
    if (!p || !mine.length) return null
    const tasks = mine.map(b => b.task).filter(Boolean),
      open = problem && !tasks.some(t => t.item.failed)
    return `<h2>${safe(p.name)}</h2><div class="small">${safe(roleText(p, people))}${p.what ? ` · ${safe(p.what)}` : ''}</div><div class="work">${signOf(p, mine[0].work)}${safe(workText(state, p, mine[0].work, people))}</div>${absent.some(b => b.person === key) ? `<div class="small">${T.card.wentHome}</div>` : ''}
${p.role === 'lead' && state.floor?.fork ? `<div class="item small">${forkLines(state.floor, now).map(safe).join('<br>')}</div>` : ''}${p.browser ? `<div class="item small">${T.card.browser}: ${browserText(p.browser, now)}</div>` : ''}${registryHtml(p, now, used?.get(p.id))}${tasks.map(t => taskHtml(t, now)).join('')}${leftHtml(state, p, now)}${open ? `<div class="item"><div class="small"><span class="sign bad">!</span> ${T.card.openError(safe(problem.text))}</div>${fallen(problem) || (problem.turn ? '' : `<div class="fallen">${T.card.buildFailed}</div>`)}</div>` : ''}${filesHtml(state, p, now)}`
  }
  if (kind === 'limits')
    return state.limits?.length
      ? `<h2>${T.card.limits}</h2><div class="small">${T.card.limitsHelp}</div><div class="limits">${state.limits.map(l => limitHtml(l, now)).join('')}</div>`
      : null
  if (kind === 'browser') {
    const users = browsersOf(people)
    return `<h2>${T.card.browser}</h2>${users.map(p => `<div class="item"><div class="who">${safe(p.name)}</div><div class="small">${browserText(p.browser, now)}</div></div>`).join('') || `<div class="work">${state.floor && !state.floor.alone ? T.card.noBrowser : T.card.browserUnknown}</div>`}<div class="item small">${T.card.browserHelp}</div>`
  }
  if (kind === 'phase') {
    const p = phases.find(p => p.id === id)
    return p ? phaseCard(p, { state, people }, now) : null
  }
  if (kind === 'pulls')
    return `<h2>${T.card.pulls(state.pulls.length)}</h2><div class="small">${T.card.firstFour}</div>${state.pulls.map(p => (p.bare ? `<div class="item">${pullLink(p)} ${safe(p.title)}</div>` : pull(p))).join('')}`
  if (kind === 'cabinet') {
    const c = state.computers.find(x => x.id === key)
    return (
      c &&
      `<h2>${safe(c.name)}</h2>${meters(c)}${c.id === 'here' ? `<div class="item small">${T.card.wholePc}${c.elsewhere ? ` ${T.card.elsewhere(c.elsewhere)}` : ''}</div>` : ''}${c.shared || c.off ? '' : `<div class="item small">${c.blind || c.age === null ? T.card.notRead : T.card.cabinet(c.builds.length, c.free, c.emulators.length)}</div>`}${c.builds
        .filter(b => !b.copy)
        .map(b => build(b, now))
        .join('')}`
    )
  }
  if (kind === 'phone') {
    const e = state.computers.flatMap(c => c.emulators).find(x => x.port === key),
      problem = problems.get(id)
    return (
      e &&
      `<h2>${T.cards.emulator(safe(e.port))}</h2>${emulator(e, now)}${e.state === 'busy' && !e.copy ? `<div class="item small">${T.card.whoUses}</div>` : ''}${problem && !e.failed ? `<div class="item"><div class="small"><span class="sign bad">!</span> ${T.card.openError(safe(problem.text))}</div>${fallen(problem)}</div>` : ''}`
    )
  }
  if (kind === 'pull') {
    const p = state.pulls.find(x => x.number === +key)
    if (p?.bare)
      return `<h2>${T.card.linkedPull}</h2><div class="item">${pullLink(p)} ${safe(p.title)}</div><div class="item small">${T.card.checksNotRead}</div>`
    return (
      p &&
      `<h2>${T.card.pull}</h2>${pull(p)}<div class="item small">${T.card.checks(+p.ok, +p.pending, +p.failed)}</div>${state.pullsAge > 150000 ? `<div class="load">${old(state.pullsAge, 0).slice(3)}</div>` : ''}`
    )
  }
  const x = state.recent.find(r => doneKey(r) === key)
  return x ? `<h2>${x.kind === 'build' ? T.card.buildDone : T.card.testsDone}</h2>${done(x)}` : null
}

// ---- scheda

export function placeCard(card, target, bounds) {
  const w = card.offsetWidth,
    h = card.offsetHeight,
    gap = 10
  const right = target.x + target.w + gap,
    left = target.x - w - gap
  const x =
    right + w <= bounds.x + bounds.w - 4
      ? right
      : left >= bounds.x + 4
        ? left
        : Math.max(bounds.x + 4, bounds.x + bounds.w - w - 4)
  const y = Math.max(bounds.y + 4, Math.min(bounds.y + bounds.h - h - 4, target.y + target.h / 2 - h / 3))
  card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}

// ---- fumetti

const bubbles = [],
  waiting = []
let limit = 4,
  tight = false
/** Quanti fumetti insieme: su uno schermo stretto coprirebbero la stanza. Con `all` contano anche quelli che restano. */
export const setBubbleLimit = (n, all = false) => {
  limit = n
  tight = all
}
/**
 * `anchor` dà la punta in pixel della tela; `key` evita due fumetti della stessa persona; con `keep` il fumetto resta finché
 * risponde vero.
 */
export function say({ key, joke, fact, tone = 'plain', anchor, name = '', color = '', started, ms, keep, now = false }) {
  if (fact) $('news').textContent = name ? `${name}: ${fact}` : fact
  waiting.push({ key, joke, fact, tone, anchor, name, color, started, ms, keep, now })
  if (waiting.length > 8) waiting.shift()
}
/** Cambio di piano: via i fumetti di prima. */
export function clearBubbles() {
  for (const b of bubbles) b.el.remove()
  bubbles.length = waiting.length = 0
}
export const bubbleCount = () => [...bubbles, ...waiting].filter(b => !b.keep).length
/** Un fumetto nuovo dovrebbe aspettare: i posti sono tutti presi. */
export const bubblesFull = () => bubbleCount() >= limit
/** Se una figura ha già un fumetto, mostrato o in attesa. */
export const hasBubble = key => bubbles.some(b => b.key === key) || waiting.some(b => b.key === key)
export function updateBubbles(toPage, bounds, now, heads, seen) {
  for (let i = bubbles.length - 1; i >= 0; i--)
    if (bubbles[i].keep ? !bubbles[i].keep() || waiting.some(w => w.key === bubbles[i].key) : now > bubbles[i].until) {
      bubbles[i].el.remove()
      bubbles.splice(i, 1)
    }
  for (let i = 0; i < waiting.length; i++) {
    const b = waiting[i]
    // `now`: accompagna una scena in corso, non può arrivare dopo. Dove c'è poco posto fa la fila anche lui
    if (!(b.now && !tight) && bubbles.filter(x => !x.keep).length >= limit) continue
    if (bubbles.some(x => x.key === b.key)) continue
    waiting.splice(i--, 1)
    const el = (b.el = document.createElement('div'))
    el.className = `bubble ${b.tone}`
    if (b.name) {
      const n = document.createElement('b')
      n.textContent = b.name
      n.style.setProperty('--shirt', b.color)
      el.append(n)
    }
    const jokeLine = document.createElement('i')
    jokeLine.textContent = b.joke
    el.append(jokeLine)
    if (b.keep || b.tone === 'dots') {
      const d = document.createElement('em')
      d.innerHTML = '<s>●</s><s>●</s><s>●</s>'
      el.append(d)
      if (!b.keep) jokeLine.remove()
    }
    if (b.fact) {
      const f = document.createElement('span')
      f.textContent = b.fact
      el.append(f)
    }
    $('bubbles').append(el)
    b.w = el.offsetWidth
    b.h = el.offsetHeight
    b.until = now + (b.ms ?? (b.fact ? 5500 : 2600))
    bubbles.push(b)
    b.started?.((b.until - now) / 1000)
  }
  if (!bubbles.length) return
  const step = String(Math.floor(now / 400) % 4)
  for (const b of bubbles) if (b.el.lastChild.nodeName === 'EM' && b.el.dataset.step !== step) b.el.dataset.step = step
  // dove c'è poco posto una notizia passa davanti ai fumetti che restano
  const on = tight ? [...bubbles.filter(b => !b.keep), ...bubbles.filter(b => b.keep)].slice(0, limit) : bubbles
  for (const b of bubbles) if (!on.includes(b)) b.el.style.visibility = 'hidden'
  const spots = placeBubbles(
    on.map(b => ({ ...toPage(b.anchor()), w: b.w, h: b.h })),
    bounds,
    heads(),
    seen?.(),
  )
  spots.forEach((s, i) => {
    const el = on[i].el
    el.style.visibility = s ? '' : 'hidden'
    if (!s) return
    el.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`
    el.style.setProperty('--tail', `${Math.round(s.tail)}px`)
    el.classList.toggle('under', s.y > toPage(on[i].anchor()).y)
  })
}

// ---- schema degli agenti

const DOT = {
  build: 'run',
  test: 'run',
  result: 'run',
  queue: 'warn',
  writing: 'write',
  follow: 'write',
  lead: 'write',
  answer: 'run',
  work: 'run',
  waits: 'warn',
  asks: 'asks',
  error: 'bad',
  idle: 'idle',
}
function node(scene, p, looks) {
  const mine = scene.bodies.filter(b => b.person === p.id),
    work = mine[0]?.work ?? 'idle',
    bad = scene.problems.has(`person:${p.id}`)
  const dot = unknown(scene.state, p, work) ? 'none' : p.status === 'asks' ? 'asks' : DOT[work],
    text = workText(scene.state, p, work, scene.people) + (mine.length > 1 ? T.list.jobs(mine.length) : '') + (bad ? T.list.withError : '')
  return `<button class="node ${p.role}" type="button" data-id="${safe(`person:${p.id}`)}" title="${safe([`${p.name}: ${text}`, [p.provider, p.account].filter(Boolean).join(' '), p.model].filter(Boolean).join(' · '))}"><i class="dot ${dot}"></i><span style="--shirt:${looks.get(p.id).shirt}">${safe(p.short)}</span>${badge(p)}${bad ? '<b aria-hidden="true">!</b>' : ''}<em class="sr">${safe(text)}</em></button>`
}
export function renderChart(scene, looks) {
  const { people } = scene,
    lead = people.find(p => p.role === 'lead'),
    guests = people.filter(p => p.role === 'guest')
  // tutti i discendenti in ordine, ognuno subito dopo chi l'ha chiamato
  const under = p => people.filter(x => x.parent === p.id && x.role === 'helper').flatMap(x => [x, ...under(x)])
  const team = (head, list) =>
    `<li><div class="head">${head}</div>${list.length ? `<div class="helpers">${list.map(p => node(scene, p, looks)).join('')}</div>` : ''}</li>`
  write(
    'tree',
    `${lead ? `<div class="top${people.length > 1 ? '' : ' alone'}">${node(scene, lead, looks)}</div>` : scene.state.floor?.settled ? `<p class="small">${T.list.vacant}</p>` : ''}<ul>${people
      .filter(p => p.role === 'main')
      .map(m => team(node(scene, m, looks), under(m)))
      .join('')}${guests.length ? team(`<span class="others">${T.list.others}</span>`, guests) : ''}</ul>`,
  )
}
export function markChart(id) {
  for (const n of document.querySelectorAll('.node')) n.classList.toggle('on', n.dataset.id === id)
}

// ---- elenco: lo stesso contenuto in parole, un pulsante per elemento

const plain = html => {
  const t = document.createElement('template')
  t.innerHTML = html
  return t.content.textContent
}
export function renderList(scene) {
  const { state, people, bodies, problems, phases } = scene,
    focused = document.activeElement?.closest('#list')?.contains(document.activeElement)
      ? document.activeElement.dataset.id
      : null
  const low = t => t[0].toLowerCase() + t.slice(1)
  const item = (id, text, name = '') =>
    `<li><button type="button" data-id="${safe(id)}">${name && `<b>${safe(name)}</b>`}${safe(text)}</button></li>`
  const part = (title, items) => `<h2>${title}</h2><ul>${items.join('') || `<li>${T.list.nothing}</li>`}</ul>`
  const percent = b => (b.task?.item.percent != null ? `, ${b.task.item.percent}% ${b.task.item.unit}` : '')
  write(
    'list',
    part(
      T.list.people,
      people.map(p => {
        const mine = bodies.filter(b => b.person === p.id)
        return item(
          `person:${p.id}`,
          `${p.role === 'helper' ? `, ${low(roleText(p, people))}` : ''}: ${mine.map(b => low(workText(state, p, b.work, people)) + percent(b)).join('; ')}${problems.has(`person:${p.id}`) ? T.list.openError : ''}`,
          p.name,
        )
      }),
    ) +
      (state.floor?.tasks?.length ? part(T.list.tasks, [item('tasks:all', alarmText(state.floor.tasks, state.now))]) : '') +
      (browsersOf(people).length
        ? part(T.list.browser, [item('browser:all', browsersOf(people).map(p => p.name).join(', '))])
        : '') +
      (state.limits?.length
        ? part(T.list.limits, [
            item(
              'limits:all',
              state.limits
                .map(
                  l =>
                    `${l.account || l.provider}: ${
                      l.windows
                        .filter(w => T.card.windows[w.minutes])
                        .map(w => `${isOver(l, w, state.now) ? '–' : `${w.left}%`} ${low(T.card.windows[w.minutes])}`)
                        .join(', ') || T.card.unknown
                    }${ageOf(l, state.now) ? `, ${ageOf(l, state.now)}` : ''}`,
                )
                .join('; '),
            ),
          ])
        : '') +
      (state.computers.length
        ? part(
            T.list.computers,
            state.computers.map(c =>
              item(
                `cabinet:${c.id}`,
                `${c.name}: ${c.off ? T.cards.off : c.shared ? T.list.sharedComputer(c.load) : T.list.computer(c.load, c.builds.length, c.emulators.length)}`,
              ),
            ),
          )
        : '') +
      (phases.length
        ? part(
            T.list.phases,
            phases.map(p =>
              item(p.id, `${people.find(x => x.id === p.person)?.name ?? p.task.item.copy}: ${phaseLabel(p).toLowerCase()}`),
            ),
          )
        : '') +
      (state.computers.some(c => !c.shared)
        ? part(
            T.list.phones,
            state.computers.flatMap(c =>
              c.emulators.map(e =>
                item(
                  `phone:${e.port}`,
                  `${T.cards.emulator(e.port)}, ${c.name}: ${e.text}${e.percent === null ? '' : `, ${e.percent}%`}`,
                ),
              ),
            ),
          )
        : '') +
      part(
        T.list.pulls,
        state.pulls.map(p => item(`pull:${p.number}`, `PR #${p.number}, ${p.title}${p.bare ? '' : `: ${plain(checks(p))}`}`)),
      ) +
      (state.floor && !state.floor.main
        ? ''
        : part(
            T.list.done,
            state.recent.map(x =>
              item(
                `sheet:${doneKey(x)}`,
                `${[...new Set([x.who || x.copy || x.text, x.text])].join(', ')}: ${T.cards.outcome[x.result]}${T.list.at(clock(x.end))}`,
              ),
            ),
          )),
  )
  // l'elenco si aggiorna sul posto: se l'elemento scelto si è spostato, la tastiera lo segue
  if (focused && document.activeElement?.dataset.id !== focused)
    [...$('list').querySelectorAll('button')].find(b => b.dataset.id === focused)?.focus({ preventScroll: true })
}
