# Where the data comes from

*[Italiano](dati.md)*

`collector.mjs` gathers everything in a single loop and `serve.mjs` hands it to the page in `/state.json`. Open pages read the latest data: they start nothing. The server listens only on `127.0.0.1`, accepts only reads and answers only if the address says `127.0.0.1` or `localhost`, so a website open in the browser cannot read the data.

| What | From where | How often | Only with |
|---|---|---|---|
| Floors, agents, messages, automations | T3 Code database | 2 seconds | `registry` |
| What is left of the subscriptions | T3 Code usage files | 30 seconds | `limits` |
| Processor and memory of this PC | Windows counters | 5 seconds | always |
| Builds and queue on this PC | Windows processes and `builds` folder | 10 and 5 seconds | `builds` |
| Emulators and tests | Windows processes, `builds` folder and an adb server already running | 10 and 5 seconds | `builds` |
| Builds, emulators and load of the other computers | ssh, one connection per round | 15 seconds | `builds` and `computers` |
| Pull requests | GitHub CLI | 60 seconds | `repository` |
| Latest changes in the folders | git, without locks | 45 seconds | `projectGit` |
| Pushes to GitHub | logs that git keeps on disk, no network | 3 seconds | a git project |
| Graphics card of this PC | `nvidia-smi` | 15 seconds | an NVIDIA card |

## What is never read or shown

From the T3 Code database and usage files the page never reads:

- **the text of messages**, commands, files, questions and answers: of a message it knows only who, to whom and when;
- **the task written in an automation**, its keys, filters and last error;
- **the sign-in data of the subscriptions**: it is in the same file as the usage, but only name, colour and usage are kept and the rest is dropped at once.

It does show conversation titles, project names, provider and model.

**The grade of the model.** The notches on the name plate do not come from T3 Code: the page reads only the model id (`modelSelection.model`), as before, and looks the grade up in the table of `office/grades.mjs`. The id never leaves this PC. What the grades mean, and which ones are an estimate: [symbols.md](symbols.md#the-grade-of-the-model).

**Usage.** T3 Code rewrites its files whenever it wants: the page also reads the time of the last check (`checkedAt`) and of the reset (`resetsAt`). After 30 minutes a figure is old: it is shown dimmed, with its age. If the period has reset since, the number no longer holds and is not shown.

**Processes.** Only with `builds`, the page asks for the lists of running processes with their command lines: Git Bash's and Windows' on this PC (from a PowerShell kept open), Windows' on the other computers, inside the same ssh connection. There is no other way to know what is running. On this PC the Windows list also includes shells and `ssh`, which tell which work folder is using which emulator or build folder. The lines are not kept and never reach the page. Of a build there remain only the Gradle tasks it recognises (`assembleDebug`, `lint`…) and how many `--tests` filters there are. The values of the options, which can be passwords, reach neither the page nor the disk. One case is not covered: in a value with spaces passed without quotes, a word that looks exactly like a task is taken for a task: that word is shown on the page and may also stay on disk, in `.data/history.json`.

## The T3 Code database

`registry.py` reads it: a separate process that opens it read-only, asks for a few rows and closes it. Rules that must not change:

- never write to, copy or lock the database;
- only the columns and fields written one by one in the queries, never `SELECT *`;
- of closed conversations only the ids are looked at, and those are in an index: the rest is read only for the ones that are needed;
- only queries that use an index (`python registry.py PATH --explain` shows it); the exceptions are the small tables and the count of closed conversations, every 30 seconds;
- after 45 milliseconds the reading stops by itself and that round is skipped.

The database works in WAL mode: a reader does not stop a writer. Next to it there are two service files, `-wal` and `-shm`. SQLite uses the second to note who is reading, and if they are missing it can create them even when read-only: the content of the database does not change. If the database is not in WAL mode, the page does not read it and says so.

**Who is waiting.** An agent can end its turn and still be waiting. The database says so in two places, and the page follows T3 Code's own rule:

- *a task given to another agent*: the row of the called agent (`subagents`) is still open. The page reads its status and start (`started_at`), to say for how long;
- *a background job*: it is in the `pendingBackgroundTasks` list of `provider_threads`, and T3 is waiting for it. The page reads its kind (`kind`), whether it is awaited (`awaited`) and the id of its item (`itemId`), used only to find when it started (`startedAt`). The command and its description are in the same list, but never leave the query.

The wait ends when T3 removes the job from the list or closes the task; on restart T3 empties the list by itself. If the agent's session (`status` in `provider_sessions`) is closed, the list does not count. A command left running that nobody waits for, such as a test server, is not a wait.

**Who moves.** The database never says that an agent has gone over to another conversation: a message coming from there is not enough, and the page does not guess. Only the `moved` entry of `settings.json` says it. No new field is read: for each id written there the page asks for title, kind of link and original conversation, to know whether it exists and where it comes from. Status and waits stay those of T3 Code.

**The built-in browser.** When an agent uses the T3 Code browser, a screen comes down in its room. The registry does not say whether a tab is open: it only says which tools are called and when. So the page writes "using it" and how long since the last touch, never "it is open".

- *What is read*: of the last 40 rows of `turn_items`, and only for those with a turn in progress, the turn (`run_id`), the kind, the status and the time; for tools also the name (`toolName`) and the start (`startedAt`). Never what was asked or answered: no address, title, picture or content. The next round reads only the new rows.
- *What turns it on*: the tools whose name ends with `preview_open`, `_navigate`, `_act`, `_evaluate`, `_wait_for`, `_snapshot`, `_resize`, `_dialog`, `_recording_start`, `_recording_stop` or `_set_appearance`, whatever comes before. Just looking (`preview_status`, `preview_list`) does not count, and neither does a failed call. `html_preview` and the real Chrome are not the built-in browser.
- *When it turns off*: on closing (`preview_close`), at the end of the turn, or **60 seconds** after the last call. Between two calls there are almost always less than 20 seconds: with one minute the screen does not go up and down while the agent reads or writes code in between, and does not stay down for long for nothing.

If the agent started before the rows that were read, the card says "for more than". The internal helpers of a provider, which have no turns of their own, are not shown using the browser.

**Floors born from others.** A T3 Code fork is a conversation whose `relationshipToParent` is `fork`. What is read:

- *where it was born*: `parentThreadId`, the original conversation; if that is closed, its title and kind of link are asked for, to write its name. The page climbs up to the first one (`rootThreadId`), which gives the family's floors their colour. In the database the agents of a fork carry the root of the first conversation: the page puts them where whoever called them is;
- *whether it is a side chat* (`sideChat`): in the database it is a fork, but T3 Code does not show it among the conversations, and neither does the page;
- *whether it has merged back*: the `merge_back` rows of `context_transfers`, only between a fork and the conversation it was born from. Of each one only the id, the state (`status`) and the time of the last change (`updated_at`) come out. A requested merge is *pending*; T3 Code calls it *delivered* (`consumed`) when the original conversation starts a new turn. Those with an error are skipped: the page only checks whether there is an error, never what it says.

T3 Code does not say whether a fork goes on by itself, so the page does not say it either. A merge does not close the fork: its floor stays as long as the conversation is open. If the table of merges is missing or different, everything else works. Every open fork costs one indexed query every 8 seconds.

A message counts as written by the person only if the database says so. Notifications, automations and messages between agents do not.

**When a floor wakes up.** The registry does not say it. The server compares one reading with the next: if for at least a minute nobody had anything to do and then someone starts, it keeps the time (`woke`), in memory only. It is used to show the entrance of whoever leads the floor to someone who opens it within 90 seconds. If the server has just started, or more than a quarter of a minute went by between the two readings, it does not know, and there is no entrance.

## Pushes to GitHub

At every successful push git writes a line in `logs/refs/remotes/REMOTE/BRANCH`, in the git folder of the project: that is where the page sees it, with no network, without running git and without reading commands.

- *What is kept*: only the time of the lines that end with `update by push`. The same lines also hold the name and email of the author and the commit ids: they are read, because they are in the same file, but thrown away at once and never reach the page, the disk or the messages of the server. Not even the branch name comes out. Fetches (`fetch`) do not count.
- *Which remotes*: only those with an address on `github.com`, read from `config`. The address may hold a key: the only thing checked is whether it is GitHub.
- *Which files*: only the logs touched in the last ten minutes; the others are not opened.
- *Which project*: the folder of the project (`workspace_root` in `projection_projects`) and the work folders of the open conversations (`worktreePath`) tell it; a worktree points to the common git folder (`commondir`). If the project is a subfolder of the repository, the search goes up until it finds it, stopping before the home folder. For the project of the main floor `projectGit` counts too. Left out: conversations with no project and no worktree, projects without git and those in a network folder.
- *Where the path goes*: nowhere. The server needs it to find the git folder, and reads it only for projects with an open conversation: it never reaches the page, the disk or the messages of the server. If the T3 Code version does not have that field, only the worktrees count.
- *Whose it is*: git does not say, and the page does not guess. The push belongs to the project: the parcel leaves on each of its floors, with nobody's name.

The page sees the pushes made from this PC, with any program that uses git. Not those made from another computer or on the website, nor PRs merged there. It only tells those that happen while it is open.

## Builds

### What is running

- **Build**: the program that asks Gradle for it (`gradlew`) is alive. The Gradle daemon, which stays on waiting afterwards, is not a build.
- **Emulator**: its virtual machine or launcher is running; the port is the `-port` one or the one it listens on.
- **Whose**: a build's folder on another computer is matched to a work folder of this PC when it has the same name or the name of its branch (even cut short, if only one fits), or when a command from that work folder enters it or runs a script inside it. An emulator belongs to who is commanding it now or did last; otherwise to who started it from their own folder. If it cannot be told, the work is shown without a name.
- **Unreachable**: after two readings in a row without an answer the computer is shown as not answering and is not counted.

### The optional script

The `builds` folder is written by the script that runs Gradle; the page only reads it. It adds progress, result and queue, and the same work is not counted twice. A complete example is [examples/build.sh](../examples/build.sh).

| Path | Content |
|---|---|
| `locks/SLOT/pid` | the process that holds a slot (the names are the `slots`) |
| `locks/copy-FOLDER/pid` | the process that uses a work folder |
| `locks/.HOST-off` | a computer found switched off in the last ten minutes |
| `queue/TIME-PROCESS` | who is waiting for a slot; the time is in nanoseconds |
| `status/FOLDER` | how a build on this PC is going, in JSON |
| `emulators/PORT/pid`, `host` | a running emulator, and on which computer |

Processes are the Git Bash ones (`$$`) and must be called `bash …/build.sh`, or the name chosen in `buildScript`.

| Status field | Content |
|---|---|
| `started`, `updated` | times, in milliseconds |
| `tasksDone`, `tasksTotal`, `task` | steps done, steps in all, current step |
| `testing`, `testsDone`, `testsFailed`, `failed` | whether it is testing, how many tests, how many failed, their names |
| `result` | `null` while running, then `"ok"`, `"failed"` or `"aborted"` |

On the other computers the status is in `FOLDER/.lab/status`, inside the `folder` of that computer, with the name cut to eleven characters; `FOLDER/.lab/pid` is the process that writes it. There, times follow the clock of that computer.

## The history

`.data/history.json` keeps the last 60 finished things, how long builds took and how many tests there were last time. It serves to estimate the percentages. Durations are stored under the names of the tasks, never under the command line.
