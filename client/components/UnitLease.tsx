import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CalendarCheck2,
  CalendarClock,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { cn, money } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { useCurrency, type Asset, type UnitContract, type UnitPayment } from '@/lib/data'
import { usePageContracts, usePagePayments } from '@/lib/delegatedAssets'
import { errorText } from '@/lib/supabase'
import { AssetError, payExtra } from '@/lib/assetWrite'
import { extensionLine, logExtension, setUnitStatus, unitKey, type PropertyUnit } from '@/lib/propertyWrite'
import { contractNumber, decodeLease, K, maintBlocksLease, pretty, PAY } from '@/lib/lease'
import {
  EXTEND_PRESETS,
  PAY_KINDS,
  cancelContract,
  endVehicleContract,
  cancelSummary,
  contractEnded,
  customExtend,
  dueTotals,
  extFmt,
  extendContract,
  extendPlan,
  payNameOf,
  renewalRange,
  addLeaseRow,
  savePayment,
  type ExtendBy,
} from '@/lib/leaseActions'
import { type Renewal } from './LeaseForm'
import { RowEditor } from '@/components/LeaseFormParts'
import { leasePrintTitle, useLeasePrint } from './LeasePrint'
import { Confirm } from './Confirm'
import { SettleRent } from './SettleRent'
import { InfoRow, Sheet } from './ui'
import { TextShareSheet } from './AssetExtras'
import { ReceiptForm, ReceiptPicker, financialClaimText } from './UnitReceipt'

/*
  «إدارة الإيجار» في صفحة الوحدة: العقد الحالي، ومدته وإجراءاته (تمديد قبل
  الانتهاء، تجديد بعده، إلغاء بالتسوية)، والدفعات الإيجارية والإدارية
  والتأمين في صندوق واحد (المستحقة، المتأخرة، القادمة، المستلمة)، وسداد كل
  بند، وإضافة دفعة أو تعديلها يدويًا.
*/

const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

const CONTRACT_STATUS: Record<string, string> = {
  active: 'نشط',
  expired: 'منتهي',
  pending: 'مسودة',
  late: 'متأخر',
  ended: 'منتهي',
  cancelled: 'ملغى',
}

/** العقد الحالي للوحدة: أحدث عقد غير ملغى (_load). */
export function currentContract(contracts: UnitContract[], asset: Asset, unit: PropertyUnit) {
  return contracts.find((c) => c.asset_id === asset.id && c.unit_key === unitKey(unit) && c.status !== 'cancelled')
}

export function UnitLeaseBox({
  asset,
  unit,
  editable,
  onLease,
  onRenew,
  onMulti,
  onDone,
}: {
  asset: Asset
  unit: PropertyUnit
  editable: boolean
  onLease: (existing?: UnitContract) => void
  onRenew: (contract: UnitContract, renewal: Renewal) => void
  /** عقار بأكثر من وحدة: «نوع العقد» (لهذه الوحدة أو متعدد الوحدات). */
  onMulti?: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const currency = useCurrency()
  const contracts = usePageContracts()
  const allPayments = usePagePayments()
  const contract = currentContract(contracts.data ?? [], asset, unit)
  const payments = contract ? (allPayments.data ?? []).filter((p) => p.contract_id === contract.id) : []
  const [error, setError] = useState('')
  const [extending, setExtending] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [paying, setPaying] = useState<UnitPayment | null>(null)
  const leasePrint = useLeasePrint()
  // «طباعة عقد الإيجار»: نموذج العقد المعتمد بمرفقاته، مباشرة من هنا.
  const printLease =
    contract && Object.keys(decodeLease(contract.notes).contract).length ? decodeLease(contract.notes) : null
  const [editingPay, setEditingPay] = useState<{ existing: UnitPayment | null } | null>(null)
  const [receipt, setReceipt] = useState<{ pick: true } | { payment: UnitPayment } | null>(null)
  const [claim, setClaim] = useState(false)
  const [notice, setNotice] = useState('')
  const [choosing, setChoosing] = useState(false)
  const flash = (m: string) => {
    setNotice(m)
    window.setTimeout(() => setNotice(''), 4000)
  }
  const blocked = () => maintBlocksLease(unit.extras)
  const blockedMessage = 'الوحدة تحت صيانة تمنع التأجير — سجّل «انتهاء الصيانة» من قسم الصيانة أولًا.'
  const refresh = () =>
    Promise.all(['assets', 'unit-contracts', 'unit-payments'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
  const tile = (label: string, value: number, sub: string) => (
    <div className="rounded-inner bg-surface px-3 py-2">
      <p className="text-[11px] font-bold text-muted">{t.stored(label)}</p>
      <p className="text-[14px] font-extrabold text-title">{money(value, t.stored(currency))}</p>
      <p className="text-[10.5px] text-sub">{sub}</p>
    </div>
  )
  const ended = contract ? contractEnded(contract) : false
  // عقد محفوظ مسودة (غير ملغى ولا منتهٍ): يُكمَل أولًا وباقي الأقسام معطّلة.
  const draft = !!contract && contract.status === 'pending' && !ended
  const totals = dueTotals(payments)

  const renderContract = () =>
    !contract ? (
      <p className="rounded-inner bg-surface px-3 py-3 text-[12.5px] text-sub">
        {editable ? t('astTapStartRentingCreate') : t('commonNoDataNow')}
      </p>
    ) : (
      <>
        <div className="rounded-inner border border-line p-3">
          <InfoRow label={t('vocabContractNumber')} value={contractNumber(contract)} />
          <InfoRow label={t('vocabTenant2')} value={contract.tenant_name} />
          <InfoRow
            label={t('astContractValue')}
            value={Number(contract.annual_rent) > 0 ? money(contract.annual_rent, t.stored(currency)) : ''}
          />
          <InfoRow label={t('commonStatus')} value={t.stored(CONTRACT_STATUS[contract.status] ?? contract.status)} />
          {draft && editable && (
            <>
              <p className="mt-2 rounded-inner bg-gold/15 px-3 py-2.5 text-[12px] font-bold leading-relaxed text-gold-dark">
                {t('astContractSavedDraftBecause2')}
              </p>
              {/* زر واضح لإكمال المسودة — باقي الأقسام تحته رمادية معطّلة. */}
              <button
                type="button"
                data-testid="unit-draft-complete"
                onClick={() => onLease(contract)}
                className="mt-2 h-11 w-full rounded-field bg-gold-dark text-[13px] font-extrabold text-white"
              >
                {t('astCompleteDetails')}
              </button>
            </>
          )}
          {printLease && (
            <button
              type="button"
              onClick={() =>
                leasePrint.open({ lease: printLease, title: leasePrintTitle(printLease), assetId: asset.id })
              }
              className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-field border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
            >
              <Printer className="size-4" />
              {t('astPrintLeaseContract')}
            </button>
          )}
          {editable && (
            <button
              type="button"
              onClick={() => onLease(contract)}
              className="mt-2 h-11 w-full rounded-field bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
            >
              {draft ? t('astFullContractDraft') : t('astFullContract')}
            </button>
          )}
        </div>

        {/* المسودة: مدة العقد والدفعات رمادية ولا تعمل حتى يكتمل العقد. */}
        <div
          className={draft ? 'pointer-events-none select-none opacity-50 grayscale' : undefined}
          aria-disabled={draft || undefined}
          data-testid={draft ? 'unit-draft-locked' : undefined}
        >
          <div className="mt-3 rounded-inner border border-line p-3">
            <p className="mb-2 text-[13px] font-extrabold text-title">{t('vocabContractTerm')}</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-inner bg-surface px-3 py-2">
                <p className="text-[11px] font-bold text-muted">{t('vocabContractStart')}</p>
                <p className="text-[13.5px] font-extrabold text-title">
                  {contract.start_date ? pretty(contract.start_date) : '—'}
                </p>
              </div>
              <div className="rounded-inner bg-surface px-3 py-2">
                <p className="text-[11px] font-bold text-muted">{t('vocabContractEnd')}</p>
                <p className="text-[13.5px] font-extrabold text-title">
                  {contract.end_date ? pretty(contract.end_date) : '—'}
                </p>
              </div>
            </div>
            {ended && contract.status !== 'cancelled' && (
              <p className="mt-2 rounded-inner bg-gold/10 px-3 py-2 text-[11.5px] font-bold text-gold-dark">
                {t('vocabContractTermEndedCancel3')}
              </p>
            )}
            {editable && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {ended ? (
                  <ActionTile
                    icon={RefreshCw}
                    label={t('astRenewContract')}
                    onClick={() => (setError(''), blocked() ? setError(blockedMessage) : setRenewing(true))}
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

          <DuesBox
            payments={payments}
            editable={editable}
            open={contract.status !== 'cancelled'}
            canAdd
            onPay={setPaying}
            onEdit={(p) => setEditingPay({ existing: p })}
          />
          {/* نفس أزرار التطبيق: «سند قبض» يعرض الدفعات ويُختار منها المسدد، و«مطالبة مالية». */}
          {contract.status !== 'cancelled' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <ActionTile
                icon={ReceiptText}
                label={t('salaryReceiptGeneral')}
                onClick={() =>
                  payments.length ? (setError(''), setReceipt({ pick: true })) : setError(t('webNoPayments'))
                }
              />
              <ActionTile
                icon={FileSpreadsheet}
                label={t('astFinancialClaim')}
                onClick={() => (setError(''), setClaim(true))}
              />
            </div>
          )}
        </div>
      </>
    )
  const renderHeader = () => (
    <div className="mb-2 flex items-center justify-between gap-2">
      <div>
        <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
          <span className="h-4 w-1 rounded-full bg-gold" />
          {t('astLeaseManagement')}
        </p>
        {/* العقد محفوظ مسودة: «مسودة» تحت «إدارة الإيجار». */}
        {contract?.status === 'pending' && (
          <p className="ms-3 text-[11.5px] font-extrabold text-gold-dark">{t('astDraft')}</p>
        )}
      </div>
      {editable && !contract && (
        <button
          type="button"
          onClick={() => (setError(''), blocked() ? setError(blockedMessage) : onMulti ? setChoosing(true) : onLease())}
          className="flex items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-[12px] font-extrabold text-white"
        >
          <Plus className="size-4" />
          {t('astLeaseUnit')}
        </button>
      )}
    </div>
  )
  return (
    <div className="mt-5">
      {renderHeader()}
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
      {renderContract()}

      {choosing && (
        <Sheet open onClose={() => setChoosing(false)}>
          <p className="text-[17px] font-extrabold text-title">{t('astContractType')}</p>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => (setChoosing(false), onLease())}
              className="rounded-inner border border-line px-4 py-3 text-start hover:border-brand"
            >
              <p className="text-[14px] font-extrabold text-title">{t('astLeaseContractUnit')}</p>
              <p className="text-[11.5px] text-sub">{t('astContractPropertyLessorTenant')}</p>
            </button>
            <button
              type="button"
              onClick={() => (setChoosing(false), onMulti?.())}
              className="rounded-inner border border-line px-4 py-3 text-start hover:border-brand"
            >
              <p className="text-[14px] font-extrabold text-title">{t('astMultiUnitContract')}</p>
              <p className="text-[11.5px] text-sub">{t('astOneContractCoveringUnit')}</p>
            </button>
          </div>
        </Sheet>
      )}
      {leasePrint.ui}
      {receipt &&
        contract &&
        ('pick' in receipt ? (
          <ReceiptPicker
            payments={payments}
            currency={t.stored(currency)}
            onClose={() => setReceipt(null)}
            onPick={(p) => setReceipt({ payment: p })}
          />
        ) : (
          <ReceiptForm
            payment={receipt.payment}
            contract={contract}
            assetTitle={asset.title}
            unitName={unit.name}
            currency={currency}
            onClose={() => setReceipt(null)}
          />
        ))}
      {claim && contract && (
        <TextShareSheet
          title={t('astFinancialClaim')}
          text={financialClaimText(asset.title, unit.name, contract, payments, t)}
          onClose={() => setClaim(false)}
        />
      )}
      {extending && contract && (
        <ExtendFlow
          contract={contract}
          unit={{ key: unitKey(unit), name: unit.name }}
          onClose={() => setExtending(false)}
          onAddAmount={() => setEditingPay({ existing: null })}
          onDone={async (end) => {
            setExtending(false)
            await setUnitStatus(asset.id, unitKey(unit), 'مؤجرة').catch(() => {})
            await refresh()
            flash(
              `${t('vocabContractExtendedUntil')} ${pretty(`${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`)}`,
            )
          }}
        />
      )}
      {renewing && contract && (
        <MonthsSheet
          title={t('astRenewContract')}
          hint={`${t('vocabNewContractStarts')} ${pretty(isoOf(renewalRange(contract, 12).start))} ${t('webChosenTermThenFull')}`}
          confirmLabel={t('authContinue')}
          onClose={() => setRenewing(false)}
          onPick={(months) => {
            setRenewing(false)
            const { start, end } = renewalRange(contract, months)
            onRenew(contract, { notes: contract.notes, start, end, oldNo: contractNumber(contract) })
          }}
        />
      )}
      {cancelling && contract && (
        <CancelContractFlow
          asset={asset}
          unit={unit}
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
      {editingPay && contract && !editingPay.existing && leaseHasData(contract) && (
        <LeaseRowAdd
          contract={contract}
          onClose={() => setEditingPay(null)}
          onSaved={() => refresh()}
          onDone={() => {
            setEditingPay(null)
            flash(t('persPaymentSavedSuccessfully'))
          }}
        />
      )}
      {editingPay && contract && !(!editingPay.existing && leaseHasData(contract)) && (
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

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function ActionTile({
  icon: Icon,
  label,
  danger = false,
  onClick,
}: {
  icon: typeof Plus
  label: string
  danger?: boolean
  onClick: () => void
}) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center justify-center gap-1 rounded-inner border border-line bg-white px-2 py-3 text-[12.5px] font-extrabold hover:border-brand',
        danger ? 'text-danger' : 'text-brand',
      )}
    >
      <Icon className="size-5" />
      {t.stored(label)}
    </button>
  )
}

/** _pickContractMonths: 6 أشهر / سنة / سنتان. */
const RENEW_MONTHS: [string, number][] = [
  ['6 أشهر', 6],
  ['سنة', 12],
  ['سنتان', 24],
]

export function MonthsSheet({
  title,
  hint,
  confirmLabel,
  options = RENEW_MONTHS,
  onClose,
  onPick,
}: {
  title: string
  hint: string
  confirmLabel: string
  options?: [string, number][]
  onClose: () => void
  onPick: (months: number) => void
}) {
  const { t } = useI18n()
  const [months, setMonths] = useState(12)
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t.stored(title)}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-sub">{hint}</p>
      <div className={cn('mt-4 grid gap-2', options.length > 3 ? 'grid-cols-5' : 'grid-cols-3')}>
        {options.map(([label, n]) => (
          <button
            key={n}
            type="button"
            onClick={() => setMonths(n)}
            className={cn(
              'h-11 rounded-field border text-[13px] font-extrabold',
              months === n ? 'border-brand bg-brand text-white' : 'border-line bg-field text-title',
            )}
          >
            {t.stored(label)}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onPick(months)}
        className="mt-4 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t.stored(confirmLabel)}
      </button>
    </Sheet>
  )
}

/**
  _pickExtension ← _confirmExtension ← _extendContract، ثم التمديد في «السجل»
  (سجل العقار/الأصل وسجل الوحدة [unit]) ونافذة «أضف المبالغ الإضافية في
  الحركات المالية» — و[onAddAmount] يفتح «إضافة دفعة» على العقد.
*/
export function ExtendFlow({
  contract,
  onClose,
  onDone,
  unit,
  onAddAmount,
}: {
  contract: UnitContract
  onClose: () => void
  onDone: (end: Date) => void
  unit?: { key: string; name: string }
  onAddAmount?: () => void
}) {
  const { t } = useI18n()
  const [custom, setCustom] = useState<'h' | 'd' | 'm' | null>(null)
  const [count, setCount] = useState('')
  const [by, setBy] = useState<ExtendBy | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [extended, setExtended] = useState<Date | null>(null)
  const qc = useQueryClient()
  if (extended) {
    const finish = (add: boolean) => {
      onDone(extended)
      if (add) onAddAmount?.()
    }
    return (
      <Sheet open onClose={() => finish(false)}>
        <p className="flex items-center gap-2 text-[17px] font-extrabold text-title">
          <CalendarCheck2 className="size-5 text-brand" />
          {t('vocabContractExtendedUntil')} {extFmt(extended, false)}
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-body">{t('astExtensionRecordedLogIf')}</p>
        <div className={cn('mt-4 grid gap-2', onAddAmount ? 'grid-cols-2' : 'grid-cols-1')}>
          <button
            type="button"
            onClick={() => finish(false)}
            className="h-11 rounded-field border border-line text-[13.5px] font-extrabold text-sub hover:bg-surface"
          >
            {onAddAmount ? t('setLater') : t('commonOk')}
          </button>
          {onAddAmount && (
            <button
              type="button"
              onClick={() => finish(true)}
              className="flex h-11 items-center justify-center gap-1.5 rounded-field bg-brand text-[13.5px] font-extrabold text-white hover:bg-brand-dark"
            >
              <Plus className="size-4" />
              {t('astAddAmountNow')}
            </button>
          )}
        </div>
      </Sheet>
    )
  }
  if (by) {
    const plan = extendPlan(contract, by)
    return (
      <Confirm
        open
        title={t('astConfirmContractExtension')}
        message={`${t('vocabContractExtended2')} ${t.stored(by.label)} ${t('webBeyondPreviousTerm')}\n\n${t('webWasFrom')} ${extFmt(plan.start, plan.withTime)} ${t('reqTo')} ${extFmt(plan.from, plan.withTime)}\n${t('webBecomes')} ${extFmt(plan.start, plan.withTime)} ${t('reqTo')} ${extFmt(plan.newEnd, plan.withTime)}`}
        confirmLabel={t('astConfirmExtension')}
        busy={busy}
        error={error}
        onCancel={onClose}
        onConfirm={async () => {
          setBusy(true)
          setError('')
          try {
            const end = await extendContract(contract, by)
            // التمديد في «السجل»؛ تعذّر كتابته لا يُسقط التمديد نفسه.
            const no = decodeLease(contract.notes).contract[K.newNo] ?? ''
            await logExtension(
              contract.asset_id,
              unit?.key ?? null,
              extensionLine(no, extFmt(plan.from, plan.withTime), extFmt(plan.newEnd, plan.withTime), t),
              unit?.name ?? '',
            ).catch(() => {})
            await qc.invalidateQueries({ queryKey: ['assets'] })
            setExtended(end)
          } catch (e) {
            setError(e instanceof AssetError ? e.message : `${t('astCouldNotExtendContract')}: ${errorText(e)}`)
          } finally {
            setBusy(false)
          }
        }}
      />
    )
  }
  const unitLabel = custom === 'h' ? 'ساعة' : custom === 'd' ? 'يوم' : 'شهر'
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('astExtendContract')}</p>
      {custom ? (
        <div className="mt-3">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">
              {t('vocabCount2')} {t.stored(unitLabel)}
            </span>
            <input
              inputMode="numeric"
              autoFocus
              value={count}
              placeholder={t('vocabN5')}
              onChange={(e) => setCount(e.target.value.replace(/[^0-9]/g, ''))}
              className={inputClass}
            />
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setCustom(null)}
              className="h-12 flex-1 rounded-field border border-line text-[13.5px] font-extrabold text-ink"
            >
              {t('commonBack')}
            </button>
            <button
              type="button"
              disabled={!(parseInt(count, 10) > 0)}
              onClick={() => setBy(customExtend(custom, parseInt(count, 10)))}
              className="h-12 flex-1 rounded-field bg-brand text-[13.5px] font-extrabold text-white disabled:opacity-50"
            >
              {t('authContinue')}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-col divide-y divide-line">
          {EXTEND_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setBy(p)}
              className="py-3 text-start text-[13.5px] font-bold text-title hover:text-brand"
            >
              {t.stored(p.label)}
            </button>
          ))}
          {(
            [
              ['h', 'مخصص بالساعات'],
              ['d', 'مخصص بالأيام'],
              ['m', 'مخصص بالأشهر'],
            ] as ['h' | 'd' | 'm', string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => (setCount(''), setCustom(k))}
              className="py-3 text-start text-[13.5px] font-bold text-sub hover:text-brand"
            >
              {t.stored(label)}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

/**
  _cancelContract: «لك / عليك» ثم ملاحظات التسوية، أو «إلغاء بدون تسوية»،
  ثم التأكيد (إلا من الأرشفة). يصبح العقد ملغى والوحدة شاغرة.
*/
export function CancelContractFlow({
  asset,
  unit,
  vehicle = false,
  contract,
  payments,
  confirmed = false,
  onClose,
  onDone,
}: {
  asset: Asset
  /** بلا وحدة في عقد تأجير المركبة (_endEquipContract). */
  unit?: PropertyUnit
  vehicle?: boolean
  contract: UnitContract
  payments: UnitPayment[]
  confirmed?: boolean
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const currency = useCurrency()
  const contracts = usePageContracts()
  const sum = cancelSummary(contract, payments, unit?.extras ?? {})
  const [notes, setNotes] = useState('')
  const [settledMoney, setSettledMoney] = useState(false)
  const [choice, setChoice] = useState<{ without: boolean } | null>(null)
  const [needNotes, setNeedNotes] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const m = (v: number) => money(v, t.stored(currency))

  async function run(without: boolean) {
    setBusy(true)
    setError('')
    try {
      const o = { notes: notes.trim(), settledMoney: without ? false : settledMoney, withoutSettlement: without }
      if (vehicle) await endVehicleContract(contract, o)
      else {
        await cancelContract(contract, o, contracts.data ?? [])
        if (unit) await setUnitStatus(asset.id, unitKey(unit), 'شاغرة').catch(() => {})
      }
      await Promise.all(
        ['assets', 'unit-contracts', 'unit-payments'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      )
      onDone(
        vehicle
          ? without
            ? 'أُلغي العقد بدون تسوية وأصبحت المركبة شاغرة — المستحقات في «السجل التاريخي» للمتابعة'
            : 'أُلغي العقد وأصبحت المركبة شاغرة'
          : without
            ? 'أُلغي العقد بدون تسوية وأصبحت الوحدة شاغرة — المستحقات في «السجل التاريخي» للمتابعة'
            : 'أُلغي العقد وأصبحت الوحدة شاغرة',
      )
    } catch (e) {
      setError(`${t('webCouldNotCancelContract')} ${errorText(e)}`)
      setChoice(null)
    } finally {
      setBusy(false)
    }
  }

  const pick = (without: boolean) => {
    if (confirmed) void run(without)
    else setChoice({ without })
  }

  if (choice) {
    return (
      <Confirm
        open
        title={t('astCancelContract')}
        message={`${t('webContractBecomeCancelledUnit')}\n\n${t('webCancelledContractNotDeleted')}`}
        confirmLabel={t('astCancelContract')}
        danger
        busy={busy}
        error={error}
        onCancel={() => setChoice(null)}
        onConfirm={() => run(choice.without)}
      />
    )
  }

  return (
    <Sheet open onClose={() => (busy ? undefined : onClose())}>
      <p className="text-[17px] font-extrabold text-title">{t('astCancelContractSettlement')}</p>
      <p className="mt-3 text-[13px] font-extrabold text-brand">{t('vocabToYou')}</p>
      <p className="text-[12.5px] text-ink">
        • {sum.owed > 0 ? `${t('webTenantOwes')} ${m(sum.owed)}` : t('vocabNoAmountsOwedTenant')}
      </p>
      <p className="mt-2 text-[13px] font-extrabold text-danger">{t('vocabOwe')}</p>
      <p className="text-[12.5px] text-ink">
        •{' '}
        {sum.deposit > 0
          ? `${t('webRefundDepositTenant')} ${m(sum.deposit)}`
          : sum.depositRecorded > 0
            ? `${t('webDepositRecordedContract')} ${m(sum.depositRecorded)} — ${t('webNoCollectionDateRefund')}`
            : t('vocabNoDepositReceived')}
      </p>
      <p className="text-[12.5px] text-ink">
        •{' '}
        {sum.cheques.length
          ? `${t('vocabReturnedCheques')} (${sum.cheques.length}): ${sum.cheques.join('، ')}`
          : t('vocabNoChequesReturn')}
      </p>
      {sum.owed > 0 && (
        <label className="mt-3 flex items-center gap-2 text-[12.5px] font-bold text-ink">
          <input
            type="checkbox"
            checked={settledMoney}
            onChange={(e) => setSettledMoney(e.target.checked)}
            className="size-4 accent-[var(--color-brand)]"
          />
          {t('astAmountsCollectedSettledNo')}
        </label>
      )}
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[12px] font-bold text-sub">{t('astSettlementNotes2')}</span>
        <textarea
          dir="auto"
          rows={3}
          value={notes}
          placeholder={t('astWriteWhatAgreedSettlement')}
          onChange={(e) => (setNotes(e.target.value), setNeedNotes(false))}
          className={cn(inputClass, 'h-auto min-h-20 py-2.5')}
        />
      </label>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
        {sum.owed > 0 ? t('astIfSettlementDidntHappen') : t('astCancelOnlyAfterSettlement')}
      </p>
      {needNotes && (
        <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t('astWriteSettlementNotesFirst')}
        </p>
      )}
      {error && (
        <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-12 flex-1 rounded-field border border-line text-[13px] font-extrabold text-ink"
        >
          {t('commonBack')}
        </button>
        {sum.owed > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => pick(true)}
            className="h-12 flex-1 rounded-field border border-danger text-[13px] font-extrabold text-danger"
          >
            {t('astCancelWithoutSettlement')}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => (notes.trim() ? pick(false) : setNeedNotes(true))}
          className="flex h-12 flex-1 items-center justify-center gap-1 rounded-field bg-danger text-[13px] font-extrabold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('astSettlementDone')}
        </button>
      </div>
    </Sheet>
  )
}

type LeaseList = 'payments' | 'adminFees' | 'deposits'
const LEASE_KINDS: [string, LeaseList][] = [
  [PAY.rent, 'payments'],
  ['رسوم إدارية', 'adminFees'],
  ['تأمين', 'deposits'],
]

/** عقد مفصّل (من «إضافة عقار»): تُضاف دفعاته بنافذة العقد نفسها. */
export const leaseHasData = (contract: UnitContract) => {
  const l = decodeLease(contract.notes)
  return Object.keys(l.contract).length > 0 || l.payments.length > 0 || l.adminFees.length > 0 || l.deposits.length > 0
}

/**
 * _addLeaseRowFromUnit: «إضافة دفعة» من داخل الوحدة بنفس خانات العقد في
 * «إضافة عقار» (دفعة إيجارية / رسوم إدارية / تأمين)، ويُحفظ السطر في العقد
 * ثم يُربط بجدول الدفعات.
 */
export function LeaseRowAdd({
  contract,
  onClose,
  onSaved,
  onDone,
}: {
  contract: UnitContract
  onClose: () => void
  onSaved: () => Promise<unknown>
  onDone: () => void
}) {
  const { t } = useI18n()
  const [current, setCurrent] = useState(contract)
  const [list, setList] = useState<LeaseList | null>(null)
  const [round, setRound] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!list)
    return (
      <Sheet open onClose={onClose}>
        <p className="text-[17px] font-extrabold text-title">{t('persAddPayment')}</p>
        <div className="mt-3 flex flex-col gap-2">
          {LEASE_KINDS.map(([label, key]) => (
            <button
              key={key}
              type="button"
              onClick={() => setList(key)}
              className="flex h-12 items-center justify-between rounded-field border border-line bg-white px-4 text-[14px] font-extrabold text-ink hover:border-brand hover:text-brand"
            >
              {t.stored(label)}
              <Plus className="size-4" />
            </button>
          ))}
        </div>
      </Sheet>
    )
  const count = decodeLease(current.notes)[list].length
  return (
    <>
      <RowEditor
        key={round}
        list={list}
        number={count + 1}
        onClose={onClose}
        onSave={async (row, another) => {
          if (busy) return
          setBusy(true)
          setError('')
          try {
            const saved = await addLeaseRow(current, list, row)
            setCurrent(saved)
            await onSaved()
            if (another) setRound((r) => r + 1)
            else onDone()
          } catch (e) {
            setError(`${t('webCouldNotSavePayment')} ${errorText(e)}`)
          } finally {
            setBusy(false)
          }
        }}
      />
      {error && (
        <div
          className="fixed inset-x-0 bottom-4 z-[80] mx-auto w-fit max-w-[90vw] rounded-inner bg-danger px-4 py-2 text-[12.5px] font-bold text-white shadow-lg"
          role="alert"
        >
          {t.message(error)}
        </div>
      )}
    </>
  )
}

/** _openPaymentForm: نوع البند واسمه وتاريخه والمستحق والمسدد والمرجع. */
export function PaymentForm({
  contractId,
  existing,
  onClose,
  onDone,
}: {
  contractId: string
  existing: UnitPayment | null
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useI18n()
  const extra = payExtra(existing?.notes ?? null)
  const [kind, setKind] = useState(extra[PAY.kind] || PAY.rent)
  const [name, setName] = useState(extra[PAY.name] ?? '')
  const [dueDate, setDueDate] = useState(existing?.due_date ? existing.due_date.slice(0, 10) : isoOf(new Date()))
  const [due, setDue] = useState(existing && Number(existing.amount_due) ? Number(existing.amount_due).toFixed(2) : '')
  const [paid, setPaid] = useState(
    existing && Number(existing.amount_paid) ? Number(existing.amount_paid).toFixed(2) : '',
  )
  const [ref, setRef] = useState(existing?.reference_no ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const field = (label: string, value: string, set: (v: string) => void, numeric = false) => (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] font-bold text-sub">{t.stored(label)}</span>
      <input
        dir="auto"
        inputMode={numeric ? 'decimal' : undefined}
        value={value}
        onChange={(e) => set(e.target.value)}
        className={inputClass}
      />
    </label>
  )
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{existing ? t('astEditPayment') : t('persAddPayment')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {PAY_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[12.5px] font-extrabold',
              kind === k ? 'border-brand bg-brand text-white' : 'border-line text-ink',
            )}
          >
            {t.stored(k)}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2.5">
        {field('اسم البند (مثال: دفعة مارس، رسوم التسجيل)', name, setName)}
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('delInDueDate')}</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
        </label>
        {field('المبلغ المستحق', due, setDue, true)}
        {field('المبلغ المسدد', paid, setPaid, true)}
        {field('رقم المرجع / السند', ref, setRef)}
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            await savePayment(contractId, existing, { kind, name, dueDate, due, paid, ref })
            onDone()
          } catch (e) {
            setError(e instanceof AssetError ? e.message : `${t('webCouldNotSavePayment')} ${errorText(e)}`)
          } finally {
            setBusy(false)
          }
        }}
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {busy && <Loader2 className="size-4 animate-spin" />}
        {existing ? t('delFormSaveEdit') : t('persSavePayment')}
      </button>
    </Sheet>
  )
}

/** صندوق الدفعات الإيجارية والإدارية والتأمين (_duesSummaryBody / _sharedDuesBox). */
export function DuesBox({
  payments,
  editable,
  open,
  canAdd,
  onPay,
  onEdit,
}: {
  payments: UnitPayment[]
  editable: boolean
  open: boolean
  canAdd: boolean
  onPay: (p: UnitPayment) => void
  onEdit?: (p: UnitPayment | null) => void
}) {
  const { t } = useI18n()
  const currency = useCurrency()
  const totals = dueTotals(payments)
  const tile = (label: string, value: number, sub: string) => (
    <div className="rounded-inner bg-surface px-3 py-2">
      <p className="text-[11px] font-bold text-muted">{t.stored(label)}</p>
      <p className="text-[14px] font-extrabold text-title">{money(value, t.stored(currency))}</p>
      <p className="text-[10.5px] text-sub">{sub}</p>
    </div>
  )
  return (
    <div className="mt-3 rounded-inner border border-line p-3">
      <p className="mb-2 text-[13px] font-extrabold text-title">{t('vocabRentAdminPaymentsDeposit')}</p>
      {payments.length === 0 ? (
        <p className="text-[12px] leading-relaxed text-sub">{canAdd ? t('astNoPaymentsTheyRe') : t('webNoPayments')}</p>
      ) : (
        <>
          <p className="mb-2 flex items-center justify-between rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-extrabold text-brand">
            <span>
              {t('vocabTotalPayments')} {money(totals.grand, t.stored(currency))}
            </span>
            <span className="rounded-full bg-white px-2 text-[11px] text-sub">{payments.length}</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {tile('الدفعات المستحقة', totals.dueToday, `${totals.dueTodayCount} ${t('vocabItem3')}`)}
            {tile('الدفعات المتأخرة', totals.overdue, `${totals.overdueCount} ${t('vocabItem3')}`)}
            {tile('الدفعات القادمة', totals.upcoming, `${totals.upcomingCount} ${t('vocabItem3')}`)}
            {tile('الدفعات المستلمة', totals.received, `${totals.receivedCount} ${t('vocabItem3')}`)}
          </div>
          <p className="mt-2 text-[12px] font-bold text-sub">
            {totals.nextDue ? `${t('webNextDue')} ${pretty(totals.nextDue)}` : t('astNextDueNone')}
          </p>
          <div className="mt-2 flex flex-col divide-y divide-line">
            {payments.map((p) => {
              const left = (Number(p.amount_due) || 0) - (Number(p.amount_paid) || 0)
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="font-extrabold text-title">
                      {t.stored(payNameOf(p))}
                    </p>
                    <p className="text-[11px] text-muted">
                      {p.due_date ? pretty(p.due_date) : t('docNoDate')} · {money(p.amount_due, t.stored(currency))}
                    </p>
                  </div>
                  <span className={cn('font-bold', left > 0.009 ? 'text-gold-dark' : 'text-brand')}>
                    {left > 0.009 ? `${t('astRemaining')}: ${money(left)}` : t('vocabPaid10')}
                  </span>
                  {editable && left > 0.009 && open && (
                    <button
                      type="button"
                      onClick={() => onPay(p)}
                      className="h-7 rounded-inner bg-brand px-2.5 text-[11.5px] font-extrabold text-white hover:bg-brand-dark"
                    >
                      {t('vocabRecordPayment2')}
                    </button>
                  )}
                  {editable && onEdit && (
                    <button type="button" aria-label={t('commonEdit')} onClick={() => onEdit(p)} className="text-brand">
                      <Pencil className="size-4" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
      {editable && canAdd && open && onEdit && (
        <button
          type="button"
          onClick={() => onEdit(null)}
          className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-field border border-dashed border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <Plus className="size-4" />
          {t('persAddPayment')}
        </button>
      )}
    </div>
  )
}
