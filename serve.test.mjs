import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { allowed, createServer } from './serve.mjs'

/** Un server vero su una porta libera, senza niente che raccolga dati. */
async function withServer(use, settings) {
  const server = createServer(() => '{"secret":1}', settings)
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const { port } = server.address()
  const ask = (path, headers = {}, method = 'GET') =>
    new Promise((resolve, reject) =>
      http
        .request(
          { host: '127.0.0.1', port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers }, agent: false },
          r => {
            let text = ''
            r.on('data', d => {
              text += d
            })
            r.on('end', () => resolve({ code: r.statusCode, text, headers: r.headers }))
          },
        )
        .on('error', reject)
        .end(),
    )
  const raw = text =>
    new Promise((resolve, reject) => {
      let out = ''
      const s = net.connect(port, '127.0.0.1', () => s.write(text))
      s.on('data', d => {
        out += d
      })
      s.on('close', () => resolve(out))
      s.on('error', reject)
    })
  try {
    await use({ port, ask, raw })
  } finally {
    server.closeAllConnections()
    await new Promise(r => server.close(r))
  }
}
const PATHS = ['/', '/office', '/office?demo', '/office/office.mjs', '/cards.mjs', '/state.json', '/niente']

test('un nome che non è di questo PC riceve 403 su ogni percorso', () =>
  withServer(async ({ port, ask, raw }) => {
    for (const host of [
      'sito-estraneo.example',
      `sito-estraneo.example:${port}`,
      '127.0.0.1',
      'localhost',
      `127.0.0.1:${port + 1}`,
      `localhost.sito.example:${port}`,
      `127.0.0.1:${port}@sito.example`,
      `192.0.2.7:${port}`,
    ])
      for (const path of PATHS) {
        const r = await ask(path, { host })
        assert.equal(r.code, 403, `${host} ${path}`)
        assert.ok(!r.text.includes('secret'))
      }
    // senza Host, o con un indirizzo che non è un percorso, il server risponde e resta in piedi
    assert.match(await raw('GET /state.json HTTP/1.0\r\n\r\n'), /^HTTP\/1.1 403/)
    assert.match(await raw(`GET // HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`), /^HTTP\/1.1 404/)
    assert.match(
      await raw(`GET http://sito.example/state.json HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: close\r\n\r\n`),
      /^HTTP\/1.1 404/,
    )
  }))

test('i nomi di questo PC con la porta giusta passano', () =>
  withServer(async ({ port, ask }) => {
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`, `LOCALHOST:${port}`])
      assert.equal((await ask('/state.json', { host })).code, 200, host)
    for (const path of ['/', '/office', '/office/office.mjs', '/cards.mjs']) assert.equal((await ask(path)).code, 200, path)
    for (const path of [
      '/server.mjs',
      '/settings.json',
      '/office/../settings.json',
      '/office/%2e%2e/settings.json',
      '/.data/history.json',
    ])
      assert.equal((await ask(path)).code, 404, path)
    assert.equal((await ask('/state.json', {}, 'POST')).code, 405)
    const { headers } = await ask('/office')
    assert.match(headers['content-security-policy'], /frame-ancestors 'none'/)
    // niente script scritti nella pagina, né di altri siti
    assert.match(headers['content-security-policy'], /(^|; )default-src 'none';/)
    assert.match(headers['content-security-policy'], /; script-src 'self';/)
    assert.equal(headers['access-control-allow-origin'], undefined)
  }))

test('le richieste partite da un altro sito non leggono i dati', () => {
  const ok = (more, path = '/state.json') => allowed({ host: 'localhost:8790', ...more }, 8790, path)
  assert.ok(ok({}))
  assert.ok(ok({ origin: 'http://localhost:8790', 'sec-fetch-site': 'same-origin' }))
  assert.ok(ok({ 'sec-fetch-site': 'none' }))
  for (const origin of [
    'https://sito.example',
    'null',
    'http://localhost:3000',
    'https://localhost:8790',
    'http://localhost:8790.sito.example',
  ])
    for (const path of ['/state.json', '/office']) assert.ok(!ok({ origin }, path), origin)
  for (const site of ['cross-site', 'same-site']) assert.ok(!ok({ 'sec-fetch-site': site }))
  // il collegamento da un altro sito alla pagina si può seguire
  assert.ok(ok({ 'sec-fetch-site': 'cross-site' }, '/office'))
})

test('un nome con segni speciali resta un nome', () =>
  withServer(
    async ({ ask }) => {
      const { text } = await ask('/office')
      assert.ok(text.includes(`data-person="A$'B$&amp;"`))
      assert.equal(text.split('<body').length, 2)
    },
    () => ({ language: 'it', person: "A$'B$&" }),
  ))

test('server.mjs ascolta solo su questo PC, e parte anche con impostazioni sbagliate', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-office-')),
    file = path.join(dir, 'settings.json')
  fs.writeFileSync(file, JSON.stringify({ registry: '', port: 'abc', limits: { folder: 5 }, computers: {} }))
  const child = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, SETTINGS: file, PORT: '0' }, windowsHide: true })
  const gone = new Promise(r => child.once('exit', r))
  t.after(async () => {
    child.kill()
    await gone
    fs.rmSync(dir, { recursive: true, force: true })
  })
  let said = ''
  child.stderr.on('data', d => {
    said += d
  })
  const port = await new Promise((resolve, reject) => {
    let out = ''
    child.stdout.on('data', d => {
      out += d
      const m = /localhost:(\d+)/.exec(out)
      if (m) resolve(+m[1])
    })
    gone.then(code => reject(new Error(`uscito con ${code}: ${said}`)))
  })
  const answers = host =>
    new Promise(resolve => {
      const s = net.connect({ port, host, timeout: 3000 })
      const end = x => {
        s.destroy()
        resolve(x)
      }
      s.on('connect', () => end(true))
      s.on('error', () => end(false))
      s.on('timeout', () => end(false))
    })
  assert.equal(await answers('127.0.0.1'), true)
  // chi ascolta su tutti gli indirizzi risponde anche qui
  const others = Object.values(os.networkInterfaces())
    .flat()
    .filter(a => a.family === 'IPv4' && !a.internal)
    .map(a => a.address)
  for (const host of ['127.0.0.2', ...others]) assert.equal(await answers(host), false, host)
  assert.match(said, /port, limits\.folder, computers/)
})
