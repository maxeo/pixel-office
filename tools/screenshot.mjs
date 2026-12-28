// Fotografa una pagina con Edge senza finestra e dice se la console è pulita.
// Uso: node tools/screenshot.mjs URL LARGHEZZAxALTEZZA uscita.png ATTESA_MS ["javascript da eseguire prima della foto"]
// LARGHEZZAxALTEZZA@3 finge un telefono: tre pixel dello schermo per ogni pixel della pagina, e il tocco.
// Più foto insieme: separale con «--». Nella documentazione solo foto della Dimostrazione (/office?demo).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BROWSER = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const jobs = [[]]
for (const a of process.argv.slice(2)) a === '--' ? jobs.push([]) : jobs.at(-1).push(a)
const pause = ms => new Promise(r => setTimeout(r, ms))

await Promise.all(
  jobs.map(async ([url, size, out, wait, script]) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-office-')),
      [width, height, density] = size.split(/[x@]/).map(Number),
      log = []
    const browser = spawn(
      BROWSER,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        '--no-first-run',
        '--hide-scrollbars',
        'about:blank',
      ],
      { stdio: 'ignore' },
    )
    try {
      let port
      for (let i = 0; i < 100 && !port; i++) {
        await pause(150)
        try {
          port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
        } catch {
          /* non è ancora partito */
        }
      }
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
      const socket = new WebSocket(page.webSocketDebuggerUrl),
        answers = new Map()
      await new Promise(r => {
        socket.onopen = r
      })
      socket.onmessage = m => {
        const { id, method, params, result, error } = JSON.parse(m.data)
        if (id) answers.get(id)(result ?? error)
        else if (method === 'Runtime.exceptionThrown')
          log.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
        else if (method === 'Runtime.consoleAPICalled') log.push(params.args.map(a => a.value ?? a.description).join(' '))
        else if (method === 'Log.entryAdded') log.push(params.entry.text)
      }
      let last = 0
      const send = (method, params = {}) =>
        new Promise(r => {
          answers.set(++last, r)
          socket.send(JSON.stringify({ id: last, method, params }))
        })
      for (const area of ['Runtime', 'Log', 'Page']) await send(`${area}.enable`)
      await send('Emulation.setFocusEmulationEnabled', { enabled: true })
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: density || 1, mobile: !!density })
      if (density) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
      await send('Page.navigate', { url })
      await pause(+wait)
      let answer = ''
      if (script) {
        const r = await send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true })
        answer = JSON.stringify(r.result?.value ?? r.exceptionDetails ?? null)
        await pause(400)
      }
      fs.writeFileSync(out, Buffer.from((await send('Page.captureScreenshot')).data, 'base64'))
      console.log(out, answer, log.length ? `\n  ${log.join('\n  ')}` : 'console pulita')
      await send('Browser.close')
    } catch (e) {
      console.log(out, 'errore:', e.message)
      process.exitCode = 1
    } finally {
      browser.kill()
      await pause(800)
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
      } catch {
        /* Edge lo sta ancora chiudendo */
      }
    }
  }),
)
