import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Loader2,
  Paperclip,
  Plus,
  X,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { revealField } from '@/lib/reveal'
import { cn } from '@/lib/format'
import { errorText } from '@/lib/supabase'
import { useSession } from '@/lib/session'
import { useCurrency, useStore, type Entry } from '@/lib/data'
import { publicName } from '@/lib/requestsWrite'
import { PERSONAL_GROUPS } from '@/lib/catalog'
import {
  ADD_MENU,
  ADD_OTHER,
  APP_ONLY_TYPES,
  CUSTODY_APPROVAL_LABEL,
  CUSTODY_APPROVAL_NONE,
  CUSTODY_APPROVAL_REQUIRED,
  CUSTODY_ID_LABEL,
  CUSTOM,
  DEBT_ID_LABEL,
  REQUESTER_LABEL,
  FORMS,
  LEGACY_STATUSES,
  LEAD_DAYS,
  LEAD_HOURS,
  addMonthsClamped,
  createEntry,
  initialValues,
  installmentCount,
  isValidFnd,
  isVisible,
  nameForFnd,
  normalizeFnd,
  optionsOf,
  parseDmy,
  savedInstallments,
  splitEqually,
  subcategoriesFor,
  updateEntry,
  updateLegacyEntry,
  legacyEditableKeys,
  validate,
  validateLegacy,
  type LegacyValues,
  type EntryForm,
  type FormField,
  type Installment,
  type Values,
  addDocument,
} from '@/lib/personalWrite'
import { Sheet } from './ui'
import { Confirm } from './Confirm'
import { GeoFieldButton, PlaceModes } from './PlaceModes'
import { FndOrNicknameField, PeoplePickSheet } from './FndPick'
import { AttachmentPreview, namedFile } from '@/components/DocName'

const GEO_FIELD = 'الموقع الجغرافي'
/** نماذج فيها «الحقول الإضافية» (keepAdditional في التطبيق). */
const FOLD_FORMS = new Set(['أدوية', 'كلمات سر', 'دين / قرض / سلفة', 'مستند'])
const PLACES_FORM = 'مواقع وأماكن'
const PLACE_LINK = 'الموقع أو الرابط'

/*
  إضافة وتعديل في «أنا» — نموذج التطبيق نفسه (_openFinancialEntryForm):
  الحقول وترتيبها وخياراتها، وإظهار التكرار والتذكير حسب مفاتيحهما،
  والتصنيف الرئيسي مع الفرعي، و«+ إضافة أخرى» و«مخصص» بخانة لكتابة القيمة.
*/

const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

/** يوم/شهر/سنة ← سنة-شهر-يوم لحقل التاريخ في المتصفح. */
function toInputDate(value: string) {
  const p = value.split('/')
  if (p.length !== 3) return ''
  const [d, m, y] = p.map((x) => parseInt(x, 10))
  if ([d, m, y].some(Number.isNaN)) return ''
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
function fromInputDate(value: string) {
  if (!value) return ''
  const [y, m, d] = value.split('-').map((x) => parseInt(x, 10))
  return `${d}/${m}/${y}`
}

function Label({ field, children }: { field: FormField; children: React.ReactNode }) {
  const { t } = useI18n()
  return (
    <label className={cn('flex flex-col gap-1', !field.half && 'col-span-2')}>
      <span className="text-[12px] font-bold text-sub">
        {t.stored(field.display || field.label)}
        {field.required && <span className="text-danger"> *</span>}
      </span>
      {children}
    </label>
  )
}

function FieldInput({
  form,
  field,
  values,
  custom,
  set,
  setCustom,
}: {
  form: EntryForm
  field: FormField
  values: Values
  custom: Values
  set: (label: string, value: string) => void
  setCustom: (label: string, value: string) => void
}) {
  const { t } = useI18n()
  const value = values[field.label] ?? ''

  // عنوان قسم داخل النموذج (مثل «تفاصيل الرعاية» في الأدوية).
  if (field.kind === 'header') {
    return <p className="col-span-2 mt-1 text-[13px] font-extrabold text-title">{t.stored(field.label)}</p>
  }

  if (field.kind === 'toggle') {
    const on = value === 'نعم'
    return (
      <div className="col-span-2 flex h-12 items-center justify-between gap-3 rounded-field bg-field px-3">
        <span className="text-[13px] font-extrabold text-ink">{t.stored(field.label)}</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => {
            set(field.label, on ? '' : 'نعم')
            // كالتطبيق: إيقاف المفتاح يمسح التكرار.
            if (on && 'التكرار' in values) set('التكرار', '')
          }}
          className={cn('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-brand-mid' : 'bg-hairline')}
        >
          <span
            className={cn(
              'absolute top-1 size-5 rounded-full bg-white shadow transition-all',
              on ? 'start-6' : 'start-1',
            )}
          />
        </button>
      </div>
    )
  }

  if (field.label === 'التصنيف الرئيسي') {
    const options = field.options ?? []
    const mainCustom = !!value && !options.includes(value)
    const typing = mainCustom || value === ADD_OTHER
    const sub = values['التصنيف الفرعي'] ?? ''
    const subs = subcategoriesFor(form.label, value)
    const subCustom = !!sub && !subs.includes(sub)
    return (
      <>
        <Label field={field}>
          <select
            value={typing ? ADD_OTHER : value}
            onChange={(e) => {
              set(field.label, e.target.value === ADD_OTHER ? ADD_OTHER : e.target.value)
              set('التصنيف الفرعي', '')
            }}
            className={inputClass}
          >
            <option value="">{t('astChoose')}</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {t.stored(o)}
              </option>
            ))}
            {field.allowCustom && <option value={ADD_OTHER}>{t.stored(ADD_OTHER)}</option>}
          </select>
          {typing && (
            <input
              className={cn(inputClass, 'mt-2')}
              value={value === ADD_OTHER ? '' : value}
              placeholder={t('commonCategory')}
              onChange={(e) => set(field.label, e.target.value || ADD_OTHER)}
            />
          )}
        </Label>
        {value && value !== ADD_OTHER && (
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">
              {t('vocabSubcategory')}
              {form.label === 'غرامة' && <span className="text-danger"> *</span>}
            </span>
            <select
              value={subCustom || sub === ADD_OTHER ? ADD_OTHER : sub}
              onChange={(e) => set('التصنيف الفرعي', e.target.value)}
              className={inputClass}
            >
              <option value="">{t('alarmNone')}</option>
              {subs.map((o) => (
                <option key={o} value={o}>
                  {t.stored(o)}
                </option>
              ))}
              {field.allowCustom && <option value={ADD_OTHER}>{t.stored(ADD_OTHER)}</option>}
            </select>
            {(subCustom || sub === ADD_OTHER) && (
              <input
                className={cn(inputClass, 'mt-2')}
                value={sub === ADD_OTHER ? '' : sub}
                placeholder={t('commonCategory')}
                onChange={(e) => set('التصنيف الفرعي', e.target.value || ADD_OTHER)}
              />
            )}
          </label>
        )}
      </>
    )
  }

  if (field.kind === 'select') {
    const options = optionsOf(field)
    const needsCustom = [ADD_OTHER, CUSTOM, LEAD_HOURS, LEAD_DAYS, 'أخرى'].includes(value)
    const reminder = ['تذكيرات', 'تذكير', 'التذكيرات'].includes(field.label)
    const placeholder =
      value === LEAD_HOURS
        ? 'كم ساعة قبل الموعد؟'
        : reminder || value === LEAD_DAYS
          ? 'كم يومًا قبل الموعد؟'
          : value === 'أخرى'
            ? `${t('vocabEnter2')} ${t.stored(field.display || field.label)}`
            : t.stored(field.display || field.label)
    return (
      <Label field={field}>
        <select
          value={options.includes(value) ? value : ''}
          onChange={(e) => set(field.label, e.target.value)}
          className={inputClass}
        >
          <option value="">{field.hint ? t.stored(field.hint) : t('astChoose')}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {t.stored(o)}
            </option>
          ))}
        </select>
        {needsCustom && (
          <input
            className={cn(inputClass, 'mt-2')}
            inputMode={reminder || field.label === 'وقت التذكير' ? 'numeric' : undefined}
            value={custom[field.label] ?? ''}
            placeholder={t.stored(placeholder)}
            onChange={(e) => setCustom(field.label, e.target.value)}
          />
        )}
      </Label>
    )
  }

  if (field.kind === 'multiline') {
    return (
      <Label field={field}>
        <textarea
          rows={3}
          value={value}
          placeholder={field.hint && field.hint !== '#auto' ? t.stored(field.hint) : undefined}
          onChange={(e) => set(field.label, e.target.value)}
          className={cn(inputClass, 'h-auto py-3')}
        />
      </Label>
    )
  }

  if (field.kind === 'date') {
    return (
      <Label field={field}>
        <input
          type="date"
          value={toInputDate(value)}
          onChange={(e) => set(field.label, fromInputDate(e.target.value))}
          className={inputClass}
        />
      </Label>
    )
  }

  if (field.kind === 'time') {
    return (
      <Label field={field}>
        <input type="time" value={value} onChange={(e) => set(field.label, e.target.value)} className={inputClass} />
      </Label>
    )
  }

  // «الموقع الجغرافي»: زر في آخر الحقل يجلب الموقع الحالي (_fetchCurrentLocation).
  if (field.label === GEO_FIELD) {
    return (
      <Label field={field}>
        <span className="relative block">
          <input
            dir="auto"
            value={value}
            placeholder={field.hint ? t.stored(field.hint) : undefined}
            onChange={(e) => set(field.label, e.target.value)}
            className={cn(inputClass, 'pe-11')}
          />
          <GeoFieldButton filled={!!value.trim()} onValue={(v) => set(field.label, v)} />
        </span>
      </Label>
    )
  }

  return (
    <Label field={field}>
      <input
        type={field.kind === 'secret' ? 'password' : 'text'}
        autoComplete={field.kind === 'secret' ? 'new-password' : 'off'}
        inputMode={field.kind === 'number' ? 'decimal' : undefined}
        dir={field.kind === 'number' || field.kind === 'secret' ? 'ltr' : 'auto'}
        value={value}
        placeholder={field.hint ? t.stored(field.hint) : undefined}
        onChange={(e) => set(field.label, e.target.value)}
        className={inputClass}
      />
    </Label>
  )
}

/** يجلب اسم صاحب الرقم التعريفي إن كان صحيحًا (fundly_name_by_fnd). */
function useFndName(raw: string, me: string, onName: (name: string) => void) {
  const [found, setFound] = useState('')
  const latest = useRef(onName)
  latest.current = onName
  // عند فتح التعديل لا يُستبدل الاسم المحفوظ؛ يُجلب عند تغيير الرقم فقط.
  const initial = useRef(raw)
  useEffect(() => {
    const id = normalizeFnd(raw)
    setFound('')
    if (!isValidFnd(id) || id === me) return
    let alive = true
    nameForFnd(id).then((name) => {
      if (!alive || !name) return
      setFound(name)
      if (raw !== initial.current) latest.current(name)
    })
    return () => {
      alive = false
    }
  }, [raw, me])
  return found
}

/** الدين: الرقم التعريفي أو اسم المستخدم للطرف الآخر (اختياري) — يجلب اسمه
    إلى «الطرف الآخر» إن كان فارغًا، و«جلب من الأفراد» يكتب الاسم والرقم. */
function DebtIdField({
  field,
  values,
  set,
}: {
  field: FormField
  values: Values
  set: (l: string, v: string) => void
}) {
  const value = values[field.label] ?? ''
  const nameRef = useRef(values['اسم الجهة'] ?? '')
  nameRef.current = values['اسم الجهة'] ?? ''
  const { t } = useI18n()
  const [picking, setPicking] = useState(false)
  return (
    <div className="col-span-2 flex flex-col gap-1">
      <FndOrNicknameField
        testId="debt-party-fnd"
        value={value}
        onChange={(fnd) => set(field.label, fnd)}
        onName={(name) => {
          if (!nameRef.current.trim()) set('اسم الجهة', name)
        }}
      />
      <button
        type="button"
        data-testid="debt-party-people"
        onClick={() => setPicking(true)}
        className="h-10 self-start rounded-field border border-brand px-3 text-[12.5px] font-extrabold text-brand"
      >
        {t('delFormFromPeople')}
      </button>
      <PeoplePickSheet
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(name, fnd) => {
          if (name) set('اسم الجهة', name)
          if (fnd) set(field.label, fnd)
        }}
      />
    </div>
  )
}

/** العهدة: المستلم برقمه التعريفي واسمه، واعتماد المصروفات (التطبيق: اسم المستلم). */
function CustodyRecipient({
  values,
  set,
  me,
}: {
  values: Values
  set: (l: string, v: string) => void
  me: { fnd: string; name: string }
}) {
  const { t } = useI18n()
  const id = values[CUSTODY_ID_LABEL] ?? ''
  const found = useFndName(id, me.fnd, (name) => set('اسم المستلم', name))
  const approval = (values[CUSTODY_APPROVAL_LABEL] ?? '') === CUSTODY_APPROVAL_REQUIRED
  return (
    <div className="col-span-2 flex flex-col gap-2">
      <span className="text-[12.5px] font-extrabold text-title">
        {t('salaryRecipient')}
        <span className="text-danger"> *</span>
      </span>
      {/* الرقم التعريفي أو اسم المستخدم في سطر واحد (واحد منهما). */}
      <FndOrNicknameField
        testId="custody-holder-fnd"
        value={id}
        onChange={(fnd) => set(CUSTODY_ID_LABEL, fnd)}
        onName={(name) => set('اسم المستلم', name)}
        fndLabel={t('syncFnd')}
        nickLabel={t('fndUsername')}
      />
      {/* اسم صاحب الرقم يظهر تحت الخانتين؛ رقم جديد بلا اسم: يُكتب مرة. */}
      {found
        ? null
        : isValidFnd(normalizeFnd(id)) && (
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-bold text-sub">
                {t('vocabRecipientName')}
                <span className="text-danger"> *</span>
              </span>
              <input
                dir="auto"
                value={values['اسم المستلم'] ?? ''}
                placeholder={t('persNewIdEnterName')}
                onChange={(e) => set('اسم المستلم', e.target.value)}
                className={inputClass}
              />
            </label>
          )}
      <p className="text-[11px] leading-relaxed text-muted">{t('persRecipientLinkedCustodyTheir')}</p>
      <div
        className={cn(
          'flex items-center gap-3 rounded-inner border px-3 py-2',
          approval ? 'border-brand-mid bg-brand-soft' : 'border-hairline bg-white',
        )}
      >
        <div className="flex-1">
          <p className="text-[12.5px] font-extrabold text-title">{t('persExpensesNeedCustodyOwner')}</p>
          <p className="text-[11px] leading-relaxed text-sub">
            {approval ? t('persEveryExpenseRecipientSends') : t('persRecipientExpensesDeductedCustody')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={approval}
          onClick={() => set(CUSTODY_APPROVAL_LABEL, approval ? CUSTODY_APPROVAL_NONE : CUSTODY_APPROVAL_REQUIRED)}
          className={cn(
            'relative h-7 w-12 shrink-0 rounded-full transition-colors',
            approval ? 'bg-brand-mid' : 'bg-hairline',
          )}
        >
          <span
            className={cn(
              'absolute top-1 size-5 rounded-full bg-white shadow transition-all',
              approval ? 'start-6' : 'start-1',
            )}
          />
        </button>
      </div>
    </div>
  )
}

/** القسط: التقسيم بالتساوي ثم خانة لكل قسط بتاريخه ومبلغه. */
function InstallmentsTable({
  rows,
  equalSplit,
  unit,
  onToggle,
  onChange,
}: {
  rows: Installment[]
  equalSplit: boolean
  unit: string
  onToggle: (on: boolean) => void
  onChange: (rows: Installment[], manualAmount: boolean) => void
}) {
  const { t } = useI18n()
  if (!rows.length) return null
  function setDate(i: number, value: string) {
    const next = rows.map((r) => ({ ...r }))
    next[i].date = value
    const picked = parseDmy(value)
    // الخانات الفارغة بعده تُملأ شهريًا ويمكن تغيير أي منها.
    if (picked)
      for (let j = i + 1; j < next.length; j++)
        if (!next[j].date.trim()) next[j].date = dmyOf(addMonthsClamped(picked, j - i))
    onChange(next, false)
  }
  return (
    <div className="col-span-2 flex flex-col gap-2">
      <div className="flex h-12 items-center justify-between gap-3 rounded-field bg-field px-3">
        <span className="text-[13px] font-extrabold text-ink">{t('persSplitInstallmentsEqually')}</span>
        <button
          type="button"
          role="switch"
          aria-checked={equalSplit}
          onClick={() => onToggle(!equalSplit)}
          className={cn(
            'relative h-7 w-12 rounded-full transition-colors',
            equalSplit ? 'bg-brand-mid' : 'bg-hairline',
          )}
        >
          <span
            className={cn(
              'absolute top-1 size-5 rounded-full bg-white shadow transition-all',
              equalSplit ? 'start-6' : 'start-1',
            )}
          />
        </button>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="flex h-12 w-16 shrink-0 items-center justify-center gap-1 rounded-inner bg-brand-soft text-[11.5px] font-extrabold text-brand">
            <CalendarDays className="size-3.5" />
            {t('vocabInstallment')} {i + 1}
          </span>
          <input
            type="date"
            aria-label={`${t('vocabInstallmentDate')} ${i + 1}`}
            value={toInputDate(r.date)}
            onChange={(e) => setDate(i, fromInputDate(e.target.value))}
            className={inputClass}
          />
          <div className="relative w-full">
            <input
              dir="ltr"
              inputMode="decimal"
              aria-label={`${t('commonAmount')} ${i + 1}`}
              value={r.amount}
              onChange={(e) => {
                const next = rows.map((x) => ({ ...x }))
                next[i].amount = e.target.value
                onChange(next, true)
              }}
              className={cn(inputClass, 'pr-14')}
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-bold text-muted">
              {t.stored(unit)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

const dmyOf = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`

function FormBody({
  form,
  entry,
  prefill,
  link,
  newCourse = false,
  copyFrom,
  medicineNumber,
  onDone,
}: {
  form: EntryForm
  entry?: Entry
  prefill?: Values
  link?: Record<string, string>
  /** بدء عهدة جديدة / كورس جديد على [entry] نفسه. */
  newCourse?: boolean
  /** دواء آخر من نفس الوصفة: يُنسخ منه، ويُحفظ سجلًا جديدًا. */
  copyFrom?: Entry
  /** رقم الدواء في الوصفة: «دواء آخر (رقم 2)». */
  medicineNumber?: number
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const currency = useCurrency()
  const qc = useQueryClient()
  const { profile } = useSession()
  const store = useStore()
  const me = { fnd: profile?.fnd_id ?? '', name: publicName(store.data, profile?.display_name ?? '') }
  const start = useMemo(() => {
    const init = initialValues(form, entry ?? copyFrom, currency, { newCourse, sameVisit: !entry && !!copyFrom })
    // القيم المعبّأة مسبقًا (من تفاصيل فرد) لحقول النموذج وحدها.
    if (!entry && prefill) for (const [k, v] of Object.entries(prefill)) if (k in init.values) init.values[k] = v
    // «مقدم الطلب» في الدين الجديد: الاسم الظاهر للآخرين، ويُعدَّل.
    if (!entry && REQUESTER_LABEL in init.values && !init.values[REQUESTER_LABEL])
      init.values[REQUESTER_LABEL] = me.name
    return init
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, entry, copyFrom, newCourse, currency, prefill])
  const [values, setValues] = useState<Values>(start.values)
  const [custom, setCustomState] = useState<Values>(start.custom)
  const [extraOpen, setExtraOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  // مرفقات إضافية بجانب الأول (كالتطبيق): تُحفظ في «مرفقات إضافية».
  const [moreFiles, setMoreFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')

  const set = (label: string, value: string) => setValues((v) => ({ ...v, [label]: value }))
  const setCustom = (label: string, value: string) => setCustomState((v) => ({ ...v, [label]: value }))

  // القسط: الخانات بعدد الأقساط (حتى 120)، والمبالغ بالتساوي ما لم يُعدَّل أحدها.
  const isInstallment = form.label === 'قسط'
  const [instStore, setInstStore] = useState<Installment[]>(() => savedInstallments(entry, 120))
  const [equalSplit, setEqualSplit] = useState(String(entry?.details?.['تقسيم القسط بالتساوي'] ?? '') !== 'لا')
  const count = isInstallment ? installmentCount(values['عدد الأقساط'] ?? '') : 0
  const visibleRows = instStore.slice(0, count)
  const installments = equalSplit ? splitEqually(values['المبلغ الإجمالي'] ?? '', visibleRows) : visibleRows
  const extras = {
    me,
    installments: isInstallment ? installments : undefined,
    equalSplit,
    link: entry ? undefined : link,
    newCourse: !!entry && newCourse,
    prescriptionOf: entry ? undefined : copyFrom,
  }
  const isCustody = form.label === 'عهدة مالية'

  function ask() {
    // المستند: إرفاقه إلزامي (كالتطبيق).
    const problem =
      validate(form, values, custom, { me: me.fnd, installments: extras.installments }) ??
      (form.label === 'مستند' && !file && !entry?.attachment_url ? 'أرفق المستند' : null)
    setError(problem ?? '')
    revealField(problem)
    if (!problem) {
      setSaveError('')
      setConfirming(true)
    }
  }

  async function save() {
    setBusy(true)
    setSaveError('')
    try {
      let created: Entry | null = null
      if (entry) await updateEntry(entry, form, values, custom, currency, file, extras)
      else created = await createEntry(form, values, custom, currency, file, extras)
      const target = entry ?? created
      if (target) for (const more of moreFiles) await addDocument(target, more)
      await qc.invalidateQueries({ queryKey: ['personal'] })
      setConfirming(false)
      onDone(
        !entry
          ? 'تم الحفظ بنجاح'
          : newCourse
            ? isCustody
              ? 'بدأت عهدة جديدة، والسابقة في السجل'
              : 'بدأ كورس جديد، والسابق في السجل'
            : 'تم حفظ التعديل بنجاح',
      )
    } catch (e) {
      setSaveError(errorText(e) || 'تعذّر الحفظ. تحقّق من الإنترنت ثم حاول مجددًا.')
    } finally {
      setBusy(false)
    }
  }

  const fields = form.fields.filter((f) => isVisible(f, values) || f.label === 'التصنيف الرئيسي')
  // «الحقول الإضافية» (مستطيل يُفتح بالسهم وبجانبه عدد ما أُضيف): الأدوية وكلمات السر والدين والمستند.
  const foldForm = FOLD_FORMS.has(form.label)
  const mainFields = foldForm ? fields.filter((f) => f.isPrimary) : fields
  const extraFields = foldForm ? fields.filter((f) => !f.isPrimary) : []
  const extraFilled = extraFields.filter(
    (f) => !['', 'بلا تذكير', 'لا'].includes((values[f.label] ?? '').trim()),
  ).length

  const renderField = (field: FormField) =>
    form.label === 'عهدة مالية' && field.label === 'اسم المستلم' ? (
      <CustodyRecipient key={field.label} values={values} set={set} me={me} />
    ) : field.label === DEBT_ID_LABEL ? (
      <DebtIdField key={field.label} field={field} values={values} set={set} />
    ) : (
      <span key={field.label} className="contents">
        <FieldInput form={form} field={field} values={values} custom={custom} set={set} setCustom={setCustom} />
        {isInstallment && field.label === 'عدد الأقساط' && (
          <InstallmentsTable
            rows={installments}
            equalSplit={equalSplit}
            unit={(values['العملة'] ?? '').trim() || currency}
            onToggle={(on) => {
              // إيقاف التقسيم يُبقي المبالغ الظاهرة لتعديلها.
              if (!on) setInstStore((all) => [...installments, ...all.slice(installments.length)])
              setEqualSplit(on)
            }}
            onChange={(rows, manual) => {
              setInstStore((all) => [...rows, ...all.slice(rows.length)])
              if (manual) setEqualSplit(false)
            }}
          />
        )}
      </span>
    )

  return (
    <div>
      <p className="text-[18px] font-extrabold text-title">
        {entry && newCourse
          ? isCustody
            ? t('persStartNewCustody')
            : t('persStartNewCourse')
          : entry
            ? `${t('menuEditData')} ${t.stored(form.label)}`
            : copyFrom
              ? `${t('vocabAnotherMedicine')} (${t('astNumber')} ${medicineNumber ?? 2})`
              : `${t('commonAdd')} ${t.stored(form.label)}`}
      </p>
      <p className="mt-0.5 text-[12px] text-muted">{t.stored(form.subtitle)}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {form.label === PLACES_FORM && <PlaceModes personal onValue={(value) => set(PLACE_LINK, value)} />}
        {mainFields.map(renderField)}
        {foldForm && extraFields.length > 0 && (
          <>
            <button
              type="button"
              data-testid="extra-fields"
              onClick={() => setExtraOpen(!extraOpen)}
              className="col-span-2 flex h-12 items-center gap-2 rounded-field bg-surface px-3 text-start text-[13.5px] font-extrabold text-title hover:bg-line/60"
            >
              <span className="flex-1">
                {t('vocabAdditionalFields')}
                {extraFilled > 0 ? ` (${extraFilled})` : ''}
              </span>
              {extraOpen ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
            </button>
            {extraOpen && extraFields.map(renderField)}
          </>
        )}
        {file && <AttachmentPreview file={file} onRemove={() => setFile(null)} onRename={setFile} />}
        {moreFiles.map((f, i) => (
          <AttachmentPreview
            key={`${i}-${f.name}`}
            file={f}
            onRemove={() => setMoreFiles((x) => x.filter((_, j) => j !== i))}
            onRename={(nf) => setMoreFiles((x) => x.map((y, j) => (j === i ? nf : y)))}
          />
        ))}
        {(file || entry?.attachment_url) && (
          <label
            data-testid="add-extra-attachment"
            className="col-span-2 flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-field text-[13px] font-extrabold text-brand hover:bg-brand-soft"
          >
            <Plus className="size-4" />
            {t('persAddAnotherAttachment')}
            <input
              type="file"
              className="hidden"
              accept="image/*,application/pdf"
              onChange={async (e) => {
                const picked = e.target.files?.[0]
                e.target.value = ''
                const named = await namedFile(picked)
                if (named) setMoreFiles((x) => [...x, named])
              }}
            />
          </label>
        )}
        <label className="col-span-2 flex h-12 cursor-pointer items-center justify-center gap-2 rounded-field border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft">
          <Paperclip className="size-4" />
          <span className="truncate">
            {file || entry?.attachment_url ? t('persReplaceAttachment') : t('shrAttachDocument')}
          </span>
          <input
            type="file"
            className="hidden"
            accept="image/*,application/pdf"
            onChange={async (e) => {
              const picked = e.target.files?.[0]
              e.target.value = ''
              const named = await namedFile(picked)
              if (named) setFile(named)
            }}
          />
        </label>
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {error
            .split('|')
            .map((part) => t.stored(part))
            .join(' ')}
        </p>
      )}
      <button
        type="button"
        onClick={ask}
        className="mt-5 flex h-13 w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark"
      >
        {entry ? t('delFormSaveEdit') : t('commonSave')}
      </button>
      <Confirm
        open={confirming}
        title={
          entry && newCourse
            ? isCustody
              ? t('persStartNewCustody')
              : t('persStartNewCourse')
            : entry
              ? t('shrConfirmChanges')
              : t('pplConfirmSave')
        }
        message={
          entry && newCourse
            ? isCustody
              ? t('persNewCustodyStartCurrent')
              : t('persNewCourseStartCurrent')
            : entry
              ? t('webSaveChanges')
              : t('webSaveData')
        }
        busy={busy}
        error={saveError}
        onConfirm={() => save()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}

const isoOfDmy = (value: string) => {
  const d = parseDmy(value)
  return d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : ''
}
const dmyOfIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y && m && d ? `${d}/${m}/${y}` : ''
}

/** نوع قديم بلا نموذج: «تعديل الالتزام» العام بالاسم والمبلغ والاستحقاق والحالة والبيانات (_openEditForm). */
function LegacyForm({ entry, onDone }: { entry: Entry; onDone: (message: string) => void }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const keys = useMemo(() => legacyEditableKeys(entry), [entry])
  const due = entry.due_date ? String(entry.due_date).slice(0, 10) : ''
  const [v, setV] = useState<LegacyValues>(() => ({
    title: entry.title ?? '',
    amount: String(Math.round(Number(entry.amount) || 0)),
    dueDate: due ? dmyOfIso(due) : '',
    status: entry.status || 'نشطة',
    details: Object.fromEntries(keys.map((k) => [k, String(entry.details?.[k] ?? '')])),
  }))
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  const statuses = LEGACY_STATUSES.includes(v.status) ? LEGACY_STATUSES : [v.status, ...LEGACY_STATUSES]
  const input =
    'h-11 w-full rounded-field bg-field px-3 text-[13px] text-title outline-none ring-1 ring-line focus:ring-2 focus:ring-gold'

  async function save() {
    setBusy(true)
    setSaveError('')
    try {
      await updateLegacyEntry(entry, v)
      await qc.invalidateQueries({ queryKey: ['personal'] })
      setConfirming(false)
      onDone('تم حفظ التعديل بنجاح')
    } catch (e) {
      setSaveError(errorText(e) || 'تعذر تحديث الالتزام. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="text-[18px] font-extrabold text-title">{t('persEditCommitment')}</p>
      <p className="mt-0.5 text-[12px] text-muted">{t('persUpdateDetailsThenSave')}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="col-span-2 block">
          <span className="mb-1 block text-[12px] font-bold text-body">{t('vocabCommitmentName')}</span>
          <input dir="auto" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-bold text-body">{t('commonAmount')}</span>
          <input
            inputMode="decimal"
            dir="ltr"
            value={v.amount}
            onChange={(e) => setV({ ...v, amount: e.target.value })}
            className={input}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-bold text-body">{t('delInDueDate')}</span>
          <input
            type="date"
            value={isoOfDmy(v.dueDate)}
            onChange={(e) => setV({ ...v, dueDate: dmyOfIso(e.target.value) })}
            className={input}
          />
        </label>
        <label className="col-span-2 block">
          <span className="mb-1 block text-[12px] font-bold text-body">{t('commonStatus')}</span>
          <select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })} className={input}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {t.stored(s)}
              </option>
            ))}
          </select>
        </label>
        {keys.length > 0 && (
          <p className="col-span-2 mt-1 text-[13px] font-extrabold text-title">{t('persCommitmentDetails')}</p>
        )}
        {keys.map((k) => (
          <label key={k} className="col-span-2 block">
            <span className="mb-1 block text-[12px] font-bold text-body">{t.stored(k)}</span>
            {k.includes('ملاحظ') ? (
              <textarea
                dir="auto"
                rows={3}
                value={v.details[k]}
                onChange={(e) => setV({ ...v, details: { ...v.details, [k]: e.target.value } })}
                className="w-full rounded-field bg-field px-3 py-2 text-[13px] text-title outline-none ring-1 ring-line focus:ring-2 focus:ring-gold"
              />
            ) : (
              <input
                dir="auto"
                value={v.details[k]}
                onChange={(e) => setV({ ...v, details: { ...v.details, [k]: e.target.value } })}
                className={input}
              />
            )}
          </label>
        ))}
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.stored(error)}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          const problem = validateLegacy(v)
          setError(problem ?? '')
          revealField(problem)
          if (!problem) {
            setSaveError('')
            setConfirming(true)
          }
        }}
        className="mt-5 flex h-13 w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t('delFormSaveEdit')}
      </button>
      <Confirm
        open={confirming}
        title={t('shrConfirmChanges')}
        message={t('webSaveChanges')}
        busy={busy}
        error={saveError}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}

/** إضافة: اختيار النوع ثم نموذجه. تعديل: نموذج السجل مباشرة. */
export function PersonalEditor({
  open,
  entry,
  startType,
  prefill,
  link,
  newCourse = false,
  onClose,
  onSaved,
}: {
  open: boolean
  entry?: Entry
  startType?: string
  prefill?: Values
  link?: Record<string, string>
  /** «بدء عهدة جديدة» / «بدء كورس جديد» على [entry]. */
  newCourse?: boolean
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { t, dir } = useI18n()
  const { hidden } = useSession()
  const [type, setType] = useState<string | null>(null)
  useEffect(() => {
    if (open) setType(entry ? entry.entry_type : (startType ?? null))
  }, [open, entry, startType])
  const form = type ? FORMS[type] : null
  const Back = dir === 'rtl' ? ChevronRight : ChevronLeft
  // الفئات التي أخفتها الإدارة لا تُعرض للإضافة.
  const menu = ADD_MENU.filter((c) => {
    const label = PERSONAL_GROUPS.find((g) => g.key === c.group)?.label ?? c.title
    return !hidden.has(`category:personal:${label}`)
  })

  return (
    <Sheet open={open} onClose={onClose}>
      {entry && !FORMS[entry.entry_type] ? (
        <LegacyForm key={entry.id} entry={entry} onDone={onSaved} />
      ) : form ? (
        <>
          {!entry && !startType && (
            <button
              type="button"
              onClick={() => setType(null)}
              className="mb-2 flex items-center gap-1 text-[12px] font-bold text-brand"
            >
              <Back className="size-4" />
              {t('webChooseAnotherType')}
            </button>
          )}
          <FormBody
            key={`${type}-${entry?.id ?? 'new'}-${newCourse}`}
            form={form}
            entry={entry}
            prefill={prefill}
            link={link}
            newCourse={newCourse}
            onDone={onSaved}
          />
        </>
      ) : (
        <div>
          <p className="text-[18px] font-extrabold text-title">{t('vocabAddCommitment')}</p>
          <div className="mt-4 flex flex-col gap-4">
            {menu.map((c) => (
              <div key={c.group}>
                <p className="text-[13px] font-extrabold text-title">{t.stored(c.title)}</p>
                <p className="text-[11px] text-muted">{t.stored(c.subtitle)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {c.types.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setType(tp)}
                      className="flex h-10 items-center gap-1.5 rounded-inner border border-line bg-white px-3 text-[13px] font-bold text-ink hover:border-brand hover:text-brand"
                    >
                      <Plus className="size-4" />
                      {t.stored(tp)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {APP_ONLY_TYPES.length > 0 && (
            <p className="mt-5 rounded-inner bg-surface px-4 py-3 text-[12px] text-sub">
              {t('webCurrentlyAppOnly')} {APP_ONLY_TYPES.map((x) => t.stored(x)).join('، ')}
            </p>
          )}
        </div>
      )}
    </Sheet>
  )
}
