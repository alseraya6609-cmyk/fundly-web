// أجزاء نموذج عقد الإيجار: اختيار الأفراد، محرر الصف، التوزيع، التوقيع (نُقلت من components/LeaseForm.tsx).

import { useState } from 'react'
import { CheckSquare, Square } from 'lucide-react'
import { cn } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { OtherSelect } from '@/components/OtherSelect'
import { usePeopleAll } from '@/lib/data'
import {
  ADMIN_FEE_FIELDS,
  COLLECT_METHODS,
  DEPOSIT_FIELDS,
  DISTRIBUTE_PERIODS,
  K,
  PAYMENT_FIELDS,
  REMINDER_CUSTOM,
  distribute,
  isoDay,
  num,
  parseDay,
  rowProblem,
  sequenceTitle,
  signatureStrokes,
  syncChequeDue,
  type Row,
} from '@/lib/lease'
import { Sheet } from './ui'

/*
  عقد إيجار الوحدة (LeaseContractFormScreen) بأقسامه: بيانات العقد، العقار،
  المؤجر، المستأجر، ممثل المستأجر، التأمين، دفعات الإيجار (بالضريبة والتوزيع
  التلقائي)، الرسوم الإدارية، الملخص المالي، والملاحظات. الحفظ: طريقة
  التوقيع ← مراجعة النص ← العقد والدفعات والتذكيرات والأفراد والجهات.
*/

export const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

/** _pickFromDirectory: من الأفراد والجهات بالاسم أو التصنيف. */
export function DirectoryPicker({
  onClose,
  onPick,
}: {
  onClose: () => void
  onPick: (name: string, details: Record<string, string>) => void
}) {
  const { t } = useI18n()
  const people = usePeopleAll()
  const [query, setQuery] = useState('')
  const all = people.data ?? []
  const q = query.trim()
  const list = all.filter(
    (p) => !q || p.fullName.includes(q) || String((p as { categoryName?: string }).categoryName ?? '').includes(q),
  )
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('astChoosePeople')}</p>
      {people.isSuccess && !all.length ? (
        <p className="mt-3 text-[13px] text-muted">{t('astNoPeopleEntitiesRegistered')}</p>
      ) : (
        <>
          <input
            dir="auto"
            value={query}
            placeholder={t('salarySearchPeople')}
            onChange={(e) => setQuery(e.target.value)}
            className={cn(inputClass, 'mt-3')}
          />
          <div className="mt-2 flex max-h-80 flex-col divide-y divide-line overflow-y-auto">
            {list.map((p, i) => {
              const details = (p.details ?? {}) as Record<string, string>
              const phone = String(details['رقم الجوال'] ?? '').trim() || String(details['رقم الهاتف'] ?? '').trim()
              const category = String((p as { categoryName?: string }).categoryName ?? '')
              return (
                <button
                  key={`${p.fullName}-${i}`}
                  type="button"
                  onClick={() => onPick(p.fullName, details)}
                  className="flex flex-col items-start px-1 py-2.5 text-start hover:bg-surface"
                >
                  <span dir="auto" className="text-[13.5px] font-extrabold text-title">
                    {p.fullName}
                  </span>
                  <span className="text-[11.5px] text-muted">
                    {phone ? `${t.stored(category)} · ${phone}` : t.stored(category)}
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </Sheet>
  )
}

/** _editRow: سطر تأمين أو دفعة أو رسم. */
export function RowEditor({
  list,
  initial,
  number,
  onClose,
  onSave,
}: {
  list: 'deposits' | 'payments' | 'adminFees'
  initial?: Row
  number: number
  onClose: () => void
  onSave: (row: Row, another: boolean) => void
}) {
  const { t } = useI18n()
  const fields = list === 'deposits' ? DEPOSIT_FIELDS : list === 'payments' ? PAYMENT_FIELDS : ADMIN_FEE_FIELDS
  const addLabel = list === 'deposits' ? 'تسجيل تأمين' : list === 'payments' ? 'تسجيل دفعة' : 'تسجيل رسم إداري'
  const [row, setRow] = useState<Row>(() => ({ ...(initial ?? {}) }))
  const [error, setError] = useState('')
  const seq = sequenceTitle(addLabel, number)
  const method = row[K.collectMethod] ?? ''
  const shown = fields.filter(
    (f) =>
      (!f.chequeOnly || method === 'شيك') &&
      (!f.hideForCheque || method !== 'شيك') &&
      (!f.customReminderOnly || (row[K.paymentReminder] ?? '') === REMINDER_CUSTOM),
  )
  const set = (k: string, v: string) => setRow((r) => ({ ...r, [k]: v }))
  const submit = (another: boolean) => {
    const next: Row = {}
    for (const [k, v] of Object.entries(row))
      next[k] =
        fields.some((f) => f.key === k) &&
        !fields.find((f) => f.key === k)?.options &&
        !fields.find((f) => f.key === k)?.date
          ? v.trim()
          : v
    syncChequeDue(next)
    const problem = rowProblem(fields, next)
    if (problem) return setError(problem)
    if (K.paymentAmount in next || list === 'payments')
      if (!(next[K.paymentStatus] ?? '').trim()) next[K.paymentStatus] = 'مستحقة'
    onSave(next, another)
  }
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{initial ? t.stored(addLabel) : t.stored(seq.title)}</p>
      {!initial && seq.note && <p className="mt-1 text-[12px] font-bold text-brand">{t.stored(seq.note)}</p>}
      <div className="mt-3 flex flex-col gap-2.5">
        {shown.map((f) => {
          const label = f.key === K.collectMethod && list === 'deposits' ? `${t.stored(f.label)} *` : t.stored(f.label)
          return (
            <label key={f.key} className="flex flex-col gap-1">
              <span className="text-[12px] font-bold text-sub">{label}</span>
              {f.options ? (
                <OtherSelect
                  value={row[f.key] ?? ''}
                  options={f.options}
                  onChange={(v) => set(f.key, v)}
                  className={inputClass}
                  label={f.label}
                />
              ) : f.date ? (
                <input
                  type="date"
                  value={(row[f.key] ?? '').slice(0, 10)}
                  onChange={(e) => set(f.key, e.target.value)}
                  className={inputClass}
                />
              ) : f.multiline ? (
                <textarea
                  dir="auto"
                  rows={3}
                  value={row[f.key] ?? ''}
                  onChange={(e) => set(f.key, e.target.value)}
                  className={cn(inputClass, 'h-auto min-h-20 py-2.5')}
                />
              ) : (
                <input
                  dir="auto"
                  inputMode={f.numeric ? 'decimal' : undefined}
                  value={row[f.key] ?? ''}
                  onChange={(e) => set(f.key, e.target.value)}
                  className={inputClass}
                />
              )}
            </label>
          )
        })}
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      {list === 'payments' && !initial && (
        <button
          type="button"
          onClick={() => submit(true)}
          className="mt-4 h-12 w-full rounded-field border border-brand text-[13.5px] font-extrabold text-brand"
        >
          {t('astSaveAddAnotherPayment')}
        </button>
      )}
      <button
        type="button"
        onClick={() => submit(false)}
        className="mt-2 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t('commonSave')}
      </button>
    </Sheet>
  )
}

/** _autoDistributePayments */
export function DistributeSheet({
  startDate,
  total: initialTotal,
  existing,
  onClose,
  onDone,
}: {
  startDate: string
  total: string
  existing: number
  onClose: () => void
  onDone: (rows: Row[]) => void
}) {
  const { t } = useI18n()
  const [total, setTotal] = useState(initialTotal)
  const [count, setCount] = useState('12')
  const [period, setPeriod] = useState('شهري')
  const [years, setYears] = useState('2')
  const [method, setMethod] = useState('كاش')
  const [first, setFirst] = useState(() => (parseDay(startDate) ? startDate.slice(0, 10) : isoDay(new Date())))
  const [error, setError] = useState('')
  const sum = num(total)
  const n = parseInt(count.trim(), 10) || 0
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('astDistributePaymentsAutomatically')}</p>
      <p className="mt-1 text-[12px] leading-relaxed text-sub">{t('astEnterTotalNumberPayments')}</p>
      <div className="mt-3 flex flex-col gap-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('vocabTotalRentAmount')}</span>
          <input inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} className={inputClass} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">{t('vocabNumberPayments')}</span>
            <input
              inputMode="numeric"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">{t('vocabEachPayment')}</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className={inputClass}>
              {Object.keys(DISTRIBUTE_PERIODS).map((o) => (
                <option key={o} value={o}>
                  {t.stored(o)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {DISTRIBUTE_PERIODS[period] === 0 && (
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">{t('vocabEveryHowManyYears')}</span>
            <input
              inputMode="numeric"
              data-testid="auto-years"
              value={years}
              onChange={(e) => setYears(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('astFirstPaymentDate')}</span>
          <input
            type="date"
            value={first}
            onChange={(e) => e.target.value && setFirst(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('vocabCollectionMethod')}</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
            {COLLECT_METHODS.map((o) => (
              <option key={o} value={o}>
                {t.stored(o)}
              </option>
            ))}
          </select>
        </label>
        {n > 0 && sum > 0 && (
          <p className="text-[12.5px] font-extrabold text-brand">
            {n} {t('vocabPayments3')} × {(sum / n).toFixed(2)} —{' '}
            {DISTRIBUTE_PERIODS[period] === 0
              ? `${t('vocabAll2')} ${years.trim()} ${t('delFormYear')}`
              : period === 'شهري'
                ? t('astEveryMonth')
                : t.stored(period)}
          </p>
        )}
        {existing > 0 && (
          <p className="text-[12px] font-bold text-gold-dark">
            {t('webNoteDistributionReplaceRecorded')} ({existing}).
          </p>
        )}
        {error && (
          <p className="rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t.message(error)}</p>
        )}
        <button
          type="button"
          onClick={() => {
            if (sum <= 0) return setError(t('vocabEnterTotalAmount2'))
            if (n < 1 || n > 120) return setError(t('vocabNumberPayments1120'))
            const y = parseInt(years.trim(), 10) || 0
            if (DISTRIBUTE_PERIODS[period] === 0 && (y < 1 || y > 30)) return setError(t('vocabNumberYearsMust1'))
            onDone(distribute(sum, n, period, parseDay(first) ?? new Date(), method, y || 1))
          }}
          className="h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
        >
          {t('astDistributePayments')}
        </button>
      </div>
    </Sheet>
  )
}

/** _askSignature: التوقيع والختم المحفوظان في «المزيد» (من بيانات المستخدم). */
export function SignatureChoice({
  store,
  onClose,
  onPick,
}: {
  store: Record<string, unknown>
  onClose: () => void
  onPick: (sign: boolean, stamp: boolean) => void
}) {
  const { t } = useI18n()
  const strokes = signatureStrokes(store['user_signature_strokes_v1'])
  const stampRaw = typeof store['user_stamp_image_v1'] === 'string' ? (store['user_stamp_image_v1'] as string) : ''
  const hasSign = strokes.length > 0
  const hasStamp = !!stampRaw
  const [sign, setSign] = useState(hasSign)
  const [stamp, setStamp] = useState(hasStamp)
  const [none, setNone] = useState(!hasSign && !hasStamp)
  const chosen = sign || stamp || none
  const option = (title: string, value: boolean, enabled: boolean, onChange: (v: boolean) => void, note?: string) => (
    <button
      type="button"
      disabled={!enabled}
      onClick={() => onChange(!value)}
      className={cn(
        'flex items-center gap-2 rounded-inner border px-3 py-3 text-start text-[13px] font-extrabold',
        value ? 'border-brand text-brand' : 'border-line text-ink',
        !enabled && 'opacity-50',
      )}
    >
      {value ? <CheckSquare className="size-5" /> : <Square className="size-5 text-muted" />}
      {t.stored(title)}
      {note && <span className="text-[11px] font-semibold text-muted">({t.stored(note)})</span>}
    </button>
  )
  const xs = strokes.flat().map((p) => p[0])
  const ys = strokes.flat().map((p) => p[1])
  const box = hasSign
    ? [
        Math.min(...xs) - 4,
        Math.min(...ys) - 4,
        Math.max(...xs) - Math.min(...xs) + 8,
        Math.max(...ys) - Math.min(...ys) + 8,
      ]
    : [0, 0, 1, 1]
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('astHowSaveContract')}</p>
      <div className="mt-3 flex flex-col gap-2">
        {option(
          'بتوقيع إلكتروني',
          sign,
          hasSign,
          (v) => (setSign(v), v && setNone(false)),
          hasSign ? undefined : 'غير مسجَّل في المزيد',
        )}
        {option(
          'بختم إلكتروني',
          stamp,
          hasStamp,
          (v) => (setStamp(v), v && setNone(false)),
          hasStamp ? undefined : 'غير مسجَّل في المزيد',
        )}
        {option('بدون توقيع ولا ختم', none, true, (v) => (setNone(v), v && (setSign(false), setStamp(false))))}
      </div>
      {((sign && hasSign) || (stamp && hasStamp)) && (
        <div className="mt-3 flex h-[100px] gap-2 rounded-inner border border-line bg-white p-2">
          {sign && hasSign && (
            <svg viewBox={box.join(' ')} className="h-full flex-1" preserveAspectRatio="xMidYMid meet">
              {strokes.map((s, i) => (
                <polyline
                  key={i}
                  points={s.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke="#0F1F1C"
                  strokeWidth={Math.max(box[2], box[3]) / 80}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </svg>
          )}
          {stamp && hasStamp && (
            <img
              src={`data:image/png;base64,${stampRaw}`}
              alt={t('astStamp')}
              className="h-full flex-1 object-contain"
            />
          )}
        </div>
      )}
      <button
        type="button"
        disabled={!chosen}
        onClick={() => onPick(sign, stamp)}
        className="mt-4 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {t('authContinue')}
      </button>
    </Sheet>
  )
}
