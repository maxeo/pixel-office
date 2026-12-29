// I pezzi scritti delle schede. Le parole stanno in lang/.
import { T } from './lang/index.mjs'

export const safe = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const one = (n, a, b) => `${n} ${n === 1 ? a : b}`
export function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
export const clock = t => new Date(t).toLocaleTimeString(T.locale, { hour: '2-digit', minute: '2-digit' })
export const old = (age, limit = 30000) =>
  age === null
    ? ' · <span class="warn">' + T.cards.notYet + '</span>'
    : age > limit
      ? ` · <span class="warn">${T.cards.aged(span(age))}</span>`
      : ''
export const title = x => x.who || x.copy || T.cards.unknownCopy
export const under = x => [x.what, x.who && x.copy].filter(Boolean).join(' · ')
export const fallen = x =>
  x.failed
    ? `<div class="fallen">${T.cards.fallen(+x.failed)}${x.names?.length ? `: ${safe(x.names.join(', '))}${x.failed > x.names.length ? '…' : ''}` : ''}</div>`
    : ''
export const bar = x =>
  x.percent === null
    ? ''
    : `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${+x.percent}"><i style="width:${+x.percent}%"></i></div>`

export const build = (b, now) => `<div class="item">
<div class="row"><span class="who">${safe(title(b))}</span>${b.percent === null ? '<span></span>' : `<span class="percent">${b.about ? T.cards.about : ''}${+b.percent}% ${safe(b.unit)}</span>`}</div>
${under(b) ? `<div class="small">${safe(under(b))}</div>` : ''}<div>${safe(b.text)}</div>${bar(b)}
<div class="small">${safe(b.detail)}</div><div class="small">${T.cards.from(span(now - b.start))}${b.last ? T.cards.lastTime(span(b.last)) : ''}</div>${fallen(b)}</div>`

export const emulator = (e, now) =>
  e.state === 'idle'
    ? `<div class="item"><div class="row"><span class="small">${T.cards.emulator(safe(e.port))}</span><span class="small">${safe(e.text)}</span></div></div>`
    : `<div class="item"><div class="row"><span class="who">${safe(e.copy || e.who ? title(e) : e.text)}</span>${e.percent === null ? '<span></span>' : `<span class="percent">${+e.percent}% ${safe(e.unit)}</span>`}</div>
${under(e) ? `<div class="small">${safe(under(e))}</div>` : ''}${e.copy || e.who ? `<div>${safe(e.text)}</div>` : ''}${bar(e)}
<div class="small">${safe(e.detail)}</div><div class="small">${T.cards.emulatorLow(safe(e.port))}${e.start ? `, ${T.cards.from(span(now - e.start))}` : ''}${old(e.age)}</div>${fallen(e)}</div>`

export const gb = n => n.toLocaleString(T.locale, { maximumFractionDigits: n < 10 ? 1 : 0 })
export const meter = (name, value, note) =>
  `<div><div class="small">${name}</div><b class="${value >= 90 ? 'warn' : ''}">${value === null ? '–' : `${Math.round(value)}%`}</b><div class="bar${value >= 90 ? ' full' : ''}"><i style="width:${value ?? 0}%"></i></div><div class="note">${note}</div></div>`
/** Processore, memoria e scheda video di un computer. */
export const meters = c =>
  `${c.off ? `<div class="load">${T.cards.off}</div>` : `<div class="meters">${meter(T.cards.cpu, c.load, '')}${meter(T.cards.memory, c.memory && (100 * c.memory.used) / c.memory.total, c.memory ? T.cards.of(gb(c.memory.used), gb(c.memory.total)) : '')}${meter(T.cards.gpu, c.gpu && c.gpu.load, c.gpu ? (c.gpu.total ? T.cards.of(gb(c.gpu.used), gb(c.gpu.total)) : T.cards.shared(gb(c.gpu.used))) : '')}</div>${c.age === null || c.age > 45000 ? `<div class="load">${old(c.age, 45000).slice(3)}</div>` : ''}`}`

export const queued = (
  x,
  i,
  now,
) => `<div class="item"><div class="row"><span class="who">${i + 1}. ${safe(title(x))}</span><span class="small">${x.since ? T.cards.from(span(now - x.since)) : ''}</span></div>
${under(x) ? `<div class="small">${safe(under(x))}</div>` : ''}<div>${safe(x.text)}</div>${x.note ? `<div class="small">${safe(x.note)}</div>` : ''}</div>`

export function checks(p) {
  if (p.failed) return `<span class="bad">${T.cards.checksFailed(+p.failed)}</span>`
  if (p.pending) return `<span class="warn">${T.cards.checksPending(+p.pending)}</span>`
  return p.ok ? `<span class="ok">${T.cards.checksOk}</span>` : `<span class="small">${T.cards.noChecks}</span>`
}
/** Il numero di una PR col suo indirizzo, se è un indirizzo https; se no il numero e basta. */
export const pullLink = p =>
  /^https:\/\//.test(p.url)
    ? `<a href="${safe(p.url)}" target="_blank" rel="noopener noreferrer">#${+p.number}</a>`
    : `#${+p.number}`
export const pull = p =>
  `<div class="item"><div>${pullLink(p)} ${safe(p.title)}</div><div class="small">${safe(p.branch)} · ${checks(p)}</div></div>`

const OUTCOME = { ok: 'ok', failed: 'bad', aborted: 'warn', unknown: 'small' }
export function done(x) {
  const [style, word] =
    x.kind !== 'build' && x.result === 'ok'
      ? ['ok', T.cards.testsOk]
      : x.kind !== 'build' && x.result === 'failed'
        ? ['bad', T.cards.testsBad]
        : [OUTCOME[x.result], T.cards.outcome[x.result]]
  const count = x.kind === 'run' && x.tests < x.total ? T.cards.testsOf(x.tests, x.total) : x.tests ? T.cards.tests(x.tests) : ''
  return `<div class="item"><div class="row"><span class="who">${safe(x.copy || x.kind === 'build' ? title(x) : x.text)}</span><span class="${style}">${word}</span></div>
${under(x) ? `<div class="small">${safe(under(x))}</div>` : ''}${x.copy || x.kind === 'build' ? `<div>${safe(x.text)}</div>` : ''}
<div class="small">${[count, T.cards.took(span(x.end - x.start)), T.cards.at(clock(x.end)), x.port ? T.cards.emulatorLow(safe(x.port)) : safe(x.where)].filter(Boolean).join(' · ')}</div>${fallen(x)}</div>`
}

/** Porta il DOM a somigliare al nuovo senza rifarlo: niente sfarfallii, e la pagina resta dov'è. */
export function morph(from, to) {
  const a = [...from.childNodes],
    b = [...to.childNodes]
  b.forEach((n, i) => {
    const o = a[i]
    if (!o) from.append(n)
    else if (o.nodeName !== n.nodeName) o.replaceWith(n)
    else if (n.nodeType === 3) {
      if (o.data !== n.data) o.data = n.data
    } else {
      for (const x of [...o.attributes]) if (!n.hasAttribute(x.name)) o.removeAttribute(x.name)
      for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value)
      morph(o, n)
    }
  })
  a.slice(b.length).forEach(n => n.remove())
}
const parse = html => {
  const t = document.createElement('template')
  t.innerHTML = html
  return t.content
}
export const fill = (element, html) => morph(element, parse(html))
export function show(id, html) {
  const next = parse(html)
  morph(document.getElementById(id), next)
}

/** Quanti agenti lavorano, su tutti i piani. */
const atWork = tower => tower?.floors.reduce((n, f) => n + f.people.filter(p => p.status === 'works').length, 0) ?? 0
/** Perché non ci sono conversazioni da mostrare, detto con una frase intera. */
export const why = ({ tower, registry }) => {
  const t = tower ? T.page.noConversations : (T.page.registry[registry] ?? T.page.registry.reader)
  return tower ? t : `${t[0].toUpperCase()}${t.slice(1)}.`
}
/** Le due righe in cima: i conteggi e l'età dei dati, dopo `trouble` se qualcosa non va. */
export function headline(state, now, trouble) {
  const age = state.dataAt ? now - state.dataAt : null
  const late = state.late.map(
    l => `${l.name} ${l.age === null ? T.cards.noAnswer : T.cards.stuck(span(l.age + now - state.now))}`,
  )
  if (state.workersBroken) late.push(T.cards.workersBroken)
  if (state.settingsBroken) late.push(T.cards.settingsBroken)
  if (state.settingsWrong?.length) late.push(T.cards.wrong('settings.json', state.settingsWrong.join(', ')))
  if (state.tower?.strays?.length) late.push(T.cards.strays(state.tower.strays.join(', ')))
  if (state.workersWrong?.length) late.push(T.cards.wrong('workers.json', state.workersWrong.join(', ')))
  // di un computer che non risponde non si sa che cosa gira: si dice accanto ai numeri, che non lo contano
  const named = key => (state.computers ?? []).filter(c => c[key]).map(c => c.name).join(', '),
    off = named('off'),
    blind = named('blind')
  return {
    counts:
      state.builds === false
        ? T.page.atWork(atWork(state.tower))
        : [
            T.page.counts(state.buildCount, state.emulatorCount, state.queue.length),
            off && T.page.unreachable(off),
            blind && T.page.unread(blind),
          ]
            .filter(Boolean)
            .join(' · '),
    note: `${trouble ? `<span class="warn">${trouble}.</span> ` : ''}${state.dataAt ? T.cards.dataAt(new Date(state.dataAt).toLocaleTimeString(T.locale)) : T.cards.firstData}${old(age, 20000)}${late.length ? ` · <span class="warn">${safe(late.join(', '))}</span>` : ''}`,
  }
}
