import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { Pushes, gitFolderAbove, gitFolderOf, githubRemotes, lastPush } from './pushes.mjs'
import { createCollector } from './collector.mjs'

const SECRET = 'nome-segreto',
  ZERO = '0'.repeat(40),
  NOW = Date.now(),
  /** Una riga come la scrive git, con nome ed email. */
  row = (at, what) => `${ZERO} ${ZERO} ${SECRET} <${SECRET}@example.com> ${Math.floor(at / 1000)} +0100\t${what}\n`,
  second = at => Math.floor(at / 1000) * 1000
const GITHUB = `[remote "origin"]\n\turl = https://${SECRET}@github.com/esempio/prova.git\n`
async function withFolder(use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pushes-'))
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), text)
  }
  try {
    return await use(dir, write)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  }
}

test('push: conta solo la riga scritta da un push riuscito, e ne esce solo l’ora', () => {
  assert.equal(lastPush(row(NOW - 5000, 'update by push') + row(NOW, 'fetch origin: fast-forward')), second(NOW - 5000))
  assert.equal(lastPush(row(NOW, 'pull: fast-forward') + row(NOW, 'fetch')), null)
  assert.equal(lastPush(row(NOW, 'update by push').replace('\n', '\r\n')), second(NOW))
  assert.equal(lastPush(''), null)
})

test('push: solo i remoti che stanno su GitHub, e l’indirizzo non esce', () => {
  const remote = (name, url) => `[remote "${name}"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/${name}/*\n`
  const names = githubRemotes(
    remote('a', 'https://github.com/x/y.git') +
      remote('b', 'git@github.com:x/y.git') +
      remote('c', `https://utente:${SECRET}@github.com/x/y`) +
      remote('d', 'ssh://git@ssh.github.com:443/x/y.git') +
      remote('no1', 'https://gitlab.com/x/github.com') +
      remote('no2', 'https://github.com.example.com/x/y') +
      remote('../fuori', 'https://github.com/x/y') +
      '[branch "main"]\n\turl = https://github.com/x/y\n',
  )
  assert.deepEqual(names, ['a', 'b', 'c', 'd'])
})

test('push: le copie scrivono nella cartella git comune, e i rami con la barra sono cartelle', () =>
  withFolder((dir, write) => {
    write('casa/.git/config', GITHUB)
    write('casa/.git/worktrees/copia/commondir', '../..\n')
    write('copia/.git', `gitdir: ${path.join(dir, 'casa/.git/worktrees/copia')}\n`)
    const git = path.join(dir, 'casa/.git')
    assert.equal(gitFolderOf(path.join(dir, 'casa')), git)
    assert.equal(gitFolderOf(path.join(dir, 'copia')), git)
    assert.equal(gitFolderOf(path.join(dir, 'niente')), null)

    const pushes = new Pushes(),
      look = () => (pushes.look(new Set([git]), Date.now()), pushes.last.get(git) ?? null)
    assert.equal(look(), null, 'senza registri non si sa niente')
    write('casa/.git/logs/refs/remotes/origin/main', row(NOW - 9000, 'update by push'))
    assert.equal(look(), second(NOW - 9000))
    write('casa/.git/logs/refs/remotes/origin/lavoro/pezzo/uno', row(NOW - 3000, 'update by push'))
    write('casa/.git/logs/refs/remotes/altrove/main', row(NOW, 'update by push'))
    assert.equal(look(), second(NOW - 3000), 'un remoto che non è su GitHub non conta')
    // un registro fermo da ore non si apre
    const old = path.join(dir, 'casa/.git/logs/refs/remotes/origin/vecchio')
    fs.writeFileSync(old, row(NOW, 'update by push'))
    fs.utimesSync(old, new Date(NOW - 3600000), new Date(NOW - 3600000))
    assert.equal(look(), second(NOW - 3000))
    assert.ok(!JSON.stringify([...pushes.last, ...pushes.read]).includes(SECRET))
  }))

test('push: un progetto può stare in una sottocartella del repository, o non avere git', () =>
  withFolder((dir, write) => {
    const at = name => path.join(dir, name),
      home = at('persona'),
      above = name => gitFolderAbove(at(name), home)
    write('persona/.git/config', '')
    write('persona/casa/.git/config', GITHUB)
    write('persona/casa/app/web/x', '')
    write('persona/senza/x', '')
    const git = at('persona/casa/.git')
    assert.equal(above('persona/casa'), git)
    assert.equal(above('persona/casa/app/web'), git)
    assert.equal(above('persona/senza'), null, 'il repository della cartella personale non è del progetto')
    assert.equal(above('persona'), at('persona/.git'), 'a meno che il progetto non sia proprio quella')
    assert.equal(above('persona/casa/tolta'), null, 'una cartella che non esiste più non prende il git di sopra')
    for (const odd of [null, 5, '', '.', 'office', '~/x', '//server/cartella', '\\\\server\\cartella']) assert.equal(gitFolderAbove(odd, home), null)

    const pushes = new Pushes(),
      tried = [],
      find = f => (tried.push(f), gitFolderAbove(f, home)),
      look = (name, now) => pushes.gitOf(at(name), find, now)
    // due progetti dello stesso repository hanno la stessa cartella git
    assert.equal(look('persona/casa', NOW), look('persona/casa/app', NOW))
    look('persona/casa', NOW + 1e6)
    assert.equal(tried.length, 2, 'quelle trovate non si cercano più')
    for (const s of [0, 3, 59]) assert.equal(look('persona/senza', NOW + s * 1000), null)
    assert.equal(tried.length, 3, 'le altre non a ogni giro')
    write('persona/senza/.git/config', '')
    assert.equal(look('persona/senza', NOW + 60000), at('persona/senza/.git'))
    const angry = () => {
      throw new Error(at('x'))
    }
    assert.equal(pushes.gitOf(at('vietata'), angry, NOW), null)
  }))

test('push: quello che scrive git davvero, con push e fetch', t =>
  withFolder(dir => {
    const git = (...args) =>
      execFileSync('git', ['-c', 'user.name=Prova', '-c', 'user.email=prova@example.com', ...args], { stdio: 'pipe', windowsHide: true })
    try {
      git('--version')
    } catch {
      return t.skip('git non c’è')
    }
    const [bare, work] = ['remoto.git', 'lavoro'].map(n => path.join(dir, n).replaceAll('\\', '/'))
    git('init', '-q', '--bare', bare)
    git('init', '-q', work)
    git('-C', work, 'commit', '-q', '--allow-empty', '--no-gpg-sign', '-m', 'uno')
    git('-C', work, 'remote', 'add', 'origin', 'https://github.com/esempio/prova.git')
    // l'indirizzo è di GitHub, ma si resta su questo disco
    git('-C', work, 'config', `url.${bare}.insteadOf`, 'https://github.com/esempio/prova.git')
    const pushes = new Pushes(),
      common = gitFolderOf(work),
      look = () => (pushes.look(new Set([common]), Date.now()), pushes.last.get(common) ?? null)
    git('-C', work, 'push', '-q', 'origin', 'HEAD:refs/heads/ramo/di/prova')
    assert.ok(Math.abs(look() - Date.now()) < 60000)
    const other = `${work}-2`
    git('clone', '-q', '--no-local', bare, other, '-b', 'ramo/di/prova')
    git('-C', other, 'remote', 'set-url', 'origin', 'https://github.com/esempio/prova.git')
    const only = new Pushes()
    only.look(new Set([gitFolderOf(other)]), Date.now())
    assert.equal(only.last.size, 0, 'chi scarica soltanto non ha pubblicato')
  }))

test('push: nello stato della pagina c’è solo l’ora, nemmeno su disco altro', () =>
  withFolder(async (dir, write) => {
    write('progetto/.git/config', GITHUB)
    write('progetto/.git/logs/refs/remotes/origin/main', row(NOW - 2000, 'update by push'))
    write('settings.json', JSON.stringify({ registry: '', limits: { folder: '', accounts: [] }, projectGit: path.join(dir, 'progetto/.git') }))
    write('workers.json', '{}')
    const collector = createCollector({
      settingsFile: path.join(dir, 'settings.json'),
      workersFile: path.join(dir, 'workers.json'),
      data: path.join(dir, 'data'),
      run: async () => {
        throw new Error('finto')
      },
      adb: async () => '',
    })
    collector.readPushes()
    await collector.once()
    const text = collector.state()
    assert.equal(JSON.parse(text).pushed, second(NOW - 2000))
    assert.ok(!text.includes(SECRET))
    for (const f of fs.existsSync(path.join(dir, 'data')) ? fs.readdirSync(path.join(dir, 'data')) : [])
      assert.ok(!fs.readFileSync(path.join(dir, 'data', f), 'utf8').includes(SECRET))
  }))
