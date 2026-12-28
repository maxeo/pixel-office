# Legge il registro di T3 Code in SOLA LETTURA. Un giro per ogni riga ricevuta: apre, legge, chiude, risponde con una riga JSON.
# Escono solo titoli, stati, tempi e campi di servizio scritti qui uno per uno: mai il testo di messaggi, comandi, file o domande.
import json, re, sqlite3, sys, time
from datetime import datetime
from pathlib import Path

P = 'orchestration_v2_projection_'
ACTIVE = "('queued','preparing','starting','running','waiting')"
OPEN = "('pending','queued','running','waiting')"
LIMIT = 0.045  # secondi per giro: oltre, la lettura si interrompe da sola
QUIET = 8  # secondi: ogni quanto si rilegge per intero un thread dove non lavora nessuno
HOLD = 60  # secondi: dopo l'ultima chiamata il browser interno conta ancora come in uso. Fra due chiamate passano quasi sempre
# meno di 20 secondi, e chi intanto legge o scrive codice può metterci un po' di più
RECENT = 40  # righe: quante delle ultime di un turno si guardano per il browser, al massimo
# il browser interno di T3 Code, dalla coda del nome: ogni fornitore ci mette davanti un prefisso suo. `preview_status` e
# `preview_list` guardano soltanto, quindi non ci sono
BROWSES = re.compile(
    r'(^|[^a-zA-Z])preview_(open|navigate|act|evaluate|wait_for|snapshot|resize|dialog|recording_start|recording_stop|set_appearance)$'
)
CLOSES = re.compile(r'(^|[^a-zA-Z])preview_close$')
SLOW = 30  # lo stesso per quello che cambia di rado: progetti, conversazioni chiuse, PR, sforzo


def field(name):
    # la stessa forma degli indici di T3, altrimenti non verrebbero usati
    return f"CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.{name}') END"


THREAD = f"""thread_id id, project_id project, title, created_at created, updated_at updated, provider_instance_id instance,
  {field('modelSelection.model')} model, {field('lineage.parentThreadId')} parent,
  {field('lineage.relationshipToParent')} relation,
  {field('lineage.rootThreadId')} root, {field('settledOverride')} settled, {field('settledAt')} settledAt,
  {field('snoozedUntil')} snoozed, {field('branch')} branch, {field('worktreePath')} folder"""
MAIN = f"""deleted_at IS NULL AND archived_at IS NULL AND {field('lineage.relationshipToParent')} IS NOT 'subagent'
  AND {field('lineage.sideChat')} IS NOT 1"""

QUERIES = {
    # prima i codici, che stanno per intero in un indice di T3, poi i campi: altrimenti a ogni giro SQLite leggerebbe tutte le
    # conversazioni, anche quelle chiuse da mesi
    'open': f"""SELECT {THREAD} FROM {P}threads WHERE thread_id IN (
          SELECT thread_id FROM {P}threads WHERE {MAIN} AND {field('settledOverride')} IS NOT 'settled')""",
    # di chi è scritto fra i trasferiti nelle impostazioni, di dove va e di dove è nato un fork: se c'è, che cos'è e chi c'è sopra
    'place': f"""SELECT thread_id id, title, {field('lineage.relationshipToParent')} relation,
        {field('lineage.parentThreadId')} parent,
        {field('lineage.rootThreadId')} root FROM {P}threads WHERE thread_id = ? AND deleted_at IS NULL""",
    # le riunioni di un fork con la conversazione da cui è nato, e nessun'altra: di ognuna codice, stato e momento. Una con un
    # errore non si può consegnare: si salta, senza leggere che cosa dice
    'merges': f"""SELECT context_transfer_id id, status, updated_at updated
        FROM {P}context_transfers
        WHERE source_thread_id = ? AND target_thread_id = ? AND type = 'merge_back'
        AND CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.error') IS NULL END
        ORDER BY updated_at DESC LIMIT 20""",
    'closed': f"SELECT count(*) n FROM {P}threads WHERE {MAIN} AND {field('settledOverride')} IS 'settled'",
    'kids': f"""SELECT {THREAD} FROM {P}threads WHERE thread_id IN (
          SELECT thread_id FROM {P}threads
          WHERE deleted_at IS NULL AND archived_at IS NULL AND {field('lineage.relationshipToParent')} = 'subagent'
          AND ({field('settledOverride')} IS NOT 'settled' OR updated_at > ?)) ORDER BY created_at""",
    # un agente riceve più compiti, uno per riga: conta quello ancora aperto, non l'ultimo toccato (anche la consegna lo tocca)
    'agents': f"""SELECT subagent_id id, child_thread_id thread, status, started_at started, updated_at updated
        FROM {P}subagents
        WHERE child_thread_id = ? ORDER BY status IN {OPEN} DESC, updated_at DESC LIMIT 1""",
    # i lavori in background che T3 aspetta dopo la fine del turno, con la sua stessa regola: di ognuno solo il genere e
    # l'inizio, mai il comando né la descrizione. A sessione chiusa non aspetta più niente
    'waits': f"""SELECT json_extract(b.value, '$.kind') kind,
        (SELECT json_extract(i.payload_json, '$.startedAt') FROM {P}turn_items i
          WHERE i.turn_item_id = json_extract(b.value, '$.itemId')) started
        FROM {P}provider_threads p
        JOIN {P}provider_sessions s ON s.provider_session_id = p.provider_session_id,
        json_each(p.payload_json, '$.pendingBackgroundTasks') b
        WHERE p.thread_id = ? AND s.status NOT IN ('stopped', 'error')
        AND CASE WHEN json_valid(p.payload_json)
          THEN json_array_length(p.payload_json, '$.pendingBackgroundTasks') > 0 ELSE 0 END
        AND (json_extract(b.value, '$.awaited') = 1 OR json_extract(b.value, '$.kind') IN ('subagent', 'background_task'))
        LIMIT 9""",
    'run': f"""SELECT run_id id, status, provider, requested_at requested, completed_at completed
        FROM {P}runs
        WHERE thread_id = ? ORDER BY ordinal DESC LIMIT 1""",
    'live': f"""SELECT run_id id, status, provider, requested_at requested, completed_at completed
        FROM {P}runs
        WHERE thread_id = ? AND status IN {ACTIVE} ORDER BY requested_at LIMIT 1""",
    'item': f"""SELECT type, status, updated_at updated,
        CASE WHEN type = 'dynamic_tool' THEN json_extract(payload_json, '$.toolName') END tool
        FROM {P}turn_items
        WHERE thread_id = ? ORDER BY ordinal DESC LIMIT 1""",
    'doing': f"""SELECT type, status, updated_at updated,
        CASE WHEN type = 'dynamic_tool' THEN json_extract(payload_json, '$.toolName') END tool
        FROM {P}turn_items
        WHERE thread_id = ? AND status IN ('pending','running','waiting') ORDER BY ordinal DESC LIMIT 1""",
    # le ultime righe del turno in corso, dopo quelle già viste: solo per sapere se usa il browser interno. Dello strumento si
    # leggono nome, stato e tempi, mai che cosa gli è stato chiesto né che cosa ha risposto
    'calls': f"""SELECT ordinal, run_id run, status, updated_at updated, type = 'dynamic_tool' tool,
        CASE WHEN type = 'dynamic_tool' THEN json_extract(payload_json, '$.toolName') END name,
        CASE WHEN type = 'dynamic_tool' THEN json_extract(payload_json, '$.startedAt') END started
        FROM {P}turn_items
        WHERE thread_id = ? AND ordinal > ? ORDER BY ordinal DESC LIMIT {RECENT}""",
    'asks': f"""SELECT kind, created_at created
        FROM {P}runtime_requests
        WHERE thread_id = ? AND status = 'pending' ORDER BY created_at LIMIT 1""",
    'authored': f"""SELECT message_id id, run_id run, created_at created
        FROM {P}messages
        WHERE thread_id = ? AND role = 'user' AND json_valid(payload_json)
        AND json_extract(payload_json, '$.createdBy') = 'user'
        AND json_extract(payload_json, '$.scheduledTaskId') IS NULL
        ORDER BY updated_at DESC, message_id DESC LIMIT 1""",
    'messages': f"""SELECT message_id id, created_at created, json_extract(payload_json, '$.createdBy') author,
        json_extract(payload_json, '$.scheduledTaskId') scheduled,
        json_extract(payload_json, '$.senderThreadId') sender,
        json_extract(payload_json, '$.notification') IS NOT NULL automatic,
        json_extract(payload_json, '$.delegatedCompletion.taskIds') done
        FROM {P}messages WHERE thread_id = ? AND created_at > ? AND role = 'user' ORDER BY created_at DESC LIMIT 20""",
    # le partenze di un'automazione che aspettano la fine del turno in corso
    'due': f"""SELECT m.message_id id, m.created_at created, json_extract(m.payload_json, '$.scheduledTaskId') scheduled
        FROM {P}runs r
        JOIN {P}messages m ON m.message_id = json_extract(r.payload_json, '$.userMessageId')
        WHERE r.thread_id = ? AND r.status = 'queued' AND json_extract(m.payload_json, '$.scheduledTaskId') IS NOT NULL
        ORDER BY m.created_at LIMIT 5""",
    # di schedule_json solo i tempi: per le chiamate da fuori contiene anche firme e filtri
    'tasks': """SELECT task_id id, title, enabled, project_id project, thread_id thread, next_run_at next, last_run_at last,
        last_run_status result, run_count runs, updated_at updated,
        json_extract(schedule_json, '$.type') type, json_extract(schedule_json, '$.everyMs') every,
        json_extract(schedule_json, '$.timeOfDay') time,
        json_extract(schedule_json, '$.weekdays') days, json_extract(schedule_json, '$.runAt') runAt
        FROM scheduled_tasks
        WHERE json_valid(schedule_json) LIMIT 100""",
    'answered': f'SELECT status, completed_at completed FROM {P}runs WHERE run_id = ?',
    'pulls': f"""SELECT json_extract(p.value, '$.number') number, json_extract(p.value, '$.repository') repository,
        json_extract(p.value, '$.url') url
        FROM {P}threads t, json_each(t.payload_json, '$.pullRequests') p
        WHERE t.thread_id = ? ORDER BY json_extract(p.value, '$.linkedAt') DESC LIMIT 8""",
    'effort': f"""SELECT json_extract(o.value, '$.value') value
        FROM {P}threads t, json_each(t.payload_json, '$.modelSelection.options') o
        WHERE t.thread_id = ? AND json_extract(o.value, '$.id') IN ('effort', 'reasoningEffort', 'thought_level') LIMIT 1""",
    'count': f"SELECT json_array_length(payload_json, '$.pullRequests') n FROM {P}threads WHERE thread_id = ?",
    'projects': 'SELECT project_id id, title, created_at created FROM projection_projects',
    # la cartella di partenza: serve solo al server, per trovare la cartella git. In pagina non arriva
    'folders': 'SELECT project_id id, workspace_root folder FROM projection_projects',
}
stamp = lambda ago: time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(time.time() - ago))


moment = lambda text: datetime.fromisoformat(text.replace('Z', '+00:00')).timestamp()


def browse(was, calls, run, now):
    """Da dove si era arrivati (`was`) e dalle righe nuove, in ordine: il punto da tenere, e l'uso del browser adesso o None.

    Il punto si ferma prima della prima chiamata ancora in corso, che al giro dopo si rilegge com'è finita."""
    if not was or was['run'] != run:
        was = {'run': run, 'after': -1, 'since': None, 'last': None, 'more': False}
    first, at, kept = was['after'] < 0, dict(was), None
    for c in calls:
        busy = c['status'] in ('pending', 'running', 'waiting')
        name = c['name'] or ''
        if c['run'] == run and c['tool'] and busy and (not name or BROWSES.search(name) or CLOSES.search(name)):
            kept = kept or dict(at)
        at['after'] = c['ordinal']
        if c['run'] != run:
            continue
        if CLOSES.search(name) and c['status'] == 'completed':
            at.update(since=None, last=None, more=False, open=False)
        # una chiamata andata male non dice che il browser è in uso
        elif BROWSES.search(name) and (busy or c['status'] == 'completed'):
            start = moment(c['started'] or c['updated'])
            if at['since'] is None or start - at['last'] > HOLD:
                # le righe lette cominciano poco prima: può averlo usato anche da prima, e non si sa
                cut = first and len(calls) == RECENT and calls[0]['run'] == run and start - moment(calls[0]['updated']) <= HOLD
                at.update(since=start, last=start, more=cut)
            at['last'] = max(at['last'], now if busy else moment(c['updated']))
            at['open'] = at.get('open', False) or busy
    used = at['since'] is not None and now - at['last'] <= HOLD
    now_open = used and at.get('open', False)
    for x in (at, kept or {}):
        x.pop('open', None)
    out = {'since': round(at['since'] * 1000), 'last': round(at['last'] * 1000), 'open': now_open, 'more': at['more']} if used else None
    return kept or at, out


memory = {}  # chiave → (scadenza, valore): fra un giro e l'altro si tiene solo quello che esce comunque da qui


def check(path):
    # solo i primi byte del file, senza aprirlo come database: dicono se c'è, se è SQLite e come scrive
    try:
        with open(path, 'rb') as f:
            head = f.read(20)
    except FileNotFoundError:
        return 'missing'
    except OSError:
        return 'busy'
    if len(head) < 20 or not head.startswith(b'SQLite format 3\0'):
        return 'format'
    # in WAL (2 e 2) chi legge non ferma chi scrive; negli altri modi sì, e allora non si legge
    return None if head[18:20] == b'\x02\x02' else 'journal'


def connect(path):
    # il percorso va codificato: con un «#» o un «?» nel nome SQLite perderebbe «mode=ro» e aprirebbe un altro file
    db = sqlite3.connect(f'{Path(path).absolute().as_uri()}?mode=ro', uri=True, timeout=0.02, isolation_level=None)
    db.execute('PRAGMA query_only = 1')
    return db


def read(path, moved={}):
    # `moved`: codice di un agente → conversazione dove si è trasferito, dalle impostazioni
    db = connect(path)
    try:
        started = time.perf_counter()
        db.set_progress_handler(lambda: time.perf_counter() - started > LIMIT, 500)

        def rows(name, *args):
            if time.perf_counter() - started > LIMIT:
                raise sqlite3.OperationalError('interrupted')
            cursor = db.execute(QUERIES[name], args)
            names = [c[0] for c in cursor.description]
            return [dict(zip(names, r)) for r in cursor.fetchall()]

        def first(name, *args):
            return next(iter(rows(name, *args)), None)

        def kept(key, seconds, make):
            until, value = memory.get(key, (0, None))
            if time.monotonic() > until:
                value = make()
                # scadenze sparpagliate: non si rilegge tutto nello stesso giro
                memory[key] = (time.monotonic() + seconds + len(memory) % 7, value)
            return value

        def whole(i, t, live):
            authored = first('authored', i)
            return {
                'agent': first('agents', i) if t['relation'] == 'subagent' else None,
                'live': live,
                'run': first('run', i),
                'item': (first('doing', i) if live else None) or first('item', i),
                'asks': first('asks', i),
                'waits': [] if live else optional('waits', i),
                'authored': authored,
                'answered': first('answered', authored['run']) if authored and authored['run'] else None,
                'messages': rows('messages', i, stamp(300)),
                'due': rows('due', i) if live else [],
            }

        def optional(name, *args):
            try:
                return rows(name, *args)
            except sqlite3.OperationalError as e:
                # una versione di T3 che non ha queste tabelle, o le ha diverse: il palazzo funziona lo stesso
                if 'no such' in str(e):
                    return []
                raise

        roots, closed = rows('open'), kept('closed', SLOW, lambda: first('closed')['n'])
        threads = {t['id']: t for t in roots}
        tops = {t['root'] or t['id'] for t in roots}
        kids = {t['id']: t for t in rows('kids', stamp(600))}

        def travels(t):
            # si è trasferito lui o chi l'ha chiamato: serve anche se la conversazione di prima è chiusa
            seen = set()
            while t and t['id'] not in seen:
                if t['id'] in moved:
                    return True
                seen.add(t['id'])
                t = kids.get(t['parent'])
            return False

        for t in kids.values():
            if t['root'] in tops or travels(t):
                threads.setdefault(t['id'], t)
        forks = [t for t in roots if t['relation'] == 'fork' and t['parent']]
        # si risale fino in cima: la radice scritta nel registro è quella della prima conversazione, anche per gli agenti di un fork
        places, above = {}, [*moved, *moved.values(), *(t['parent'] for t in forks)]
        while above and len(places) < 200:
            i = above.pop()
            if i not in places:
                p = places[i] = kept(('place', i), SLOW, lambda: first('place', i))
                above += [x for x in (p['parent'], p['root']) if x] if p else []
        for t in forks:
            t['merges'] = kept(('merges', t['id']), QUIET, lambda: optional('merges', t['id'], t['parent']))
        for t in threads.values():
            i = t['id']
            live, busy = first('live', i), memory.get(('busy', i))
            memory[('busy', i)] = bool(live)
            if live or busy:
                memory.pop(('thread', i), None)
            t.update(kept(('thread', i), QUIET, lambda: whole(i, t, live)))
            # solo a turno vivo: quando finisce, il browser non lo sta usando più nessuno
            key, browser = ('browser', i), None
            if live:
                was = memory.get(key)
                after = was['after'] if was and was['run'] == live['id'] else -1
                memory[key], browser = browse(was, optional('calls', i, after)[::-1], live['id'], time.time())
            else:
                memory.pop(key, None)
            t['browser'] = browser
            slow = kept(
                ('slow', i),
                SLOW,
                lambda: {
                    'pulls': rows('pulls', i),
                    'pullCount': first('count', i)['n'] or 0,
                    'effort': (first('effort', i) or {}).get('value'),
                },
            )
            t.update(slow)
        for key in [k for k in memory if isinstance(k, tuple) and k[1] not in threads and k[1] not in places]:
            del memory[key]
        projects = {
            p['id']: {'title': p['title'], 'created': p['created']} for p in kept('projects', SLOW, lambda: rows('projects'))
        }
        # solo dei progetti che hanno una conversazione aperta; senza quella colonna non si sa e basta
        used = {t['project'] for t in threads.values()}
        folders = {p['id']: p['folder'] for p in kept('folders', SLOW, lambda: optional('folders')) if p['id'] in used}
        return {
            'threads': list(threads.values()),
            'closed': closed,
            'places': places,
            'tasks': kept('tasks', QUIET, lambda: optional('tasks')),
            'projects': projects,
            'folders': folders,
            'ms': round((time.perf_counter() - started) * 1000, 1),
        }
    finally:
        db.close()


def agents(path):
    # gli agenti delle conversazioni aperte, coi loro codici per intero: servono per scriverli nelle impostazioni
    db = connect(path)
    try:
        return db.execute(f"""SELECT thread_id, title FROM {P}threads WHERE deleted_at IS NULL AND archived_at IS NULL
            AND {field('lineage.relationshipToParent')} = 'subagent' AND {field('lineage.rootThreadId')} IN (
              SELECT coalesce({field('lineage.rootThreadId')}, thread_id) FROM {P}threads
              WHERE {MAIN} AND {field('settledOverride')} IS NOT 'settled')
            ORDER BY updated_at DESC LIMIT 60""").fetchall()
    finally:
        db.close()


def explain(path):
    db = connect(path)
    try:
        return {name: [r[3] for r in db.execute('EXPLAIN QUERY PLAN ' + q, ['x'] * q.count('?'))] for name, q in QUERIES.items()}
    finally:
        db.close()


if __name__ == '__main__':
    sys.stdin.reconfigure(encoding='utf-8')
    sys.stdout.reconfigure(encoding='utf-8')
    path = sys.argv[1]
    if '--explain' in sys.argv:
        print(json.dumps(explain(path), indent=1))
        sys.exit()
    if '--agents' in sys.argv:
        for code, title in agents(path):
            print(f'{title}\n  {code}')
        sys.exit()
    for line in sys.stdin:
        try:
            wrong = check(path)
            out = {'error': wrong} if wrong else read(path, json.loads(line) if line.strip() else {})
        except sqlite3.OperationalError as e:
            # occupato o troppo lento: si salta il giro; uno schema diverso invece va detto
            out = {'error': 'format' if 'no such' in str(e) else 'busy'}
        except sqlite3.Error:
            out = {'error': 'format'}
        print(json.dumps(out, ensure_ascii=False), flush=True)
