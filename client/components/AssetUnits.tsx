// وحدات العقار وعقوده ودفعاتها في نافذة الأصل (نُقلت من pages/Assets.tsx).

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Archive, Building2, CheckCircle2, DoorOpen, Pencil, Plus, Snowflake, Table2, ListChecks } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { ARCHIVED, useCurrency, type Asset, type AssetEntry, type UnitContract, type UnitPayment } from '@/lib/data'
import {
  DELEGATED_LABEL,
  canAdd,
  canEdit,
  canPay,
  canWrite,
  usePageContracts,
  usePageEntries,
  usePagePayments,
  type DelegatedAsset,
} from '@/lib/delegatedAssets'
import { unitOutgoingBadge, type Outgoing } from '@/lib/outgoing'
import { cn, date, matches, money } from '@/lib/format'
import { PAY } from '@/lib/lease'
import { contractNumberOf } from '@/lib/contractState'
import { InfoRow, SearchField, Sheet } from '@/components/ui'
import { Confirm } from '@/components/Confirm'
import { AssetError, payExtra } from '@/lib/assetWrite'
import { errorText } from '@/lib/supabase'
import { isCancelledAsset } from '@/lib/assetStatus'
import { AddUnitsNow } from '@/components/PropertyEditor'
import { SettleRent } from '@/components/SettleRent'
import { unitIcon } from '@/components/PropertyParts'
import {
  PROPERTY_TYPE_KEY,
  archiveUnit,
  decodeUnits,
  toggleUnitFreeze,
  unitHasOpenContract,
  unitInfoRows,
  unitIsLive,
  unitKey,
  type PropertyUnit,
} from '@/lib/propertyWrite'
import { LeaseForm, type Renewal } from '@/components/LeaseForm'
import {
  CancelContractFlow,
  LeaseRowAdd,
  PaymentForm,
  UnitLeaseBox,
  currentContract,
  leaseHasData,
} from '@/components/UnitLease'
import { contractClosed } from '@/lib/leaseActions'
import { payStatusLabel } from '@/components/UnitReceipt'
import {
  MultiUnitCard,
  MultiUnitSheet,
  PropertyFollowUp,
  unitGroups,
  unitMaintOpen,
  type FollowData,
} from '@/components/PropertyFollow'
import { UnitLogBox } from '@/components/LogBox'
import { splitLogs as splitAssetLogs } from '@/lib/vehicleWrite'

// أنواع سجلات الأصل (ProjectAssetsRepository.kind*).
/** تاريخ «17/10/2026» أو «2026-10-17» (parseFollowDate / _parseFlexibleDate). */
export function flexDate(raw: unknown): Date | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return null
  const parts = text.split(/[/\-.\s]+/).map((x) => parseInt(x, 10))
  if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) return null
  const [a, b, c] = parts
  return text.match(/^\d{4}/) ? new Date(a, b - 1, c) : new Date(c, b - 1, a)
}

export const todayStart = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** _docsFollowUp: مستند انتهى أو ينتهي خلال 30 يومًا. */
export const docNeedsAttention = (e: AssetEntry) => {
  const d = flexDate((e.data ?? {})['تاريخ الانتهاء'])
  return !!d && (d.getTime() - todayStart().getTime()) / 86_400_000 <= 30
}

export const OPEN_UNIT_EVENT = 'fundly-open-unit'

export const RECORDS_KIND_EVENT = 'fundly-records-kind'

/** _openAssetFollowUpBox: مستحقات العقود القائمة، والعقود المنتهية أو القريبة، والمستندات، والصيانة. */
export function propertyFollow(
  asset: Asset,
  units: PropertyUnit[],
  contracts: UnitContract[],
  payments: UnitPayment[],
  entries: AssetEntry[],
): FollowData {
  const mine = contracts.filter((c) => c.asset_id === asset.id)
  const byId = new Map(mine.map((c) => [c.id, c]))
  const nameOf = (c: UnitContract) =>
    (c.unit_name ?? '').trim() || units.find((u) => unitKey(u) === c.unit_key)?.name || ''
  const dues = payments
    .filter((p) => {
      const c = byId.get(p.contract_id)
      if (!c || contractClosed(c) || c.status === 'pending') return false
      const label = payStatusLabel(p)
      return label === 'مستحقة' || label === 'متأخرة'
    })
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
    .map((p) => ({ unit: nameOf(byId.get(p.contract_id)!), key: byId.get(p.contract_id)!.unit_key, payment: p }))
  const today = todayStart().getTime()
  const seen = new Set<string>()
  const ending: FollowData['contracts'] = []
  for (const c of mine) {
    if (c.status === 'pending' || contractClosed(c) || !c.end_date) continue
    const group = (c.group_key ?? '').trim()
    if (group && seen.has(group)) continue
    if (group) seen.add(group)
    const end = flexDate(c.end_date.slice(0, 10))
    if (!end) continue
    const days = Math.round((end.getTime() - today) / 86_400_000)
    if (days < 0) ending.push({ contract: c, state: 'منتهي — يحتاج تجديدًا أو إلغاء' })
    else if (days <= 30) ending.push({ contract: c, state: 'قارب على الانتهاء' })
  }
  const docs = entries
    .filter((e) => e.asset_id === asset.id && e.kind === 'document' && docNeedsAttention(e))
    .map((e) => ({
      name: String((e.data ?? {})['اسم المستند'] ?? '').trim(),
      expiry: String((e.data ?? {})['تاريخ الانتهاء'] ?? '').trim(),
    }))
  return { dues, contracts: ending, docs, maint: units.filter(unitMaintOpen) }
}

/**
  وحدات العقار الحية (units_json بلا المؤرشفة والمحذوفة)، وكل وحدة تُفتح
  بتفاصيلها وأوامرها، و«إضافة وحدة» و«المرافق العامة» كما في صفحة العقار.
*/
export function AssetUnits({
  asset,
  delegation,
  outgoing,
  onEditUnit,
  onDone,
}: {
  asset: Asset
  delegation: DelegatedAsset | null
  outgoing?: Outgoing[]
  onEditUnit: (type: string, focusKey: string) => void
  onDone: (m: string) => void
}) {
  const { t } = useI18n()
  const units = decodeUnits(asset.units_json).filter(unitIsLive)
  const [unit, setUnit] = useState<PropertyUnit | null>(null)
  const [adding, setAdding] = useState<'units' | 'facilities' | null>(null)
  const [leasing, setLeasing] = useState<{
    unit?: PropertyUnit
    existing?: UnitContract
    renewal?: Renewal
    multi?: { key: string; name: string }[]
  } | null>(null)
  const allContracts = usePageContracts()
  const allPayments = usePagePayments()
  const allEntries = usePageEntries()
  const [multiOpen, setMultiOpen] = useState<string | null>(null)
  // يُفتح صندوق الوحدة من خارج القسم («صيانة الوحدات» في السجلات).
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ assetId: string; key: string }>).detail
      if (d?.assetId !== asset.id) return
      const u = decodeUnits(asset.units_json)
        .filter(unitIsLive)
        .find((x) => unitKey(x) === d.key)
      if (u) (setMultiOpen(null), setUnit(u))
    }
    window.addEventListener(OPEN_UNIT_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_UNIT_EVENT, onOpen)
  }, [asset.id, asset.units_json])
  const [multiError, setMultiError] = useState('')
  // بحث الوحدات (الاسم/الرقم/النوع/المستأجر/رقم العقد) وفلتر الحالة.
  const [unitQuery, setUnitQuery] = useState('')
  const [unitState, setUnitState] = useState('الكل')
  const [pickingUnit, setPickingUnit] = useState(false)
  const property = asset.category === 'real_estate'
  const editable = property && !isCancelledAsset(asset) && asset.status !== ARCHIVED && canWrite(delegation)
  // إضافة وحدات ومرافق: لصاحب العقار، أو المفوَّض على العقار كاملًا بصلاحية الإضافة.
  const canGrow = editable && (!delegation || (delegation.wholeAsset && canAdd(delegation)))
  const annexes = Object.entries((asset.annexes ?? {}) as Record<string, unknown>).filter(([, v]) => Number(v) > 0)
  if (!units.length && !editable) return null
  const statuses = [...new Set(units.map((u) => u.status).filter(Boolean))]
  const vacantUnits = units.filter(
    (u) =>
      !(allContracts.data ?? []).some(
        (c) => c.asset_id === asset.id && c.unit_key === unitKey(u) && !contractClosed(c),
      ) && !(u.status ?? '').includes('ملغ'),
  )
  // _openMultiUnitContractForm: الوحدات بلا عقد قائم.
  const startMulti = () => {
    setUnit(null)
    if (vacantUnits.length < 2) setMultiError('يلزم وجود وحدتين شاغرتين على الأقل لإنشاء عقد متعدد الوحدات')
    else (setMultiError(''), setLeasing({ multi: vacantUnits.map((u) => ({ key: unitKey(u), name: u.name })) }))
  }
  const contractOf = (u: PropertyUnit) =>
    (allContracts.data ?? []).find((c) => c.asset_id === asset.id && c.unit_key === unitKey(u) && !contractClosed(c))
  const shownUnits = units.filter((u) => {
    const c = contractOf(u)
    if (unitState === 'متعدد الوحدات') {
      if (!(c?.group_key ?? '').trim()) return false
    } else if (
      unitState !== 'الكل' &&
      (unitState === 'ملغاة' ? !(u.status ?? '').includes('ملغ') : u.status !== unitState)
    )
      return false
    return matches(
      unitQuery,
      u.name,
      u.unitNumber,
      u.type,
      u.status,
      c?.tenant_name ?? '',
      c ? contractNumberOf(c) : '',
    )
  })
  // العقد متعدد الوحدات بطاقة واحدة تفتح صفحته (_MultiUnitContractPage).
  const groups = unitGroups(units, contractOf)
  const grouped = new Set(groups.flatMap((g) => g.units))
  const shownGroups = groups.filter((g) => g.units.some((u) => shownUnits.includes(u)))
  const gridUnits = shownUnits.filter((u) => !grouped.has(u))
  const multi = groups.find((g) => g.key === multiOpen) ?? null
  const openUnitKey = (key: string, name: string) => {
    const u = units.find((x) => unitKey(x) === key) ?? (name ? units.find((x) => x.name === name) : undefined)
    if (u) setUnit(u)
  }
  const follow = property
    ? propertyFollow(asset, units, allContracts.data ?? [], allPayments.data ?? [], allEntries.data ?? [])
    : null
  const renderUnitSheet = () =>
    unit && (
      <UnitSheet
        asset={asset}
        unit={unit}
        editable={editable}
        delegation={delegation}
        onClose={() => setUnit(null)}
        onEdit={() => {
          setUnit(null)
          onEditUnit(unit.type, unitKey(unit))
        }}
        onLease={(existing) => {
          setLeasing({ unit, existing })
          setUnit(null)
        }}
        onRenew={(_, renewal) => {
          setLeasing({ unit, renewal })
          setUnit(null)
        }}
        onMulti={
          units.length > 1
            ? () => {
                // _openMultiUnitContractForm: الوحدات بلا عقد قائم.
                const vacant = units.filter(
                  (u) =>
                    !(allContracts.data ?? []).some(
                      (c) => c.asset_id === asset.id && c.unit_key === unitKey(u) && !contractClosed(c),
                    ),
                )
                setUnit(null)
                if (vacant.length < 2) setMultiError('يلزم وجود وحدتين شاغرتين على الأقل لإنشاء عقد متعدد الوحدات')
                else (setMultiError(''), setLeasing({ multi: vacant.map((u) => ({ key: unitKey(u), name: u.name })) }))
              }
            : undefined
        }
        onDone={(m) => {
          setUnit(null)
          onDone(m)
        }}
      />
    )
  const renderUnitsGrid = () =>
    gridUnits.length > 0 && (
      <div className="grid grid-cols-2 gap-2 rounded-inner bg-surface p-2 sm:grid-cols-3">
        {gridUnits.slice(0, 300).map((u) => {
          const i = units.indexOf(u)
          const Icon = unitIcon(u.type)
          return (
            <button
              key={i}
              type="button"
              onClick={() => setUnit(u)}
              className="card-inner px-3 py-2 text-start hover:ring-1 hover:ring-brand"
            >
              <p dir="auto" className="flex items-center gap-1.5 text-[13px] font-extrabold text-title">
                <Icon className="size-3.5 shrink-0 text-brand" />
                <span className="truncate">{u.name || u.unitNumber || t('vocabUnit3')}</span>
              </p>
              <p className="text-[11px] text-muted">
                {[u.type, u.status]
                  .filter(Boolean)
                  .map((x) => t.stored(x))
                  .join(' · ')}
              </p>
              {/* _unitDelegationLabel: مفوَّض أنا، أو فوّضت هذه الوحدة لغيري. */}
              {(delegation || unitOutgoingBadge(outgoing, u.unitNumber ?? '', u.name ?? '', i)) && (
                <p className="mt-0.5 text-[10.5px] font-extrabold text-mod-people">
                  {t.stored(
                    delegation ? DELEGATED_LABEL : unitOutgoingBadge(outgoing, u.unitNumber ?? '', u.name ?? '', i)!,
                  )}
                </p>
              )}
            </button>
          )
        })}
      </div>
    )
  const renderAnnexes = () =>
    property &&
    (annexes.length > 0 || editable) && (
      <>
        <div className="mt-4 mb-2 flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
            <span className="h-4 w-1 rounded-full bg-gold" />
            {t('astPublicFacilities')}
          </p>
          {canGrow && (
            <button
              type="button"
              onClick={() => setAdding('facilities')}
              className="flex items-center gap-1 text-[12.5px] font-extrabold text-brand"
            >
              <Plus className="size-4" />
              {t('commonAdd')}
            </button>
          )}
        </div>
        {annexes.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {annexes.map(([k, v]) => (
              <span key={k} className="rounded-full bg-surface px-3 py-1 text-[12px] font-bold text-ink">
                {t.stored(k)} ({String(v)})
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-muted">{t('commonNoDataNow')}</p>
        )}
      </>
    )
  const renderUnitPicker = () => (
    <Sheet open={pickingUnit} onClose={() => setPickingUnit(false)}>
      <p className="text-[17px] font-extrabold text-title">{t('astChooseUnit')}</p>
      {vacantUnits.length === 0 ? (
        <p className="mt-3 text-[13px] font-bold text-muted">{t('astNoVacantUnitCreate')}</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {vacantUnits.map((u) => (
            <button
              key={unitKey(u)}
              type="button"
              data-testid="pick-unit"
              onClick={() => {
                // نموذج عقد الإيجار للوحدة مباشرة.
                setPickingUnit(false)
                setLeasing({ unit: u })
              }}
              className="card-inner flex items-center gap-2 px-3 py-2.5 text-start hover:ring-1 hover:ring-brand"
            >
              <DoorOpen className="size-4 text-brand" />
              <span dir="auto" className="flex-1 text-[13px] font-extrabold text-title">
                {u.name || u.unitNumber}
              </span>
              <span className="text-[11px] text-muted">{t.stored(u.type)}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
          <span className="h-4 w-1 rounded-full bg-gold" />
          {t('astUnits')}
          <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{units.length}</span>
        </p>
        {canGrow && (
          <button
            type="button"
            onClick={() => setAdding('units')}
            className="flex items-center gap-1 text-[12.5px] font-extrabold text-brand"
          >
            <Plus className="size-4" />
            {t('astAddUnit')}
          </button>
        )}
      </div>
      {follow && units.length > 0 && (
        <PropertyFollowUp
          data={follow}
          onOpenUnitKey={openUnitKey}
          onOpenUnit={setUnit}
          onOpenRecords={(kind) =>
            window.dispatchEvent(new CustomEvent(RECORDS_KIND_EVENT, { detail: { assetId: asset.id, kind } }))
          }
        />
      )}
      {/* أول صفحة البناية: «عقد وحدة واحدة» و«عقد متعدد الوحدات». */}
      {editable && units.length > 1 && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="lease-single-unit"
            onClick={() => {
              setMultiError('')
              setPickingUnit(true)
            }}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner border border-brand bg-white text-[12.5px] font-extrabold text-brand hover:bg-brand-soft"
          >
            <DoorOpen className="size-4" />
            {t('astSingleUnitContract')}
          </button>
          <button
            type="button"
            data-testid="lease-multi-unit"
            onClick={startMulti}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
          >
            <Building2 className="size-4" />
            {t('astMultiUnitContract')}
          </button>
        </div>
      )}
      {renderUnitPicker()}
      {multiError && (
        <p className="mb-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.stored(multiError)}
        </p>
      )}
      {statuses.length > 1 && (
        <p className="mb-2 text-[12px] text-sub">
          {statuses.map((st) => `${t.stored(st)}: ${units.filter((u) => u.status === st).length}`).join(' · ')}
        </p>
      )}
      {units.length > 1 && (
        <div className="mb-2 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchField value={unitQuery} onChange={setUnitQuery} placeholder={t('astSearchUnit')} />
          </div>
          <select
            data-testid="units-state"
            value={unitState}
            onChange={(e) => setUnitState(e.target.value)}
            className="h-11 rounded-field border border-line bg-white px-2 text-[12.5px] font-extrabold text-brand"
          >
            {['الكل', 'شاغرة', 'مؤجرة', 'مسودة', 'ملغاة', 'متعدد الوحدات'].map((x) => (
              <option key={x} value={x}>
                {t.stored(x)}
              </option>
            ))}
          </select>
        </div>
      )}
      {units.length > 0 && shownUnits.length === 0 && (
        <p className="rounded-inner bg-surface px-3 py-3 text-center text-[12.5px] font-bold text-muted">
          {t('astNoUnitsMatchSearch')}
        </p>
      )}
      {shownGroups.length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {shownGroups.map((g) => (
            <MultiUnitCard key={g.key} group={g} onOpen={() => setMultiOpen(g.key)} />
          ))}
        </div>
      )}
      {renderUnitsGrid()}
      {renderAnnexes()}
      {multi && (
        <MultiUnitSheet
          assetId={asset.id}
          title={asset.title}
          group={multi}
          payments={allPayments.data ?? []}
          onClose={() => setMultiOpen(null)}
          onOpenUnit={(u) => (setMultiOpen(null), setUnit(u))}
          onManage={(u) => (setMultiOpen(null), setUnit(u))}
        />
      )}
      {renderUnitSheet()}
      {adding && (
        <AddUnitsNow
          asset={asset}
          facilitiesOnly={adding === 'facilities'}
          onClose={() => setAdding(null)}
          onSaved={() => {}}
        />
      )}
      {leasing && (
        <LeaseForm
          asset={asset}
          unit={leasing.unit}
          multi={leasing.multi}
          propertyType={splitAssetLogs(asset.logs_json).meta[PROPERTY_TYPE_KEY] ?? ''}
          existing={leasing.existing}
          renewal={leasing.renewal}
          onClose={() => setLeasing(null)}
          onDone={(m) => {
            setLeasing(null)
            onDone(m)
          }}
        />
      )}
    </div>
  )
}

/** صفحة الوحدة: بياناتها وأوامرها (تعديل، تجميد، أرشفة) — _onUnitMenuAction. */
export function UnitSheet({
  asset,
  unit,
  editable,
  delegation,
  onClose,
  onEdit,
  onLease,
  onRenew,
  onMulti,
  onDone,
}: {
  asset: Asset
  unit: PropertyUnit
  editable: boolean
  delegation: DelegatedAsset | null
  onClose: () => void
  onEdit: () => void
  onLease: (existing?: UnitContract) => void
  onRenew: (contract: UnitContract, renewal: Renewal) => void
  onMulti?: () => void
  onDone: (m: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const contracts = usePageContracts()
  const allPayments = usePagePayments()
  // العقد الحالي للوحدة: أحدث عقد غير ملغى (_load).
  const contract = currentContract(contracts.data ?? [], asset, unit)
  const contractPayments = contract ? (allPayments.data ?? []).filter((p) => p.contract_id === contract.id) : []
  // أرشفة وحدة عليها عقد قائم: إلغاؤه بالتسوية أولًا ثم الأرشفة (_onUnitMenuAction).
  const [cancelFirst, setCancelFirst] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const key = unitKey(unit)
  const frozen = unit.status === 'مجمّدة'
  const run = async (work: () => Promise<void>, message: string) => {
    setBusy(true)
    setError('')
    try {
      await work()
      await qc.invalidateQueries({ queryKey: ['assets'] })
      setArchiving(false)
      onDone(message)
    } catch (e) {
      setError(e instanceof AssetError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
    } finally {
      setBusy(false)
    }
  }
  const action = (label: string, Icon: typeof Pencil, onClick: () => void, danger = false) => (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-inner border border-line bg-white px-2 text-[12.5px] font-extrabold hover:border-brand disabled:opacity-60 ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <Icon className="size-4" />
      {t.stored(label)}
    </button>
  )
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[12px] font-bold text-brand">
        {t.stored(unit.type)} · <span dir="auto">{asset.title}</span>
      </p>
      <h3 dir="auto" className="mt-1 text-[19px] font-extrabold text-title">
        {unit.name || t.stored(unit.type)}
      </h3>
      <div className="mt-3">
        {/* المسودة حالة الإيجار لا حالة الوحدة: «حالة الإيجار: مسودة». */}
        {contract?.status === 'pending' && !contractClosed(contract) ? (
          <InfoRow label={t('vocabLeaseStatus')} value={t('astDraft')} />
        ) : (
          <InfoRow label={t('commonStatus')} value={t.stored(unit.status)} />
        )}
        {unitInfoRows(unit).map(([k, v]) => (
          <InfoRow key={k} label={k} value={v} />
        ))}
      </div>
      {editable && canEdit(delegation) && (
        <div className="mt-4 flex gap-2">
          {/* تعديل الوحدة من شاشة العقار: للمفوَّض على العقار كاملًا. */}
          {(!delegation || delegation.wholeAsset) && action('تعديل', Pencil, onEdit)}
          {action(frozen ? 'إلغاء التجميد' : 'تجميد', Snowflake, () =>
            run(() => toggleUnitFreeze(asset.id, key), frozen ? 'أُلغي تجميد الوحدة' : 'جُمّدت الوحدة'),
          )}
          {/* الأرشفة لصاحب العقار وحده. */}
          {!delegation &&
            action('أرشفة', Archive, () => {
              setError('')
              if (contract && unitHasOpenContract(asset.id, key, contracts.data ?? [])) setCancelFirst(true)
              else setArchiving(true)
            })}
        </div>
      )}
      {error && !archiving && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <UnitLeaseBox
        asset={asset}
        unit={unit}
        editable={editable}
        onLease={onLease}
        onRenew={onRenew}
        onMulti={onMulti}
        onDone={onDone}
      />
      <UnitLogBox unit={unit} />
      {cancelFirst && contract && (
        <CancelContractFlow
          asset={asset}
          unit={unit}
          contract={contract}
          payments={contractPayments}
          confirmed
          onClose={() => setCancelFirst(false)}
          onDone={() => {
            setCancelFirst(false)
            void run(
              () =>
                archiveUnit(
                  asset.id,
                  key,
                  (contracts.data ?? []).filter((c) => c.id !== contract.id),
                ),
              `${t('vocabArchived2')} ${unit.name} — ${t('webFindArchivePage')}`,
            )
          }}
        />
      )}
      <Confirm
        open={archiving}
        title={t('noticeArchive')}
        message={`«${unit.name}» — ${t('webUnitMoveArchiveAppear')}`}
        busy={busy}
        error={error}
        onConfirm={() =>
          run(
            () => archiveUnit(asset.id, key, contracts.data ?? []),
            `${t('vocabArchived2')} ${unit.name} — ${t('webFindArchivePage')}`,
          )
        }
        onCancel={() => setArchiving(false)}
      />
    </Sheet>
  )
}

export const CONTRACT_STATUS: Record<string, string> = {
  active: 'نشط',
  expired: 'منتهي',
  pending: 'مسودة',
  late: 'متأخر',
  ended: 'منتهي',
  cancelled: 'ملغى',
}

/** عقود وحدات الأصل ودفعاتها (property_unit_contracts / property_unit_payments). */
/** «التفاصيل المالية للوحدات»: الإيجارية والرسوم لكل وحدة، والتأمين منفصلًا (_breakdownSections). */
export function UnitsFinanceTable({ contracts, payments }: { contracts: UnitContract[]; payments: UnitPayment[] }) {
  const { t } = useI18n()
  const byUnit = new Map<string, Record<string, [number, number]>>()
  for (const c of contracts) {
    const unit = (c.unit_name || c.unit_key || '').trim() || t('vocabUnit3')
    for (const p of payments) {
      if (p.contract_id !== c.id) continue
      const kind = (payExtra(p.notes)[PAY.kind] || PAY.rent).trim()
      const key = kind === PAY.fee ? PAY.fee : kind === PAY.deposit ? PAY.deposit : PAY.rent
      const kinds = byUnit.get(unit) ?? {}
      const cur = kinds[key] ?? [0, 0]
      kinds[key] = [cur[0] + Number(p.amount_due || 0), cur[1] + Number(p.amount_paid || 0)]
      byUnit.set(unit, kinds)
    }
  }
  if (!byUnit.size)
    return <p className="text-[11.5px] font-bold leading-relaxed text-sub">{t('astNoPaymentsTableAppears')}</p>
  const rows: { cells: string[]; strong?: boolean }[] = []
  const deposits: { cells: string[]; strong?: boolean }[] = []
  let all = [0, 0]
  let dep = [0, 0]
  for (const [unit, kinds] of byUnit) {
    let u = [0, 0]
    for (const [kind, label] of [
      [PAY.rent, 'الدفعات الإيجارية'],
      [PAY.fee, 'الرسوم الإدارية'],
    ] as const) {
      const v = kinds[kind]
      if (!v) continue
      rows.push({ cells: [unit, t.stored(label), money(v[0]), money(v[1]), money(Math.max(0, v[0] - v[1]))] })
      u = [u[0] + v[0], u[1] + v[1]]
    }
    if (u[0] > 0 || u[1] > 0)
      rows.push({
        cells: [unit, t('vocabUnitTotal'), money(u[0]), money(u[1]), money(Math.max(0, u[0] - u[1]))],
        strong: true,
      })
    all = [all[0] + u[0], all[1] + u[1]]
    const d = kinds[PAY.deposit]
    if (d) {
      deposits.push({ cells: [unit, money(d[0]), money(d[1]), money(Math.max(0, d[0] - d[1]))] })
      dep = [dep[0] + d[0], dep[1] + d[1]]
    }
  }
  rows.push({
    cells: [t('commonAll'), t('commonTotal'), money(all[0]), money(all[1]), money(Math.max(0, all[0] - all[1]))],
    strong: true,
  })
  if (deposits.length)
    deposits.push({
      cells: [t('commonTotal'), money(dep[0]), money(dep[1]), money(Math.max(0, dep[0] - dep[1]))],
      strong: true,
    })
  const table = (title: string, heads: string[], body: { cells: string[]; strong?: boolean }[]) => (
    <div className="mb-3">
      <p className="mb-1.5 text-[12.5px] font-extrabold text-brand">{t.stored(title)}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-[11.5px]">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h} className="border border-line bg-brand px-2 py-1.5 text-start font-extrabold text-white">
                  {t.stored(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((r, i) => (
              <tr key={i} className={r.strong ? 'bg-brand-soft/60' : ''}>
                {r.cells.map((c, k) => (
                  <td
                    key={k}
                    dir="auto"
                    className={cn(
                      'border border-line px-2 py-1.5',
                      r.strong ? 'font-extrabold text-title' : 'font-semibold text-ink',
                    )}
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
  return (
    <div>
      {table('الدفعات الإيجارية والرسوم الإدارية', ['الوحدة', 'البند', 'الإجمالي', 'المسدد', 'المتبقي'], rows)}
      {deposits.length > 0 && table('التأمين', ['الوحدة', 'التأمين', 'المسدد', 'المتبقي'], deposits)}
    </div>
  )
}

export function AssetContracts({ asset, delegation }: { asset: Asset; delegation: DelegatedAsset | null }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [paying, setPaying] = useState<UnitPayment | null>(null)
  const [done, setDone] = useState('')
  // «+ إضافة دفعة»: اختيار العقد (إن تعدّد) ثم نافذة الدفعة نفسها في العقد.
  const [choosing, setChoosing] = useState(false)
  const [adding, setAdding] = useState<UnitContract | null>(null)
  const currency = useCurrency()
  const contracts = usePageContracts()
  const payments = usePagePayments()
  const mine = (contracts.data ?? []).filter((c) => c.asset_id === asset.id)
  const flash = (m: string) => {
    setDone(m)
    window.setTimeout(() => setDone(''), 4000)
  }
  const refresh = () =>
    Promise.all(['assets', 'unit-contracts', 'unit-payments'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
  const live = mine.filter((c) => c.status !== 'cancelled')
  const writable = asset.status !== ARCHIVED && !isCancelledAsset(asset) && canPay(delegation)
  const startAdd = () => {
    if (!live.length) return flash(t('astNoContractCreateContract'))
    if (live.length === 1) return setAdding(live[0])
    setChoosing(true)
  }
  // نقطة حمراء: مستحق مالي (مستحقة أو متأخرة) على عقد قائم معتمد (_isCurrentDue).
  const hasDue = mine.some(
    (c) =>
      c.status !== 'pending' &&
      !contractClosed(c) &&
      (payments.data ?? []).some((p) => p.contract_id === c.id && ['مستحقة', 'متأخرة'].includes(payStatusLabel(p))),
  )
  const box = 'mt-3 rounded-inner border border-line bg-white p-3'
  const renderPaymentsBox = () => (
    <div data-testid="asset-pay-box" className={box}>
      <p className="mb-2 flex items-center gap-2 text-[13.5px] font-extrabold text-title">
        <ListChecks className="size-4 text-brand" />
        {t('astViewPayPayments')}
        <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{mine.length}</span>
      </p>
      {mine.length === 0 ? (
        <p className="text-[11.5px] font-bold text-sub">{t('persNoPayments')}</p>
      ) : (
        <div className="flex flex-col gap-2 rounded-inner bg-surface p-2">
          {mine.map((c) => {
            const pays = (payments.data ?? []).filter((p) => p.contract_id === c.id)
            const due = pays.reduce((s, p) => s + Number(p.amount_due || 0), 0)
            const paid = pays.reduce((s, p) => s + Number(p.amount_paid || 0), 0)
            return (
              <details key={c.id} className="card-inner px-3 py-2">
                <summary className="cursor-pointer list-none">
                  <div className="flex flex-wrap items-center gap-2">
                    <p dir="auto" className="text-[13px] font-extrabold text-title">
                      {c.unit_name || c.unit_key}
                      {c.tenant_name ? ` — ${c.tenant_name}` : ''}
                    </p>
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                      {t.stored(CONTRACT_STATUS[c.status] ?? c.status)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {date(c.start_date)} — {date(c.end_date)} · {t('vocabAnnualRent')}:{' '}
                    {money(c.annual_rent, t.stored(currency))} · {t.stored(c.payment_cycle)}
                  </p>
                  {pays.length > 0 && (
                    <p className="mt-0.5 text-[11px] text-sub">
                      {t('vocabPaid')}: {money(paid, t.stored(currency))} · {t('astRemaining')}:{' '}
                      {money(Math.max(0, due - paid), t.stored(currency))}
                    </p>
                  )}
                </summary>
                {pays.length > 0 && (
                  <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
                    {pays.map((p) => {
                      const left = Number(p.amount_due || 0) - Number(p.amount_paid || 0)
                      return (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <span className="text-muted">{date(p.due_date)}</span>
                          <span className="font-bold text-ink">{money(p.amount_due, t.stored(currency))}</span>
                          <span className={left > 0.009 ? 'font-bold text-gold-dark' : 'font-bold text-brand'}>
                            {left > 0.009 ? `${t('astRemaining')}: ${money(left)}` : t('vocabPaid10')}
                          </span>
                          {left > 0.009 && asset.status !== ARCHIVED && canPay(delegation) && (
                            <button
                              type="button"
                              onClick={() => setPaying(p)}
                              className="h-7 rounded-inner bg-brand px-2.5 text-[11.5px] font-extrabold text-white hover:bg-brand-dark"
                            >
                              {t('vocabRecordPayment2')}
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
  return (
    <div className="mt-5">
      <p className="mb-2 flex items-center gap-2 text-[14px] font-extrabold text-title">
        <span className="h-4 w-1 rounded-full bg-gold" />
        {t('vocabFinancialTransactions')}
        {hasDue && <span data-dot="" title={t('vocabDues2')} className="size-2.5 rounded-full bg-danger" />}
      </p>
      {done && (
        <p className="mb-2 flex items-center gap-2 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t.message(done)}
        </p>
      )}
      {/* ١) «التفاصيل المالية للوحدات» جدولًا. */}
      <div data-testid="asset-finance-table" className={box}>
        <p className="mb-2 flex items-center gap-2 text-[13.5px] font-extrabold text-title">
          <Table2 className="size-4 text-brand" />
          {t('astUnitsFinancialDetails')}
        </p>
        <UnitsFinanceTable contracts={mine} payments={payments.data ?? []} />
      </div>
      {/* ٢) «عرض / سداد الدفعات»: العقود ودفعاتها وسدادها كما كانت، وتحتها «+ إضافة دفعة». */}
      {renderPaymentsBox()}
      {writable && (
        <button
          type="button"
          data-testid="asset-add-payment"
          onClick={startAdd}
          className="mt-2.5 flex h-11 w-full items-center justify-center gap-1.5 rounded-field border border-brand bg-white text-[13px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <Plus className="size-4" />
          {t('persAddPayment')}
        </button>
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('astChooseContract')}</p>
        <div className="mt-3 flex flex-col gap-2">
          {live.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setChoosing(false)
                setAdding(c)
              }}
              className="flex flex-col rounded-field border border-line bg-white px-4 py-2.5 text-start hover:border-brand"
            >
              <span dir="auto" className="text-[13.5px] font-extrabold text-ink">
                {[c.unit_name || c.unit_key, c.tenant_name].filter(Boolean).join(' · ')}
              </span>
              <span className="text-[11px] text-muted">
                {date(c.start_date)} — {date(c.end_date)}
              </span>
            </button>
          ))}
        </div>
      </Sheet>
      {adding && leaseHasData(adding) && (
        <LeaseRowAdd
          contract={adding}
          onClose={() => setAdding(null)}
          onSaved={() => refresh()}
          onDone={() => {
            setAdding(null)
            flash(t('persPaymentSavedSuccessfully'))
          }}
        />
      )}
      {adding && !leaseHasData(adding) && (
        <PaymentForm
          contractId={adding.id}
          existing={null}
          onClose={() => setAdding(null)}
          onDone={async () => {
            setAdding(null)
            await refresh()
            flash(t('persPaymentSavedSuccessfully'))
          }}
        />
      )}
      {paying && (
        <SettleRent
          payment={paying}
          currency={currency}
          onClose={() => setPaying(null)}
          onDone={(m) => (setPaying(null), setDone(m), window.setTimeout(() => setDone(''), 4000))}
        />
      )}
    </div>
  )
}
