# Com'è fatto il codice

*[English](code.md)*

JavaScript senza librerie e senza compilazione, più un lettore in Python. I disegni sono rettangoli di pixel scritti nel codice: nessuna immagine da caricare.

## I file

| File | Compito |
|---|---|
| `server.mjs` | l'avvio |
| `collector.mjs` | raccoglie i dati e prepara lo stato |
| `check.mjs` | controlla i tipi in `settings.json` e `workers.json` |
| `history.mjs` | le cose finite e le durate, su disco |
| `serve.mjs` | serve la pagina e controlla da dove arriva una richiesta |
| `parsers.mjs`, `team.mjs` | trasformano i testi letti in dati; funzioni pure |
| `running.mjs` | gli elenchi dei processi di Windows: quali build ed emulatori girano e di chi sono |
| `registry.py` | legge il registro di T3 Code |
| `registry.mjs` | dalle righe del registro ai piani, alle persone e agli eventi |
| `lang/` | tutti i testi, in italiano e inglese, e il nome del progetto |
| `pushes.mjs` | quando è partito un push verso GitHub, dai registri di git |
| `cards.mjs` | i pezzi scritti delle schede |
| `office.html` | struttura e stile della pagina |

Nella cartella `office/`:

| File | Compito |
|---|---|
| `office.mjs` | il centro: prende lo stato, muove gli omini, risponde a mouse e tastiera |
| `scene.mjs` | dallo stato a chi sta dove e che cosa fa |
| `feed.mjs` | il giro dei dati, che riparte anche dopo un errore |
| `events.mjs` | che cosa è cambiato fra due stati |
| `boss.mjs` | le scene fra il capo, gli agenti, il fattorino e chi guida un piano nato da un altro |
| `entrance.mjs` | la stanza vuota: chi se ne va, quando, e le entrate di corsa di chi guida il piano |
| `switches.mjs` | la scena di chi cambia fornitore o abbonamento: chi aspetta il suo turno e che cartellino si vede intanto |
| `parcel.mjs` | il pacco che parte quando un progetto pubblica su GitHub |
| `grades.mjs` | la tabella dei gradi dei modelli: si aggiorna solo lì |
| `actors.mjs`, `path.mjs` | camminate, pose e percorsi |
| `plan.mjs` | la pianta: misure, mobili, posti, passaggi |
| `view.mjs` | un fotogramma: che cosa va davanti e che cosa dietro |
| `furniture.mjs`, `sprites.mjs`, `font.mjs` | i disegni |
| `blocks.mjs` | come la stanza sta nella pagina: intera, o in due metà su uno schermo stretto; che pagina ci vuole |
| `canvas.mjs` | i disegni tenuti da parte: dove stanno e quando si rifanno |
| `overlay.mjs`, `bubbles.mjs`, `phrases.mjs` | schede, fumetti ed elenco; le parole |
| `schedule.mjs` | le automazioni a parole |
| `tower.mjs` | il palazzo: righe, scalette, corse in ascensore |
| `works.mjs` | i lavori al palazzo: piani che si aprono e si chiudono, scalette che si costruiscono e si ritirano, finestre che si accendono |
| `wreck.mjs`, `crane.mjs` | lo smantellamento di un piano: che cosa succede a ogni istante, e i disegni |
| `order.mjs` | l'ordine dei piani: da zero aprendo la pagina, poi sale solo chi viene chiamato |
| `hoist.mjs` | la salita di un piano con l'argano: tempi e disegni |
| `resting.mjs`, `parcels.mjs` | i piani fermi: quali sono, da quando (`REST_HOURS`), e la scenetta del portinaio, avanti e all'indietro |
| `demo.mjs` | i dati finti della Dimostrazione |

La strada di un dato: `collector.mjs` → `/state.json` → `translate` (dai codici alle parole) → `floorView` (un piano) → `placeBodies` (un posto a ognuno) → `drawScene`.

La tela è di 640×296 pixel, su una griglia da 8. Le piante sono due, scelte da `usePlan`: col piano delle build e senza; questo PC c'è in tutte e due. I file della pagina si rileggono a ogni richiesta: basta ricaricare. Dopo una modifica ai file del server serve `start.ps1`.

**Schermo stretto.** Fino a 700 pixel di larghezza, o col telefono girato (`viewOf` in `blocks.mjs`), `office.mjs` mette la classe `phone` alla pagina: lo stile sta tutto lì sotto in `office.html`. `inside` dice se si vede la stanza o il palazzo, e lo decide l'indirizzo (`floor=`). La stanza si disegna a parte e si copia in due tele, tagliata a `CUT`: un mobile nuovo non deve stare a cavallo di quella riga. Quando la stanza non è sullo schermo non si disegna niente.

**Schermo piccolo.** Se la pagina è bassa e larga e il palazzo accanto alla stanza non ci sta, la classe è `compact`: la stanza è intera e niente scorre. Il palazzo si apre con `palazzo` nell'indirizzo. A una misura intera i pixel restano netti, anche togliendone fino a 10 ai lati: lì non si mettono scritte. Se no la stanza si disegna a parte e si porta alla misura dello schermo mescolando i pixel vicini (`mixPixels`).

## I testi

Stanno solo in `lang/it.mjs` e `lang/en.mjs`, con le stesse chiavi. Il server non manda frasi ma codici, per esempio `['steps', 3, 9]`, e li traduce la pagina: così due schede aperte possono avere lingue diverse. `T` cambia con la lingua, quindi si legge al momento dell'uso, mai in una costante a inizio file. `?lang=en` nell'indirizzo sceglie la lingua per quella scheda.

Chi scrive agli agenti può avere un nome (`person`) o no: ogni frase deve funzionare in tutti e due i casi, e senza dare per scontato il genere.

Le scritte sulla tela usano un carattere disegnato in `font.mjs`. Un segno nuovo va aggiunto lì; una prova controlla che ci siano tutti e che le targhe ci stiano.

## Aggiungere un oggetto

1. **Posto**: una costante in `plan.mjs`; se ingombra, anche in `obstacles`.
2. **Disegno**: una funzione in `furniture.mjs`, fatta di `box`, `frame` e `label`.
3. **In scena**: `add(riga di terra, [x, y, larghezza, altezza], disegno)` in `drawStill` (`view.mjs`), e `light(...)` per illuminarlo.
4. **Clic**: una voce in `targets()` (`office.mjs`) con lo stesso codice usato in `light`.
5. **Scheda ed elenco**: un caso in `cardOf` e una riga in `renderList` (`overlay.mjs`).
6. Un esempio in `demo.mjs` e una riga in [simboli.md](simboli.md).

## Aggiungere una scena

1. **Fatto**: un evento in `events.mjs` (dallo stato) o in `eventsOf` di `registry.mjs` (dai messaggi). Gli serve un codice stabile, così non si ripete.
2. **Recita**: per il capo e il fattorino, un metodo di `BossScenes` con lo stesso nome del tipo dell'evento; per gli altri, un caso in `direct` (`office.mjs`). Le mosse si danno con `actor.act([{ go }, { pose, ms, run }])`.
3. **Parole**: una battuta e il fatto in `lang/`, usati da `phrases.mjs`.
4. Un momento in `demo.mjs`, e una prova col palco finto di `office.test.mjs`.

Regole di stile: niente lampeggi, niente sovrapposizioni, niente scritte che cambiano in fretta. Una battuta non deve sembrare un dato; se una cosa non si sa, si scrive che non si sa.

## Le prove

```powershell
node --test
```

Durano una quindicina di secondi e non toccano dati veri: il registro è un piccolo database finto creato sul momento. Senza Python o senza Git per Windows le prove che ne hanno bisogno si saltano e dicono perché; su GitHub invece devono girare tutte.

Per guardare la pagina senza aprirla:

```powershell
node tools/screenshot.mjs "http://localhost:8790/office?demo&lang=it&from=12" 1920x1080 .data/prova.png 4000
```

`390x844@3` al posto della misura finge un telefono. `from` fa partire la Dimostrazione da quel secondo. L'ultimo argomento, facoltativo, è JavaScript da eseguire prima della foto. Le foto della documentazione si fanno **solo** dalla Dimostrazione.

Per provare una modifica accanto alla pagina vera si usano altre impostazioni e un'altra porta, da Git Bash: `SETTINGS=.data/prova.json PORT=8791 node server.mjs`.
