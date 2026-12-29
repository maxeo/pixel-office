import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createCollector } from '../collector.mjs'

const BASH = 'C:/Program Files/Git/bin/bash.exe',
  SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'build.sh').replaceAll('\\', '/')
const GRADLE = `#!/usr/bin/env bash
case "$*" in *--dry-run*) printf ':app:%s SKIPPED\\n' preBuild compileDebugKotlin testDebugUnitTest; exit;; esac
echo '> Task :app:preBuild UP-TO-DATE'; echo '> Task :app:compileDebugKotlin'; sleep 4
echo '> Task :app:testDebugUnitTest'; echo 'OneTest > first PASSED'; echo 'OneTest > "second" FAILED'
case "$*" in *rompi*) exit 3;; esac
`
const sleep = ms => new Promise(r => setTimeout(r, ms))

test(
  'lo script di esempio: la pagina vede la build, chi aspetta, l’esito e la durata',
  { skip: !fs.existsSync(BASH) && 'Git per Windows non trovato: prova saltata' },
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-office-')).replaceAll('\\', '/')
    try {
      for (const name of ['uno', 'due']) {
        fs.mkdirSync(`${dir}/${name}`)
        fs.writeFileSync(`${dir}/${name}/gradlew`, GRADLE, { mode: 0o755 })
      }
      fs.writeFileSync(
        `${dir}/settings.json`,
        JSON.stringify({
          registry: '',
          limits: { folder: '', accounts: [] },
          builds: `${dir}/builds`,
          computers: [{ id: 'here', slots: ['slot1'] }],
        }),
      )
      fs.writeFileSync(`${dir}/workers.json`, '{}')
      const start = (name, ...args) =>
        new Promise(r =>
          spawn(BASH, [SCRIPT, ...args], {
            cwd: `${dir}/${name}`,
            env: { ...process.env, BUILDS: `${dir}/builds`, SLOTS: 'slot1' },
            stdio: 'ignore',
            windowsHide: true,
          }).on('close', r),
        )
      const collector = createCollector({
        settingsFile: `${dir}/settings.json`,
        workersFile: `${dir}/workers.json`,
        data: `${dir}/data`,
        adb: async () => '',
        // i processi veri di questo PC non c'entrano con la prova
        native: async () => 'procs ok\n',
      })
      /** Guarda finché non succede; la prova ha un tempo massimo. */
      const until = async (what, seen) => {
        for (const end = Date.now() + 25000; Date.now() < end; await sleep(300)) {
          await collector.once()
          const state = JSON.parse(collector.state())
          if (seen(state)) return state
        }
        assert.fail(`mai visto: ${what}`)
      }
      const first = start('uno', 'testDebugUnitTest', '-Pchiave=segreto')
      const running = await until('la build', s => s.computers[0].builds[0]?.percent)
      assert.deepEqual([running.computers[0].builds[0].copy, running.computers[0].builds[0].phase], ['uno', 'code'])
      const second = start('due', 'lint', 'rompi')
      await until('la coda', s => s.queue[0]?.copy === 'due')
      await until('chi aspettava prende il posto', s => s.computers[0].builds[0]?.copy === 'due')
      assert.equal(await first, 0)
      assert.equal(await second, 3)
      const { recent } = await until('le due finite', s => s.recent.length === 2)
      assert.deepEqual(
        recent.map(x => [x.copy, x.result, x.tests, x.failed, x.names]),
        [
          ['due', 'failed', 2, 1, ['second']],
          ['uno', 'ok', 2, 1, ['second']],
        ],
      )
      assert.deepEqual(Object.keys(collector.history.durations), ['testDebugUnitTest'])
      assert.deepEqual([fs.readdirSync(`${dir}/builds/locks`), fs.readdirSync(`${dir}/builds/queue`)], [[], []])
      assert.ok(!fs.readFileSync(`${dir}/data/history.json`, 'utf8').includes('segreto'))
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  },
)
