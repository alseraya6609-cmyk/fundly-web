import { useState } from 'react'
import { Building2, ChevronLeft, ClipboardList, Printer, Wrench } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useCurrency, type UnitContract, type UnitPayment } from '@/lib/data'
import { date, money } from '@/lib/format'
import { contractNumber, decodeLease } from '@/lib/lease'
import { contractNumberOf } from '@/lib/contractState'
import { payNameOf } from '@/lib/leaseActions'
import { unitKey, type PropertyUnit } from '@/lib/propertyWrite'
import { payStatusLabel } from './UnitReceipt'
import { leasePrintTitle, useLeasePrint } from './LeasePrint'
import { InfoRow, Sheet } from './ui'

/*
  صفحة العقار كما في التطبيق (projects_activities_screen.dart):
  - _MultiUnitContractPage: العقد متعدد الوحدات صفحة واحدة ببياناته ووحداته
    ودفعاته، و«إدارة الإيجار» تفتح الوحدة الرئيسية للعقد.
  - _openAssetFollowUpBox: «ما يحتاج متابعة» — مستحقات، مستندات، عقود،
    وحدات تحت صيانة، وكل بند يفتح مكانه.
  - _unitMaintRows: صيانة الوحدة محفوظة في بياناتها («سجل الصيانة»).
*/

export const MAINT_OPEN = 'تحت الصيانة'

/** _unitMaintRows + _maintenanceCompat */
export function unitMaintRows(unit: PropertyUnit): Record<string, string>[] {
  const raw = unit.extras?.['سجل الصيانة'] ?? ''
  if (!raw) return []
  try {
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list
      .filter((x) => x && typeof x === 'object')
      .map((x) => {
        const e: Record<string, string> = {}
        for (const [k, v] of Object.entries(x as Record<string, unknown>)) e[k] = v == null ? '' : String(v)
        const pick = (key: string, old: string) => ((e[key] ?? '').trim() ? e[key] : (e[old] ?? ''))
        return {
          ...e,
          الوصف: pick('الوصف', 'وصف العطل'),
          المبلغ: pick('المبلغ', 'التكلفة'),
          'الشركة المنفذة': pick('الشركة المنفذة', 'الفني / المقاول'),
          التاريخ: pick('التاريخ', 'تاريخ التنفيذ'),
        }
      })
  } catch {
    return []
  }
}

export const maintIsOpen = (e: Record<string, string>) => (e['حالة الصيانة'] ?? '') === MAINT_OPEN
export const unitMaintOpen = (u: PropertyUnit) => unitMaintRows(u).some(maintIsOpen)
export const unitLabel = (u: PropertyUnit) => u.name || u.unitNumber || ''

/** صفوف «صيانة الوحدات» (المفتوحة أولًا) في قسم صيانة العقار. */
export function UnitMaintList({ units, onOpenUnit }: { units: PropertyUnit[]; onOpenUnit: (u: PropertyUnit) => void }) {
  const { t } = useI18n()
  const currency = useCurrency()
  const rows = units
    .flatMap((u) => unitMaintRows(u).map((e) => ({ u, e })))
    .sort((a, b) => (maintIsOpen(a.e) ? 0 : 1) - (maintIsOpen(b.e) ? 0 : 1))
  if (!rows.length) return null
  return (
    <div data-testid="unit-maint-list">
      <p className="mb-1.5 text-[12.5px] font-extrabold text-gold-dark">{t('astUnitsMaintenance')}</p>
      <div className="flex flex-col gap-2">
        {rows.map(({ u, e }, i) => (
          <button
            key={i}
            type="button"
            data-testid="unit-maint-row"
            onClick={() => onOpenUnit(u)}
            className="card-inner flex items-center gap-2 px-3 py-2 text-start hover:ring-1 hover:ring-brand"
          >
            <Wrench className={`size-4 shrink-0 ${maintIsOpen(e) ? 'text-gold-dark' : 'text-brand'}`} />
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block text-[12.5px] font-extrabold text-title">
                {[
                  unitLabel(u),
                  e['الوصف'] || t('astMaintenance'),
                  e['المبلغ'] ? `${e['المبلغ']} ${t.stored(currency)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span dir="auto" className="block text-[11px] text-muted">
                {[maintIsOpen(e) ? t.stored(MAINT_OPEN) : '', e['التاريخ'], e['الشركة المنفذة']]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <ChevronLeft className="size-4 shrink-0 text-muted ltr:rotate-180" />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ===== العقد متعدد الوحدات ===== */

export type UnitGroup = { key: string; contracts: UnitContract[]; units: PropertyUnit[] }

/** الوحدات التي يجمعها عقد واحد (group_key) — وحدتان فأكثر. */
export function unitGroups(
  units: PropertyUnit[],
  contractOf: (u: PropertyUnit) => UnitContract | undefined,
): UnitGroup[] {
  const map = new Map<string, UnitGroup>()
  for (const u of units) {
    const c = contractOf(u)
    const key = (c?.group_key ?? '').trim()
    if (!c || !key) continue
    const g = map.get(key) ?? { key, contracts: [], units: [] }
    g.contracts.push(c)
    g.units.push(u)
    map.set(key, g)
  }
  return [...map.values()].filter((g) => g.units.length > 1)
}

const remainingOf = (p: UnitPayment) => Math.max(0, (Number(p.amount_due) || 0) - (Number(p.amount_paid) || 0))

/** الدفعات على عقود المجموعة (بلا الملغاة)، مرتبة بالاستحقاق. */
export function groupPayments(group: UnitGroup, payments: UnitPayment[]) {
  const ids = new Set(group.contracts.map((c) => c.id))
  return payments
    .filter((p) => ids.has(p.contract_id) && p.status !== 'cancelled')
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
}

/** الوحدة الرئيسية للعقد: التي عليها الدفعات، وإلا الأولى. */
export function mainUnitOf(group: UnitGroup, payments: UnitPayment[]) {
  const i = group.contracts.findIndex((c) => payments.some((p) => p.contract_id === c.id))
  return group.units[i < 0 ? 0 : i]
}

export function MultiUnitCard({ group, onOpen }: { group: UnitGroup; onOpen: () => void }) {
  const { t } = useI18n()
  const c = group.contracts[0]
  return (
    <button
      type="button"
      data-testid="multi-unit-card"
      onClick={onOpen}
      className="card-inner flex w-full items-center gap-2 px-3 py-2.5 text-start ring-1 ring-brand/30 hover:ring-brand"
    >
      <Building2 className="size-4 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-extrabold text-title">
          {t('astMultiUnitContract')} · {group.units.length} {t('vocabUnits2')}
        </span>
        <span dir="auto" className="block truncate text-[11px] text-muted">
          {[c.tenant_name ?? '', group.units.map(unitLabel).join('، ')].filter(Boolean).join(' · ')}
        </span>
      </span>
      <ChevronLeft className="size-4 shrink-0 text-muted ltr:rotate-180" />
    </button>
  )
}

const STATUS_TEXT: Record<string, string> = {
  active: 'نشط',
  expired: 'منتهي',
  pending: 'مسودة',
  late: 'متأخر',
  ended: 'منتهي',
  cancelled: 'ملغى',
}

export function MultiUnitSheet({
  assetId,
  title,
  group,
  payments,
  onClose,
  onOpenUnit,
  onManage,
}: {
  assetId: string
  title: string
  group: UnitGroup
  payments: UnitPayment[]
  onClose: () => void
  onOpenUnit: (u: PropertyUnit) => void
  onManage: (u: PropertyUnit) => void
}) {
  const { t } = useI18n()
  const currency = useCurrency()
  const leasePrint = useLeasePrint()
  const list = groupPayments(group, payments)
  const main = mainUnitOf(group, list)
  const mainContract = group.contracts[group.units.indexOf(main)] ?? group.contracts[0]
  const printLease = Object.keys(decodeLease(mainContract.notes).contract).length
    ? decodeLease(mainContract.notes)
    : null
  const total = list.reduce((s, p) => s + (Number(p.amount_due) || 0), 0)
  const paid = list.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0)
  const yearly = group.contracts.reduce((s, c) => s + (Number(c.annual_rent) || 0), 0)
  const head = (text: string) => (
    <p className="mt-4 mb-1.5 text-[13px] font-extrabold text-gold-dark">{t.stored(text)}</p>
  )
  const tile = (label: string, value: number) => (
    <div className="rounded-inner bg-surface px-3 py-2">
      <p className="text-[11px] font-bold text-muted">{t.stored(label)}</p>
      <p className="text-[13.5px] font-extrabold text-title">{money(value, t.stored(currency))}</p>
    </div>
  )
  return (
    <Sheet open onClose={onClose}>
      <div data-testid="multi-unit-sheet">
        <p className="text-[12px] font-bold text-brand">{t('astMultiUnitContract')}</p>
        <h2 dir="auto" className="text-[19px] font-extrabold text-title">
          {title}
        </h2>
        {head('بيانات العقد')}
        <div className="rounded-inner border border-line px-3">
          <InfoRow
            label={t('vocabContractNumber')}
            value={contractNumberOf(mainContract) || contractNumber(mainContract)}
          />
          <InfoRow label={t('vocabTenant2')} value={mainContract.tenant_name} />
          <InfoRow label={t('vocabTenantPhone')} value={mainContract.tenant_phone} ltr />
          <InfoRow label={t('vocabContractStart')} value={date(mainContract.start_date)} />
          <InfoRow label={t('vocabContractEnd')} value={date(mainContract.end_date)} />
          <InfoRow
            label={t('vocabPaymentCycle')}
            value={mainContract.payment_cycle ? t.stored(mainContract.payment_cycle) : ''}
          />
          <InfoRow
            label={t('commonStatus')}
            value={t.stored(STATUS_TEXT[mainContract.status] ?? mainContract.status)}
          />
          <InfoRow label={t('astNumberUnits')} value={String(group.units.length)} />
          <InfoRow label={t('vocabAnnualRentAllUnits')} value={yearly > 0 ? money(yearly, t.stored(currency)) : ''} />
        </div>
        {head('الوحدات')}
        <div className="flex flex-col gap-2">
          {group.units.map((u, i) => {
            const c = group.contracts[i]
            return (
              <button
                key={unitKey(u)}
                type="button"
                data-testid={`multi-unit-${i}`}
                onClick={() => onOpenUnit(u)}
                className="card-inner flex items-center gap-2 px-3 py-2 text-start hover:ring-1 hover:ring-brand"
              >
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block text-[13px] font-extrabold text-title">
                    {unitLabel(u) || t('vocabUnit3')}
                    {u === main && (
                      <span className="ms-2 rounded-full bg-brand-soft px-2 py-0.5 text-[10.5px] text-brand">
                        {t('astMainUnitContract')}
                      </span>
                    )}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {[
                      u.type ? t.stored(u.type) : '',
                      u.status ? t.stored(u.status) : '',
                      Number(c?.annual_rent) > 0
                        ? `${t('vocabAnnualRentUnit')}: ${money(c.annual_rent, t.stored(currency))}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <ChevronLeft className="size-4 shrink-0 text-muted ltr:rotate-180" />
              </button>
            )
          })}
        </div>
        {head('الدفعات')}
        <div className="grid grid-cols-3 gap-2">
          {tile('الإجمالي', total)}
          {tile('المسدد', paid)}
          {tile('المتبقي', Math.max(0, total - paid))}
        </div>
        {list.length === 0 ? (
          <p className="mt-2 rounded-inner bg-surface px-3 py-3 text-[12.5px] text-sub">{t('commonNoDataNow')}</p>
        ) : (
          <div className="mt-2 flex flex-col gap-1.5" data-testid="multi-unit-payments">
            {list.map((p) => (
              <div key={p.id} className="card-inner flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0">
                  <span dir="auto" className="block text-[12.5px] font-extrabold text-title">
                    {t.stored(payNameOf(p))}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {[date(p.due_date), t.stored(payStatusLabel(p))].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="text-end">
                  <span className="block text-[12.5px] font-extrabold text-title">
                    {money(p.amount_due, t.stored(currency))}
                  </span>
                  {remainingOf(p) > 0.009 && Number(p.amount_paid) > 0 && (
                    <span className="block text-[10.5px] text-gold-dark">
                      {t('astRemaining')}: {money(remainingOf(p), t.stored(currency))}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="multi-unit-manage"
            onClick={() => onManage(main)}
            className="flex h-11 items-center justify-center gap-1.5 rounded-field bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
          >
            <ClipboardList className="size-4" />
            {t('astLeaseManagement')}
          </button>
          <button
            type="button"
            data-testid="multi-unit-print"
            disabled={!printLease}
            onClick={() =>
              printLease && leasePrint.open({ lease: printLease, title: leasePrintTitle(printLease), assetId })
            }
            className="flex h-11 items-center justify-center gap-1.5 rounded-field border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft disabled:opacity-40"
          >
            <Printer className="size-4" />
            {t('astPrintShareContract')}
          </button>
        </div>
      </div>
      {leasePrint.ui}
    </Sheet>
  )
}

/* ===== ما يحتاج متابعة ===== */

export type FollowData = {
  dues: { unit: string; key: string; payment: UnitPayment }[]
  contracts: { contract: UnitContract; state: string }[]
  docs: { name: string; expiry: string }[]
  maint: PropertyUnit[]
}

export const followCount = (f: FollowData) => f.dues.length + f.contracts.length + f.docs.length + f.maint.length

export function PropertyFollowUp({
  data,
  onOpenUnitKey,
  onOpenUnit,
  onOpenRecords,
}: {
  data: FollowData
  onOpenUnitKey: (key: string, name: string) => void
  onOpenUnit: (u: PropertyUnit) => void
  onOpenRecords: (kind: string) => void
}) {
  const { t } = useI18n()
  const currency = useCurrency()
  const [open, setOpen] = useState(false)
  const count = followCount(data)
  const go = (fn: () => void) => () => (setOpen(false), fn())
  const head = (text: string, n: number) => (
    <p className="mt-4 mb-1.5 text-[12.5px] font-extrabold text-gold-dark">
      {t.stored(text)} ({n})
    </p>
  )
  const row = (text: string, onClick: () => void, testid: string) => (
    <button
      type="button"
      data-testid={testid}
      onClick={go(onClick)}
      className="card-inner mb-1.5 flex w-full items-center gap-2 px-3 py-2 text-start hover:ring-1 hover:ring-brand"
    >
      <span dir="auto" className="flex-1 text-[12px] font-bold leading-relaxed text-title">
        {text}
      </span>
      <ChevronLeft className="size-4 shrink-0 text-muted ltr:rotate-180" />
    </button>
  )
  const empty = (text: string) => <p className="text-[11.5px] text-muted">{t.stored(text)}</p>
  return (
    <>
      <button
        type="button"
        data-testid="property-follow"
        onClick={() => setOpen(true)}
        className={`mb-3 flex w-full items-center gap-2 rounded-inner px-3 py-2.5 text-start ${count ? 'bg-gold/15 text-gold-dark' : 'bg-surface text-sub'}`}
      >
        <ClipboardList className="size-4 shrink-0" />
        <span className="flex-1 text-[13px] font-extrabold">{t('astNeedsFollowUp')}</span>
        <span
          className={`rounded-full px-2 text-[12px] font-extrabold ${count ? 'bg-danger text-white' : 'bg-white text-sub'}`}
        >
          {count}
        </span>
        <ChevronLeft className="size-4 shrink-0 ltr:rotate-180" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div data-testid="property-follow-sheet">
          <p className="text-[17px] font-extrabold text-title">{t('astNeedsFollowUp')}</p>
          {head('مستحقات', data.dues.length)}
          {data.dues.length === 0
            ? empty('لا توجد مستحقات قريبة.')
            : data.dues.map((d) => (
                <div key={d.payment.id}>
                  {row(
                    [
                      d.unit,
                      t.stored(payNameOf(d.payment)),
                      money(d.payment.amount_due, t.stored(currency)),
                      t.stored(payStatusLabel(d.payment)),
                      `${t('vocabDue')} ${date(d.payment.due_date)}`,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    () => onOpenUnitKey(d.key, d.unit),
                    'follow-due',
                  )}
                </div>
              ))}
          {head('مستندات', data.docs.length)}
          {data.docs.length === 0
            ? empty('لا توجد مستندات قاربت الانتهاء.')
            : data.docs.map((d, i) => (
                <div key={i}>
                  {row(
                    `${d.name || t('shrDocument')} · ${t('vocabExpires')} ${d.expiry}`,
                    () => onOpenRecords('document'),
                    'follow-doc',
                  )}
                </div>
              ))}
          {data.contracts.length > 0 && (
            <>
              {head('عقود', data.contracts.length)}
              {data.contracts.map(({ contract: c, state }) => (
                <div key={c.id}>
                  {row(
                    [
                      c.unit_name ?? '',
                      c.tenant_name ?? '',
                      t.stored(state),
                      c.end_date ? `${t('vocabExpires')} ${date(c.end_date)}` : '',
                    ]
                      .filter((x) => x.trim())
                      .join(' · '),
                    () => onOpenUnitKey(c.unit_key, c.unit_name ?? ''),
                    'follow-contract',
                  )}
                </div>
              ))}
            </>
          )}
          {data.maint.length > 0 && (
            <>
              {head('صيانة', data.maint.length)}
              {data.maint.map((u) => (
                <div key={unitKey(u)}>
                  {row(`${unitLabel(u)} · ${t('vocabUnderMaintenance')}`, () => onOpenUnit(u), 'follow-maint')}
                </div>
              ))}
            </>
          )}
        </div>
      </Sheet>
    </>
  )
}
