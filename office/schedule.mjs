// Le automazioni di T3 Code in parole: ogni quanto partono, fra quanto e com'è andata. Funzioni pure; le parole stanno in lang/.
import { T } from '../lang/index.mjs'

const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** «domani alle 7:00», «il 3 gennaio alle 9:30». */
export function whenText(at, now) {
  const d = new Date(at)
  return T.schedule.when(Math.round((midnight(d) - midnight(new Date(now))) / 86400000), d)
}
function everyText(ms) {
  const m = Math.max(0, Math.round(ms / 60000)) || 0
  return T.schedule.every(Math.floor(m / 1440), Math.floor((m % 1440) / 60), m % 60)
}
function daysText(days) {
  const set = [...new Set(days ?? [])].filter(d => T.schedule.days[d]).sort((a, b) => (a || 7) - (b || 7))
  return !set.length || set.length === 7
    ? T.schedule.everyDay
    : set.join('') === '12345'
      ? T.schedule.weekdays
      : T.schedule.onDays(set)
}
/** Ogni quanto o a che ora parte. */
export function scheduleText(s, now) {
  if (s.type === 'interval') return everyText(s.every)
  if (s.type === 'webhook') return T.schedule.webhook
  if (s.type === 'once') return T.schedule.once(s.runAt && whenText(s.runAt, now))
  const [, h, m] = /^(\d{1,2}):(\d{2})/.exec(s.time ?? '') ?? []
  return s.type === 'fixed_time' && h ? `${daysText(s.days)} ${T.schedule.time(+h, +m)}` : T.schedule.unknown
}
/** Per l'agenda: l'ora se parte entro un giorno, se no il giorno della settimana. */
export function hourText(task, now) {
  if (!task.next) return '-:--'
  const d = new Date(task.next)
  return task.next - now < 86400000
    ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
    : T.schedule.days[d.getDay()].slice(0, 3)
}
/** Quanto manca, corto. */
export function leftText(ms) {
  const m = Math.ceil(ms / 60000)
  return m <= 0
    ? T.schedule.now
    : m < 60
      ? `${m} min`
      : m < 1440
        ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`
        : `${Math.floor(m / 1440)} ${T.schedule.day}`
}
export const failed = task => /fail|error/.test(task.result)
/** Il riassunto: accese, in pausa, la prossima e se una di quelle accese è andata male. */
export function alarmOf(tasks) {
  const on = tasks.filter(t => t.enabled),
    next = Math.min(...on.map(t => t.next ?? Infinity))
  return { on: on.length, paused: tasks.length - on.length, next: Number.isFinite(next) ? next : null, bad: on.some(failed) }
}
