import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarClock, FileSpreadsheet, Maximize2, Plus, ReceiptText, RefreshCw, XCircle } from 'lucide-react'
import { cn, money } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { useCurrency, type Asset, type UnitContract, type UnitPayment } from '@/lib/data'
import { usePageContracts, usePageEntries, usePagePayments } from '@/lib/delegatedAssets'
import { contractClosed, contractEnded, isLeaseContract } from '@/lib/leaseActions'
import {
  END_TIME_KEY,
  K,
  START_TIME_KEY,
  decodeLease,
  emptyLease,
  encodeLease,
  parseDay,
  pretty,
  type Row,
} from '@/lib/lease'
import {
  EQ,
  EQUIP_RENT_BASES,
  VEHICLE_LAND,
  VEHICLE_MARINE,
  VEHICLE_UNIT_KEY,
  equipContractExtra,
  equipRatePer,
  saveLegacyVehicleContract,
  splitLogs,
} from '@/lib/vehicleWrite'
import { errorText } from '@/lib/supabase'
import { usePeopleAll } from '@/lib/data'
import { Sheet } from './ui'
import { Renewal } from './LeaseForm'
import { VehicleMode } from '@/components/LeaseFormSections'
import { ActionTile, CancelContractFlow, DuesBox, ExtendFlow, PaymentForm } from './UnitLease'
import { SettleRent } from './SettleRent'
import { useLeasePrint } from './LeasePrint'
import { TextShareSheet, vehicleDocumentText } from './AssetExtras'

/*
  «إدارة التأجير» للمركبة (_equipmentRentalSection في projects_activities_screen.dart):
  العقد الجاري = أحدث عقد (بتاريخ البداية) غير منتهٍ على «equipment»؛ حالته،
  و«العقد كامل»، ومدة العقد والمستأجر وقيمته، وتمديد قبل الانتهاء أو تجديد
  بعده، وإلغاء بالتسوية (يُنهى العقد والمركبة شاغرة)، والدفعات وإضافة دفعة.
  عقد التأجير بنموذج عقد العقار نفسه: بيانات المركبة مكان العقار.
*/

const OPERATOR_KEYS = { name: 'اسم المشغل', nationality: 'جنسية المشغل' }

/** _equipContracts: الأحدث بتاريخ البداية أولًا. */
export function vehicleContracts(all: UnitContract[], assetId: string) {
  return all
    .filter((c) => c.asset_id === assetId && c.unit_key === VEHICLE_UNIT_KEY)
    .sort((a, b) => {
      if (!a.start_date && !b.start_date) return 0
      if (!a.start_date) return 1
      if (!b.start_date) return -1
      return b.start_date.localeCompare(a.start_date)
    })
}

/** _equipContract: العقد الجاري (غير المنتهي). */
export const currentVehicleContract = (all: UnitContract[], assetId: string) =>
  vehicleContracts(all, assetId).find((c) => c.status !== 'expired') ?? null

/** _vehicleLeaseFields: بيانات المركبة في العقد. */
export function vehicleLeaseMode(asset: Asset, template?: string): VehicleMode {
  const meta = splitLogs(asset.logs_json).meta
  const m = (key: string) => (meta[key] ?? '').trim()
  const vehicleClass = meta[EQ.vehicleClass] || VEHICLE_LAND
  const marine = vehicleClass === VEHICLE_MARINE
  const type = m(EQ.vehicleType)
  const rows: [string, string][] = [
    ['تصنيف المركبة', vehicleClass],
    ['نوع المركبة', type || asset.sub_type],
    ['اسم المركبة', asset.title],
    ['الموديل', m(EQ.model)],
    marine ? ['رقم التسجيل البحري', m(EQ.registration)] : ['رقم اللوحة', m(EQ.plate)],
    [marine ? 'رقم الهيكل (HIN)' : 'رقم الشاصي', String(asset.serial_number ?? '')],
    ...(marine
      ? ([
          ['المرسى / الميناء', m(EQ.marina)],
          ['السعة', m(EQ.capacity)],
        ] as [string, string][])
      : []),
    ['تاريخ انتهاء الملكية', m(EQ.ownershipEnd)],
    ['تاريخ انتهاء التأمين', m(EQ.insuranceEnd)],
  ]
  return { fields: rows.map((r) => r[0]), values: Object.fromEntries(rows), meta, vehicleClass, template }
}

/** عقد جديد: شروط التأجير المسجّلة على المركبة تُنقل إليه. */
export function vehicleTermsTemplate(asset: Asset): string | undefined {
  const meta = splitLogs(asset.logs_json).meta
  const party = (v: string | undefined) => ((v ?? '').trim() === 'على المالك' ? 'على المؤجر' : (v ?? '').trim())
  const terms: Row = {
    'موقع التأجير': (meta[EQ.projectLocation] ?? '').trim(),
    'الصيانة على': party(meta['الصيانة على']),
    'الوقود على': party(meta['الوقود على']),
    'نقل المركبة على': party(meta['نقل المعدة على']),
    'رقم التواصل': (meta[EQ.contactPhone] ?? '').trim(),
    'شروط التأجير': (meta['ملاحظات شروط التأجير'] ?? '').trim(),
  }
  for (const k of Object.keys(terms)) if (!terms[k]) delete terms[k]
  if (!Object.keys(terms).length) return undefined
  const seed = emptyLease()
  Object.assign(seed.contract, terms)
  return encodeLease(seed)
}

/** _openEquipContractForm(renewFrom): من اليوم التالي لنهاية السابق وبمدته. */
export function vehicleRenewal(c: UnitContract): Renewal {
  const oldStart = parseDay(c.start_date)
  const oldEnd = parseDay(c.end_date)
  const now = new Date()
  const from = oldEnd
    ? new Date(oldEnd.getFullYear(), oldEnd.getMonth(), oldEnd.getDate() + 1)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const span = oldStart && oldEnd ? Math.round((oldEnd.getTime() - oldStart.getTime()) / 86400000) : 0
  const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + span)
  // العقد القديم: يُبدأ العقد الجديد باسم المستأجر وجواله فقط.
  if (!isLeaseContract(c)) {
    const seed = emptyLease()
    seed.tenant['الإسم'] = c.tenant_name ?? ''
    seed.tenant['رقم الجوال'] = c.tenant_phone ?? ''
    return { notes: encodeLease(seed), start: from, end, oldNo: '', expireId: c.id }
  }
  return {
    notes: c.notes,
    start: from,
    end,
    oldNo: (decodeLease(c.notes).contract['رقم العقد الجديد'] ?? '').trim(),
    expireId: c.id,
  }
}

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function VehicleLeaseBox({
  asset,
  editable,
  canAdd,
  onLease,
  onRenew,
  onDone,
}: {
  asset: Asset
  editable: boolean
  canAdd: boolean
  onLease: (existing?: UnitContract) => void
  onRenew: (contract: UnitContract, renewal: Renewal) => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const currency = useCurrency()
  const contracts = usePageContracts()
  const allPayments = usePagePayments()
  const entries = usePageEntries()
  const leasePrint = useLeasePrint()
  const all = vehicleContracts(contracts.data ?? [], asset.id)
  const contract = all.find((c) => c.status !== 'expired') ?? null
  const payments = contract ? (allPayments.data ?? []).filter((p) => p.contract_id === contract.id) : []
  const [error, setError] = useState('')
  const [extending, setExtending] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [paying, setPaying] = useState<UnitPayment | null>(null)
  const [editingPay, setEditingPay] = useState<{ existing: UnitPayment | null } | null>(null)
  const [notice, setNotice] = useState('')
  const [doc, setDoc] = useState<{ title: string; text: string } | null>(null)
  const [legacy, setLegacy] = useState(false)
  const flash = (m: string) => {
    setNotice(m)
    window.setTimeout(() => setNotice(''), 4000)
  }
  // _hasBlockingMaintenance
  const blocked = (entries.data ?? []).some(
    (e) =>
      e.asset_id === asset.id &&
      e.kind === 'maintenance' &&
      String(e.data['حالة الصيانة'] ?? '') === 'تحت الصيانة' &&
      String(e.data['أثر الصيانة على الإيجار'] ?? '') === 'تمنع التأجير',
  )
  const blockedMessage = 'المركبة تحت صيانة تمنع التأجير — سجّل «انتهاء الصيانة» من قسم الصيانة أولًا.'
  const refresh = () =>
    Promise.all(['assets', 'unit-contracts', 'unit-payments'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
  const meta = splitLogs(asset.logs_json).meta
  const operator = [meta[OPERATOR_KEYS.name] ?? '', meta[OPERATOR_KEYS.nationality] ?? '']
    .filter((v) => v.trim())
    .join(' · ')

  const heading = (
    <p className="mb-2 flex items-center gap-2 text-[14px] font-extrabold text-title">
      <span className="h-4 w-1 rounded-full bg-gold" />
      {t('vocabRentalManagement2')}
    </p>
  )

  if (!contract) {
    return (
      <div className="mt-5">
        {heading}
        {error && (
          <p className="mb-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <div className="flex items-center gap-2 rounded-inner bg-surface px-3 py-3">
          <p className="flex-1 text-[12.5px] text-sub">
            {all.length ? t('webVehicleVacantLastContract') : t('astVehicleIsntRentedTap')}
          </p>
          {editable && canAdd && (
            <button
              type="button"
              aria-label={t('astVehicleRentalContract')}
              title={t('astVehicleRentalContract')}
              onClick={() => (blocked ? setError(blockedMessage) : (setError(''), onLease()))}
              className="grid size-9 place-items-center rounded-full bg-brand text-white"
            >
              <Plus className="size-5" />
            </button>
          )}
        </div>
      </div>
    )
  }

  const lease = isLeaseContract(contract)
  const closed = contractClosed(contract)
  const ended = contractEnded(contract)
  const endedByDate = ended && !closed
  const statusLabel =
    contract.status === 'cancelled'
      ? 'ملغي'
      : closed
        ? 'منتهي'
        : contract.status === 'pending'
          ? 'مسودة'
          : endedByDate
            ? 'منتهي'
            : 'نشط'
  const statusClass =
    contract.status === 'pending'
      ? 'bg-gold/15 text-gold-dark'
      : endedByDate
        ? 'bg-danger-soft text-danger'
        : closed
          ? 'bg-surface text-sub'
          : 'bg-brand-soft text-brand'
  // بعد انتهاء المدة «تجديد العقد» مكان التمديد (ممنوع مع صيانة تمنع التأجير).
  const pastEnd = !!contract.end_date && contract.end_date.slice(0, 10) < isoOf(new Date())

  const renderLeaseTerm = () => (
    <div className="mt-3 rounded-inner border border-line p-3">
      <p className="mb-2 text-[13px] font-extrabold text-title">{t('vocabContractTerm')}</p>
      {endedByDate && (
        <p className="mb-2 rounded-inner bg-gold/10 px-3 py-2 text-[11.5px] font-bold text-gold-dark">
          {t('vocabContractTermEndedCancel2')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {[
          ['بداية العقد', contract.start_date ? pretty(contract.start_date) : '—'],
          ['نهاية العقد', contract.end_date ? pretty(contract.end_date) : '—'],
          ['المستأجر', contract.tenant_name || '—'],
          lease
            ? ['قيمة العقد', money(Number(contract.annual_rent) || 0, t.stored(currency))]
            : (() => {
                // العقد القديم: «المبلغ المتفق عليه» لكل شهر/يوم/ساعة.
                const extra = equipContractExtra(contract.notes)
                const rate = parseFloat(extra.rate ?? '') || 0
                const basis = extra.basis ?? contract.payment_cycle
                return [
                  'المبلغ المتفق عليه',
                  rate > 0 ? `${money(rate, t.stored(currency))} / ${t.stored(equipRatePer(basis))}` : t.stored(basis),
                ]
              })(),
          // عقد بالساعات أو يومي: إيجار الساعة / اليوم من قيمة العقد ومدته.
          ...(() => {
            const unit = lease ? unitRent(contract) : null
            return unit ? [[unit[0], money(unit[1], t.stored(currency))]] : []
          })(),
        ].map(([label, value]) => (
          <div key={label} className="rounded-inner bg-surface px-3 py-2">
            <p className="text-[11px] font-bold text-muted">{t.stored(label)}</p>
            <p dir="auto" className="text-[13.5px] font-extrabold text-title">
              {value}
            </p>
          </div>
        ))}
      </div>
      {editable && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {pastEnd ? (
            <ActionTile
              icon={RefreshCw}
              label={t('astRenewContract')}
              onClick={() =>
                blocked ? setError(blockedMessage) : (setError(''), onRenew(contract, vehicleRenewal(contract)))
              }
            />
          ) : (
            <ActionTile
              icon={CalendarClock}
              label={t('astExtendContract')}
              onClick={() => (setError(''), setExtending(true))}
            />
          )}
          <ActionTile
            icon={XCircle}
            label={t('astCancelContract')}
            danger
            onClick={() => (setError(''), setCancelling(true))}
          />
        </div>
      )}
    </div>
  )
  const renderStatusRow = () => (
    <div className="flex items-center gap-2">
      <span className={cn('rounded-full px-3 py-1 text-[12px] font-extrabold', statusClass)}>
        {t.stored(statusLabel)}
      </span>
      <span className="flex-1" />
      {lease ? (
        <>
          <button
            type="button"
            onClick={() =>
              leasePrint.open({
                lease: decodeLease(contract.notes),
                title: `${t('vocabRentalContract')} ${t.stored(meta[EQ.vehicleClass] || VEHICLE_LAND)}`,
                assetMeta: meta,
                assetId: contract.asset_id,
              })
            }
            className="rounded-inner border border-brand px-3 py-2 text-[12px] font-extrabold text-brand"
          >
            {t('astPrintContract')}
          </button>
          <button
            type="button"
            onClick={() => onLease(contract)}
            className="flex items-center gap-1.5 rounded-inner bg-brand px-3.5 py-2 text-[12px] font-extrabold text-white"
          >
            <Maximize2 className="size-4" />
            {t('astFullContract')}
          </button>
        </>
      ) : (
        editable && (
          <button
            type="button"
            onClick={() => setLegacy(true)}
            className="flex items-center gap-1.5 rounded-inner bg-brand px-3.5 py-2 text-[12px] font-extrabold text-white"
          >
            <Maximize2 className="size-4" />
            {t('astEditRentalContract')}
          </button>
        )
      )}
    </div>
  )
  return (
    <div className="mt-5">
      {heading}
      {notice && (
        <p className="mb-2 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-bold text-brand">
          {t.message(notice)}
        </p>
      )}
      {error && (
        <p className="mb-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      {renderStatusRow()}
      {leasePrint.ui}

      {renderLeaseTerm()}

      <DuesBox
        payments={payments}
        editable={editable}
        open={contract.status !== 'cancelled'}
        canAdd={canAdd}
        onPay={setPaying}
        onEdit={(p) => setEditingPay({ existing: p })}
      />
      <div className="mt-2 grid grid-cols-2 gap-2">
        {(
          [
            [true, 'سند قبض', ReceiptText],
            [false, 'مطالبة مالية', FileSpreadsheet],
          ] as const
        ).map(([receipt, label, Icon]) => (
          <ActionTile
            key={label}
            icon={Icon}
            label={label}
            onClick={() => {
              const text = vehicleDocumentText(asset, contract, payments, receipt, t.stored(currency), t)
              if (!text) return setError(receipt ? t('astNoAmountsPaid') : t('astNoAmountsDue'))
              setError('')
              setDoc({ title: label, text })
            }}
          />
        ))}
      </div>
      {doc && <TextShareSheet title={doc.title} text={doc.text} onClose={() => setDoc(null)} />}

      {operator && (
        <div className="mt-3 rounded-inner bg-surface px-3 py-2">
          <p className="text-[11px] font-bold text-muted">
            {meta[EQ.vehicleClass] === VEHICLE_MARINE ? t('astCaptainMarineLicense') : t('vocabDriverOperator')}
          </p>
          <p dir="auto" className="text-[13px] font-extrabold text-title">
            {operator}
          </p>
        </div>
      )}

      {legacy && (
        <LegacyVehicleForm
          asset={asset}
          contract={contract}
          hasPayments={payments.length > 0}
          onClose={() => setLegacy(false)}
          onDone={async () => {
            setLegacy(false)
            await refresh()
            flash(t('astRentalContractEdited'))
          }}
        />
      )}
      {extending && (
        <ExtendFlow
          contract={contract}
          onClose={() => setExtending(false)}
          onDone={async (end) => {
            setExtending(false)
            await refresh()
            flash(`${t('vocabContractExtendedUntil')} ${pretty(isoOf(end))}`)
          }}
        />
      )}
      {cancelling && (
        <CancelContractFlow
          asset={asset}
          vehicle
          contract={contract}
          payments={payments}
          onClose={() => setCancelling(false)}
          onDone={(m) => {
            setCancelling(false)
            onDone(m)
          }}
        />
      )}
      {paying && (
        <SettleRent
          payment={paying}
          currency={currency}
          onClose={() => setPaying(null)}
          onDone={(m) => {
            setPaying(null)
            flash(m)
          }}
        />
      )}
      {editingPay && (
        <PaymentForm
          contractId={contract.id}
          existing={editingPay.existing}
          onClose={() => setEditingPay(null)}
          onDone={async () => {
            setEditingPay(null)
            await refresh()
            flash(t('vocabSaved'))
          }}
        />
      )}
    </div>
  )
}

const legacyInput =
  'h-11 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

/** _openLegacyEquipContractForm: تعديل عقد المركبة القديم بنموذجه المختصر. */
function LegacyVehicleForm({
  asset,
  contract,
  hasPayments,
  onClose,
  onDone,
}: {
  asset: Asset
  contract: UnitContract
  hasPayments: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useI18n()
  const currency = useCurrency()
  const people = usePeopleAll()
  const extra = equipContractExtra(contract.notes)
  const [company, setCompany] = useState(contract.tenant_name ?? '')
  const [phone, setPhone] = useState(contract.tenant_phone ?? '')
  const [start, setStart] = useState((contract.start_date ?? '').slice(0, 10))
  const [end, setEnd] = useState((contract.end_date ?? '').slice(0, 10))
  const [basis, setBasis] = useState(EQUIP_RENT_BASES.includes(extra.basis ?? '') ? extra.basis! : 'شهري')
  const [rate, setRate] = useState(extra.rate ?? '')
  const [note, setNote] = useState(extra.note ?? '')
  const [autoPay, setAutoPay] = useState(!hasPayments)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const per = equipRatePer(basis)
  const day = (iso: string) => {
    const d = parseDay(iso)
    return d
  }
  async function save() {
    const s = day(start)
    if (!s) return setError(t('astChooseDate'))
    setBusy(true)
    setError('')
    try {
      await saveLegacyVehicleContract({
        assetId: asset.id,
        assetTitle: asset.title,
        existing: { id: contract.id, status: contract.status },
        company: company.trim(),
        phone: phone.trim(),
        start: s,
        end: day(end),
        basis,
        rateText: rate.trim(),
        note: note.trim(),
        autoPay: autoPay && basis === 'شهري' && !hasPayments,
      })
      onDone()
    } catch (e) {
      setError(`${t('webCouldntSaveRentalContract')} ${errorText(e)}`)
    } finally {
      setBusy(false)
    }
  }
  const label = (text: string) => <span className="text-[12px] font-bold text-sub">{t.stored(text)}</span>
  return (
    <Sheet open onClose={onClose}>
      <p className="text-center text-[16px] font-black text-title">{t('astEditRentalContract')}</p>
      <div className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          {label('المستأجر (فرد أو جهة)')}
          <input dir="auto" value={company} onChange={(e) => setCompany(e.target.value)} className={legacyInput} />
        </label>
        <select
          aria-label={t('astPickPeople')}
          value=""
          onChange={(e) => {
            const p = (people.data ?? []).find((x) => x.fullName === e.target.value)
            if (!p) return
            setCompany(p.fullName)
            const d = (p.details ?? {}) as Record<string, unknown>
            const ph = String(d['رقم الجوال'] ?? '').trim() || String(d['رقم الهاتف'] ?? '').trim()
            if (ph) setPhone(ph)
          }}
          className="h-10 rounded-inner border border-brand bg-white px-3 text-[12.5px] font-extrabold text-brand outline-none"
        >
          <option value="">{t('astPickPeople')}</option>
          {(people.data ?? []).map((p) => (
            <option key={p.fullName} value={p.fullName}>
              {p.fullName}
            </option>
          ))}
        </select>
        <label className="flex flex-col gap-1">
          {label('رقم الهاتف (اختياري)')}
          <input
            dir="ltr"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={legacyInput}
          />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            {label('بداية العقد')}
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={legacyInput} />
          </label>
          <label className="flex flex-col gap-1">
            {label('نهاية العقد')}
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={legacyInput} />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          {label('طريقة التأجير')}
          <select value={basis} onChange={(e) => setBasis(e.target.value)} className={legacyInput}>
            {EQUIP_RENT_BASES.map((o) => (
              <option key={o} value={o}>
                {t.stored(o)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">
            {t('vocabAgreedAmountPer')} {t.stored(per)}
          </span>
          <input
            dir="ltr"
            inputMode="decimal"
            value={rate}
            placeholder={t.stored(currency)}
            onChange={(e) => setRate(e.target.value)}
            className={legacyInput}
          />
        </label>
        {basis === 'شهري' && !hasPayments && (
          <label className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
            <input
              type="checkbox"
              checked={autoPay}
              onChange={(e) => setAutoPay(e.target.checked)}
              className="size-4 accent-brand"
            />
            {t('astGenerateMonthlyPaymentsAutomatically')}
          </label>
        )}
        <label className="flex flex-col gap-1">
          {label('ملاحظات')}
          <input dir="auto" value={note} onChange={(e) => setNote(e.target.value)} className={legacyInput} />
        </label>
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <button
        type="button"
        disabled={busy || !start}
        onClick={save}
        className="mt-5 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {busy ? t('webSaving') : t('astSaveContract')}
      </button>
    </Sheet>
  )
}

/** _equipUnitRent: (العنوان، إيجار الساعة أو اليوم) لعقد «بالساعات» أو «يومي». */
function unitRent(contract: UnitContract): [string, number] | null {
  const value = Number(contract.annual_rent) || 0
  if (value <= 0 || !contract.start_date || !contract.end_date) return null
  const data = decodeLease(contract.notes)
  const mode = String(data.contract[K.termMode] ?? '').trim()
  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`)
  const start = day(contract.start_date)
  const end = day(contract.end_date)
  if (mode === 'يومي') {
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1
    return days > 0 ? ['الإيجار اليومي', value / days] : null
  }
  if (mode !== 'بالساعات') return null
  const clock = (raw: string): [number, number] => {
    const m = raw.match(/(\d{1,2})\s*[:٫.]\s*(\d{2})/)
    if (!m) return [0, 0]
    let h = parseInt(m[1], 10)
    if ((raw.includes('م') || /pm/i.test(raw)) && h < 12) h += 12
    return [h, parseInt(m[2], 10)]
  }
  const a = clock(String(data.contract[START_TIME_KEY] ?? ''))
  const b = clock(String(data.contract[END_TIME_KEY] ?? ''))
  const hours =
    (end.getTime() + (b[0] * 60 + b[1]) * 60_000 - (start.getTime() + (a[0] * 60 + a[1]) * 60_000)) / 3_600_000
  return hours > 0 ? ['إيجار الساعة', value / hours] : null
}
