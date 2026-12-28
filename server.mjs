// L'avvio: la raccolta dei dati e il servizio che li dà alla pagina, su questo PC soltanto.
import { isPort } from './check.mjs'
import { createCollector } from './collector.mjs'
import { T, setLanguage } from './lang/index.mjs'
import { createServer } from './serve.mjs'

setLanguage(Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2))
// SETTINGS sceglie un altro file di impostazioni, PORT un'altra porta: per provarla accanto a quella vera
const collector = createCollector(process.env.SETTINGS ? { settingsFile: process.env.SETTINGS } : {}),
  settings = collector.settings()
if (settings.language) setLanguage(settings.language)
const wanted = process.env.PORT
// 0 vuol dire «una porta libera qualunque»: serve alle prove
if (wanted && wanted !== '0' && !isPort(wanted)) console.error(T.console.port(wanted))
const port = +(wanted === '0' || isPort(wanted) ? wanted : (settings.port ?? 8790))
const server = createServer(collector.state, collector.settings)
server.on('error', e => {
  console.error(T.console.failed, e.message)
  process.exit(1)
})
process.on('unhandledRejection', e => console.error(e))
server.listen(port, '127.0.0.1', () => {
  console.log(`http://localhost:${server.address().port}/office`)
  collector.start()
})
