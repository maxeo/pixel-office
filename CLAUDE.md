# Pixel Office: regole per gli agenti

Che cos'è e come si avvia: [README.md](README.md). Struttura, testi, oggetti e scene nuove: [docs/codice.md](docs/codice.md).

## Riservatezza
- Del registro di T3 Code solo sola lettura e solo i campi già elencati in `registry.py`. **Mai** testi di messaggi, comandi, file, domande o compiti, nemmeno mentre si esplora. Regole complete: [docs/dati.md](docs/dati.md).
- Dai file dei consumi mai la parte `auth`.
- Percorsi, nomi di macchine, email, codici di conversazione e nomi di abbonamenti stanno solo in `settings.json` e `workers.json`, ignorati da git. Voce nuova: aggiornare i due README e, se riguarda le build, `examples/settings-builds.json`.
- Nella documentazione solo immagini della Dimostrazione.

## Codice
- Nomi in inglese; commenti e commit in italiano semplice. Negli esempi (`examples/`) commenti in inglese.
- Testi a schermo e documentazione in italiano **e** in inglese, sempre insieme: `lang/it.mjs` e `lang/en.mjs`, `docs/dati.md` e `docs/data.md`, e così via. Il nome del progetto sta in `lang/index.mjs`.
- I valori delle opzioni delle build non si conservano mai, in nessuna forma: passa tutto da `readBuild`.
- Niente librerie, font o file scaricati. Il server resta su `127.0.0.1` e di sola lettura.
- Mouse sopra: si illumina e basta. Clic: scheda. Niente lampeggi, sovrapposizioni o scritte che cambiano in fretta.
- Non inventare dati: se non si sa, si dice.
- Una cosa nuova si vede anche nella Dimostrazione e in [docs/simboli.md](docs/simboli.md).

## Prima di consegnare
- `node --test`, poi uno sguardo alla pagina vera e alla Dimostrazione con `tools/screenshot.mjs`, console pulita.
- Consumo della pagina: intorno al 5–7% di un core.
- `start.ps1` ferma solo questo server: non fermare altri processi node.
