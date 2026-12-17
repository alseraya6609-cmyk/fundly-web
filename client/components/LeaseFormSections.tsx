// أقسام نموذج عقد الإيجار المرسومة: الحقول والبطاقات والدفعات والملخص المالي والمراجعة.
// تأخذ قيم النموذج وحالته من LeaseFormCtx الذي يبنيه LeaseForm قبل الرسم.

import { type ReactNode } from 'react'
import {
  Bell,
  Ship,
  Calculator,
  Car,
  Edit3,
  FileText,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Shield,
  Trash2,
  User,
  Users,
  Wand2,
  X,
  ListChecks,
} from 'lucide-react'
import { cn } from '@/lib/format'
import { OtherSelect } from '@/components/OtherSelect'
import { type Asset } from '@/lib/data'
import { type PropertyUnit } from '@/lib/propertyWrite'
import {
  ACTIVITY_REMINDERS,
  ACTIVITY_REQUIRED,
  DRIVER_KEY,
  DRIVER_OPTIONS,
  VEHICLE_CONTRACT_FIELDS,
  VEHICLE_REQUIRED,
  VEHICLE_TERMS_FIELDS,
  MARINE_TERMS_FIELDS,
  HOURLY_END_ALERT_KEY,
  HOURLY_END_ALERT_OPTIONS,
  LEGAL_FORMS,
  LICENSE_CLASSES,
  PURPOSES,
  TERM_MODES,
  CONTRACT_FIELDS,
  CONTRACT_REQUIRED,
  K,
  LESSOR_FIELDS,
  METER_GROUPS,
  PROPERTY_FIELDS,
  REP_FIELDS,
  SCOPE_PAYMENTS_ONLY,
  SCOPE_WITH_FEES,
  TENANT_FIELDS,
  UTILITY_PAYERS,
  adminFeeTaxOf,
  adminFeesTaxable,
  includesAdminFees,
  meterCountOf,
  meterLines,
  missingRequired,
  num,
  paymentTaxOf,
  pretty,
  rentTaxable,
  shareText,
  syncEndDate,
  type FieldSpec,
  type Lease,
  type Row,
} from '@/lib/lease'
import { ContractDocsBox } from './ContractDocs'
import { Sheet } from './ui'
import { inputClass } from '@/components/LeaseFormParts'

export type Scope = 'contract' | 'property' | 'lessor' | 'tenant' | 'rep' | 'license'

export const storeOf = (l: Lease, scope: Scope): Row => (scope === 'rep' ? l.representative : (l[scope] as Row))

/** vehicle: عقد تأجير المركبة (_openEquipContractForm) — بيانات المركبة مكان العقار وبلا ممثل، و«شروط التأجير». */
export type VehicleMode = { fields: string[]; values: Row; meta: Row; vehicleClass: string; template?: string }

/** عقد من «قوالب المستندات» (saveAsDocument): يُحفظ مستندًا لا عقد وحدة، وعملته تُختار له. */
export type LeaseDocument = {
  title: string
  prefill: string
  currencies: string[]
  save: (lease: Lease, draft: boolean) => Promise<void>
}

export const DOC_CURRENCY_KEY = 'العملة'

/** ما تحتاجه أجزاء LeaseForm المرسومة خارجه من حالته وقيمه. */
export type LeaseFormCtx = {
  lease: Lease
  vehicle: VehicleMode
  activity: { classOptions: string[]; prefill?: string; branch?: { parent: Asset; count: number } }
  t: (text: string) => string
  update: (fn: (l: Lease) => void) => void
  oldLocked: boolean
  setPicker: React.Dispatch<React.SetStateAction<{ scope: Scope; nameKey: string }>>
  money: (v: number) => string
  setRowEdit: React.Dispatch<
    React.SetStateAction<{ list: 'deposits' | 'payments' | 'adminFees'; index: number | null }>
  >
  withTaxGate: (fees: boolean, then: () => void) => void
  lines: string[]
  setLines: React.Dispatch<React.SetStateAction<string[]>>
  review: { draft: boolean }
  busy: boolean
  setReview: React.Dispatch<React.SetStateAction<{ draft: boolean }>>
  error: string
  save: (markedDraft: boolean) => Promise<void>
  setDistributing: React.Dispatch<React.SetStateAction<boolean>>
  tot: {
    paymentsTotal: number
    depositsTotal: number
    adminFeesTotal: number
    paymentsTax: number
    adminFeesTax: number
    net: number
    tax: number
    gross: number
  }
  payDue: (row: Row) => string
  doc: LeaseDocument
  propertyType: string
  propertyTitle: string
  isMulti: boolean
  chosenList: { key: string; name: string }[]
  unit: PropertyUnit
  unitName: string
  multi: { key: string; name: string }[]
  chosen: string[]
  setChosen: React.Dispatch<React.SetStateAction<string[]>>
  asset: Asset
}

/* ---------- الحقول ---------- */
export function fieldInput(ctx: LeaseFormCtx, scope: Scope, spec: FieldSpec) {
  const { lease, vehicle, activity, t, update, oldLocked } = ctx
  const s = storeOf(lease, scope)
  const required = vehicle
    ? (VEHICLE_REQUIRED[scope] ?? []).includes(spec.key) ||
      (scope !== 'property' && (CONTRACT_REQUIRED[scope] ?? []).includes(spec.key))
    : ((activity ? ACTIVITY_REQUIRED : CONTRACT_REQUIRED)[scope] ?? []).includes(spec.key)
  const label = (
    <span className="text-[12px] font-bold text-sub">
      {t(spec.label)}
      {required && <span className="text-danger"> *</span>}
    </span>
  )
  const set = (value: string) =>
    update((l) => {
      const st = storeOf(l, scope)
      st[spec.key] = value
      if (scope === 'contract' && (spec.key === K.termMode || spec.key === K.startDate)) syncEndDate(st)
    })
  if (spec.options) {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <OtherSelect
          value={s[spec.key] ?? ''}
          options={spec.options}
          onChange={set}
          className={inputClass}
          label={spec.label}
        />
      </label>
    )
  }
  if (spec.time) {
    return (
      <label className="flex flex-col gap-1">
        {label}
        <input type="time" value={s[spec.key] ?? ''} onChange={(e) => set(e.target.value)} className={inputClass} />
      </label>
    )
  }
  if (spec.date) {
    const raw = (s[spec.key] ?? '').slice(0, 10)
    return (
      <label className="flex flex-col gap-1">
        {label}
        <span className="relative">
          <input
            type="date"
            value={/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : ''}
            onChange={(e) => set(e.target.value)}
            className={inputClass}
          />
          {raw && (
            <button
              type="button"
              aria-label={t('مسح')}
              onClick={() => update((l) => void delete storeOf(l, scope)[spec.key])}
              className="absolute top-1/2 left-9 -translate-y-1/2 text-muted hover:text-danger"
            >
              <X className="size-4" />
            </button>
          )}
        </span>
      </label>
    )
  }
  const locked = oldLocked && scope === 'contract' && spec.key === K.oldNo
  return (
    <label className="flex flex-col gap-1">
      {label}
      {spec.multiline ? (
        <textarea
          dir="auto"
          rows={3}
          value={s[spec.key] ?? ''}
          onChange={(e) => set(e.target.value)}
          className={cn(inputClass, 'h-auto min-h-20 py-2.5')}
        />
      ) : (
        <input
          dir="auto"
          readOnly={locked}
          inputMode={spec.numeric ? 'decimal' : undefined}
          value={s[spec.key] ?? ''}
          onChange={(e) => set(e.target.value)}
          className={cn(inputClass, locked && 'bg-[#E6ECEA]')}
        />
      )}
    </label>
  )
}

/** عدد العدادات وتحته لكل عداد رقمه وعلى من. */
export function meterBlock(ctx: LeaseFormCtx, spec: FieldSpec) {
  const { lease, t, update } = ctx
  const [numbersKey, payersKey, numberLabel] = METER_GROUPS[spec.key]
  const s = lease.property
  const count = meterCountOf(s, spec.key)
  const nums = meterLines(s[numbersKey], count)
  const payers = meterLines(s[payersKey], count)
  return (
    <div className="col-span-2 rounded-inner bg-surface p-3">
      <label className="flex flex-col gap-1">
        <span className="text-[12px] font-bold text-sub">{t(spec.label)}</span>
        <input
          inputMode="numeric"
          value={s[spec.key] ?? ''}
          onChange={(e) =>
            update((l) => {
              const value = e.target.value.replace(/[^0-9]/g, '')
              l.property[spec.key] = value
              const n = meterCountOf(l.property, spec.key)
              l.property[numbersKey] = meterLines(l.property[numbersKey], n).join('\n')
              l.property[payersKey] = meterLines(l.property[payersKey], n).join('\n')
            })
          }
          className={inputClass}
        />
      </label>
      {nums.map((value, i) => (
        <div key={i} className="mt-2 grid grid-cols-2 gap-2">
          <input
            dir="auto"
            value={value}
            placeholder={`${t(numberLabel)}${count > 1 ? ` ${i + 1}` : ''}`}
            onChange={(e) =>
              update((l) => {
                const lines = meterLines(l.property[numbersKey], meterCountOf(l.property, spec.key))
                lines[i] = e.target.value
                l.property[numbersKey] = lines.join('\n')
              })
            }
            className={inputClass}
          />
          <select
            value={UTILITY_PAYERS.includes(payers[i]) ? payers[i] : ''}
            onChange={(e) =>
              update((l) => {
                const lines = meterLines(l.property[payersKey], meterCountOf(l.property, spec.key))
                lines[i] = e.target.value
                l.property[payersKey] = lines.join('\n')
              })
            }
            className={inputClass}
          >
            <option value="">{t('على من')}</option>
            {UTILITY_PAYERS.map((o) => (
              <option key={o} value={o}>
                {t(o)}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  )
}

/** التذكير: مدد ثابتة أو مخصص — لا يظهر في العقد. */
export function reminderField(ctx: LeaseFormCtx, key: string, inContract = false) {
  const { t, lease, update } = ctx
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] font-bold text-sub">{t('التذكير')}</span>
      <select
        data-testid={inContract ? 'lease-end-reminder' : undefined}
        value={
          ACTIVITY_REMINDERS.includes((inContract ? lease.contract : lease.license)[key] ?? '')
            ? (inContract ? lease.contract : lease.license)[key]
            : ''
        }
        onChange={(e) => update((l) => void ((inContract ? l.contract : l.license)[key] = e.target.value))}
        className={inputClass}
      >
        <option value="">—</option>
        {ACTIVITY_REMINDERS.map((o) => (
          <option key={o} value={o}>
            {t(o)}
          </option>
        ))}
      </select>
      <span className="text-[10.5px] font-semibold text-muted">{t('لا يظهر في العقد')}</span>
    </label>
  )
}

export function card(ctx: LeaseFormCtx, title: string, Icon: typeof User, body: ReactNode, action?: ReactNode) {
  const { t } = ctx
  return (
    <div className="mb-3 rounded-card border border-line bg-white p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="h-[18px] w-1 rounded-full bg-gold" />
        <Icon className="size-4 text-brand" />
        <p className="min-w-0 flex-1 text-[14.5px] font-extrabold text-title">{t(title)}</p>
        {action}
      </div>
      {body}
    </div>
  )
}

// تذكير نهاية عقد العقار والمركبة: مدة ثابتة أو «مخصص» بالأيام، ويظهر في «المتابعة والتذكير».
export function renderEndReminderCard(ctx: LeaseFormCtx) {
  const { lease } = ctx
  return card(
    ctx,
    'تذكير نهاية العقد',
    Bell,
    <div className="grid grid-cols-2 gap-2.5">
      {reminderField(ctx, K.leaseReminder, true)}
      {(lease.contract[K.leaseReminder] ?? '') === 'مخصص' ? (
        fieldInput(ctx, 'contract', { key: K.leaseReminderDays, label: 'عدد الأيام قبل الانتهاء', numeric: true })
      ) : (
        <span />
      )}
    </div>,
  )
}

export function section(
  ctx: LeaseFormCtx,
  title: string,
  Icon: typeof User,
  scope: Scope,
  fields: FieldSpec[],
  nameKey?: string,
) {
  const { setPicker, t } = ctx
  return card(
    ctx,
    title,
    Icon,
    <div className="grid grid-cols-2 gap-2.5">
      {fields.map((spec) =>
        scope === 'property' && METER_GROUPS[spec.key] ? (
          <div key={spec.key} className="col-span-2">
            {meterBlock(ctx, spec)}
          </div>
        ) : (
          <div
            key={spec.key}
            className={
              spec.multiline || spec.key === K.name || spec.key === K.lessorCapacity || spec.key === K.repName
                ? 'col-span-2'
                : ''
            }
          >
            {fieldInput(ctx, scope, spec)}
          </div>
        ),
      )}
    </div>,
    nameKey ? (
      <button
        type="button"
        onClick={() => setPicker({ scope, nameKey })}
        className="flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-[11.5px] font-extrabold text-brand"
      >
        <Users className="size-3.5" />
        {t('جلب من الأفراد')}
      </button>
    ) : undefined,
  )
}

/* ---------- الضريبة ---------- */
export function taxBox(ctx: LeaseFormCtx, fees: boolean) {
  const { lease, t, update } = ctx
  const enabled = fees ? adminFeesTaxable(lease) : rentTaxable(lease)
  const rateKey = fees ? K.adminFeesTaxRate : K.taxRate
  return (
    <div className="mb-3 flex items-center gap-3 rounded-inner bg-surface px-3 py-2">
      <span className="text-[13px] font-extrabold text-title">{t('الضريبة')}</span>
      {enabled && (
        <span className="flex items-center gap-1">
          <input
            inputMode="decimal"
            value={lease.contract[rateKey] ?? ''}
            placeholder="0"
            onChange={(e) => update((l) => void (l.contract[rateKey] = e.target.value))}
            className="h-9 w-20 rounded-field border border-line bg-white px-2 text-center text-[13px] font-bold outline-none focus:border-gold"
          />
          <span className="text-[12px] font-bold text-sub">%</span>
        </span>
      )}
      <span className="flex-1" />
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t('الضريبة')}
        onClick={() =>
          update((l) => void (l.contract[fees ? K.adminFeesTaxable : K.rentTaxable] = enabled ? 'لا' : 'نعم'))
        }
        className={cn('relative h-6 w-11 rounded-full transition', enabled ? 'bg-brand' : 'bg-line')}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
            enabled ? 'start-[22px]' : 'start-0.5',
          )}
        />
      </button>
    </div>
  )
}

export function line(ctx: LeaseFormCtx, label: string, value: number, strong = false) {
  const { t, money } = ctx
  return (
    <div
      className={cn(
        'flex justify-between gap-2 text-[12.5px]',
        strong ? 'font-extrabold text-title' : 'font-bold text-sub',
      )}
    >
      <span>{t(label)}</span>
      <span dir="ltr">{money(value)}</span>
    </div>
  )
}

export function netAndGross(ctx: LeaseFormCtx, net: number, tax: number) {
  return (
    <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
      {line(ctx, 'الإجمالي بدون ضريبة', net, tax <= 0)}
      {tax > 0 && (
        <>
          {line(ctx, 'الضريبة', tax)}
          {line(ctx, 'الإجمالي بضريبة', net + tax, true)}
        </>
      )}
    </div>
  )
}

export function rowsCard(
  ctx: LeaseFormCtx,
  o: {
    title: string
    Icon: typeof User
    list: 'deposits' | 'payments' | 'adminFees'
    addLabel: string
    lines: (row: Row) => string[]
    header?: ReactNode
    footer?: ReactNode
    headerAction?: ReactNode
    taxGate?: boolean
  },
) {
  const { lease, t, setRowEdit, update, withTaxGate } = ctx
  const rows = lease[o.list]
  return card(
    ctx,
    o.title,
    o.Icon,
    <div>
      {o.header}
      {rows.length === 0 && <p className="mb-2 text-[12px] text-muted">{t('لا توجد بيانات حالياً')}</p>}
      {rows.map((row, i) => (
        <div key={i} className="mb-2 flex items-start gap-2 rounded-inner bg-surface px-3 py-2">
          <div className="min-w-0 flex-1">
            {o.lines(row).map((text, j) => (
              <p
                key={j}
                dir="auto"
                className={j === 0 ? 'text-[13px] font-extrabold text-title' : 'text-[11.5px] font-semibold text-sub'}
              >
                {text}
              </p>
            ))}
          </div>
          <button
            type="button"
            aria-label={t('تعديل')}
            onClick={() => setRowEdit({ list: o.list, index: i })}
            className="text-brand"
          >
            <Pencil className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t('حذف')}
            onClick={() => update((l) => void l[o.list].splice(i, 1))}
            className="text-danger"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          o.taxGate === undefined
            ? setRowEdit({ list: o.list, index: null })
            : withTaxGate(o.taxGate, () => setRowEdit({ list: o.list, index: null }))
        }
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-field border border-dashed border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
      >
        <Plus className="size-4" />
        {t(o.addLabel)}
      </button>
      {o.footer}
    </div>,
    o.headerAction,
  )
}

export function renderActivityCards(ctx: LeaseFormCtx) {
  const { lease, activity, t, lines, setLines } = ctx
  return (
    <>
      {card(
        ctx,
        'بيانات عقد الإيجار',
        FileText,
        <div className="grid grid-cols-2 gap-2.5">
          {fieldInput(ctx, 'contract', { key: K.newNo, label: 'رقم العقد الجديد' })}
          {fieldInput(ctx, 'contract', { key: K.oldNo, label: 'رقم العقد المنتهي' })}
          {fieldInput(ctx, 'contract', { key: K.termMode, label: 'نمط مدة الإيجار', options: TERM_MODES })}
          {fieldInput(ctx, 'contract', { key: K.purpose, label: 'الغرض من الإيجار', options: PURPOSES })}
          {fieldInput(ctx, 'contract', { key: K.startDate, label: 'تاريخ بداية العقد', date: true })}
          {fieldInput(ctx, 'contract', { key: K.endDate, label: 'تاريخ نهاية العقد', date: true })}
          {reminderField(ctx, K.leaseReminder)}
          {(lease.license[K.leaseReminder] ?? '') === 'مخصص' ? (
            fieldInput(ctx, 'license', { key: K.leaseReminderDays, label: 'عدد الأيام قبل الانتهاء', numeric: true })
          ) : (
            <span />
          )}
        </div>,
      )}
      {card(
        ctx,
        'بيانات الرخصة',
        Shield,
        <div className="grid grid-cols-2 gap-2.5">
          <div className="col-span-2">{fieldInput(ctx, 'license', { key: K.tradeName, label: 'الاسم التجاري' })}</div>
          <div className="col-span-2">
            {fieldInput(ctx, 'license', { key: K.activityLocation, label: 'موقع النشاط' })}
          </div>
          {fieldInput(ctx, 'license', {
            key: K.activityClass,
            label: 'تصنيف النشاط',
            options: [
              ...activity.classOptions,
              ...((lease.license[K.activityClass] ?? '') &&
              !activity.classOptions.includes(lease.license[K.activityClass])
                ? [lease.license[K.activityClass]]
                : []),
            ],
          })}
          {fieldInput(ctx, 'license', { key: K.legalForm, label: 'الشكل القانوني', options: LEGAL_FORMS })}
          {fieldInput(ctx, 'license', { key: K.licenseNo, label: 'رقم الرخصة التجارية' })}
          {fieldInput(ctx, 'license', { key: K.licenseIssue, label: 'تاريخ الإصدار', date: true })}
          {fieldInput(ctx, 'license', { key: K.licenseEnd, label: 'تاريخ الانتهاء', date: true })}
          {reminderField(ctx, K.licenseReminder)}
          {(lease.license[K.licenseReminder] ?? '') === 'مخصص' && (
            <>
              <span />
              {fieldInput(ctx, 'license', {
                key: K.licenseReminderDays,
                label: 'عدد الأيام قبل الانتهاء',
                numeric: true,
              })}
            </>
          )}
          {fieldInput(ctx, 'license', { key: K.chamber, label: 'عضوية الغرفة' })}
          {fieldInput(ctx, 'license', { key: K.licenseClass, label: 'فئة الرخصة', options: LICENSE_CLASSES })}
          <div className="col-span-2 flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">{t('الأنشطة التجارية')}</span>
            <div className="flex flex-col gap-1.5 rounded-inner bg-surface p-2">
              {lines.map((value, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-5 text-[12px] font-extrabold text-muted">{i + 1}.</span>
                  <input
                    dir="auto"
                    value={value}
                    onChange={(e) => setLines((x) => x.map((v, j) => (j === i ? e.target.value : v)))}
                    className="h-10 flex-1 rounded-field bg-white px-3 text-[13px] font-bold text-title outline-none focus:ring-1 focus:ring-gold"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setLines((x) => [...x, ''])}
                className="flex items-center gap-1 self-start text-[12px] font-extrabold text-brand"
              >
                <Plus className="size-4" />
                {t('المزيد')}
              </button>
            </div>
          </div>
          {fieldInput(ctx, 'license', { key: K.capital, label: 'رأس المال', numeric: true })}
        </div>,
      )}
    </>
  )
}

export function renderReviewSheet(ctx: LeaseFormCtx) {
  const { review, busy, setReview, t, lease, error, save } = ctx
  return (
    review && (
      <Sheet open onClose={() => (busy ? undefined : setReview(null))}>
        <p className="text-[17px] font-extrabold text-title">{t('مراجعة العقد قبل الحفظ')}</p>
        {lease.payments.length > 0 && (
          <div className="mt-3 rounded-inner bg-brand-soft p-3">
            <p className="text-[12.5px] font-extrabold text-brand">
              {t('الدفعات الإيجارية')} ({lease.payments.length})
            </p>
            {lease.payments.map((row, i) => (
              <p key={i} dir="auto" className="text-[12px] leading-relaxed text-ink">
                {[
                  row[K.paymentFee] || t('دفعة'),
                  row[K.paymentAmount] || '0',
                  (row[K.paymentDue] ?? '') && pretty(row[K.paymentDue]),
                  (row[K.collectMethod] ?? '') && t(row[K.collectMethod]),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ))}
          </div>
        )}
        {(missingRequired(lease).length > 0 || review.draft) && (
          <p className="mt-3 rounded-inner bg-gold/10 px-3 py-2 text-[12px] font-bold leading-relaxed text-gold-dark">
            {missingRequired(lease).length
              ? `${t('سيُحفظ العقد كمسودة لوجود حقول إلزامية لم تُعبّأ:')} ${missingRequired(lease)
                  .map((m) => t(m))
                  .join('، ')}.`
              : t('سيُحفظ العقد كمسودة كما اخترت.')}
          </p>
        )}
        {/* عناوين الأقسام («— بيانات … —») أغمق وأثقل من سطورها. */}
        <div
          dir="auto"
          data-testid="lease-review"
          className="mt-3 max-h-[42vh] overflow-y-auto whitespace-pre-wrap rounded-inner border border-line bg-white p-3 text-[12px] leading-relaxed text-ink"
        >
          {shareText(lease)
            .split('\n')
            .map((line, i) =>
              line.startsWith('— ') && line.endsWith(' —') ? (
                <p key={i} className="mt-1 text-[13.5px] font-black text-brand-deep">
                  {line.slice(2, -2)}
                </p>
              ) : (
                <p key={i}>{line || '\u00a0'}</p>
              ),
            )}
        </div>
        {error && (
          <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{error}</p>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setReview(null)}
            className="h-12 flex-1 rounded-field border border-line text-[13px] font-extrabold text-ink"
          >
            {t('رجوع للتعديل')}
          </button>
          {(missingRequired(lease).length > 0 || review.draft) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => save(true)}
              className="flex h-12 flex-1 items-center justify-center gap-1 rounded-field border border-gold text-[13px] font-extrabold text-gold-dark"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {t('احفظ كمسودة')}
            </button>
          )}
          <button
            type="button"
            disabled={busy || missingRequired(lease).length > 0 || review.draft}
            onClick={() => save(false)}
            className="flex h-12 flex-1 items-center justify-center gap-1 rounded-field bg-brand text-[13px] font-extrabold text-white disabled:bg-[#D5DBDA] disabled:text-[#8C9A97]"
          >
            {busy && !review.draft && <Loader2 className="size-4 animate-spin" />}
            {t('تأكيد الحفظ')}
          </button>
        </div>
      </Sheet>
    )
  )
}

export function renderLeaseCards(ctx: LeaseFormCtx) {
  const { activity, vehicle, lease, t, update } = ctx
  return activity ? (
    renderActivityCards(ctx)
  ) : vehicle ? (
    <>
      {card(
        ctx,
        'بيانات عقد الإيجار',
        FileText,
        <div className="grid grid-cols-2 gap-2.5">
          {[
            ...VEHICLE_CONTRACT_FIELDS,
            // الإيجار بالساعات: تنبيه عند الانتهاء أو قبله.
            ...((lease.contract[K.termMode] ?? '').trim() === 'بالساعات'
              ? [
                  {
                    key: HOURLY_END_ALERT_KEY,
                    label: 'تنبيه انتهاء الإيجار',
                    options: HOURLY_END_ALERT_OPTIONS,
                  },
                ]
              : []),
          ].map((spec) => (
            <div key={spec.key} className={spec.key === K.termMode ? 'col-span-2' : ''}>
              {fieldInput(ctx, 'contract', spec)}
            </div>
          ))}
        </div>,
        // بسائق أو بدون سائق بجانب العنوان (_driverPicker).
        <select
          aria-label={t('بسائق أو بدون سائق')}
          value={lease.contract[DRIVER_KEY] ?? ''}
          onChange={(e) => update((l) => void (l.contract[DRIVER_KEY] = e.target.value))}
          className={cn(
            'h-8 rounded-full border px-2 text-[11.5px] font-extrabold outline-none',
            (lease.contract[DRIVER_KEY] ?? '') ? 'border-brand bg-brand-soft text-brand' : 'border-danger text-danger',
          )}
        >
          <option value="">{t('بسائق أو بدون سائق')} *</option>
          {DRIVER_OPTIONS.map((o) => (
            <option key={o} value={o}>
              {t(o)}
            </option>
          ))}
        </select>,
      )}
      {renderEndReminderCard(ctx)}
      {section(
        ctx,
        'بيانات المركبة',
        Car,
        'property',
        vehicle.fields.map((k) => ({ key: k, label: k })),
      )}
    </>
  ) : (
    <>
      {section(ctx, 'بيانات عقد الإيجار', FileText, 'contract', CONTRACT_FIELDS)}
      {renderEndReminderCard(ctx)}
      {section(
        ctx,
        'بيانات العقار',
        Landmark,
        'property',
        PROPERTY_FIELDS.map((f) =>
          f.key === 'مساحة العين' && (lease.property[K.areaUnit] ?? '').trim() && lease.property[K.areaUnit] !== 'م²'
            ? { ...f, label: `مساحة العين (${lease.property[K.areaUnit]})` }
            : f,
        ),
      )}
    </>
  )
}

export function renderPaymentsCard(ctx: LeaseFormCtx) {
  const { withTaxGate, setDistributing, t, money, tot, lease, payDue, update } = ctx
  return rowsCard(ctx, {
    title: 'مبالغ دفعات الإيجار *',
    Icon: Landmark,
    list: 'payments',
    addLabel: 'تسجيل دفعة',
    taxGate: false,
    headerAction: (
      <button
        type="button"
        onClick={() => withTaxGate(false, () => setDistributing(true))}
        className="flex items-center gap-1 text-[12px] font-extrabold text-brand"
      >
        <Wand2 className="size-4" />
        {t('توزيع تلقائي')}
      </button>
    ),
    header: (
      <div className="mb-3">
        {taxBox(ctx, false)}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-inner bg-surface px-3 py-2">
            <p className="text-[11px] font-bold text-muted">{t('قيمة عقد الإيجار')}</p>
            <p className="text-[14px] font-extrabold text-title">{money(tot.paymentsTotal)}</p>
          </div>
          <div className="rounded-inner bg-surface px-3 py-2">
            <p className="text-[11px] font-bold text-muted">{t('عدد الدفعات')}</p>
            <p className="text-[14px] font-extrabold text-title">{lease.payments.length}</p>
          </div>
        </div>
        <p className="mt-1.5 text-[11px] font-semibold text-muted">
          {t('القيمة والعدد يُحسبان تلقائيًا من الدفعات التي تسجّلها.')}
        </p>
      </div>
    ),
    lines: (row) => {
      const amount = num(row[K.paymentAmount])
      const tax = paymentTaxOf(lease, row)
      return [
        (row[K.paymentFee] ?? '').trim() || t('دفعة'),
        `${t('المبلغ')} ${amount.toFixed(2)} + ${t('الضريبة')} ${tax.toFixed(2)} = ${t('الإجمالي')} ${(amount + tax).toFixed(2)}`,
        payDue(row),
      ]
    },
    footer: (
      <>
        {netAndGross(ctx, tot.paymentsTotal, tot.paymentsTax)}
        <textarea
          dir="auto"
          rows={1}
          placeholder={t('ملاحظات')}
          value={lease.contract[K.paymentsNote] ?? ''}
          onChange={(e) => update((l) => void (l.contract[K.paymentsNote] = e.target.value))}
          className={cn(inputClass, 'mt-2 h-auto min-h-11 py-2.5')}
        />
      </>
    ),
  })
}

export function renderHeaderCard(ctx: LeaseFormCtx) {
  const { doc, t, lease, update, propertyType, propertyTitle, isMulti, chosenList, unit, activity, unitName, vehicle } =
    ctx
  return doc ? (
    <div className="mb-3 rounded-card border border-line bg-white p-4">
      <label className="flex flex-col gap-1">
        <span className="text-[12px] font-bold text-sub">{t('العملة')}</span>
        <select
          value={lease.contract[DOC_CURRENCY_KEY] ?? ''}
          onChange={(e) => update((l) => void (l.contract[DOC_CURRENCY_KEY] = e.target.value))}
          className={inputClass}
        >
          <option value="">—</option>
          {doc.currencies.map((c) => (
            <option key={c} value={c}>
              {t(c)}
            </option>
          ))}
        </select>
      </label>
    </div>
  ) : (
    <div className="mb-3 flex items-center gap-3 rounded-card border border-line bg-white p-4">
      <FileText className="size-6 text-brand" />
      <div className="min-w-0">
        <p dir="auto" className="text-[14px] font-extrabold text-title">
          {[propertyType && t(propertyType), propertyTitle].filter(Boolean).join(' / ')}
        </p>
        {isMulti ? (
          <p dir="auto" className="text-[12.5px] font-bold text-sub">
            {chosenList.length
              ? `${t('الوحدات:')} ${chosenList.map((u) => u.name).join('، ')}`
              : t('عقد متعدد الوحدات')}
          </p>
        ) : unit ? (
          <p dir="auto" className="text-[12.5px] font-bold text-sub">
            {unit.type ? `${t(unit.type)} / ${unit.name}` : `${t('الوحدة')}: ${unit.name}`}
          </p>
        ) : activity && unitName ? (
          <p dir="auto" className="text-[12.5px] font-bold text-sub">
            {t('النشاط')}: {unitName}
          </p>
        ) : vehicle && unitName ? (
          <p dir="auto" className="text-[12.5px] font-bold text-sub">
            {t('المركبة')}: {unitName}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function renderFinancialSummary(ctx: LeaseFormCtx) {
  const { t, lease, update, tot, money } = ctx
  return card(
    ctx,
    'الملخص المالي للعقد *',
    Calculator,
    <div>
      <p className="mb-2 text-[12.5px] font-extrabold text-title">{t('محتوى العقد *')}</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {[SCOPE_PAYMENTS_ONLY, SCOPE_WITH_FEES].map((option) => {
          const selected = (lease.contract[K.contractScope] ?? '').trim() === option
          return (
            <button
              key={option}
              type="button"
              onClick={() => update((l) => void (l.contract[K.contractScope] = option))}
              className={cn(
                'rounded-inner border px-3 py-2.5 text-start text-[12px] font-extrabold',
                selected ? 'border-brand bg-brand/5 text-brand' : 'border-line text-ink',
              )}
            >
              {t(option)}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[
          ['الدفعات الإيجارية', tot.paymentsTotal, tot.paymentsTax, 'قيمة الدفعات'],
          ...(includesAdminFees(lease)
            ? [['الرسوم الإدارية', tot.adminFeesTotal, tot.adminFeesTax, 'قيمة الرسوم']]
            : []),
        ].map(([label, net, tax, netLabel]) => (
          <div key={String(label)} className="flex flex-col gap-1 rounded-inner bg-surface p-3 text-center">
            <p className="text-[12px] font-extrabold text-brand">{t(String(label))}</p>
            <p className="text-[11px] text-muted">{t(String(netLabel))}</p>
            <p className="text-[13px] font-bold">{money(Number(net))}</p>
            <p className="text-[11px] text-muted">{t('قيمة الضريبة')}</p>
            <p className="text-[13px] font-bold">{money(Number(tax))}</p>
            <p className="text-[11px] text-muted">{t('الإجمالي')}</p>
            <p className="text-[14px] font-extrabold text-title">{money(Number(net) + Number(tax))}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-1">
        {line(ctx, 'إجمالي المبلغ', tot.gross, true)}
        {tot.depositsTotal > 0 && line(ctx, 'التأمين (مسترد، خارج الإجمالي)', tot.depositsTotal)}
      </div>
    </div>,
  )
}

export function renderDepositsCard(ctx: LeaseFormCtx) {
  const { t, tot } = ctx
  return rowsCard(ctx, {
    title: 'قيمة التأمين على العين',
    Icon: Shield,
    list: 'deposits',
    addLabel: 'تسجيل تأمين',
    lines: (row) => {
      const receipt = row['رقم الإيصال'] ?? ''
      const first = `${row[K.depositAmount] ?? '0'} · ${t(row[K.collectMethod] ?? '')}`
      if ((row[K.collectMethod] ?? '') === 'شيك') {
        const no = (row[K.paymentCheque] ?? '').trim()
        const date = (row[K.paymentChequeDate] ?? '').trim()
        return [
          first,
          [
            no && `${t('شيك رقم')} ${no}`,
            date ? `${t('تاريخ الشيك:')} ${pretty(date)}` : t('بلا تاريخ'),
            receipt && `${t('إيصال رقم')} ${receipt}`,
          ]
            .filter(Boolean)
            .join(' · '),
        ]
      }
      const date = row['تاريخ تحصيل التأمين'] ?? ''
      return [
        first,
        `${t('تاريخ التحصيل:')} ${date ? pretty(date) : t('غير محدد')}${receipt ? ` · ${t('إيصال رقم')} ${receipt}` : ''}`,
      ]
    },
    footer: (
      <>
        <div className="mt-2">{line(ctx, 'مجموع التأمين', tot.depositsTotal, true)}</div>
        <p className="mt-1 text-[11px] font-semibold leading-relaxed text-muted">
          {t('مبلغ مُحتجز يُرد عند انتهاء العقد بعد خصم ما يستحق — لا ضريبة عليه ولا يدخل في قيمة العقد.')}
        </p>
      </>
    ),
  })
}

export function renderBody(ctx: LeaseFormCtx) {
  const { isMulti, multi, chosen, setChosen, t, activity, vehicle, asset, lease, update, tot } = ctx
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      {renderHeaderCard(ctx)}
      {isMulti &&
        card(
          ctx,
          'اختر الوحدات المشمولة بالعقد *',
          Landmark,
          <div>
            <div className="flex flex-wrap gap-2">
              {multi!.map((u) => {
                const on = chosen.includes(u.key)
                return (
                  <button
                    key={u.key}
                    type="button"
                    onClick={() => setChosen((x) => (on ? x.filter((k) => k !== u.key) : [...x, u.key]))}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-[12.5px] font-extrabold',
                      on ? 'border-brand bg-brand/15 text-brand' : 'border-line text-ink',
                    )}
                  >
                    <span dir="auto">{u.name}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[11.5px] font-semibold leading-relaxed text-muted">
              {t(
                'اختر وحدتين على الأقل. الدفعات والتأمين تُسجَّل على أول وحدة مختارة، والإيجار السنوي يُوزَّع على الوحدات بالتساوي.',
              )}
            </p>
          </div>,
          <span className="text-[13px] font-extrabold text-brand">{chosen.length}</span>,
        )}
      {renderLeaseCards(ctx)}
      {section(ctx, 'بيانات المؤجر', Landmark, 'lessor', LESSOR_FIELDS, K.name)}
      {section(ctx, 'بيانات المستأجر', User, 'tenant', TENANT_FIELDS, K.name)}
      {!activity && !vehicle && section(ctx, 'بيانات ممثل المستأجر', User, 'rep', REP_FIELDS, K.repName)}
      {vehicle && section(ctx, 'شروط التأجير', ListChecks, 'contract', VEHICLE_TERMS_FIELDS)}
      {vehicle?.vehicleClass === 'مركبات بحرية' &&
        section(ctx, 'بيانات تأجير المركبة البحرية', Ship, 'contract', MARINE_TERMS_FIELDS)}
      {/* مستندات العقار/المركبة (شروطك مثلًا) تُختار وتُرفق بالعقد. */}
      {asset && (
        <ContractDocsBox
          assetId={asset.id}
          label={
            vehicle
              ? vehicle.vehicleClass === 'مركبات بحرية'
                ? 'مستندات المركبة البحرية'
                : 'مستندات المركبة البرية'
              : 'مستندات العقار'
          }
          value={lease.contract[K.attachedDocs] ?? ''}
          onChange={(v) =>
            update((l) => {
              if (v.trim()) l.contract[K.attachedDocs] = v
              else delete l.contract[K.attachedDocs]
            })
          }
        />
      )}
      {renderDepositsCard(ctx)}
      {renderPaymentsCard(ctx)}
      {rowsCard(ctx, {
        title: 'مبالغ رسوم إدارية',
        Icon: Edit3,
        list: 'adminFees',
        addLabel: 'تسجيل رسم إداري',
        taxGate: true,
        header: taxBox(ctx, true),
        lines: (row) => {
          const tax = adminFeeTaxOf(lease, row)
          const due = row[K.adminFeeDue] ?? ''
          const method = row[K.collectMethod] ?? ''
          const who = row['على من'] ?? ''
          const receipt = row['رقم الإيصال'] ?? ''
          return [
            `${t(row[K.adminFeeType] ?? 'رسم')} · ${row[K.adminFeeAmount] ?? '0'}${tax > 0 ? ` + ${t('ضريبة')} ${tax.toFixed(2)}` : ''}`,
            `${t('الاستحقاق:')} ${due ? pretty(due) : t('غير محدد')}${method ? ` · ${t(method)}` : ''}${who ? ` · ${t('يتحمّلها')} ${t(who)}` : ''}${receipt ? ` · ${t('إيصال')} ${receipt}` : ''}`,
          ]
        },
        footer: (
          <>
            {netAndGross(ctx, tot.adminFeesTotal, tot.adminFeesTax)}
            <p className="mt-1 text-[11px] font-semibold leading-relaxed text-muted">
              {t(
                'تُدفع مرة واحدة عند التوقيع، وخارج قيمة الإيجار — لأن الإيجار مبلغ متكرر يُقسَّط، والرسم حدث واحد لا يتكرر.',
              )}
            </p>
          </>
        ),
      })}
      {renderFinancialSummary(ctx)}
      <div className="mb-3 rounded-card border border-line bg-white p-4">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('ملاحظات على العقد')}</span>
          <textarea
            dir="auto"
            rows={3}
            value={lease.note}
            onChange={(e) => update((l) => void (l.note = e.target.value))}
            className={cn(inputClass, 'h-auto min-h-20 py-2.5')}
          />
        </label>
      </div>
    </div>
  )
}
