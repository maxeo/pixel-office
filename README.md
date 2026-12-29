# Pixel Office

*[Leggilo in italiano](README.it.md)*

A pixel-art office that shows, live, what your T3 Code agents are doing: who is working, who is waiting for you, how much is left of your subscriptions. Every open conversation is a floor of the tower, every agent a little person. A conversation born from another one (a fork) is a floor tied to it by [a ladder](docs/symbols.md).

![The office, with the made-up data of the demo](docs/images/office.png)

It is a local, read-only page: it looks and never gives orders. It answers only to this PC.

> **Independent and unofficial.** Pixel Office is not made or endorsed by the authors of T3 Code. It reads, without ever writing, an internal database of T3 Code that can change with any update. Tested with T3 Code (Beta) 0.1.18, on Windows.

## What you need

- Windows and [Node.js](https://nodejs.org) 22 or later.
- [Python](https://www.python.org) 3, to read the T3 Code database. Without it the page opens, and says what is missing.
- Optional: Git for Windows (builds, work folders, other computers), GitHub CLI already signed in (pull requests).

There is nothing to install with npm.

## Start

```powershell
git clone https://github.com/maxeo/pixel-office
cd pixel-office
node server.mjs
```

Then open <http://localhost:8790>. If T3 Code is in its usual place, its conversations are already there: no settings needed.

To keep it running without a window, or to restart it (if `node server.mjs` is still open, close it first with Ctrl+C):

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

It says "Started" only when the page really answers; otherwise it shows the last lines of `.data/server.log`. It does not start with Windows by itself.

To look around with made-up data, open <http://localhost:8790/office?demo>: every scene in just over three minutes.

On a narrow screen the page changes shape: [how to use it](docs/symbols.md#on-the-phone). The server answers only this PC: the page does not open from another device.

## Settings

All optional. Copy `settings.example.json` to `settings.json` and keep only what you need: what you leave out does not show up. In paths use `/`, and `~/` for your own folder. `settings.json`, `workers.json` and `.data/` stay on this PC: git ignores them.

| Entry | What it is for |
|---|---|
| `language` | `en` or `it`. Without it, the language of the browser. |
| `person` | The name of whoever writes to the agents: "waiting for Sam" instead of "waiting for an answer". It is also the name of the person with the crown; without it, that is the "CEO". |
| `registry` | The T3 Code database. Usually `~/.t3/userdata/statev2.sqlite`; empty to turn it off. |
| `limits` | `folder`: the T3 Code files with the usage; `accounts`: which ones to show, in order. Six fit on the board. |
| `floors` | Nicer names for the floors: conversation id → name. |
| `main` | The id of the main conversation: the floor with the builds, the emulators and the other computers. |
| `threads` | Only if an agent is not recognised: piece of the conversation id → its folder or name. |
| `moved` | Who has moved: agent id → id of the conversation it works for now. |
| `python` | The Python program, if it is not `python`. |
| `port` | The port of the page. Usually 8790. |

`language`, `port` and the entries below are read at start; the others straight away. An entry of the wrong type is not used, and the page says which one.

The id of a conversation, for `floors` and `main`, is in the address of the page: click its floor and copy what comes after `floor=`. If there is a `%3A`, write `:` in its place.

**Moving an agent.** In T3 Code an agent belongs forever to the conversation that called it. If it now works for another one, write it in `moved` and the page moves it to that floor, along with the agents it called:

```json
{
  "moved": {
    "thread:delegated-task:command%3Aexample%3Adelegate-task%3Agraphics-1": "thread-of-the-new-site"
  }
}
```

`python registry.py "$HOME/.t3/userdata/statev2.sqlite" --agents` lists the full ids of the agents: copy them as they are, with their `%3A`. If the agent or the conversation is not there, the entry is not used and the page says so. Nothing changes in T3 Code: whoever gave it the task keeps waiting for it.

### Builds, folders and pull requests

The page can also follow Android builds with Gradle and Android emulators, on this PC and on two more. It recognises them from what is really running: nobody has to do or write anything. `builds` switches this on. A script that writes down how each build is going is optional and adds the progress: there is a small one ready in [examples/build.sh](examples/build.sh), and [examples/settings-builds.json](examples/settings-builds.json) shows the settings.

| Entry | What it is for |
|---|---|
| `builds` | The folder where the script writes ([what is in it](docs/data.md#builds)). Without the script it may stay empty. |
| `buildScript` | The name of the script. Usually `build.sh`. |
| `computers` | Up to three: `first` and `second` (over ssh) and `here` (this one, always shown and on every floor: here you give it a name). Each has `id`, `name`, `slots` (the names of its build slots) and `usual` (how many builds at once are normal); the other two also `host` (the ssh name) and `folder` (written like `/c/builds`). |
| `projectGit` | The `.git` folder of the project, to find its work folders and see the pushes. |
| `repository` | The project on GitHub, `owner/project`, for the pull requests. |
| `programs` | Unusual paths for `bash`, `ssh`, `git`, `gh`, `nvidia`, `powershell`. |

`workers.json` says who each work folder belongs to; start from [examples/workers.json](examples/workers.json). `lead` is who coordinates, and that name replaces the title on the main floor; `helper` gives the folder a person of its own, helping `who`; `folders` lists other names of the same folder.

## Known limits

- Windows only, and only the conversations of this PC.
- Builds and emulators: without the script there is no progress, result or queue. Tests are read only on the emulators of this PC. A build started by Android Studio does not go through `gradlew` and is not seen. Whose it is cannot always be told: then the work is shown without a name.
- If a T3 Code update changes the database, the page says so and shows no agents until it is adapted.

## More

- [Where the data comes from, and what is never read](docs/data.md)
- [What every symbol means](docs/symbols.md)
- [How the code is laid out](docs/code.md)
- [Contributing](CONTRIBUTING.md) · [Reporting a security problem](SECURITY.md)

Released under the [MIT license](LICENSE).
