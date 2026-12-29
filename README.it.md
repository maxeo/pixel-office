# Pixel Office

*[Read it in English](README.md)*

Un ufficio in pixel art che fa vedere, dal vivo, che cosa stanno facendo gli agenti di T3 Code: chi lavora, chi ti aspetta, quanto resta degli abbonamenti. Ogni conversazione aperta è un piano del palazzo, ogni agente un omino. Una conversazione nata da un'altra (un fork) è un piano legato al suo da [una scaletta](docs/simboli.md).

![L'ufficio, con i dati finti della Dimostrazione](docs/images/ufficio.png)

È una pagina locale di sola lettura: guarda e basta, non comanda niente. Risponde solo a questo PC.

> **Indipendente e non ufficiale.** Pixel Office non è fatto né approvato da chi sviluppa T3 Code. Legge, senza mai scrivere, un registro interno di T3 Code che può cambiare a ogni aggiornamento. Provato con T3 Code (Beta) 0.1.18, su Windows.

## Che cosa serve

- Windows e [Node.js](https://nodejs.org) 22 o più recente.
- [Python](https://www.python.org) 3, per leggere il registro di T3 Code. Senza, la pagina si apre e dice che cosa manca.
- Facoltativi: Git per Windows (build, cartelle di lavoro, altri computer), GitHub CLI già collegata (PR).

Con npm non c'è niente da installare.

## Avvio

```powershell
git clone https://github.com/maxeo/pixel-office
cd pixel-office
node server.mjs
```

Poi si apre <http://localhost:8790>. Se T3 Code è al suo solito posto, le conversazioni ci sono già: non serve nessuna impostazione.

Per tenerla accesa senza finestra, o per riavviarla (se `node server.mjs` è ancora aperto, prima si chiude con Ctrl+C):

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Dice «Avviata» solo quando la pagina risponde davvero; altrimenti mostra le ultime righe di `.data/server.log`. Non parte da sola con Windows.

Per farsi un'idea con dati finti c'è <http://localhost:8790/office?demo>: tutte le scene in poco più di tre minuti.

Su uno schermo stretto la pagina cambia forma: [come si usa](docs/simboli.md#sul-telefono). Il server risponde solo a questo PC: la pagina non si apre da un altro apparecchio.

## Impostazioni

Tutte facoltative. Si copia `settings.example.json` in `settings.json` e si tiene solo quello che serve: il resto non compare. Nei percorsi si usa `/`, e `~/` per la propria cartella. `settings.json`, `workers.json` e `.data/` restano su questo PC: git li ignora.

| Voce | A che cosa serve |
|---|---|
| `language` | `it` o `en`. Senza, la lingua del browser. |
| `person` | Il nome di chi scrive agli agenti: «aspetta Sam» invece di «aspetta una risposta». È anche il nome di chi porta la corona; senza, è il «CEO». |
| `registry` | Il registro di T3 Code. Di solito `~/.t3/userdata/statev2.sqlite`; vuoto per spegnerlo. |
| `limits` | `folder`: i file di T3 Code con i consumi; `accounts`: quali mostrare, in ordine. Sul tabellone ce ne stanno sei. |
| `floors` | Nomi più belli per i piani: codice della conversazione → nome. |
| `main` | Il codice della conversazione principale: il piano con le build, gli emulatori e gli altri computer. |
| `threads` | Solo se un agente non viene riconosciuto: pezzo del codice della conversazione → sua cartella o suo nome. |
| `moved` | Chi si è trasferito: codice dell'agente → codice della conversazione dove lavora adesso. |
| `python` | Il programma Python, se non è `python`. |
| `port` | La porta della pagina. Di solito 8790. |

`language`, `port` e le voci qui sotto si leggono all'avvio; le altre subito. Una voce del tipo sbagliato non si usa, e la pagina dice quale.

Il codice di una conversazione, per `floors` e `main`, sta nell'indirizzo della pagina: si fa clic sul suo piano e si copia quello che viene dopo `floor=`. Se c'è `%3A`, al suo posto si scrive `:`.

**Trasferire un agente.** In T3 Code un agente resta per sempre della conversazione che l'ha chiamato. Se ormai lavora per un'altra, lo si scrive in `moved` e la pagina gli fa cambiare piano, con gli agenti che ha chiamato lui:

```json
{
  "moved": {
    "thread:delegated-task:command%3Aesempio%3Adelegate-task%3Agrafica-1": "thread-del-sito-nuovo"
  }
}
```

I codici degli agenti, per intero, li elenca `python registry.py "$HOME/.t3/userdata/statev2.sqlite" --agents`: si copiano così come sono, coi loro `%3A`. Se l'agente o la conversazione non ci sono, la voce non si usa e la pagina lo dice. In T3 Code non cambia niente: chi gli ha dato il compito continua ad aspettarlo.

### Build, cartelle e PR

La pagina può seguire anche le build Android con Gradle e gli emulatori Android, su questo PC e su altri due. Li riconosce da quello che gira davvero: nessuno deve fare o scrivere niente. Si accende con `builds`. Uno script che scriva come va ogni build è facoltativo e aggiunge l’avanzamento: ce n’è uno piccolo già pronto in [examples/build.sh](examples/build.sh), e [examples/settings-builds.json](examples/settings-builds.json) fa vedere le impostazioni.

| Voce | A che cosa serve |
|---|---|
| `builds` | La cartella dove scrive lo script ([che cosa contiene](docs/dati.md#build)). Senza lo script può restare vuota. |
| `buildScript` | Il nome dello script. Di solito `build.sh`. |
| `computers` | Al massimo tre: `first` e `second` (via ssh) e `here` (questo, che si vede sempre e su ogni piano: qui gli si dà un nome). Ognuno ha `id`, `name`, `slots` (i nomi dei posti per le build) e `usual` (quante build insieme sono normali); gli altri due anche `host` (il nome per ssh) e `folder` (scritta così: `/c/builds`). |
| `projectGit` | La cartella `.git` del progetto, per trovare le cartelle di lavoro e vedere i push. |
| `repository` | Il progetto su GitHub, `nome/progetto`, per le PR. |
| `programs` | Percorsi diversi dai soliti per `bash`, `ssh`, `git`, `gh`, `nvidia`, `powershell`. |

`workers.json` dice di chi è ogni cartella di lavoro; si parte da [examples/workers.json](examples/workers.json). `lead` è chi coordina, e il suo nome prende il posto del titolo sul piano principale; `helper` dà alla cartella un omino suo, aiutante di `who`; `folders` elenca altri nomi della stessa cartella.

## Limiti noti

- Solo Windows, e solo le conversazioni di questo PC.
- Build ed emulatori: senza lo script non ci sono avanzamento, esito né coda. Le prove si leggono solo sugli emulatori di questo PC. Una build lanciata da Android Studio non passa da `gradlew` e non si vede. Di chi è non sempre si capisce: allora il lavoro si mostra senza nome.
- Se un aggiornamento di T3 Code cambia il registro, la pagina lo dice e non mostra agenti finché non viene adattata.

## Il resto

- [Da dove arrivano i dati, e che cosa non si legge mai](docs/dati.md)
- [Che cosa vuol dire ogni simbolo](docs/simboli.md)
- [Com'è fatto il codice](docs/codice.md)
- [Contribuire](CONTRIBUTING.md) · [Segnalare un problema di sicurezza](SECURITY.md) (in inglese)

Distribuito con [licenza MIT](LICENSE).
