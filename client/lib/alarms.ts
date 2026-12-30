import { useMemo } from 'react'
import { jsonList, useStore } from './data'
import { mutateStore } from './storeWrite'
import type { PlannedNotice } from './notify'
import type { Translate } from '@/lib/i18n'

/*
  «المنبّه» في الرئيسية (AlarmStore في التطبيق): تنبيهات مستقلة عن «أنا»
  وعن أي قسم، في fundly_user_store بالمفتاح home_alarms_v1 قائمةَ نصوص JSON
  ({"t":"l","v":[...]}) كما يكتبها التطبيق.
*/

export const ALARMS_KEY = 'home_alarms_v1'
export const SNOOZE_REPEATS = 3

export type AlarmRepeat = '' | 'daily' | 'weekly'

export type AlarmItem = {
  id: string
  title: string
  /** التاريخ ووقت التنبيه (للمتكرر: الوقت وتاريخ البداية). */
  at: Date
  leadMinutes: number
  snoozeMinutes: number
  repeat: AlarmRepeat
  /** يوم الأسبوع كما في Dart: 1 الاثنين … 7 الأحد. */
  weekday: number
  enabled: boolean
}

/** أيام الأسبوع بترتيب العرض (الأحد أولًا) ورقمها في Dart. */
export const WEEKDAYS: [number, string][] = [
  [7, 'الأحد'],
  [1, 'الاثنين'],
  [2, 'الثلاثاء'],
  [3, 'الأربعاء'],
  [4, 'الخميس'],
  [5, 'الجمعة'],
  [6, 'السبت'],
]

export const weekdayName = (n: number) => WEEKDAYS.find(([d]) => d === n)?.[1] ?? ''

/** يوم الأسبوع بترقيم Dart (الأحد 7). */
const dartWeekday = (d: Date) => (d.getDay() === 0 ? 7 : d.getDay())

const pad = (n: number) => String(n).padStart(2, '0')

/** كما يكتبه Dart لوقت محلي: بلا Z (يُقرأ وقتًا محليًا). */
export function localIso(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00.000`
}

export function parseAlarms(value: unknown): AlarmItem[] {
  const out: AlarmItem[] = []
  for (const raw of jsonList(value)) {
    const r = raw as Record<string, unknown>
    const at = new Date(String(r.at ?? ''))
    const id = String(r.id ?? '')
    if (!id || Number.isNaN(at.getTime())) continue
    const repeat = String(r.repeat ?? '')
    out.push({
      id,
      title: String(r.title ?? ''),
      at,
      leadMinutes: Number(r.leadMinutes ?? 0) || 0,
      snoozeMinutes: Number(r.snoozeMinutes ?? 0) || 0,
      repeat: repeat === 'daily' || repeat === 'weekly' ? repeat : '',
      weekday: Number(r.weekday ?? 0) || 0,
      enabled: r.enabled !== false,
    })
  }
  return out
}

export function alarmJson(a: AlarmItem) {
  return JSON.stringify({
    id: a.id,
    title: a.title,
    at: localIso(a.at),
    leadMinutes: a.leadMinutes,
    snoozeMinutes: a.snoozeMinutes,
    repeat: a.repeat,
    weekday: a.weekday,
    enabled: a.enabled,
  })
}

/** أقرب وقت للتنبيه بعد [from]، أو null إن مضى غير المتكرر (AlarmItem.nextAfter). */
export function nextAfter(a: AlarmItem, from: Date): Date | null {
  if (!a.repeat) return a.at > from ? a.at : null
  let day = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const start = new Date(a.at.getFullYear(), a.at.getMonth(), a.at.getDate())
  if (day < start) day = start
  for (let i = 0; i < 8; i++) {
    const c = new Date(day.getFullYear(), day.getMonth(), day.getDate() + i, a.at.getHours(), a.at.getMinutes())
    if (c <= from) continue
    if (a.repeat === 'weekly' && dartWeekday(c) !== a.weekday) continue
    return c
  }
  return null
}

export function useAlarms() {
  const store = useStore()
  const data = useMemo(
    () => (store.isSuccess ? parseAlarms(store.data?.[ALARMS_KEY]) : undefined),
    [store.isSuccess, store.data],
  )
  return { ...store, data }
}

async function writeAlarms(change: (items: string[]) => string[]) {
  await mutateStore(ALARMS_KEY, (current) => {
    const list = current && Array.isArray(current.v) ? (current.v as unknown[]).map(String) : []
    return { t: 'l', v: change(list) }
  })
}

const idOf = (line: string) => {
  try {
    return String((JSON.parse(line) as { id?: unknown }).id ?? '')
  } catch {
    return ''
  }
}

export async function saveAlarm(a: AlarmItem) {
  await writeAlarms((list) => {
    const line = alarmJson(a)
    const i = list.findIndex((l) => idOf(l) === a.id)
    if (i < 0) return [...list, line]
    const next = [...list]
    next[i] = line
    return next
  })
}

export async function removeAlarm(id: string) {
  await writeAlarms((list) => list.filter((l) => idOf(l) !== id))
}

/** «4:05 م» بالعربية و«4:05 PM» بغيرها. */
export function alarmClock(d: Date, arabic: boolean) {
  const h = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  const pm = d.getHours() >= 12
  return `${h}:${pad(d.getMinutes())} ${arabic ? (pm ? 'م' : 'ص') : pm ? 'PM' : 'AM'}`
}

/**
 * إشعارات المنبّه حول الآن (أمس واليوم وغدًا للمتكرر): الوقت نفسه،
 * والتذكير قبله، والغفوة بعده — dueReminders يختار ما حان منها.
 */
export function planAlarms(items: AlarmItem[], now: Date, t: Translate): PlannedNotice[] {
  const out: PlannedNotice[] = []
  const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
  for (const a of items) {
    if (!a.enabled) continue
    const title = a.title.trim() || t('vocabAlarm')
    const times: Date[] = []
    if (!a.repeat) times.push(a.at)
    else {
      for (let i = -1; i <= 1; i++) {
        const c = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, a.at.getHours(), a.at.getMinutes())
        const start = new Date(a.at.getFullYear(), a.at.getMonth(), a.at.getDate())
        if (c < start) continue
        if (a.repeat === 'weekly' && dartWeekday(c) !== a.weekday) continue
        times.push(c)
      }
    }
    for (const at of times) {
      const key = `alarm|${a.id}|${at.getTime()}`
      out.push({ key: `${key}|at`, at, title, body: `${t('alarmTime')} ${clock(at)}`, to: '/alarms', alarm: true })
      if (a.leadMinutes > 0) {
        const m = a.leadMinutes
        const span =
          m % 1440 === 0
            ? `${m / 1440} ${m / 1440 === 1 ? t('astDay') : t('vocabDays')}`
            : m % 60 === 0
              ? `${m / 60} ${t('vocabHour2')}`
              : `${m} ${t('vocabMin')}`
        out.push({
          key: `${key}|lead`,
          at: new Date(at.getTime() - m * 60_000),
          title,
          body: `${t('vocabDue6')} ${span} — ${clock(at)}`,
          to: '/alarms',
          alarm: true,
        })
      }
      for (let k = 1; a.snoozeMinutes > 0 && k <= SNOOZE_REPEATS; k++) {
        out.push({
          key: `${key}|snooze${k}`,
          at: new Date(at.getTime() + a.snoozeMinutes * k * 60_000),
          title,
          body: `${t('alarmSnooze')} — ${t('alarmTime')} ${clock(at)}`,
          to: '/alarms',
          alarm: true,
        })
      }
    }
  }
  return out
}
