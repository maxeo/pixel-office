# Da dove arrivano i dati

*[English](data.md)*

`collector.mjs` raccoglie tutto con un ciclo solo e `serve.mjs` lo dà alla pagina in `/state.json`. Le pagine aperte leggono l'ultimo dato: non fanno partire niente. Il server ascolta solo su `127.0.0.1`, accetta solo letture e risponde solo se nell'indirizzo c'è `127.0.0.1` o `localhost`: così un sito aperto nel browser non può leggere i dati.

| Che cosa | Da dove | Ogni quanto | Solo se c'è |
|---|---|---|---|
| Piani, agenti, messaggi, automazioni | registro di T3 Code | 2 secondi | `registry` |
| Residuo degli abbonamenti | file dei consumi di T3 Code | 30 secondi | `limits` |
| Processore e memoria di questo PC | contatori di Windows | 5 secondi | sempre |
| Build e coda di questo PC | processi di Windows e cartella `builds` | 10 e 5 secondi | `builds` |
| Emulatori e prove | processi di Windows, cartella `builds` e server adb già acceso | 10 e 5 secondi | `builds` |
| Build, emulatori e carico degli altri computer | ssh, una connessione per giro | 15 secondi | `builds` e `computers` |
| PR | GitHub CLI | 60 secondi | `repository` |
| Ultime modifiche nelle cartelle | git, senza lucchetti | 45 secondi | `projectGit` |
| Push verso GitHub | registri che git tiene sul disco, senza rete | 3 secondi | un progetto git |
| Scheda video di questo PC | `nvidia-smi` | 15 secondi | scheda NVIDIA |

## Che cosa non viene mai letto o mostrato

Dal registro di T3 Code e dai file dei consumi non si leggono mai:

- **il testo dei messaggi**, dei comandi, dei file, delle domande e delle risposte: dei messaggi si sa solo chi, a chi e quando;
- **il compito scritto in un'automazione**, le sue chiavi, i filtri e l'ultimo errore;
- **i dati di accesso degli abbonamenti**: stanno nello stesso file dei consumi, ma si tengono solo nome, colore e consumi e il resto si scarta subito.

Si mostrano invece i titoli delle conversazioni, i nomi dei progetti, il fornitore e il modello.

**Il grado del modello.** Le tacche sulla targhetta non vengono da T3 Code: la pagina legge solo il codice del modello (`modelSelection.model`), come prima, e cerca il grado nella tabella di `office/grades.mjs`. Il codice non esce da questo PC. Che cosa vogliono dire i gradi, e quali sono una stima: [simboli.md](simboli.md#il-grado-del-modello).

**I consumi.** T3 Code riscrive i suoi file quando vuole: la pagina legge anche l'ora dell'ultimo controllo (`checkedAt`) e quella dell'azzeramento (`resetsAt`). Dopo 30 minuti il dato è vecchio: si mostra spento, con la sua età. Se nel frattempo il periodo si è azzerato, il numero non vale più e non si mostra.

**I processi.** Solo con `builds`, la pagina chiede l’elenco dei processi con le loro righe di comando: quelli di Git Bash e di Windows su questo PC (da un PowerShell tenuto aperto), quelli di Windows sugli altri computer, dentro la stessa connessione ssh. È l’unico modo per sapere che cosa gira. Su questo PC l’elenco di Windows comprende anche le shell e `ssh`, che dicono quale cartella di lavoro sta usando quale emulatore o quale cartella di build. Le righe non si conservano e non arrivano in pagina. Di una build restano solo i compiti di Gradle riconosciuti (`assembleDebug`, `lint`…) e quanti filtri `--tests` ci sono. I valori delle opzioni, che possono essere password, non arrivano né in pagina né su disco. Un caso resta scoperto: un valore con spazi passato senza virgolette, in cui una parola ha proprio la forma di un compito, viene preso per un compito: quella parola si vede nella pagina e può restare anche su disco, in `.data/history.json`.

## Il registro di T3 Code

Lo legge `registry.py`, un processo a parte che lo apre in sola lettura, chiede poche righe e lo richiude. Regole da non cambiare:

- mai scrivere, copiare o bloccare il database;
- solo le colonne e i campi scritti uno per uno nelle richieste, mai `SELECT *`;
- delle conversazioni chiuse si guardano solo i codici, che stanno in un indice: il resto si legge solo per quelle che servono;
- solo richieste che usano un indice (`python registry.py PERCORSO --explain` lo fa vedere); fanno eccezione le tabelle piccole e il conto delle conversazioni chiuse, ogni 30 secondi;
- dopo 45 millesimi di secondo la lettura si ferma da sola e si salta il giro.

Il registro lavora in modalità WAL: chi legge non ferma chi scrive. Accanto al database ci sono due file di servizio, `-wal` e `-shm`. SQLite usa il secondo per segnare chi sta leggendo, e se mancano può crearli anche in sola lettura: il contenuto del database non cambia. Se il registro non è in WAL, la pagina non lo legge e lo dice.

**Chi aspetta.** Un agente può chiudere il turno e aspettare lo stesso. Il registro lo dice in due posti, e la pagina segue la regola di T3 Code:

- *un compito dato a un altro agente*: la riga dell'agente chiamato (`subagents`) è ancora aperta. Si leggono stato e inizio (`started_at`), per dire da quanto;
- *un lavoro in background*: è nell'elenco `pendingBackgroundTasks` di `provider_threads`, e T3 lo aspetta. Si leggono il genere (`kind`), se è atteso (`awaited`) e il codice della voce (`itemId`), che serve solo a trovarne l'inizio (`startedAt`). Il comando e la sua descrizione stanno nello stesso elenco, ma non escono dalla richiesta.

L'attesa finisce quando T3 toglie il lavoro dall'elenco o chiude il compito; al riavvio svuota l'elenco da solo. Se la sessione dell'agente (`status` di `provider_sessions`) è chiusa, l'elenco non conta. Un comando lasciato acceso che nessuno aspetta, come un server di prova, non è un'attesa.

**Chi si trasferisce.** Il registro non dice mai che un agente è passato a un'altra conversazione: un messaggio arrivato da lì non basta, e la pagina non indovina. Lo dice solo la voce `moved` di `settings.json`. Non si legge nessun campo nuovo: di ogni codice scritto lì si chiedono titolo, tipo di legame e conversazione di origine, per sapere se esiste e da dove arriva. Lo stato e le attese restano quelli di T3 Code.

**Il browser interno.** Quando un agente usa il browser di T3 Code, nella sua stanza scende un telo. Il registro non dice se una scheda è aperta: dice solo quali strumenti si chiamano e quando. Quindi la pagina scrive «lo sta usando» e da quanto non lo tocca, mai «è aperto».

- *Che cosa si legge*: delle ultime 40 righe di `turn_items`, e solo per chi ha un turno in corso, il turno (`run_id`), il genere, lo stato e l'ora; degli strumenti anche nome (`toolName`) e inizio (`startedAt`). Mai che cosa gli è stato chiesto o ha risposto: niente indirizzo, titolo, foto o contenuto. Al giro dopo si leggono solo le righe nuove.
- *Che cosa lo accende*: gli strumenti il cui nome finisce con `preview_open`, `_navigate`, `_act`, `_evaluate`, `_wait_for`, `_snapshot`, `_resize`, `_dialog`, `_recording_start`, `_recording_stop` o `_set_appearance`, qualunque cosa ci sia davanti. Guardare soltanto (`preview_status`, `preview_list`) non conta, e nemmeno una chiamata andata male. `html_preview` e il Chrome vero non sono il browser interno.
- *Quando si spegne*: con la chiusura (`preview_close`), alla fine del turno, o **60 secondi** dopo l'ultima chiamata. Fra due chiamate passano quasi sempre meno di 20 secondi: con un minuto il telo non va su e giù se in mezzo l'agente legge o scrive codice, e non resta giù a lungo per niente.

Se chi lo usa ha cominciato prima delle righe lette, la scheda dice «da più di». Gli aiutanti interni di un fornitore, che non hanno turni loro, non si vedono al browser.

**Piani nati da altri.** Un fork di T3 Code è una conversazione con `relationshipToParent` uguale a `fork`. Si leggono:

- *da dove è nato*: `parentThreadId`, la conversazione d'origine; se è chiusa se ne chiedono titolo e legame, per scriverne il nome. Si risale fino alla prima (`rootThreadId`), che dà il colore ai piani della famiglia. Gli agenti di un fork nel registro hanno la radice della prima conversazione: la pagina li mette dove sta chi li ha chiamati;
- *se è una chat laterale* (`sideChat`): nel registro è un fork, ma T3 Code non la mostra fra le conversazioni, e nemmeno la pagina;
- *se si è riunito*: le righe `merge_back` di `context_transfers`, solo fra un fork e la conversazione da cui è nato. Di ognuna escono codice, stato (`status`) e ora dell'ultimo cambio (`updated_at`). Una riunione chiesta è *in attesa*; T3 Code la dice *consegnata* (`consumed`) quando l'origine comincia un turno nuovo. Quelle con un errore si saltano: si guarda solo se l'errore c'è, mai che cosa dice.

T3 Code non dice se un fork va avanti per conto suo: la pagina non lo dice nemmeno lei. Una riunione non chiude il fork: il suo piano resta finché la conversazione è aperta. Se la tabella delle riunioni manca o è diversa, tutto il resto funziona. Ogni fork aperto costa una richiesta con indice ogni 8 secondi.

Un messaggio conta come scritto dalla persona solo se il registro lo dice. Notifiche, automazioni e messaggi fra agenti no.

**Quando un piano si riaccende.** Il registro non lo dice. Il server confronta una lettura con quella dopo: se per almeno un minuto nessuno aveva da fare e poi qualcuno comincia, tiene l'ora (`woke`), solo in memoria. Serve a far vedere l'entrata di chi guida il piano anche a chi lo apre entro 90 secondi. Se il server è appena partito, o fra le due letture è passato più di un quarto di minuto, non lo sa, e l'entrata non c'è.

## I push verso GitHub

A ogni push riuscito git scrive una riga in `logs/refs/remotes/REMOTO/RAMO`, nella cartella git del progetto: è lì che la pagina lo vede, senza rete, senza lanciare git e senza leggere comandi.

- *Che cosa si tiene*: solo l'ora delle righe che finiscono con `update by push`. Le stesse righe contengono anche nome ed email di chi ha scritto e i codici dei commit: si leggono, perché stanno nello stesso file, ma si scartano subito e non arrivano in pagina, su disco o nei messaggi del server. Non esce nemmeno il nome del ramo. I fetch (`fetch`) non contano.
- *Quali remoti*: solo quelli con l'indirizzo su `github.com`, letto da `config`. L'indirizzo può contenere una chiave: si guarda soltanto se è di GitHub.
- *Quali file*: solo i registri toccati negli ultimi dieci minuti; gli altri non si aprono.
- *Quale progetto*: lo dicono la cartella del progetto (`workspace_root` di `projection_projects`) e le cartelle di lavoro delle conversazioni aperte (`worktreePath`); una copia rimanda alla cartella git comune (`commondir`). Se il progetto è una sottocartella del repository si sale fino a trovarlo, senza arrivare alla cartella personale. Per il progetto del piano principale vale anche `projectGit`. Restano fuori le conversazioni senza progetto che non hanno una copia, i progetti senza git e quelli in una cartella di rete.
- *Dove va il percorso*: da nessuna parte. Serve al server per trovare la cartella git, e si legge solo per i progetti con una conversazione aperta: non arriva in pagina, su disco o nei messaggi del server. Se la versione di T3 Code non ha quel campo, valgono solo le copie.
- *Di chi è*: git non lo dice, e la pagina non indovina. Il push è del progetto: il pacco parte su ognuno dei suoi piani, senza il nome di nessuno.

Si vedono i push fatti da questo PC, con qualunque programma usi git. Non quelli fatti da un altro computer o dal sito, e nemmeno le PR unite lì. La pagina racconta solo quelli partiti mentre è aperta.

## Build

### Che cosa gira

- **Build**: è vivo il programma che la chiede a Gradle (`gradlew`). Il demone di Gradle, che dopo resta acceso ad aspettare, non è una build.
- **Emulatore**: gira la sua macchina virtuale o il suo lanciatore; la porta è quella di `-port` o quella su cui ascolta.
- **Di chi è**: la cartella di una build su un altro computer si abbina a una cartella di lavoro di questo PC quando ha lo stesso nome o quello del suo ramo (anche accorciato, se va bene a una sola), o quando un comando partito da quella cartella di lavoro ci entra o lancia uno script lì dentro. Un emulatore è di chi lo sta comandando o l’ha fatto per ultimo; se no di chi l’ha acceso dalla propria cartella. Se non si capisce, il lavoro si mostra senza nome.
- **Irraggiungibile**: dopo due letture di fila senza risposta il computer è dato come non raggiungibile e non si conta.

### Lo script facoltativo

La cartella `builds` la scrive lo script che lancia Gradle; la pagina la legge soltanto. Aggiunge avanzamento, esito e coda, e lo stesso lavoro non si conta due volte. Un esempio completo è [examples/build.sh](../examples/build.sh).

| Percorso | Contenuto |
|---|---|
| `locks/POSTO/pid` | il processo che occupa un posto (i nomi sono gli `slots`) |
| `locks/copy-CARTELLA/pid` | il processo che usa una cartella di lavoro |
| `locks/.HOST-off` | un computer trovato spento negli ultimi dieci minuti |
| `queue/ISTANTE-PROCESSO` | chi aspetta un posto; l'istante è in miliardesimi di secondo |
| `status/CARTELLA` | avanzamento di una build su questo PC, in JSON |
| `emulators/PORTA/pid`, `host` | un emulatore acceso e su quale computer |

I processi sono quelli di Git Bash (`$$`) e devono chiamarsi `bash …/build.sh`, o il nome scelto in `buildScript`.

| Campo dello stato | Contenuto |
|---|---|
| `started`, `updated` | istanti, in millesimi di secondo |
| `tasksDone`, `tasksTotal`, `task` | passi fatti, passi in tutto, passo di adesso |
| `testing`, `testsDone`, `testsFailed`, `failed` | se sta provando, quante prove, quante cadute, i loro nomi |
| `result` | `null` finché è in corso, poi `"ok"`, `"failed"` o `"aborted"` |

Sugli altri computer lo stato sta in `CARTELLA/.lab/status`, dentro la `folder` di quel computer, con il nome tagliato a undici lettere; `CARTELLA/.lab/pid` è il processo che lo scrive. Lì gli istanti si contano con l'orologio di quel computer.

## La storia

`.data/history.json` tiene le ultime 60 cose finite, le durate e quante prove c'erano l'ultima volta. Serve a stimare le percentuali. Le durate stanno sotto i nomi dei compiti, mai sotto la riga di comando.
