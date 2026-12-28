import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

/** I file che chi scarica il progetto riceve davvero; null se questa copia non viene da git. */
const tracked = (() => {
  try {
    return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0')
      .filter(Boolean)
  } catch {
    return null
  }
})()
/** Quelli che ognuno si fa da sé, e l'indirizzo dello stato: non sono file del progetto. */
const OWN = /^(settings\.json|workers\.json|state\.json|\.data\/.*)$/

test('i file citati nei documenti sono nel progetto, non solo su questo disco', {
  skip: !tracked && 'non è una copia di git: prova saltata',
}, () => {
  const files = new Set(tracked),
    names = new Set(tracked.map(f => path.posix.basename(f)))
  let links = 0
  for (const doc of tracked.filter(f => f.endsWith('.md'))) {
    const text = fs.readFileSync(doc, 'utf8').replace(/https?:\/\/[^\s)>"]+/g, '')
    for (const [, to] of text.matchAll(/\]\(([^)#\s]+)[^)]*\)/g)) {
      links++
      assert.ok(files.has(path.posix.join(path.posix.dirname(doc), to)), `${doc} porta a ${to}, che non è su git`)
    }
    // anche quelli solo nominati, col percorso intero o col solo nome
    for (const [name] of text.replace(/\]\([^)]*\)/g, '').matchAll(/[\w./-]*\w\.(mjs|py|html|ps1|sh|json|md)\b/g)) {
      const plain = name.replace(/^\.{0,3}\//, '')
      assert.ok(
        OWN.test(plain) || files.has(plain) || (!plain.includes('/') && names.has(plain)),
        `${doc} nomina ${name}, che non è su git`,
      )
    }
  }
  assert.ok(links > 20)
})
