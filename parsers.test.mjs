import test from 'node:test'
import assert from 'node:assert/strict'
import { T, words } from './lang/index.mjs'
import {
  closeRun,
  copyIn,
  copyOf,
  countChecks,
  describeStep,
  newTracker,
  parseFolders,
  parseGpu,
  parseProcesses,
  parseTestLog,
  phaseOfStep,
  readBuild,
  settle,
  track,
} from './parsers.mjs'

const line = (at, text) => `         ${at}  5762  5805 I TestRunner: ${text}\n`

test('processi: riga di comando, padre e copia di chi li ha lanciati', () => {
  const read = (text, aliases) => parseProcesses(text, 'lancia.sh', aliases)
  const p = read(`     UID     PID    PPID  TTY        STIME COMMAND
  utente   10       1 ?        19:07:19 bash C:/x/worktrees/photo2/run.sh
altra riga di un comando lungo
  utente   11      10 ?        19:07:20 bash ../../lancia.sh testDebugUnitTest
  utente   12       1 ?          Dec 26 bash /s/lancia.sh lint -Pchiave=segreto
  utente   13       1 ?        19:07:20 am instrument su emulator-5554 di segreto
  utente   14       1 ?        19:07:20 timeout 590 bash /s/lancia.sh lint`)
  assert.equal(p.size, 5)
  assert.equal(p.get(11).parent, 10)
  assert.equal(copyOf(11, p, new Map()), 'photo2')
  assert.deepEqual(
    [10, 11, 12, 14].map(pid => p.get(pid).build?.key ?? null),
    [null, 'testDebugUnitTest', 'lint', null],
  )
  assert.deepEqual([p.get(13).ports, p.get(13).instrument], [['5554'], true])
  // della riga di comando non resta niente
  assert.ok(!JSON.stringify([...p]).includes('segreto'))
  const f = parseFolders('lrwxrwxrwx 1 m 1 0 Dec 27 19:00 /proc/12/cwd -> /c/Users/m/.t3/worktrees/vault/x\n')
  assert.equal(copyOf(12, p, f), 'vault')
  assert.equal(copyOf(12, p, parseFolders('/proc/12/cwd -> /c/worktrees/progetto/t3-1a2b-3c')), 't3-1a2b-3c')
  assert.equal(copyIn('bash pf/rest.sh C:/tmp/scratchpad', { pf: 'phone-fixes' }), 'phone-fixes')
  assert.equal(copyIn('/tmp/scratchpad/p0412/photo3', { photo3: 'photo3' }), 'photo3')
  assert.equal(copyIn('grep src/main/vault/Vault.kt', { vault: 'vault' }), null)
})

test('build in parole semplici', () => {
  const say = args => words(readBuild(args).text)
  assert.equal(
    say('testDebugUnitTest assembleDebug assembleDebugAndroidTest'),
    'prove del codice, app da installare, prove da installare',
  )
  assert.equal(say("testDebugUnitTest --tests '*.DamagedTest'"), 'prove del codice (solo alcune)')
  assert.equal(say(''), 'build')
  const steps = {
    writeDebugSigningConfigVersions: 'firma l’app',
    packageDebugResources: 'prepara le risorse',
    packageDebug: 'prepara il pacchetto',
    mergeDebugJavaResource: 'unisce le librerie',
    kspDebugKotlin: 'compila il codice',
    compileDebugUnitTestKotlin: 'compila il codice',
    mergeExtDexDebug: 'converte il codice per Android',
    testDebugUnitTest: 'esegue le prove',
    preBuild: 'prepara le risorse',
    assembleDebugAndroidTest: 'prepara il pacchetto',
    optimizeReleaseResources: 'riduce l’app',
    processDebugMainManifest: 'prepara le risorse',
    qualcosaDiNuovo: '',
  }
  for (const [task, text] of Object.entries(steps)) assert.equal(T.say.step(describeStep(task)) ?? '', text, task)
  // i compiti di una build vera: nessuno resta senza fase
  for (const task of 'checkReleaseDuplicateClasses collectReleaseDependencies compileReleaseArtProfile compileReleaseJavaWithJavac compressReleaseAssets convertShrunkResourcesToBinaryRelease createReleaseApkListingFileRedirect createReleaseCompatibleScreenManifests expandReleaseArtProfileWildcards extractDeepLinksRelease extractReleaseNativeSymbolTables extractReleaseSupportedLocales extractReleaseVersionControlInfo generateReleaseLintVitalReportModel generateReleaseResources javaPreCompileRelease lintVitalAnalyzeRelease mapReleaseSourceSetPaths mergeReleaseAssets mergeReleaseGeneratedProguardFiles mergeReleaseJavaResource mergeReleaseJniLibFolders mergeReleaseNativeLibs mergeReleaseResources minifyReleaseWithR8 optimizeReleaseResources packageReleaseResources parseReleaseLocalResources processReleaseManifestForPackage sdkReleaseDependencyData stripReleaseDebugSymbols validateSigningRelease writeReleaseAppMetadata'.split(
    ' ',
  ))
    assert.ok(describeStep(task), task)
})

test('giro con più prove: avanzamento, cadute e fine', () => {
  const t = track(
    newTracker(),
    parseTestLog(
      line('100.000', 'run started: 3 tests') +
        line('100.100', 'started: a(x.y.OneTest)') +
        line('101.000', 'failed: a(x.y.OneTest)') +
        line('101.001', '----- begin exception -----') +
        line('101.100', 'finished: a(x.y.OneTest)') +
        line('101.200', 'started: b(x.y.OneTest)'),
    ),
  )
  assert.deepEqual([t.run.total, t.run.done, t.run.failed, t.run.current], [3, 1, 1, 'b'])
  track(
    t,
    parseTestLog(
      line('102.000', 'finished: b(x.y.OneTest)') +
        line('102.500', 'ignored: c(x.y.OneTest)') +
        line('103.000', 'run finished: 3 tests, 1 failed, 1 ignored'),
    ),
  )
  assert.equal(t.run, null)
  assert.deepEqual([t.finished[0].done, t.finished[0].failed, t.finished[0].aborted], [3, 1, false])
})

test('una prova per volta: conta la sequenza, che finisce quando resta ferma', () => {
  const one = (at, name, end = 'finished') =>
    line(`${at}.000`, 'run started: 1 tests') +
    line(`${at}.100`, `started: ${name}(x.OneTest)`) +
    line(`${at + 1}.000`, `${end}: ${name}(x.OneTest)`) +
    line(`${at + 2}.000`, 'run finished: 1 tests, 0 failed, 0 ignored')
  const t = track(
    newTracker(),
    parseTestLog(
      one(100, 'a') +
        one(110, 'b', 'failed') +
        line('120.000', 'run started: 1 tests') +
        line('120.100', 'started: c(x.OneTest)'),
    ),
  )
  assert.deepEqual([t.sequence.done, t.sequence.failed, t.run.current], [2, 1, 'c'])
  closeRun(t, 121_000, true)
  settle(t, 130_000)
  assert.equal(t.finished.length, 0)
  settle(t, 400_000)
  assert.deepEqual([t.finished[0].done, t.finished[0].failed], [3, 2])
})

test('controlli delle PR', () => {
  assert.deepEqual(countChecks([{ conclusion: 'SUCCESS' }, { conclusion: '', status: 'IN_PROGRESS' }, { state: 'FAILURE' }]), {
    ok: 1,
    failed: 1,
    pending: 1,
  })
})

test('scheda video', () => {
  assert.deepEqual(parseGpu('gpu 3, 2048, 8192'), { load: 3, used: 2, total: 8 })
  assert.equal(parseGpu('gpu '), null)
})

test('degli argomenti di una build non resta nessun valore, in nessuna forma', () => {
  const S = 'segreto123',
    forms = [
      `-Pk=${S}`,
      `-P k=${S}`,
      `-Dk=${S}`,
      `-D k=${S}`,
      `--token ${S}`,
      `--token=${S}`,
      `-P storePassword=${S}`,
      `--init-script /x/${S}.gradle`,
      `-p /x/${S}`,
      `--tests ${S}`,
      `--tests=*.${S}`,
      `-x ${S}`,
      `-g ${S}`,
      `--max-workers ${S}`,
      `:app:${S}`,
      S,
      `-Pk=uno ${S}`,
    ]
  for (const form of forms)
    for (const args of [`assembleRelease ${form}`, `${form} assembleRelease`, `assembleRelease ${form} --continue`]) {
      const b = readBuild(args)
      assert.ok(!JSON.stringify(b).includes(S), args)
      assert.ok(b.key.startsWith('assembleRelease'), args)
    }
  // le opzioni che si sanno da sole non si mangiano il compito che segue
  assert.equal(
    readBuild('--continue :app:testDebugUnitTest --console=plain -q assembleDebug').key,
    'testDebugUnitTest assembleDebug',
  )
  assert.equal(readBuild('testDebugUnitTest --tests a --tests b').key, 'testDebugUnitTest filters:2')
  assert.deepEqual([readBuild('testDebugUnitTest').full, readBuild('testDebugUnitTest --tests a').full], [true, false])
  for (const args of ['assembleDebug publish --tests a -Pk=v', 'help', '', 'filters:3']) {
    const { key } = readBuild(args)
    assert.equal(readBuild(key, true).key, key, args)
  }
  // «filters:N» vale solo riletto dal disco: in una riga di comando sarebbe il valore di qualcuno
  for (const args of ['assembleDebug filters:778899', 'assembleDebug "-Pf=pin filters:778899 z"'])
    assert.ok(!JSON.stringify(readBuild(args)).includes('778899'), args)
})

test('la fase di una build viene dal passo in corso', () => {
  assert.deepEqual(
    ['compileDebugKotlin', 'minifyRelease', 'packageRelease', 'testDebugUnitTest', 'qualcosaDiNuovo'].map(t =>
      phaseOfStep(describeStep(t)),
    ),
    ['code', 'package', 'package', 'tests', null],
  )
})
