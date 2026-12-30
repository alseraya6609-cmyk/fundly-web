import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlarmClock, AlarmClockOff, CheckCircle2, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useI18n, type Translate } from '@/lib/i18n'
import { cn } from '@/lib/format'
import {
  WEEKDAYS,
  alarmClock,
  nextAfter,
  removeAlarm,
  saveAlarm,
  useAlarms,
  weekdayName,
  type AlarmItem,
} from '@/lib/alarms'
import { Loading, PageHeader, Sheet } from '@/components/ui'
import { Confirm } from '@/components/Confirm'

/*
  «المنبّه» (AlarmScreen في التطبيق): صفحة مستقلة — تنبيهاتها لا تظهر في
  «أنا» ولا في أي قسم. كل تنبيه بطاقة سريعة وفيها ••• للتعديل والحذف فقط،
  و«إضافة تنبيه»: الموضوع، التكرار، التاريخ، وقت التنبيه، التذكير
  (دقائق/ساعات/أيام)، والغفوة (كل كم دقيقة). بلا نوع التنبيه ولا مرفق.
*/

const pad = (n: number) => String(n).padStart(2, '0')
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

function leadText(m: number, t: Translate) {
  if (m <= 0) return ''
  if (m % 1440 === 0) return `${t('vocabBefore')} ${m / 1440} ${t('astDay')}`
  if (m % 60 === 0) return `${t('vocabBefore')} ${m / 60} ${t('vocabHour2')}`
  return `${t('vocabBefore')} ${m} ${t('vocabMin')}`
}

type Draft = {
  title: string
  repeat: string
  date: string
  time: string
  leadUnit: string
  leadValue: string
  snooze: boolean
  snoozeValue: string
}

function draftOf(a?: AlarmItem): Draft {
  const base = a?.at ?? new Date(Date.now() + 5 * 60_000)
  const lead = a?.leadMinutes ?? 0
  const [leadUnit, leadValue] =
    lead <= 0
      ? ['', '']
      : lead % 1440 === 0
        ? ['d', String(lead / 1440)]
        : lead % 60 === 0
          ? ['h', String(lead / 60)]
          : ['m', String(lead)]
  return {
    title: a?.title ?? '',
    repeat: a?.repeat === 'daily' ? 'daily' : a?.repeat === 'weekly' ? String(a.weekday) : '',
    date: `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`,
    time: `${pad(base.getHours())}:${pad(base.getMinutes())}`,
    leadUnit,
    leadValue,
    snooze: (a?.snoozeMinutes ?? 0) > 0,
    snoozeValue: a && a.snoozeMinutes > 0 ? String(a.snoozeMinutes) : '5',
  }
}

const field =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[14px] text-title outline-none focus:border-brand'

function AlarmForm({
  existing,
  onDone,
  onClose,
}: {
  existing?: AlarmItem
  onDone: (m: string) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [d, setD] = useState<Draft>(() => draftOf(existing))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<Draft>) => setD((v) => ({ ...v, ...patch }))

  const save = async () => {
    if (!d.title.trim()) return setError(t('alarmErrSubject'))
    const [hh, mm] = d.time.split(':').map(Number)
    let at = new Date(`${d.date}T${d.time}:00`)
    const weekly = d.repeat !== '' && d.repeat !== 'daily'
    if (d.repeat) {
      const now = new Date()
      at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm)
    } else if (Number.isNaN(at.getTime()) || at <= new Date()) return setError(t('alarmErrFutureTime'))
    let lead = 0
    if (d.leadUnit) {
      const n = Number(latin(d.leadValue)) || 0
      if (n <= 0) return setError(t('alarmErrLead'))
      lead = d.leadUnit === 'd' ? n * 1440 : d.leadUnit === 'h' ? n * 60 : n
    }
    let snooze = 0
    if (d.snooze) {
      snooze = Number(latin(d.snoozeValue)) || 0
      if (snooze <= 0) return setError(t('alarmErrSnooze'))
    }
    setBusy(true)
    setError('')
    try {
      await saveAlarm({
        id: existing?.id ?? `alarm_${Date.now()}000`,
        title: d.title.trim(),
        at,
        leadMinutes: lead,
        snoozeMinutes: snooze,
        repeat: !d.repeat ? '' : d.repeat === 'daily' ? 'daily' : 'weekly',
        weekday: weekly ? Number(d.repeat) : 0,
        enabled: true,
      })
      await qc.invalidateQueries({ queryKey: ['store'] })
      onDone(existing ? 'تم تعديل التنبيه' : 'تمت إضافة التنبيه')
    } catch (e) {
      setError(e instanceof Error ? e.message : t('webCouldntSaveTryAgain'))
      setBusy(false)
    }
  }

  const label = (text: string) => <span className="mb-1 block text-[12.5px] font-bold text-sub">{t.stored(text)}</span>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[17px] font-extrabold text-title">{existing ? t('alarmEdit') : t('alarmAdd')}</p>
      <label>
        {label('الموضوع *')}
        <input
          data-testid="alarm-title"
          value={d.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={t('alarmSubjectHint')}
          className={field}
        />
      </label>
      <label>
        {label('التكرار')}
        <select
          data-testid="alarm-repeat"
          value={d.repeat}
          onChange={(e) => set({ repeat: e.target.value })}
          className={field}
        >
          <option value="">{t('alarmNoRepeat')}</option>
          <option value="daily">{t('alarmEveryDay')}</option>
          {WEEKDAYS.map(([n, name]) => (
            <option key={n} value={String(n)}>
              {t('vocabAll2')} {t.stored(name)}
            </option>
          ))}
        </select>
      </label>
      {!d.repeat && (
        <label>
          {label('التاريخ')}
          <input
            data-testid="alarm-date"
            type="date"
            value={d.date}
            onChange={(e) => set({ date: e.target.value })}
            className={field}
          />
        </label>
      )}
      <label>
        {label('وقت التنبيه')}
        <input
          data-testid="alarm-time"
          type="time"
          value={d.time}
          onChange={(e) => set({ time: e.target.value })}
          className={field}
        />
      </label>
      <div className="flex gap-2">
        <label className="flex-[3]">
          {label('التذكير')}
          <select
            data-testid="alarm-lead-unit"
            value={d.leadUnit}
            onChange={(e) => set({ leadUnit: e.target.value })}
            className={field}
          >
            <option value="">{t('alarmNone')}</option>
            <option value="m">{t('alarmCustomMinutes')}</option>
            <option value="h">{t('alarmCustomHours')}</option>
            <option value="d">{t('alarmCustomDays')}</option>
          </select>
        </label>
        {d.leadUnit && (
          <label className="flex-[2]">
            {label(d.leadUnit === 'd' ? 'كم يومًا قبله' : d.leadUnit === 'h' ? 'كم ساعة قبله' : 'كم دقيقة قبله')}
            <input
              data-testid="alarm-lead-value"
              inputMode="numeric"
              value={d.leadValue}
              onChange={(e) => set({ leadValue: e.target.value.replace(/[^0-9٠-٩]/g, '') })}
              className={field}
            />
          </label>
        )}
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-inner bg-surface px-3 py-3">
        <span>
          <span className="block text-[14px] font-extrabold text-title">{t('alarmSnooze')}</span>
          <span className="block text-[12px] text-sub">{t('alarmSnoozeHelp')}</span>
        </span>
        <input
          data-testid="alarm-snooze"
          type="checkbox"
          checked={d.snooze}
          onChange={(e) => set({ snooze: e.target.checked })}
          className="size-5 accent-[#0A5A50]"
        />
      </label>
      {d.snooze && (
        <label>
          {label('كل كم دقيقة')}
          <input
            data-testid="alarm-snooze-value"
            inputMode="numeric"
            value={d.snoozeValue}
            onChange={(e) => set({ snoozeValue: e.target.value.replace(/[^0-9٠-٩]/g, '') })}
            className={field}
          />
        </label>
      )}
      {error && (
        <p className="rounded-inner bg-danger-soft px-3 py-2 text-[12.5px] font-bold text-danger">{t.message(error)}</p>
      )}
      <div className="mt-1 flex gap-2">
        <button
          type="button"
          data-testid="alarm-save"
          disabled={busy}
          onClick={save}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('commonSave')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-12 flex-1 rounded-field bg-surface text-[14px] font-bold text-body hover:bg-line"
        >
          {t('commonCancel')}
        </button>
      </div>
    </div>
  )
}

export default function Alarms() {
  const { t, lang } = useI18n()
  const qc = useQueryClient()
  const alarms = useAlarms()
  const [editing, setEditing] = useState<AlarmItem | 'new' | null>(null)
  const [menu, setMenu] = useState<AlarmItem | null>(null)
  const [deleting, setDeleting] = useState<AlarmItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const flash = (m: string) => {
    setNotice(m)
    window.setTimeout(() => setNotice(''), 4000)
  }
  const now = new Date()
  const items = [...(alarms.data ?? [])].sort((a, b) => {
    const na = nextAfter(a, now)
    const nb = nextAfter(b, now)
    if (!na && !nb) return b.at.getTime() - a.at.getTime()
    if (!na) return 1
    if (!nb) return -1
    return na.getTime() - nb.getTime()
  })
  const when = (a: AlarmItem) => {
    const time = alarmClock(a.at, lang === 'ar')
    if (a.repeat === 'daily') return `${t('alarmEveryDay')} · ${time}`
    if (a.repeat === 'weekly') return `${t('vocabAll2')} ${t.stored(weekdayName(a.weekday))} · ${time}`
    return `${a.at.getDate()}/${a.at.getMonth() + 1}/${a.at.getFullYear()} · ${time}`
  }

  return (
    <div>
      <PageHeader icon={AlarmClock} color="#0A5A50" title={t('homeAlarm')} subtitle={t('webAlarmsLiveOnly')} />
      {notice && (
        <p className="mb-3 flex items-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t.message(notice)}
        </p>
      )}
      <button
        type="button"
        data-testid="alarm-add"
        onClick={() => setEditing('new')}
        className="mb-4 flex h-12 w-full items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
      >
        <Plus className="size-5" />
        {t('alarmAdd')}
      </button>
      {alarms.isPending ? (
        <Loading />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-muted">
          <AlarmClockOff className="size-11" />
          <p className="text-[13px] font-bold">{t('alarmEmpty')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((a) => {
            const past = !nextAfter(a, now)
            const chips = [
              a.leadMinutes > 0 ? `${t('alarmReminder')}: ${leadText(a.leadMinutes, t)}` : '',
              a.snoozeMinutes > 0 ? `${t('alarmSnooze')}: ${t('vocabAll2')} ${a.snoozeMinutes} ${t('vocabMin')}` : '',
            ].filter(Boolean)
            return (
              <div
                key={a.id}
                data-testid={`alarm-card-${a.id}`}
                className={cn('flex items-center gap-3 rounded-inner p-3', past ? 'bg-field' : 'bg-surface')}
              >
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-[14px]',
                    past ? 'bg-line text-muted' : 'bg-brand-soft text-brand',
                  )}
                >
                  <AlarmClock className="size-5" />
                </span>
                <button type="button" onClick={() => setEditing(a)} className="min-w-0 flex-1 text-start">
                  <p
                    dir="auto"
                    className={cn('truncate text-[15px] font-extrabold', past ? 'text-muted' : 'text-title')}
                  >
                    {a.title}
                  </p>
                  <p className={cn('text-[13px] font-extrabold', past ? 'text-muted' : 'text-brand')}>
                    {when(a)}
                    {past && ` · ${t('vocabPassed2')}`}
                  </p>
                  {chips.length > 0 && (
                    <p className="mt-0.5 text-[11.5px] font-bold text-body">{chips.join('  ·  ')}</p>
                  )}
                </button>
                <button
                  type="button"
                  data-testid={`alarm-more-${a.id}`}
                  onClick={() => setMenu(a)}
                  aria-label={t('repOptions')}
                  className="grid size-10 place-items-center rounded-full text-body hover:bg-line"
                >
                  <MoreHorizontal className="size-5" />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">{t('alarmToneNote')}</p>

      <Sheet open={!!menu} onClose={() => setMenu(null)}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-testid="alarm-menu-edit"
            onClick={() => {
              setEditing(menu)
              setMenu(null)
            }}
            className="flex h-12 items-center gap-3 rounded-inner px-3 text-[14px] font-bold text-title hover:bg-surface"
          >
            <Pencil className="size-5" />
            {t('commonEdit')}
          </button>
          <button
            type="button"
            data-testid="alarm-menu-delete"
            onClick={() => {
              setDeleting(menu)
              setMenu(null)
            }}
            className="flex h-12 items-center gap-3 rounded-inner px-3 text-[14px] font-bold text-danger hover:bg-danger-soft"
          >
            <Trash2 className="size-5" />
            {t('commonDelete')}
          </button>
        </div>
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)}>
        {editing && (
          <AlarmForm
            key={editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
            onDone={(m) => {
              setEditing(null)
              flash(m)
            }}
          />
        )}
      </Sheet>
      <Confirm
        open={!!deleting}
        title={t('alarmDeleteTitle')}
        message={deleting ? `«${deleting.title}» — ${t('vocabDeleteAlarm')}` : ''}
        confirmLabel={t('commonDelete')}
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          setBusy(true)
          try {
            await removeAlarm(deleting.id)
            await qc.invalidateQueries({ queryKey: ['store'] })
            flash(t('alarmDeleted'))
          } finally {
            setBusy(false)
            setDeleting(null)
          }
        }}
      />
    </div>
  )
}
