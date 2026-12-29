# Che cosa vuol dire ogni simbolo

*[English](symbols.md)*

A sinistra c'è il palazzo, con un piano per conversazione; a destra la stanza del piano scelto. Col mouse sopra, un oggetto si illumina. Con un clic si apre la sua scheda, che spiega tutto a parole. Il pulsante in alto «Chi lavora con chi» fa scendere lo schema degli agenti. Con Tab si apre un elenco delle stesse cose, per chi usa la tastiera.

## Sul telefono

![Il palazzo, una stanza e una scheda su uno schermo stretto](images/telefono.png)

Su uno schermo stretto, o in una finestra stretta, si vede una cosa per volta. Si parte dal palazzo: sotto ogni piano c'è scritto chi lavora, chi aspetta e chi vuole una risposta. Toccando un piano si entra nella stanza; si torna con la freccia in alto o col tasto indietro.

La stanza è divisa in due metà, una sotto l'altra, e più in basso c'è l'elenco a parole. Girando il telefono si vede intera. Un tocco apre la scheda; si chiude con la × o toccando fuori. I pulsanti gialli di chi aspetta una risposta restano sempre sullo schermo.

## Su uno schermo piccolo

![Tutta la stanza su uno schermo di 630×420](images/piccolo.png)

Su uno schermo basso e largo, come un piccolo display da tenere acceso accanto, si vede tutta la stanza in una volta e niente scorre. In alto c'è una riga sola, con chi aspetta una risposta su qualunque piano. Sotto, se avanza posto, ci sono i piani: con un clic si cambia stanza. La striscia a sinistra è gialla se lì si lavora. Il palazzetto in alto a sinistra apre il palazzo, le quattro squadrette in alto a destra mettono la pagina a schermo intero. Passando a uno schermo più grande la pagina torna quella di sempre, senza ricaricare.

## Le persone

| Segno | Significato |
|---|---|
| Omino coi capelli grigi nella stanza a destra | chi guida il piano. Il titolo (Direttore, Team leader, Coordinatore…) è fisso per ogni piano; un nome scritto in `workers.json` vince |
| Omino con la corona | sei tu, col nome scritto nelle impostazioni (`person`), o «CEO» se non c’è: arriva quando scrivi, va via dopo la risposta |
| Fattorino col berretto arancione | porta il compito di un'automazione; se l'agente è occupato, aspetta |
| Omino uguale ma più piccolo, col «+» | lo stesso agente con un secondo lavoro |
| Targhetta col bordo dorato | agente principale; senza bordo, un aiutante |
| Due lettere colorate sulla targhetta | l'abbonamento che sta usando, col colore scelto in T3 |
| Cartellino alzato sopra la testa, poi un altro sul petto | cambia fornitore o abbonamento: toglie quello vecchio dalla targhetta e ci mette quello nuovo; il fumetto dice da quale a quale, la scheda che cosa usava prima e da quanto ha cambiato. Con una build in corso cambia solo il cartellino, col fumetto |
| Tacche sulla targhetta | [il grado del modello](#il-grado-del-modello), da 1 a 4 |
| Mano alzata e campanella gialla | aspetta una tua risposta |
| «!» rosso | un errore ancora aperto |
| Telecomando in mano | sta usando il browser interno di T3 Code |
| Percentuale sopra la testa | avanzamento della build; «…» se non si sa |
| Foglietto che vola | un messaggio fra due agenti |
| Omino coi capelli grigi che esce dalla fotocopiatrice | dalla conversazione è nato un fork: il secondo direttore va ad aprire il piano nuovo, di cui porta il nome |
| Cartellina ambra in mano | un piano nato da un altro si riunisce: chi lo guida la porta giù, la consegna e torna su |
| Scatolone in mano | si trasferisce a un altro piano, con gli agenti che ha chiamato; la scheda dice da dove arriva |

L'icona accanto alla testa dice che cosa sta facendo:

| Icona | Significato |
|---|---|
| `>_` | esegue un comando |
| matita | scrive un file |
| libro aperto | legge |
| lente | cerca |
| finestra con le linguette | usa il browser interno |
| nuvoletta | ragiona |
| due omini | parla con un altro agente |
| ingranaggio | usa un altro strumento |
| clessidra | aspetta un risultato: un comando in background o un altro agente. La scheda dice quale e da quanto |
| X | si è fermato per un errore |

Le frasi in corsivo nei fumetti sono battute. Quelle in grassetto sono dati veri.

### Una stanza vuota

Se su un piano nessuno lavora, aspetta, chiede o è fermo per un errore, in stanza non c'è nessuno e la luce è bassa. La conversazione c'è ancora: chi guida il piano si trova in «Chi lavora con chi», e la sua scheda dice da quanto ha finito.

Quando arriva un messaggio chi guida il piano entra di corsa e riaccende la luce. A volte frena troppo tardi e supera la scrivania, a volte perde i fogli e li raccoglie, a volte gli scappa il caffè, a volte in ascensore era girato dall'altra parte. Se il messaggio è una telefonata, il telefono squilla finché non arriva. Se intanto guardavi un altro piano e apri questo entro un minuto e mezzo, l'entrata la vedi lo stesso, una volta sola; se ha già finito il turno, chiesto qualcosa o dato errore, è già al suo posto.

Finita la risposta restano tutti ancora un minuto, poi vanno all'ascensore; chi guida il piano esce per ultimo e spegne la luce. Se intanto arriva un messaggio torna indietro.

## Il grado del modello

Sulla targhetta ci sono da una a quattro **tacche**: quanto è capace il modello che l'agente usa. Quattro sono d'oro. Alla scrivania stanno sotto il nome, a destra del cartellino dell'abbonamento; di chi è in piedi stanno accanto al nome, e se non c'è posto si vede solo il nome. Il colore del cartellino dice l'abbonamento, le tacche il modello. Nome del modello e grado si leggono nella scheda, al clic.

| Tacche | Claude | OpenAI | Google (stima) | Altri (stima) |
|---|---|---|---|---|
| 4, d'oro | Fable | Astra | | |
| 3 | Opus | Sol | Gemini 4 Neon, Gemini 4 Carbon | |
| 2 | Sonnet | Terra | Gemini Helium, Gemini 4 Hydrogen, Gemini 4 Argon | Kimi K3.2 Flash, Kimi K3.1 Pro, MiniMax M4 |
| 1 | Haiku | Luna | | DeepSeek V4 Pro, MiniMax M3.1 Flash, MiniMax M3, MiMo V2.6 Pro, MiMo V2.6 Flash, Hy4.1 Flash, Nemotron 3.5 Super VL, Nemotron 3.5 Lightning |

**Non è una classifica ufficiale.** I gradi di Claude e OpenAI li ha scelti chi ha fatto la pagina, per famiglia, e valgono per ogni versione. Quelli di Google e degli altri sono una stima al 28/12/2026, basata su <https://artificialanalysis.ai/leaderboards/models>: valgono solo per la versione scritta qui, e la scheda aggiunge «stima». Per tutti gli altri modelli non c'è nessuna tacca e la scheda dice «grado non noto»: non vuol dire che valgono poco. Lo sforzo non conta.

## Questo PC

![Un piano senza build](images/piano.png)

Gli agenti lavorano su questo computer, quindi la sua zona c'è su ogni piano. L'armadio fa vedere il carico **di tutto il computer**, non solo di quel piano. Se in quel momento ci gira una build di un altro piano, la scheda lo dice, ma la build si vede solo sul suo.

Gli altri computer, le scrivanie delle build, la coda e gli emulatori stanno solo sul piano scelto con `main`. Sugli altri piani le scrivanie sono degli agenti: davanti i principali, dietro gli aiutanti, e chi non ci sta nelle file appena sotto.

## Il proiettore

![Il telo giù: due agenti usano il browser interno](images/proiettore.png)

Quando un agente del piano usa il browser interno di T3 Code, il telo scende e il proiettore si accende. Sulla targa c'è il suo nome; se sono in più di uno c'è quanti sono, e il clic li elenca. Ogni linguetta in alto sul telo è uno di loro, col colore della sua maglia. La pagina è finta e sempre uguale: quella vera non si legge.

Il telo risale quando il browser si chiude, quando finisce il turno, o un minuto dopo l'ultima volta. Telo su vuol dire che non lo sta usando nessuno, non che la scheda sia chiusa: questo non si sa. Il Chrome vero non conta.

## Le build

![La scheda delle fasi](images/fasi.png)

La striscia sopra la scrivania ha quattro icone: **preparazione** (ingranaggio), **codice** (parentesi), **pacchetto** (scatola), **prove** (spunta). Quella accesa è in corso. Le altre non vogliono dire «fatta» o «da fare»: non si sa.

- **Armadio di ogni computer**: tre colonne di spie, cioè processore, memoria e scheda video. Il fumo esce quando è al massimo.
- **Telefoni sul banco**: gli emulatori. Schermo chiaro se sta provando o se si sa chi lo usa, azzurro se è acceso e non si sa che qualcuno lo usi, nero se si sta accendendo. Chi ce l’ha ci sta accanto. Su un altro computer le prove non si leggono: la scheda dice solo che è acceso o in uso.
- **Computer che non risponde**: la sua zona è coperta e il cartello lo dice; la riga in alto lo nomina, e le sue build non si contano come zero.
- **Lavoro senza nome**: una build di cui non si sa di chi è non ha nessuno alla scrivania; è scritta nella scheda dell’armadio di quel computer.
- **Bacheca**: le ultime cose finite. Spunta: riuscita. X: fallita. Trattino: interrotta. «?»: esito non letto.
- **In coda**: chi aspetta un posto.

## Le PR

Foglio verde con la spunta: controlli passati. Giallo coi puntini: in corso. Rosso con la X: falliti. Grigio: nessun controllo, o stato non letto. Sulla lavagna ce ne stanno quattro; «+2» vuol dire altre due, e il clic sulla lavagna le elenca tutte.

Quando il progetto del piano pubblica qualcosa su GitHub (un push da questo PC), vicino all'ascensore si prepara un **pacco**, si gonfia un palloncino e il pacco se ne va dal soffitto. Il fumetto dice quale progetto. Non lo porta nessuno, perché git non dice chi è stato: se il progetto ha più piani, si vede su tutti. Più push in mezzo minuto fanno un pacco solo, e quelli partiti prima di aprire la pagina non si rivedono.

## Gli abbonamenti

![Il tabellone e la sua scheda](images/abbonamenti.png)

Per ognuno, la barra di sopra è il limite di 5 ore e quella di sotto la settimana. Il numero è quanto resta. Chi ha anche un limite mensile ha una striscia lilla attaccata sotto.

La **tacca bianca** è il tempo che manca all'azzeramento. Se la barra la supera va bene; il tratteggio è quello che manca per arrivarci.

| Segno | Significato |
|---|---|
| ▲ verde | in linea |
| ▬ giallo | poco sotto, entro 10 punti |
| ▼ rosso | fuori linea o finito |

Un dato che T3 Code non rilegge da più di mezz'ora resta sul tabellone, **più spento**: è l'ultimo valore noto, senza tacca e senza segno, perché quelli dipendono dall'ora di adesso. La scheda dice di quando è. Un **trattino** nella barra è un dato che non c'è mai stato, o che non vale più perché nel frattempo il periodo si è azzerato.

Il segno segue il periodo messo peggio. Barra gialla sotto il 25%, rossa sotto il 10%.

## Le automazioni

![Il fattorino aspetta che l'agente si liberi](images/automazioni.png)

L'agenda sulla parete elenca quelle della conversazione. Orologino verde: attiva, con l'ora in cui parte. Luna: in pausa. Bollo rosso: l'ultima volta è andata male. Quando una scatta, la campanella suona e la riga si illumina.

## Il palazzo

![Il palazzo](images/palazzo.png)

Un piano per ogni conversazione aperta, raccolti per progetto, i più recenti in alto. Il clic porta a quel piano. Di quelle chiuse c'è solo il numero, in basso. Quando una conversazione si apre, gli altri piani fanno spazio e il suo compare; quando si chiude arrivano gli operai a smontarlo.

| Segno | Significato |
|---|---|
| Finestre accese | qualcuno lavora; le sagome sono gli agenti. Si accendono e si spengono con calma, una dopo l'altra |
| Ponteggio | piano nato da meno di dieci minuti |
| Luna | conversazione rimandata |
| Orologino accanto al nome | ha automazioni accese; rosso se una è andata male |
| Omino con la corona | l'ultimo piano a cui hai scritto |
| Scaletta di legno | il piano in alto è nato da quello in basso (un fork di T3 Code) |
| Stesso colore, più chiaro | piani della stessa famiglia; più chiaro a ogni passo |
| Omino con lo scatolone nel vano dell'ascensore | un agente si sta trasferendo da un piano all'altro |
| Omino con un foglio o una cartellina nel vano | va ad aprire un piano nuovo; o si riunisce al piano d'origine |
| «?» giallo, «!» rosso | qualcuno ti aspetta; qualcuno è fermo per un errore |
| Operai col casco e gru | una conversazione si è appena chiusa: il suo piano se ne va |
| «Piani fermi» | piani dove da più di 3 ore non succede niente; un clic li riapre |
| Portinaio con lo scatolone | mette via un piano fermo, o lo riporta |
| Argano sul tetto | un piano sale in cima: si è riacceso, o gli hai appena scritto |
| Portineria | automazioni senza una conversazione aperta |

### L'ordine dei piani

Aprendo la pagina l'ordine si calcola da capo. In alto ci sono i piani dove c'è qualcuno che ha da fare, da quello a cui hai scritto per ultimo; sotto quelli fermi, dall'ultima attività. Un progetto sta dove sta il suo piano più in alto. Chi è nato da un altro piano gli resta subito sopra, anche se l'altro è più recente.

A pagina aperta i piani restano dove sono: il lavoro da solo non li sposta, e chi si ferma non scende. Sale in cima solo quello che si riaccende o a cui scrivi, e gli altri gli fanno posto. Per questo dopo un po' l'ordine può essere diverso da quello che si vede ricaricando.

![L'argano porta in cima un piano a cui si è appena scritto](images/salita.png)

L'argano sul tetto cala il gancio, tira su il piano e lo incastra al suo posto: dura meno di tre secondi. Se il progetto intero deve salire, sale tutto insieme. Se intanto un piano si chiude, uno dei due aspetta. Mentre il puntatore o la tastiera è sui piani non si sposta niente, finché non si esce o non passa mezzo minuto senza muoversi. Su uno schermo piccolo, o se il piano non si vede, i piani scorrono e basta.

### Un piano che se ne va

![Gli operai smontano un piano e la gru lo porta via con un colpo](images/smantellamento.png)

Le luci si spengono, gli operai portano via le finestre e buttano giù il muro, poi il capocantiere alza la paletta e la palla della gru fa volare via il piano. Quelli di sopra cadono al loro posto. Dura circa sette secondi. Se si chiudono più piani insieme la scena intera è una sola: agli altri pensa subito la gru. Se la conversazione riapre, gli operai rimettono tutto a posto.

Succede solo se la conversazione si chiude mentre si guarda. Su uno schermo piccolo, o se il piano non si vede per intero, si spengono le luci e gli altri tornano vicini; chi ha chiesto meno movimento non vede nessuna animazione.

### Piani fermi

Un piano dove non lavora, aspetta o chiede nessuno, e dove non c'è un errore, dopo 3 ore dall'ultima attività esce dal palazzo e finisce nella riga «Piani fermi», in basso. Aprendola si legge nome, progetto e da quanto è fermo; con un clic si va al piano. Se un progetto ha solo piani fermi sparisce anche il suo nome. Il piano che si guarda resta al suo posto finché non se ne sceglie un altro, e se sono fermi tutti resta anche il più recente.

Lo mette via il portinaio: tira giù la serranda, piega il piano in uno scatolone e ci scende sopra fino alla riga. Dura tre secondi e mezzo; se i piani sono di più la scena intera è una, gli altri vanno in fretta. Quando arriva un messaggio si vede il contrario: lo scatolone esce dalla riga, il piano si apre, si accendono le finestre e chi lo guida sale di corsa. Niente scena aprendo la pagina, su uno schermo piccolo, con meno movimento o se il piano non si vede per intero.

### Piani nati da altri

![Tre piani nati da un altro, con le scalette](images/scalette.png)

Quando da una conversazione se ne apre un'altra con un fork, i due piani stanno vicini, uniti da una scaletta. Se ne nascono più di uno la scaletta è la stessa, e ha una sporgenza a ogni piano a cui porta; quelli che attraversa senza sporgenza non c'entrano. Chi è nato da un piano nato da un altro ha la sua scaletta, un po' più a destra. La scaletta si costruisce un piolo alla volta dal piano d'origine, quando qualcuno va ad aprire quello nuovo; prima che il piano si chiuda si ritira allo stesso modo.

La scheda di chi guida il piano dice «Nato dal piano…» e, dopo una riunione, «Riunito al piano…» e da quanto. Finché la riunione è in attesa lo dice a parole: la cartellina si consegna solo quando T3 Code la dà per consegnata. Dopo, la scaletta si ritira e il piano resta finché la conversazione è aperta. Se il piano d'origine è chiuso la scaletta non c'è, ma resta scritto da dove arriva.
