// Dal registro di T3 Code ai piani del palazzo: chi c'è, chi l'ha chiamato, che cosa fa e chi scrive a chi. Le righe le legge
// registry.py.
import { spawn } from 'node:child_process'
import { LINGER } from './office/entrance.mjs'

const MIN = 60000
/** Chi ha finito resta ancora un po', poi saluta ed esce. */
const FAREWELL = 4 * MIN
/** Oltre questo tempo un errore non è più notizia. */
const STALE = 12 * 60 * MIN

const time = t => (t ? Date.parse(t) || null : null)
const capital = t => t && t[0].toUpperCase() + t.slice(1)
/** I codici dei sotto agenti sono lunghissimi: ne basta la coda, che è unica. */
export const shortId = id => {
  let whole = id ?? ''
  try {
    whole = decodeURIComponent(whole)
  } catch {
    /* un codice scritto a mano può avere un «%» di troppo */
  }
  return whole.split(':').pop()
}
/** «Progetto 1.2: editor di foto» → «Editor di foto». */
export const shortTitle = title => capital((/^.{2,24}?:\s+(.+)$/.exec(title ?? '')?.[1] ?? title ?? '').trim())

const TOOLS = [
  [/^(Read|NotebookRead)$|read_file|_read$/i, 'read'],
  [/^(Edit|Write|NotebookEdit|MultiEdit)$|apply_patch/i, 'write'],
  [/^(Grep|Glob|WebSearch|WebFetch|ToolSearch)$|search/i, 'search'],
  [/^(Bash|PowerShell)$/i, 'command'],
  [/^(Agent|Task)$|delegate_task|t3_thread_(send|wait)/i, 'agent'],
  [
    /(^|[^a-z])preview_(open|navigate|act|evaluate|wait_for|snapshot|resize|dialog|recording_start|recording_stop|set_appearance|close)$/i,
    'browser',
  ],
  [/background_wait|task_status|Monitor/i, 'wait'],
]
const TYPES = {
  command_execution: 'command',
  file_change: 'write',
  file_search: 'search',
  web_search: 'search',
  subagent: 'agent',
  reasoning: 'think',
  assistant_message: 'think',
}
/** Il genere dell'operazione in corso: command, write, read, search, browser, think, agent, wait o tool. */
export const operationOf = item =>
  !item
    ? 'think'
    : item.type === 'dynamic_tool'
      ? (TOOLS.find(([p]) => p.test(item.tool ?? ''))?.[1] ?? 'tool')
      : (TYPES[item.type] ?? 'think')

const OPEN = ['pending', 'queued', 'running', 'waiting']
/**
 * Lo stato vero di un thread; `busyKids` dice se lavora qualcuno chiamato da lui, `owed` se il compito che gli ha dato è
 * ancora aperto: allora lo aspetta, come in T3.
 */
function statusOf(t, busyKids, owed, now) {
  const asking =
    t.item &&
    ['user_input_request', 'secret_request', 'link_request'].includes(t.item.type) &&
    ['pending', 'running', 'waiting'].includes(t.item.status)
  if (t.asks || asking) return 'asks'
  if (t.live) return t.live.status === 'waiting' ? 'waits' : t.live.status === 'queued' ? 'queued' : 'works'
  if (t.run?.status === 'failed' && now - (time(t.run.completed) ?? 0) < STALE) return 'error'
  if (t.waits?.length || owed) return 'waits'
  if (busyKids) return 'agents'
  // un aiutante interno del fornitore non ha turni suoi: conta lo stato con cui è stato chiamato
  if (!t.run && t.agent?.status === 'running') return 'works'
  return OPEN.includes(t.agent?.status) ? 'waits' : 'done'
}
/** L'operazione di chi lavora: fra una chiamata e l'altra al browser interno ragiona, ma lo sta ancora usando. */
const workingOn = t => {
  const operation = operationOf(t.item)
  return operation === 'think' && t.browser ? 'browser' : operation
}
const BUSY = ['works', 'waits', 'agents', 'asks', 'queued']
/** Che cosa aspetta chi è in attesa, e da quando: lavori in background contati per genere, e agenti; null se non si sa. */
function waitingOf(t, owing) {
  const jobs = t.waits ?? [],
    since = [...jobs, ...owing.map(k => k.agent)].map(x => time(x.started)).filter(Boolean)
  if (!jobs.length && !owing.length) return null
  return {
    since: since.length ? Math.min(...since) : null,
    jobs: [...Map.groupBy(jobs, j => j.kind)].map(([kind, list]) => ({ kind, n: list.length })),
    agents: owing.map(k => shortId(k.id)),
  }
}
const lastOf = t =>
  Math.max(
    0,
    ...[
      t.run?.requested,
      t.run?.completed,
      t.live && t.item?.updated,
      t.authored?.created,
      t.asks?.created,
      ...t.messages.map(m => m.created),
    ].map(x => time(x) ?? 0),
  ) || time(t.created)

const PROVIDERS = {
  claudeAgent: 'Claude',
  codex: 'Codex',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
  cursor: 'Cursor',
  grok: 'Grok',
}
/** Fornitore, abbonamento e colore di un'istanza: `accounts` è istanza → { name, color }, come sono stati scelti in T3 Code. */
export function providerOf(instance, accounts = {}) {
  const base = Object.keys(PROVIDERS).find(k => instance === k || instance.startsWith(`${k}_`)),
    provider = PROVIDERS[base] ?? instance
  const { name = base && instance !== base ? instance.slice(base.length + 1) : '', color = null } = accounts[instance] ?? {}
  return { instance, provider, account: name === provider ? '' : name, color }
}
/** Un'automazione che consegna il suo compito: non è mai un messaggio scritto a mano. */
const errandOf = (m, to) => ({ id: `m-${m.id}`, type: 'task', at: time(m.created), to, task: shortId(m.scheduled) })
/** Un'automazione, coi soli campi che servono alla pagina. */
const taskOf = (raw, t) => ({
  id: shortId(t.id),
  title: t.title,
  short: shortTitle(t.title),
  project: projectOf(raw, t.project).project,
  enabled: !!t.enabled,
  next: t.enabled ? time(t.next) : null,
  last: time(t.last),
  result: t.result ?? '',
  runs: t.runs ?? 0,
  schedule: { type: t.type, every: t.every, time: t.time, days: t.days ? JSON.parse(t.days) : null, runAt: time(t.runAt) },
})
/** Chi scrive a chi negli ultimi minuti. Un messaggio è scritto a mano solo se il registro lo dice. */
function eventsOf(t, agents) {
  const to = shortId(t.id),
    out = []
  for (const m of t.messages) {
    const at = time(m.created),
      id = `m-${m.id}`
    if (m.scheduled) out.push(errandOf(m, to))
    else if (m.author === 'user' && !m.automatic) out.push({ id, type: 'message', at, to })
    else if (m.done)
      for (const task of JSON.parse(m.done)) {
        const from = agents.get(task)
        if (from) out.push({ id: `${id}-${from}`, type: 'delivery', at, from, to })
      }
    else if (m.sender && !m.automatic) out.push({ id, type: 'send', at, from: shortId(m.sender), to })
  }
  if (t.authored && t.answered?.status === 'completed' && t.answered.completed)
    out.push({ id: `r-${t.authored.run}`, type: 'reply', at: time(t.answered.completed), from: to })
  return out
}
/** Da quando chi ha scritto aspetta una risposta da questo thread, o null. */
const awaitingOf = t => (t.authored && (t.answered ? !t.answered.completed && t.live : t.live) ? time(t.authored.created) : null)

/**
 * La conversazione di un agente, risalendo da chi l'ha chiamato. Per gli agenti di un fork il registro scrive la radice della
 * prima conversazione: servono a lui, e stanno sul suo piano.
 */
function rootOf(t, { byId, places = {} }) {
  const seen = new Set()
  let at = t
  while (at?.relation === 'subagent' && !seen.has(at.id)) {
    seen.add(at.id)
    at = byId.get(at.parent) ?? places[at.parent]
  }
  return at && at.relation !== 'subagent' ? at.id : t.root
}
const rooted = raw => {
  const byId = new Map(raw.threads.map(t => [t.id, t])),
    whole = { ...raw, byId }
  return { ...whole, threads: raw.threads.map(t => (t.relation === 'subagent' ? { ...t, root: rootOf(t, whole) } : { ...t, root: t.id })) }
}
/**
 * Da dove è nato un fork e com'è finita la riunione, se c'è: `merged` quando il registro la dice consegnata, `merging` finché
 * aspetta. `seed` è la prima conversazione della famiglia e `depth` quanti passi la separano: danno il colore del piano.
 */
function forkOf(t, raw, floorName) {
  if (t.relation !== 'fork' || !t.parent) return null
  const find = id => raw.byId.get(id) ?? raw.places?.[id],
    parent = find(t.parent),
    from = parent ? rootOf(parent, raw) : t.parent,
    seen = new Set([t.id])
  let seed = from,
    depth = 1
  for (let at = find(from); at?.relation === 'fork' && at.parent && !seen.has(at.id); at = find(seed)) {
    seen.add(at.id)
    const up = find(at.parent)
    seed = up ? rootOf(up, raw) : at.parent
    depth++
  }
  const merges = t.merges ?? [],
    done = merges.find(m => m.status === 'consumed'),
    open = merges.find(m => ['pending', 'resolved_native', 'resolved_portable'].includes(m.status)),
    origin = find(from)
  return {
    from,
    name: origin ? floorName(from, origin.title) : '',
    seed,
    depth,
    merged: done ? { id: done.id, at: time(done.updated) } : null,
    merging: open ? time(open.updated) : null,
  }
}

/**
 * Chi si è trasferito in un'altra conversazione, dalle impostazioni (`moved`: agente → conversazione): cambia piano, e con lui
 * gli agenti che ha chiamato. In `caller` resta chi gli ha dato il compito, che continua ad aspettarlo da dov'è.
 * Si va solo da un agente a una conversazione: due voci non possono rincorrersi. Quelle che non portano da nessuna parte
 * finiscono in `strays`; una appena scritta, che il registro non ha ancora cercato, aspetta il giro dopo.
 */
export function relocate(rows, moved = {}) {
  const raw = rooted(rows),
    places = raw.places ?? {},
    all = new Map(raw.threads.map(t => [t.id, t])),
    goes = new Map(),
    strays = []
  for (const [id, to] of Object.entries(moved)) {
    const who = places[id],
      where = places[to]
    if (who === undefined || where === undefined) continue
    if (who?.relation !== 'subagent' || !where || where.relation === 'subagent') strays.push(shortId(id))
    else if (rootOf(who, raw) !== to) goes.set(id, to)
  }
  const moverOf = t => {
    const seen = new Set()
    for (; t && !seen.has(t.id); t = all.get(t.parent)) {
      if (goes.has(t.id)) return t
      seen.add(t.id)
    }
    return null
  }
  const threads = raw.threads.map(t => {
    const mover = goes.size && moverOf(t)
    if (!mover) return t
    const root = goes.get(mover.id),
      own = t === mover
    return {
      ...t,
      root,
      parent: own ? root : t.parent,
      caller: t.parent,
      home: t.root,
      from: own ? { id: t.root, title: places[t.root]?.title ?? '' } : null,
    }
  })
  return { ...raw, threads, strays }
}

/**
 * I piani, dal più vecchio al più nuovo: uno per ogni conversazione aperta, come nell'elenco di T3 Code; di quelle chiuse solo
 * il numero. `settings`: `floors` (nomi belli), `main` (il piano con build ed emulatori),
 * `threads` (pezzo del codice di un thread → nome dell'agente o cartella dell'aiutante) serve solo dove l'abbinamento da soli
 * non riesce; `moved` dice chi si è trasferito (`relocate`).
 * `team` viene da workers.json, `branches` (ramo → cartella) da git e `pulls` da GitHub;
 * `pushedAt` dà l'ultimo push di un progetto.
 */
export function buildFloors(rows, { settings = {}, team = [], branches = new Map(), pulls = [], accounts = {}, pushedAt = () => null, now }) {
  const raw = relocate(rows, settings.moved),
    all = new Map(raw.threads.map(t => [t.id, t])),
    called = raw.threads.filter(t => t.relation === 'subagent'),
    // chi sta sotto chi, sul piano; e chi ha dato il compito a chi, che dopo un trasloco può essere su un altro
    under = Map.groupBy(called, t => t.parent),
    kids = Map.groupBy(called, t => t.caller ?? t.parent),
    floorName = (id, title) => settings.floors?.[id] ?? shortTitle(title)
  const agents = new Map(raw.threads.filter(t => t.agent).map(t => [t.agent.id, shortId(t.id)]))
  const status = new Map(),
    owingOf = t => (kids.get(t.id) ?? []).filter(k => OPEN.includes(k.agent?.status) && BUSY.includes(statusFor(k))),
    statusFor = t => {
      if (!status.has(t.id)) {
        status.set(t.id, 'done')
        status.set(
          t.id,
          statusOf(
            t,
            (kids.get(t.id) ?? []).some(k => BUSY.includes(statusFor(k))),
            owingOf(t).length > 0,
            now,
          ),
        )
      }
      return status.get(t.id)
    }
  // un'automazione sta sul piano della sua conversazione; senza, o se quel piano non si vede, in portineria
  const shown = new Set(raw.threads.filter(t => t.relation !== 'subagent').map(t => t.id)),
    at = t => {
      const id = all.get(t.thread)?.relation === 'subagent' ? all.get(t.thread).root : t.thread
      return shown.has(id) ? id : null
    }
  const tasks = raw.tasks ?? [],
    tasksAt = id =>
      tasks
        .filter(t => at(t) === id)
        .map(t => taskOf(raw, t))
        .sort((a, b) => b.enabled - a.enabled || (a.next ?? Infinity) - (b.next ?? Infinity))
  const known = matchThreads(raw, { settings, team, branches, pulls })
  const taken = new Set()
  const person = (t, parent, depth, main) => {
    const k = depth && (main || t.home === settings.main) ? known.get(t.id) : null,
      s = statusFor(t),
      live = s === 'works',
      waiting = s === 'waits' && !t.live ? waitingOf(t, owingOf(t)) : null
    // due thread dello stesso agente: le cartelle restano al primo
    const copies = ((main && k?.copies) || []).filter(c => !taken.has(c) && taken.add(c)),
      leader = team.find(p => p.role === 'lead')
    const name = !depth
      ? main && leader
        ? leader.name
        : ''
      : k?.name && !/^\p{L}+$/u.test(k.name)
        ? k.name
        : (k?.short ?? shortTitle(t.title))
    return {
      id: shortId(t.id),
      name,
      short: k?.short ?? (depth ? shortTitle(t.title) : main && leader ? leader.short : ''),
      what: depth ? (k?.what ?? '') : '',
      title: t.title,
      role: !depth ? 'lead' : depth === 1 ? 'main' : 'helper',
      parent,
      ...(t.from && { from: { id: t.from.id, name: floorName(t.from.id, t.from.title) } }),
      copies,
      status: s,
      operation: live ? workingOn(t) : null,
      // il browser interno di T3 Code: da quando e l'ultima volta, mai che pagina è
      browser: (t.live && t.browser) || null,
      waiting,
      since: waiting?.since ?? time(t.asks?.created ?? t.live?.requested ?? t.run?.completed),
      last: lastOf(t),
      awaiting: awaitingOf(t),
      // conta chi sta lavorando: il turno in coda può già averne un altro
      ...providerOf(t.live?.provider ?? t.run?.provider ?? t.instance ?? '', accounts),
      model: t.model ?? '',
      effort: t.effort ?? '',
      pulls: t.pulls.map(({ number, url }) => ({ number, url: /^https:\/\//.test(url) ? url : '' })),
    }
  }
  const floors = raw.threads
    .filter(t => t.relation !== 'subagent')
    .map(root => {
      const main = root.id === settings.main,
        people = [person(root, null, 0, main)],
        events = eventsOf(root, agents),
        due = [...(root.due ?? [])].map(m => errandOf(m, shortId(root.id)))
      const visit = (t, depth) => {
        for (const k of (under.get(t.id) ?? []).sort((a, b) => (a.created < b.created ? -1 : 1))) {
          const s = statusFor(k),
            recent = now - (time(k.run?.completed) ?? time(k.created)) < FAREWELL
          const stays = (s !== 'done' && (s !== 'error' || recent)) || recent || awaitingOf(k)
          if (stays) people.push(person(k, shortId(t.id), depth, main))
          events.push(...eventsOf(k, agents))
          due.push(...(k.due ?? []).map(m => errandOf(m, shortId(k.id))))
          visit(k, stays ? depth + 1 : depth)
        }
      }
      visit(root, 1)
      const here = new Set(people.map(p => p.id))
      for (const p of people) if (p.parent && !here.has(p.parent)) p.parent = people[0].id
      return {
        id: root.id,
        name: floorName(root.id, root.title),
        title: root.title,
        ...projectOf(raw, root.project),
        pullCount: root.pullCount,
        // del progetto, non di questa conversazione: git non dice chi è stato
        pushed: pushedAt(root.project),
        main,
        // le cartelle di chi si è trasferito: qui non fanno più comparire nessuno, se non ci gira una build
        away: main ? raw.threads.filter(t => t.home === root.id).flatMap(t => known.get(t.id)?.copies ?? []) : [],
        created: time(root.created),
        fork: forkOf(root, raw, floorName),
        at: Math.max(...people.map(p => p.last)),
        snoozed: (time(root.snoozed) ?? 0) > now,
        settled: false,
        written: time(root.authored?.created),
        people,
        due,
        tasks: tasksAt(root.id),
        events: events
          .filter(e => e.at && now - e.at < 5 * MIN)
          .sort((a, b) => a.at - b.at)
          .slice(-40),
      }
    })
    .sort((a, b) => a.created - b.created)
  // si può scrivere anche a un agente sotto chi guida il piano: il capo sta dove è arrivato l'ultimo messaggio
  const written = f =>
    Math.max(
      f.written ?? 0,
      ...raw.threads.filter(t => (all.get(t.id)?.root ?? t.id) === f.id).map(t => time(t.authored?.created) ?? 0),
    )
  const boss = floors.map(f => ({ id: f.id, at: written(f) })).sort((a, b) => b.at - a.at)[0]
  return {
    // `called`: quando gli si è scritto l'ultima volta, a lui o a un suo agente; se mai, quando è nato
    floors: floors.map(({ written: own, ...f }) => ({ ...f, called: Math.max(written({ ...f, written: own }), f.created ?? 0) })),
    lodge: tasks.filter(t => !at(t)).map(t => ({ ...taskOf(raw, t), closed: !!t.thread })),
    closed: raw.closed,
    boss: boss?.at ? boss.id : null,
    strays: raw.strays,
    ms: raw.ms,
  }
}

/** Più di così fra una lettura e l'altra, e non si sa che cosa è successo in mezzo. */
const GAP = 15000
/**
 * Quando un piano fermo si è riacceso: il registro non lo dice, si vede guardando una lettura dopo l'altra. Conta solo se
 * nessuno aveva da fare da almeno `LINGER`, cioè se la stanza si era svuotata; se non si stava guardando non si sa.
 */
export class Wakes {
  seen = new Map()
  readAt = 0

  /** `at` è l'ora della lettura; la stessa lettura non si conta due volte. */
  look(floors, at) {
    if (at !== this.readAt) {
      const before = at - this.readAt > GAP ? new Map() : this.seen
      this.readAt = at
      this.seen = new Map(
        floors.map((f, i) => {
          const was = before.get(f.id)
          if (f.people.every(p => p.status === 'done')) return [f.id, { idle: was ? (was.idle ?? at) : f.at, woke: null }]
          // un tempo diverso per ogni piano: serve anche a riconoscere la riaccensione
          return [f.id, { idle: null, woke: was?.idle && at - was.idle >= LINGER * 1000 ? at + i : (was?.woke ?? null) }]
        }),
      )
    }
    return floors.map(f => ({ ...f, woke: this.seen.get(f.id)?.woke ?? null }))
  }
}

const words = text =>
  new Set(
    (text ?? '')
      .toLowerCase()
      .match(/\p{L}{4,}/gu)
      ?.filter(w => !['agente', 'della', 'delle', 'degli', 'altri', 'altre', 'questa', 'questo'].includes(w))
      .map(w => w.slice(0, 5)),
  )
/**
 * Di chi è ogni thread del piano principale, senza elenchi scritti a mano: prima la cartella o il ramo del registro e le PR
 * collegate, poi le parole del titolo.
 * Vale solo se è uno solo: un nome sbagliato è peggio di nessun nome.
 */
export function matchThreads(raw, { settings = {}, team = [], branches = new Map(), pulls = [] }) {
  const all = new Map(raw.threads.map(t => [t.id, t])),
    out = new Map(),
    used = new Set(),
    depth = t => (t?.relation === 'subagent' ? 1 + depth(all.get(t.parent)) : 0)
  // il nome del progetto sta in quasi tutti i titoli: non distingue nessuno
  const project = words(settings.floors?.[settings.main]),
    wordsOf = text => new Set([...words(text)].filter(w => !project.has(w)))
  const mine = raw.threads.filter(t => t.relation === 'subagent' && (t.home ?? t.root) === settings.main)
  const give = (t, p) => {
    out.set(t.id, p)
    used.add(p)
  }
  /** Assegna solo le coppie senza concorrenti, da tutte e due le parti. */
  const settle = pick => {
    const wanted = mine
      .filter(t => !out.has(t.id))
      .map(t => [t, pick(t)])
      .filter(([, p]) => p && !used.has(p))
    for (const [t, p] of wanted)
      if (wanted.filter(([, q]) => q === p || q.copies.some(c => p.copies.includes(c))).length === 1) give(t, p)
  }
  for (const [part, who] of Object.entries(settings.threads ?? {})) {
    const t = mine.filter(t => t.id.includes(part)),
      p = team.find(p => p.role !== 'helper' && p.name === who) ?? team.find(p => p.copies.includes(who))
    if (t.length === 1 && p) give(t[0], p)
  }
  const branchOf = new Map(pulls.map(p => [p.number, p.branch]))
  const folders = new Set([...branches.values(), ...team.flatMap(p => p.copies)])
  settle(t => {
    const own = [t.folder?.split(/[\\/]/).pop(), branches.get(t.branch)].filter(c => folders.has(c))
    const found = new Set(own.length ? own : t.pulls.map(p => branches.get(branchOf.get(p.number))).filter(Boolean))
    if (found.size !== 1) return null
    const [copy] = found
    // una cartella che workers.json non conosce si lega lo stesso; il nome resta il titolo
    return team.find(p => p.copies.includes(copy)) ?? { copies: [copy], what: '' }
  })
  settle(t => {
    const title = wordsOf(t.title),
      main = depth(t) === 1,
      boss = out.get(t.parent)
    const score = p =>
      [...words(p.name)].filter(w => title.has(w)).length * 2 + [...words(p.what)].filter(w => title.has(w)).length
    const best = team
      .filter(p => !used.has(p) && (main ? p.role === 'main' : p.role === 'helper' && (!boss?.id || p.parent === boss.id)))
      .map(p => [p, score(p)])
      .filter(([, n]) => n)
      .sort((a, b) => b[1] - a[1])
    return best.length && best[0][1] > (best[1]?.[1] ?? 0) ? best[0][0] : null
  })
  return out
}

/** Il titolo che T3 dà alle conversazioni senza progetto. */
export const NO_PROJECT = 'No project'
/** Il progetto di un thread; quello senza titolo utile resta vuoto, e la pagina lo dice nella sua lingua. */
function projectOf(raw, id) {
  const p = raw.projects[id]
  return { project: !p || p.title === NO_PROJECT ? '' : p.title, projectAt: time(p?.created) ?? 0 }
}

/**
 * Quanto dura un periodo. Chi ha un limite mensile spesso non lo dice: vale il mese di calendario che finisce all'azzeramento.
 */
function lengthOf(w) {
  const minutes = +w.windowDurationMins || 0,
    end = time(w.resetsAt)
  if (minutes || !end || !/month|mese|mensil/i.test(w.label ?? '')) return { minutes }
  const from = new Date(end),
    day = from.getUTCDate()
  from.setUTCDate(1)
  from.setUTCMonth(from.getUTCMonth() - 1)
  from.setUTCDate(Math.min(day, new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate()))
  return { minutes: 43200, length: (end - from) / MIN }
}
/**
 * Nome, colore e residuo di un abbonamento dal file di T3: si prendono solo i campi scritti qui, il resto del file non esce da
 * questa funzione.
 * `undefined` se il file si sta riscrivendo: vale quello di prima.
 */
export function limitsOf(text, instance, now) {
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return undefined
  }
  const usage = file?.usageLimits,
    name = typeof file?.displayName === 'string' ? file.displayName.trim().slice(0, 30) : '',
    color = /^#[0-9a-f]{6}$/i.test(file?.accentColor) ? file.accentColor : null
  const checkedAt = time(usage?.checkedAt)
  const windows = (Array.isArray(usage?.windows) ? usage.windows : [])
    .filter(w => Number.isFinite(w?.usedPercent))
    .slice(0, 4)
    .map(w => ({
      label: String(w.label ?? '').slice(0, 20),
      ...lengthOf(w),
      left: Math.max(0, Math.min(100, Math.round(100 - w.usedPercent))),
      resetsAt: time(w.resetsAt),
    }))
  return {
    ...providerOf(instance, { [instance]: { ...(name && { name }), color } }),
    checkedAt,
    windows,
    stale: !windows.length || !checkedAt || now - checkedAt > 30 * MIN,
  }
}

/** Il processo che legge: risponde una riga per richiesta e non resta mai collegato al database fra un giro e l'altro. */
export class Registry {
  constructor(python, script, path) {
    Object.assign(this, { python, script, path, child: null, answer: null, buffer: '' })
  }
  start() {
    const child = (this.child = spawn(this.python, [this.script, this.path], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    }))
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', d => {
      this.buffer += d
      for (let end; (end = this.buffer.indexOf('\n')) >= 0; this.buffer = this.buffer.slice(end + 1)) {
        let out = null
        try {
          out = JSON.parse(this.buffer.slice(0, end))
        } catch {
          /* riga rotta */
        }
        this.finish(out ?? { error: 'busy' })
      }
    })
    const lost = error => {
      if (this.child === child) {
        this.child = null
        this.buffer = ''
        this.finish({ error })
      }
    }
    // senza Python, Windows risponde con un finto python.exe che apre lo Store ed esce col codice 9009
    child.on('error', e => lost(e.code === 'ENOENT' ? 'python' : 'reader'))
    child.on('exit', code => lost(code === 9009 ? 'python' : 'reader'))
    child.stdin.on('error', () => {})
  }
  finish(out) {
    const a = this.answer
    this.answer = null
    a?.(out)
  }
  /** Una lettura; se quella prima non è ancora tornata si salta il giro. `moved` sono i trasferiti delle impostazioni. */
  read(moved = {}) {
    if (this.answer) return Promise.resolve({ error: 'busy' })
    if (!this.child) this.start()
    const { child } = this
    return new Promise(resolve => {
      const timer = setTimeout(() => child.kill(), 5000)
      this.answer = out => {
        clearTimeout(timer)
        resolve(out)
      }
      child.stdin.write(`${JSON.stringify(moved)}\n`)
    })
  }
  stop() {
    this.child?.stdin.end()
  }
}
