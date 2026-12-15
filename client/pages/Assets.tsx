import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  Ban,
  Building2,
  CheckCircle2,
  DoorOpen,
  FileSearch,
  LayoutGrid,
  MoreVertical,
  Pencil,
  Plus,
  Snowflake,
  Trash2,
  UserCheck,
  UserCog,
  UserRoundCheck,
  Table2,
  ListChecks,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import {
  ARCHIVED,
  assetMeta,
  assetUnits,
  useCurrency,
  type Asset,
  type AssetEntry,
  type UnitContract,
  type UnitPayment,
} from '@/lib/data'
import {
  DELEGATED_LABEL,
  allowsEntryKind,
  allowsSection,
  canAdd,
  canDelete,
  canEdit,
  canPay,
  canWrite,
  delegatedOf,
  sectionsOnly,
  usePageAssets,
  usePageContracts,
  usePageEntries,
  usePagePayments,
  type DelegatedAsset,
} from '@/lib/delegatedAssets'
import { DelegationCard } from '@/components/DelegatedAsset'
import { ModuleLinks } from '@/components/ModuleLinks'
import {
  OUTGOING_LABEL,
  incomingOwnerName,
  incomingTargetsText,
  outgoingBadge,
  outgoingNote,
  unitOutgoingBadge,
  useOutgoingDelegations,
  usePendingIncoming,
  type Outgoing,
} from '@/lib/outgoing'
import { ASSET_GROUPS, MODULE_COLORS, assetGroup } from '@/lib/catalog'
import { cn, date, matches, money } from '@/lib/format'
import { PAY } from '@/lib/lease'
import { contractNumberOf } from '@/lib/contractState'
import { FileButton } from '@/components/FileButton'
import { Chip, Empty, ErrorBox, InfoRow, Loading, PageHeader, SearchField, SectionTitle, Sheet } from '@/components/ui'
import { EntryCard } from '@/components/EntryCard'
import { Confirm } from '@/components/Confirm'
import { AssetEntryForm } from '@/components/AssetEntryForm'
import {
  ASSET_GROUPS_W,
  AssetError,
  FILE_FIELD,
  canDeleteEntry,
  deleteEntry,
  groupOf,
  payExtra,
  type AssetGroup,
} from '@/lib/assetWrite'
import { errorText } from '@/lib/supabase'
import { VehicleForm, VehicleTypePicker } from '@/components/VehicleForm'
import { vehicleClassOf, vehicleDraftOf, vehicleTypeOf } from '@/lib/vehicleWrite'
import { archiveAsset, cancelAsset, cancelBlockedMessage, isCancelledAsset } from '@/lib/assetStatus'
import { PropertyWizard } from '@/components/PropertyWizard'
import { AddUnitsNow, PropertyEditor } from '@/components/PropertyEditor'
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
  UnitMaintList,
  maintIsOpen,
  unitGroups,
  unitMaintOpen,
  unitMaintRows,
  type FollowData,
} from '@/components/PropertyFollow'
import { ActivityLeaseBox, activityPrefill, branchPrefill } from '@/components/ActivityLease'
import { ActivityBranches, ActivityEditSheet, ActivityEmployees } from '@/components/ActivityParts'
import { VehicleLeaseBox, vehicleLeaseMode, vehicleTermsTemplate } from '@/components/VehicleLease'
import { AnnexesBox, AssetPeopleBox } from '@/components/AssetExtras'
import { AssetLogBox, UnitLogBox } from '@/components/LogBox'
import { branchesOf, isBranch } from '@/lib/activityWrite'
import { ACTIVITY_TYPES } from '@/lib/lease'
import { splitLogs as splitAssetLogs } from '@/lib/vehicleWrite'

// أسماء الفئات في لوحة التحكم (VISIBILITY_PAGES ← assets).
const ADMIN_TITLE: Record<string, string> = {
  real_estate: 'العقارات',
  activity: 'الأنشطة التجارية',
  equipment: 'المركبات ووسائل النقل',
}

export default function Assets() {
  const { t } = useI18n()
  const { hidden } = useSession()
  const assets = usePageAssets()
  const entries = usePageEntries()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const flash = (message: string) => {
    // المفوَّض حفظ شيئًا في عنصر فوّضه صاحبه: يُقال له إن صاحبه أُشعر.
    const d = delegatedOf(params.get('open'))
    setNotice(
      d && message
        ? `${t(message)} — ${t('تم الحفظ وإشعار')} ${d.ownerName.trim() || d.ownerFnd} ${t('بما قمت به')}`
        : message,
    )
    window.setTimeout(() => setNotice(''), 4000)
  }

  const groups = ASSET_GROUPS.filter((g) => !ADMIN_TITLE[g.key] || !hidden.has(`category:assets:${ADMIN_TITLE[g.key]}`))
  // المؤرشف مكانه الأرشيف.
  const visible = (assets.data ?? []).filter(
    (a) => a.status !== ARCHIVED && groups.some((g) => g.key === assetGroup(a.category)),
  )
  // الفرع يظهر داخل نشاطه الرئيسي (قسم «الفروع») كالوحدة داخل عقارها.
  const all = visible.filter((a) => !isBranch(a))
  // ما فوّضته أنا لغيري (وسم «فوّضت غيري بإدارته»)، وما وصلني ولم أقبله.
  const isMineDelegated = useCallback((id: string) => !!delegatedOf(id), [])
  const outgoing = useOutgoingDelegations(assets.data, isMineDelegated)
  const outgoingCount = all.filter((a) => outgoing.has(a.id)).length
  const pendingIncoming = usePendingIncoming()
  const list = useMemo(
    () =>
      all.filter(
        (a) =>
          (filter === 'all' ||
            (filter === DELEGATED_LABEL
              ? !!delegatedOf(a.id)
              : filter === OUTGOING_LABEL
                ? outgoing.has(a.id)
                : assetGroup(a.category) === filter)) &&
          matches(search, a.title, a.sub_type, a.location_or_type, a.owner, a.tenant),
      ),
    [all, filter, search, outgoing],
  )
  const open = visible.find((a) => a.id === params.get('open'))
  const openDelegation = open ? delegatedOf(open.id) : null
  const delegatedCount = all.filter((a) => !!delegatedOf(a.id)).length
  const [picking, setPicking] = useState(false)
  const [vehicle, setVehicle] = useState<{ vehicleClass: string; vehicleType: string; asset?: Asset } | null>(null)
  const canAddVehicle = groups.some((g) => g.key === 'equipment')
  const canAddProperty = groups.some((g) => g.key === 'real_estate')
  const canAddActivity = groups.some((g) => g.key === 'activity')
  const [addingActivity, setAddingActivity] = useState(false)
  const [activityLease, setActivityLease] = useState<{ asset: Asset; renewal?: Renewal } | null>(null)
  const activityClasses = ACTIVITY_TYPES.filter((x) => !hidden.has(`item:assets:الأنشطة التجارية:${x}`))
  const [addingProperty, setAddingProperty] = useState(false)
  const [editing, setEditing] = useState<{ asset: Asset; type?: string; focusKey?: string } | null>(null)
  const [editingActivity, setEditingActivity] = useState<Asset | null>(null)
  const [addingBranch, setAddingBranch] = useState<Asset | null>(null)
  const [vehicleLease, setVehicleLease] = useState<{ asset: Asset; existing?: UnitContract; renewal?: Renewal } | null>(
    null,
  )

  // «+ إضافة جديدة» في الرئيسية: ?add=property|activity|vehicle يفتح نموذج
  // الإضافة ثم يُحذف من الرابط.
  useEffect(() => {
    const add = params.get('add')
    if (!add) return
    if (add === 'property' && canAddProperty) setAddingProperty(true)
    if (add === 'activity' && canAddActivity) setAddingActivity(true)
    if (add === 'vehicle' && canAddVehicle) setPicking(true)
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true })
  }, [params, setParams, canAddProperty, canAddActivity, canAddVehicle])

  if (moduleHidden(hidden, 'assets')) {
    return (
      <>
        <PageHeader
          icon={Building2}
          color={MODULE_COLORS.assets}
          title="العقارات / الأنشطة التجارية / المركبات ووسائل النقل"
        />
        <Empty icon={Building2} text="غير متاح حاليًا" />
      </>
    )
  }

  return (
    <div>
      <PageHeader
        icon={Building2}
        color={MODULE_COLORS.assets}
        title="العقارات / الأنشطة التجارية / المركبات ووسائل النقل"
        subtitle="إدارة ومتابعة كل ما يتعلق بالأصول والاستثمار"
      />
      <ModuleLinks modules={['العقارات', 'الأنشطة التجارية', 'المركبات ووسائل النقل']} />
      {/* البحث في العقود: برقم العقد الفريد، وبالفترة، وبالحالة. */}
      <Link
        to="/contracts"
        data-testid="contracts-search-open"
        className="mb-3 flex h-11 items-center justify-center gap-1.5 rounded-inner border border-line bg-white text-[13px] font-extrabold text-brand hover:bg-brand-soft"
      >
        <FileSearch className="size-4" />
        {t('البحث في العقود')}
      </Link>
      {notice && (
        <p className="mb-3 flex items-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t(notice)}
        </p>
      )}

      <SectionTitle>{t('الفئات')}</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Chip
          active={filter === 'all'}
          label="الكل"
          icon={LayoutGrid}
          count={all.length}
          onClick={() => setFilter('all')}
        />
        {groups.map((g) => {
          const n = all.filter((a) => assetGroup(a.category) === g.key).length
          if (!n) return null
          return (
            <Chip
              key={g.key}
              active={filter === g.key}
              label={g.label}
              icon={g.icon}
              count={n}
              onClick={() => setFilter(g.key)}
            />
          )
        })}
        {delegatedCount > 0 && (
          <Chip
            active={filter === DELEGATED_LABEL}
            label={DELEGATED_LABEL}
            icon={UserCheck}
            count={delegatedCount}
            onClick={() => setFilter(DELEGATED_LABEL)}
          />
        )}
        {outgoingCount > 0 && (
          <Chip
            active={filter === OUTGOING_LABEL}
            label={OUTGOING_LABEL}
            icon={UserCog}
            count={outgoingCount}
            onClick={() => setFilter(OUTGOING_LABEL)}
          />
        )}
      </div>
      {/* البحث تحت الفئات (كالتطبيق). */}
      <div className="mt-3">
        <SearchField value={search} onChange={setSearch} placeholder="بحث" />
      </div>

      {/* تفويض وصلني على عقار/نشاط/مركبة ولم أقبله بعد — يظهر ولو لم يكن عندي أصول. */}
      {pendingIncoming.map((d) => (
        <Link
          key={d.id}
          to={`/delegations?incoming=${d.id}`}
          className="mt-3 flex items-start gap-3 rounded-inner bg-gold-soft px-4 py-3 hover:ring-1 hover:ring-gold"
        >
          <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-gold-dark" />
          <span className="min-w-0 flex-1">
            <span dir="auto" className="block text-[13px] font-extrabold leading-relaxed text-title">
              {t('فوّضك')} {incomingOwnerName(d) || t('صاحب التفويض')} {t('بإدارة')} {incomingTargetsText(d, t)}
            </span>
            <span className="mt-0.5 block text-[11.5px] font-bold leading-relaxed text-gold-dark">
              {t('بانتظار قبولك — اضغط لعرض التفويض وقبوله، ثم يظهر هنا بوسم «مفوَّض أنا بإدارته»')}
            </span>
          </span>
        </Link>
      ))}

      <SectionTitle count={list.length}>{t('العناصر')}</SectionTitle>
      {assets.isLoading ? (
        <Loading />
      ) : assets.error ? (
        <ErrorBox error={assets.error} />
      ) : list.length === 0 ? (
        <Empty icon={Building2} text={search ? 'لا توجد نتائج مطابقة' : 'لا توجد بيانات حالياً'} />
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {list.map((a) => {
            const group = ASSET_GROUPS.find((g) => g.key === assetGroup(a.category))
            return (
              <EntryCard
                key={a.id}
                icon={group?.icon ?? Building2}
                color={group?.color ?? MODULE_COLORS.assets}
                title={a.title}
                type={[t(a.sub_type), a.location_or_type].filter(Boolean).join(' · ')}
                badge={
                  isCancelledAsset(a) && pendingFollowUps(a.id, entries.data ?? []) > 0
                    ? 'ملغي - تحتاج متابعة'
                    : a.status
                      ? a.status
                      : undefined
                }
                badgeDanger={isCancelledAsset(a) && pendingFollowUps(a.id, entries.data ?? []) > 0}
                meta={
                  [
                    delegatedOf(a.id)
                      ? t(DELEGATED_LABEL)
                      : outgoingBadge(outgoing.get(a.id))
                        ? t(outgoingBadge(outgoing.get(a.id))!)
                        : '',
                    a.end_date ? `${t('تاريخ الانتهاء')}: ${date(a.end_date)}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                onClick={() => setParams({ open: a.id })}
              />
            )
          })}
        </div>
      )}

      <Sheet open={!!open} onClose={() => setParams({})}>
        {open && (
          <div>
            <p
              className="text-[12px] font-bold"
              style={{ color: ASSET_GROUPS.find((g) => g.key === assetGroup(open.category))?.color }}
            >
              {t(isBranch(open) ? 'فرع' : (ASSET_GROUPS.find((g) => g.key === assetGroup(open.category))?.label ?? ''))}
            </p>
            <div className="mt-1 flex items-start justify-between gap-2">
              <h2 className="text-[20px] font-extrabold text-title">{open.title}</h2>
              <AssetMenu
                asset={open}
                delegation={openDelegation}
                onEdit={
                  isCancelledAsset(open) || (openDelegation && !(openDelegation.wholeAsset && canEdit(openDelegation)))
                    ? undefined
                    : assetGroup(open.category) === 'equipment'
                      ? () =>
                          setVehicle({
                            vehicleClass: vehicleClassOf(open),
                            vehicleType: vehicleTypeOf(open),
                            asset: open,
                          })
                      : open.category === 'real_estate'
                        ? () => setEditing({ asset: open })
                        : assetGroup(open.category) === 'activity'
                          ? () => setEditingActivity(open)
                          : undefined
                }
                onDone={(m, leave) => {
                  if (leave) setParams({})
                  flash(m)
                }}
              />
            </div>
            <div className="mt-4">
              <InfoRow label="النوع" value={t(open.sub_type)} />
              <InfoRow label="الموقع" value={open.location_or_type} />
              <InfoRow label="الحالة" value={t(open.status)} />
              <InfoRow label="المالك" value={open.owner} />
              <InfoRow label="المستأجر" value={open.tenant} />
              <InfoRow label="قيمة الإيجار" value={open.rent_value} />
              <InfoRow label="المبلغ" value={open.amount_label} />
              <InfoRow label="تاريخ الانتهاء" value={date(open.end_date)} />
              <InfoRow label="ملاحظة المتابعة" value={open.followup_note} />
              <InfoRow label="الوصف العام" value={open.description} />
              <InfoRow label="تاريخ الإضافة" value={date(open.created_at)} />
              {Object.entries(assetMeta(open))
                .filter(([k, v]) => v && !/[\\/]/.test(v) && !SENSITIVE.test(k))
                .slice(0, 30)
                .map(([k, v]) => (
                  <InfoRow key={k} label={k} value={v} />
                ))}
            </div>
            {!openDelegation && outgoing.has(open.id) && (
              <p className="mt-4 flex items-start gap-2 rounded-inner bg-brand-soft px-3 py-2.5 text-[12.5px] font-bold leading-relaxed text-brand">
                <UserCog className="mt-0.5 size-4 shrink-0" />
                <span dir="auto">{outgoingNote(outgoing.get(open.id), t)}</span>
              </p>
            )}
            {openDelegation && (
              <DelegationCard
                asset={open}
                delegation={openDelegation}
                onWithdrawn={(m) => {
                  setParams({})
                  setNotice(m)
                  window.setTimeout(() => setNotice(''), 4000)
                }}
              />
            )}
            {sectionsOnly(openDelegation) && (
              <p
                className="mt-3 rounded-inner bg-surface px-4 py-3 text-[12px] text-sub"
                data-testid="delegated-sections"
              >
                {t('مفوَّض على أقسام:')} {openDelegation!.sections!.map((x) => t(x)).join('، ')}
              </p>
            )}
            {allowsSection(openDelegation, 'الوحدات') && (
              <AssetUnits
                asset={open}
                delegation={openDelegation}
                outgoing={outgoing.get(open.id)}
                onEditUnit={(type, focusKey) => setEditing({ asset: open, type, focusKey })}
                onDone={flash}
              />
            )}
            {assetGroup(open.category) === 'activity' && (
              <ActivityLeaseBox
                asset={open}
                editable={!isCancelledAsset(open) && open.status !== ARCHIVED && canWrite(openDelegation)}
                onLease={() => setActivityLease({ asset: open })}
                onRenew={(_, renewal) => setActivityLease({ asset: open, renewal })}
                onDone={flash}
              />
            )}
            {assetGroup(open.category) === 'equipment' && (
              <VehicleLeaseBox
                asset={open}
                editable={!isCancelledAsset(open) && open.status !== ARCHIVED && canWrite(openDelegation)}
                canAdd={canAdd(openDelegation)}
                onLease={(existing) => setVehicleLease({ asset: open, existing })}
                onRenew={(_, renewal) => setVehicleLease({ asset: open, renewal })}
                onDone={flash}
              />
            )}
            {assetGroup(open.category) === 'activity' && !isBranch(open) && (
              <ActivityBranches
                branches={branchesOf(visible, open.id)}
                editable={!openDelegation && !isCancelledAsset(open) && open.status !== ARCHIVED}
                onOpen={(id) => setParams({ open: id })}
                onAdd={() => setAddingBranch(open)}
              />
            )}
            {assetGroup(open.category) === 'activity' && (
              <ActivityEmployees
                asset={open}
                editable={!isCancelledAsset(open) && open.status !== ARCHIVED && canWrite(openDelegation)}
                canRemove={canDelete(openDelegation)}
                onDone={flash}
              />
            )}
            {(assetGroup(open.category) === 'activity' || assetGroup(open.category) === 'equipment') && (
              <AnnexesBox
                asset={open}
                vehicle={assetGroup(open.category) === 'equipment'}
                editable={!isCancelledAsset(open) && open.status !== ARCHIVED && canWrite(openDelegation)}
                onDone={flash}
              />
            )}
            {allowsSection(openDelegation, 'الأفراد والجهات') && (
              <AssetPeopleBox
                asset={open}
                editable={!isCancelledAsset(open) && open.status !== ARCHIVED && !openDelegation}
                onDone={flash}
              />
            )}
            {!sectionsOnly(openDelegation) && <AssetLogBox asset={open} />}
            {(allowsSection(openDelegation, 'الوحدات') || allowsSection(openDelegation, 'الحركات المالية')) && (
              <AssetContracts asset={open} delegation={openDelegation} />
            )}
            <AssetRecords asset={open} delegation={openDelegation} onChanged={(m) => (setParams({}), flash(m))} />
            <p className="mt-5 rounded-inner bg-surface px-4 py-3 text-[12px] text-sub">
              {t(
                openDelegation
                  ? 'ما تحفظه هنا يُحفظ باسم المالك ويصله إشعاره.'
                  : 'التعديل هنا يحفظ في حسابك ويظهر في التطبيق.',
              )}
            </p>
          </div>
        )}
      </Sheet>
      {addingActivity && (
        <LeaseForm
          propertyType=""
          activity={{ classOptions: activityClasses }}
          onClose={() => setAddingActivity(false)}
          onDone={(m) => {
            setAddingActivity(false)
            setFilter('activity')
            flash(m)
          }}
        />
      )}
      {activityLease && (
        <LeaseForm
          asset={activityLease.asset}
          propertyType=""
          renewal={activityLease.renewal}
          activity={{
            classOptions: activityClasses,
            prefill: activityLease.renewal ? undefined : activityPrefill(activityLease.asset),
          }}
          onClose={() => setActivityLease(null)}
          onDone={(m) => {
            setActivityLease(null)
            flash(m)
          }}
        />
      )}
      {editingActivity && (
        <ActivityEditSheet
          asset={editingActivity}
          onClose={() => setEditingActivity(null)}
          onDone={(m) => {
            setEditingActivity(null)
            flash(m)
          }}
        />
      )}
      {addingBranch && (
        <LeaseForm
          propertyType=""
          activity={{
            classOptions: activityClasses,
            prefill: branchPrefill(addingBranch),
            branch: { parent: addingBranch, count: branchesOf(visible, addingBranch.id).length },
          }}
          onClose={() => setAddingBranch(null)}
          onDone={(m) => {
            setAddingBranch(null)
            flash(m)
          }}
        />
      )}
      {vehicleLease && (
        <LeaseForm
          asset={vehicleLease.asset}
          propertyType=""
          existing={vehicleLease.existing}
          renewal={vehicleLease.renewal}
          vehicle={vehicleLeaseMode(
            vehicleLease.asset,
            vehicleLease.existing || vehicleLease.renewal ? undefined : vehicleTermsTemplate(vehicleLease.asset),
          )}
          onClose={() => setVehicleLease(null)}
          onDone={(m) => {
            setVehicleLease(null)
            flash(m)
          }}
        />
      )}
      {addingProperty && (
        <PropertyWizard
          onClose={() => setAddingProperty(false)}
          onDone={(m) => {
            setAddingProperty(false)
            setFilter('real_estate')
            flash(m)
          }}
        />
      )}
      {editing && (
        <PropertyEditor
          asset={editing.asset}
          initialType={editing.type}
          focusKey={editing.focusKey}
          onClose={() => setEditing(null)}
          onDone={(m) => {
            setEditing(null)
            flash(m)
          }}
        />
      )}
      {picking && (
        <VehicleTypePicker
          onClose={() => setPicking(false)}
          onPick={(vehicleClass, vehicleType) => {
            setPicking(false)
            setVehicle({ vehicleClass, vehicleType })
          }}
        />
      )}
      {vehicle && (
        <VehicleForm
          vehicleClass={vehicle.vehicleClass}
          vehicleType={vehicle.vehicleType}
          initial={vehicle.asset ? vehicleDraftOf(vehicle.asset) : undefined}
          assetId={vehicle.asset?.id}
          onClose={() => setVehicle(null)}
          onDone={(m) => {
            setVehicle(null)
            if (vehicle.asset) setParams({})
            else setFilter('equipment')
            flash(m)
          }}
        />
      )}
    </div>
  )
}

/** قائمة الثلاث نقاط: تعديل (المركبة)، إلغاء، أرشفة — بتأكيد كما في التطبيق. */
function AssetMenu({
  asset,
  delegation,
  onEdit,
  onDone,
}: {
  asset: Asset
  delegation: DelegatedAsset | null
  onEdit?: () => void
  onDone: (message: string, leave: boolean) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const contracts = usePageContracts()
  const [menu, setMenu] = useState(false)
  const [action, setAction] = useState<'cancel' | 'archive' | null>(null)
  const [blocked, setBlocked] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (asset.status === ARCHIVED) return null
  // الإلغاء والأرشفة لصاحب العنصر وحده؛ المفوَّض يعدّل حسب صلاحياته.
  if (delegation && !onEdit) return null
  const cancelled = isCancelledAsset(asset)
  const item = (label: string, Icon: typeof Pencil, onClick: () => void, danger = false) => (
    <button
      type="button"
      onClick={() => {
        setMenu(false)
        onClick()
      }}
      className={`flex h-12 items-center gap-2 rounded-inner border border-line bg-white px-3 text-[13.5px] font-bold hover:border-brand ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <Icon className="size-4" />
      {t(label)}
    </button>
  )
  return (
    <>
      <button
        type="button"
        aria-label={t('خيارات')}
        onClick={() => setMenu(true)}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-sub hover:text-brand"
      >
        <MoreVertical className="size-5" />
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <p className="text-[18px] font-extrabold text-title">{t('خيارات')}</p>
        <p className="mt-0.5 text-[12px] text-muted" dir="auto">
          {asset.title}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {onEdit && item('تعديل بيانات', Pencil, onEdit)}
          {!cancelled &&
            !delegation &&
            item(
              'إلغاء',
              Ban,
              () => {
                const why = cancelBlockedMessage(asset, contracts.data ?? [])
                if (why) setBlocked(why)
                else (setError(''), setAction('cancel'))
              },
              true,
            )}
          {!delegation && item('أرشفة', Archive, () => (setError(''), setAction('archive')))}
        </div>
      </Sheet>
      <Sheet open={!!blocked} onClose={() => setBlocked('')}>
        <p className="text-[18px] font-extrabold text-title">{t('إلغاء')}</p>
        <p className="mt-3 whitespace-pre-line text-[13px] font-bold text-sub" dir="auto">
          {blocked}
        </p>
        <button
          type="button"
          onClick={() => setBlocked('')}
          className="mt-5 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white"
        >
          {t('حسنًا')}
        </button>
      </Sheet>
      <Confirm
        open={!!action}
        title={action === 'cancel' ? 'إلغاء' : 'أرشفة'}
        message={
          action === 'cancel'
            ? `«${asset.title}» — ${t('إذا ألغيته فلن تستطيع استعادته: يصبح «ملغي» وتنتقل كل أموره (العقود والدفعات والمستندات) إلى «السجل التاريخي». هل تريد الإلغاء؟')}`
            : t('سيُنقل العنصر إلى الأرشيف ويمكن إخراجه لاحقًا. هل تريد الأرشفة؟')
        }
        confirmLabel={action === 'cancel' ? 'إلغاء العنصر' : 'تأكيد'}
        danger={action === 'cancel'}
        busy={busy}
        error={error}
        onConfirm={async () => {
          if (!action) return
          setBusy(true)
          setError('')
          try {
            if (action === 'cancel') await cancelAsset(asset, contracts.data ?? [])
            else await archiveAsset(asset)
            await qc.invalidateQueries({ queryKey: ['assets'] })
            const done = action
            setAction(null)
            onDone(done === 'cancel' ? 'تم إلغاء العنصر — يبقى في «السجل التاريخي»' : 'تمت أرشفة الأصل', true)
          } catch (e) {
            setError(e instanceof AssetError ? e.message : errorText(e) || 'تعذّر الحفظ. حاول مرة أخرى.')
          } finally {
            setBusy(false)
          }
        }}
        onCancel={() => setAction(null)}
      />
    </>
  )
}

const SENSITIVE = /(كلمة|كلمات|سر|رمز|pin|pass|password|secret)/i

// أنواع سجلات الأصل (ProjectAssetsRepository.kind*).
/** تاريخ «17/10/2026» أو «2026-10-17» (parseFollowDate / _parseFlexibleDate). */
function flexDate(raw: unknown): Date | null {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return null
  const parts = text.split(/[/\-.\s]+/).map((x) => parseInt(x, 10))
  if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) return null
  const [a, b, c] = parts
  return text.match(/^\d{4}/) ? new Date(a, b - 1, c) : new Date(c, b - 1, a)
}
const todayStart = () => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
/** _docsFollowUp: مستند انتهى أو ينتهي خلال 30 يومًا. */
const docNeedsAttention = (e: AssetEntry) => {
  const d = flexDate((e.data ?? {})['تاريخ الانتهاء'])
  return !!d && (d.getTime() - todayStart().getTime()) / 86_400_000 <= 30
}
/** _pendingAssetFollowUpCount: بنود «المتابعة والتخطيط» القادمة غير المكتملة (وسم «ملغي - تحتاج متابعة»). */
const pendingFollowUps = (assetId: string, entries: AssetEntry[]) => {
  const today = todayStart().getTime()
  return entries.filter((e) => {
    if (e.asset_id !== assetId || e.kind !== 'rental') return false
    const data = (e.data ?? {}) as Record<string, unknown>
    if (!('نوع المتابعة' in data) || String(data['الحالة'] ?? '').includes('مكتمل')) return false
    const d = flexDate(data['التاريخ'])
    return !!d && d.getTime() >= today
  }).length
}
/** _followUpNeedsAttention: بند متابعة حان وقته أو تأخّر ولم يُنجز. */
const followNeedsAttention = (e: AssetEntry) => {
  const data = (e.data ?? {}) as Record<string, unknown>
  if (!('نوع المتابعة' in data)) return false
  const state = String(data['الحالة'] ?? '').trim()
  if (state.includes('مكتمل') || state.includes('منجز') || state.includes('ملغ') || state === 'تم') return false
  const d = flexDate(data['التاريخ'])
  return !!d && d.getTime() <= todayStart().getTime()
}

const KINDS: [string, string][] = [
  ['contract', 'العقود'],
  ['rental', 'دفعات الإيجار'],
  ['maintenance', 'الصيانة'],
  ['expense', 'المصروفات'],
  ['revenue', 'الإيرادات'],
  ['document', 'المستندات'],
]

/** سجلات الأصل مقسّمة بالنوع، مع الإضافة والتعديل والحذف كما في التطبيق. */
function AssetRecords({
  asset,
  delegation,
  onChanged,
}: {
  asset: Asset
  delegation: DelegatedAsset | null
  onChanged: (m: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const entries = usePageEntries()
  // المفوَّض على أقسام يرى سجلات أقسامه فقط (fundly_entry_sections).
  const mine = (entries.data ?? []).filter((e) => e.asset_id === asset.id && allowsEntryKind(delegation, e.kind))
  // صيانة الوحدات محفوظة داخل كل وحدة: تظهر في «الصيانة» أيضًا (_propertyMaintenanceList).
  const liveUnits =
    asset.category === 'real_estate' && (!delegation || delegation.wholeAsset)
      ? decodeUnits(asset.units_json).filter(unitIsLive)
      : []
  const unitMaintCount = liveUnits.reduce((n, u) => n + unitMaintRows(u).length, 0)
  const kinds = KINDS.filter(([k]) => mine.some((e) => e.kind === k) || (k === 'maintenance' && unitMaintCount > 0))
  const [kind, setKind] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // «ما يحتاج متابعة» ← مستند: يفتح قسم المستندات هنا.
  useEffect(() => {
    const onKind = (e: Event) => {
      const d = (e as CustomEvent<{ assetId: string; kind: string }>).detail
      if (d?.assetId !== asset.id) return
      setKind(d.kind)
      window.setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    }
    window.addEventListener(RECORDS_KIND_EVENT, onKind)
    return () => window.removeEventListener(RECORDS_KIND_EVENT, onKind)
  }, [asset.id])
  const [menu, setMenu] = useState(false)
  const [form, setForm] = useState<{ group: AssetGroup; entry?: AssetEntry } | null>(null)
  const [removing, setRemoving] = useState<AssetEntry | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = kind ?? kinds[0]?.[0] ?? null
  // سجلات الأصل للمفوَّض على الأصل كاملًا (سياسة الخادم بالأصل لا بالوحدة).
  const writable =
    !['مؤرشف', 'محذوف'].includes(asset.status) && (!delegation || delegation.wholeAsset || sectionsOnly(delegation))
  const groups = ASSET_GROUPS_W.filter((g) => allowsEntryKind(delegation, g.kind))
  // «إضافة مستند» من صفحة المستندات (?open=<الأصل>&doc=1): نموذج مستند الأصل نفسه مباشرة.
  const [params, setParams] = useSearchParams()
  const wantsDoc = params.get('doc') === '1' && params.get('open') === asset.id
  useEffect(() => {
    if (!wantsDoc) return
    const docGroup = groups.find((g) => g.kind === 'document')
    if (writable && docGroup) {
      setKind('document')
      setForm({ group: docGroup })
    }
    const next = new URLSearchParams(params)
    next.delete('doc')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsDoc])
  if (entries.isLoading) return <Loading />
  return (
    <div className="mt-5 scroll-mt-4" ref={box} data-testid="asset-records">
      <div className="mb-2 flex items-center justify-between">
        <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
          <span className="h-4 w-1 rounded-full bg-gold" />
          {t('السجلات')}
        </p>
        {writable && canAdd(delegation) && groups.length > 0 && (
          <button
            type="button"
            onClick={() => setMenu(true)}
            className="flex h-9 items-center gap-1 rounded-inner bg-brand px-3 text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
          >
            <Plus className="size-4" />
            {t('إضافة')}
          </button>
        )}
      </div>
      {kinds.length > 0 && (
        <>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {kinds.map(([k, label]) => (
              <Chip
                key={k}
                active={active === k}
                label={label}
                count={mine.filter((e) => e.kind === k).length + (k === 'maintenance' ? unitMaintCount : 0)}
                // نقطة حمراء: مستند منتهٍ أو قريب الانتهاء، أو متابعة حان وقتها.
                dot={
                  k === 'document'
                    ? mine.some((e) => e.kind === k && docNeedsAttention(e))
                    : k === 'rental'
                      ? mine.some((e) => e.kind === k && followNeedsAttention(e))
                      : k === 'maintenance'
                        ? liveUnits.some((u) => unitMaintRows(u).some(maintIsOpen))
                        : false
                }
                onClick={() => setKind(k)}
              />
            ))}
          </div>
          <div className="flex flex-col gap-2 rounded-inner bg-surface p-2">
            {active === 'maintenance' && unitMaintCount > 0 && (
              <>
                <UnitMaintList
                  units={liveUnits}
                  onOpenUnit={(u) =>
                    window.dispatchEvent(
                      new CustomEvent(OPEN_UNIT_EVENT, { detail: { assetId: asset.id, key: unitKey(u) } }),
                    )
                  }
                />
                {mine.some((e) => e.kind === 'maintenance') && (
                  <p className="mt-1 text-[12.5px] font-extrabold text-gold-dark">{t('صيانة العقار')}</p>
                )}
              </>
            )}
            {mine
              .filter((e) => e.kind === active)
              .slice(0, 60)
              .map((e) => (
                <AssetRecord
                  key={e.id}
                  entry={e}
                  onEdit={
                    writable && canEdit(delegation) && groupOf(e)
                      ? () => setForm({ group: groupOf(e)!, entry: e })
                      : undefined
                  }
                  onDelete={
                    writable && canDelete(delegation) && canDeleteEntry(e)
                      ? () => (setError(''), setRemoving(e))
                      : undefined
                  }
                />
              ))}
          </div>
        </>
      )}
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <p className="text-[18px] font-extrabold text-title">{t('إضافة')}</p>
        <p className="mt-0.5 text-[12px] text-muted" dir="auto">
          {asset.title}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {groups.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => {
                setMenu(false)
                setForm({ group: g })
              }}
              className="flex h-12 items-center justify-center gap-1.5 rounded-inner border border-line bg-white text-[13px] font-bold text-ink hover:border-brand hover:text-brand"
            >
              <Plus className="size-4" />
              {t(g.addTitle ?? g.title)}
            </button>
          ))}
        </div>
      </Sheet>
      {form && (
        <AssetEntryForm
          assetId={asset.id}
          assetTitle={asset.title}
          group={form.group}
          entry={form.entry}
          onClose={() => setForm(null)}
          onDone={(m) => {
            setForm(null)
            onChanged(m)
          }}
        />
      )}
      <Confirm
        open={!!removing}
        title="حذف"
        message={`«${String(removing?.data?.[groupOf(removing!)?.fields[0].label ?? ''] ?? '')}» — ${t('هل تريد الحذف؟')}`}
        confirmLabel="حذف"
        danger
        busy={busy}
        error={error}
        onConfirm={async () => {
          if (!removing) return
          setBusy(true)
          setError('')
          try {
            await deleteEntry(removing)
            await qc.invalidateQueries({ queryKey: ['asset-entries'] })
            setRemoving(null)
            onChanged('تم الحذف')
          } catch (e) {
            setError(e instanceof AssetError ? e.message : errorText(e) || 'تعذّر الحفظ. حاول مرة أخرى.')
          } finally {
            setBusy(false)
          }
        }}
        onCancel={() => setRemoving(null)}
      />
    </div>
  )
}

function AssetRecord({ entry, onEdit, onDelete }: { entry: AssetEntry; onEdit?: () => void; onDelete?: () => void }) {
  const { t } = useI18n()
  const data = entry.data ?? {}
  const pairs = Object.entries(data).filter(
    ([k, v]) =>
      !k.startsWith('_') && !k.startsWith('##') && k !== FILE_FIELD && v !== null && v !== '' && typeof v !== 'object',
  )
  const file = String(data[FILE_FIELD] ?? '').trim()
  return (
    <div className="card-inner px-3 py-2">
      {pairs.slice(0, 16).map(([k, v]) => (
        <p key={k} className="text-[12px] leading-relaxed">
          <span className="text-muted">{t(k)}: </span>
          <span dir="auto" className="font-semibold text-ink">
            {SENSITIVE.test(k) ? t('مخفية في الموقع') : String(v)}
          </span>
        </p>
      ))}
      {!pairs.length && <p className="text-[12px] text-muted">{date(entry.created_at)}</p>}
      {file && <FileButton className="mt-1" file={{ localPath: file }} />}
      {(onEdit || onDelete) && (
        <div className="mt-2 flex gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="flex h-8 items-center gap-1 rounded-inner bg-brand-soft px-3 text-[12px] font-extrabold text-brand"
            >
              <Pencil className="size-3.5" />
              {t('تعديل')}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="flex h-8 items-center gap-1 rounded-inner bg-danger-soft px-3 text-[12px] font-extrabold text-danger"
            >
              <Trash2 className="size-3.5" />
              {t('حذف')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export const OPEN_UNIT_EVENT = 'fundly-open-unit'
export const RECORDS_KIND_EVENT = 'fundly-records-kind'

/** _openAssetFollowUpBox: مستحقات العقود القائمة، والعقود المنتهية أو القريبة، والمستندات، والصيانة. */
function propertyFollow(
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
function AssetUnits({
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
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
          <span className="h-4 w-1 rounded-full bg-gold" />
          {t('الوحدات')}
          <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{units.length}</span>
        </p>
        {canGrow && (
          <button
            type="button"
            onClick={() => setAdding('units')}
            className="flex items-center gap-1 text-[12.5px] font-extrabold text-brand"
          >
            <Plus className="size-4" />
            {t('إضافة وحدة')}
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
            {t('عقد وحدة واحدة')}
          </button>
          <button
            type="button"
            data-testid="lease-multi-unit"
            onClick={startMulti}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
          >
            <Building2 className="size-4" />
            {t('عقد متعدد الوحدات')}
          </button>
        </div>
      )}
      <Sheet open={pickingUnit} onClose={() => setPickingUnit(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('اختر الوحدة')}</p>
        {vacantUnits.length === 0 ? (
          <p className="mt-3 text-[13px] font-bold text-muted">{t('لا توجد وحدة شاغرة لإنشاء عقد لها')}</p>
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
                <span className="text-[11px] text-muted">{t(u.type)}</span>
              </button>
            ))}
          </div>
        )}
      </Sheet>
      {multiError && (
        <p className="mb-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(multiError)}</p>
      )}
      {statuses.length > 1 && (
        <p className="mb-2 text-[12px] text-sub">
          {statuses.map((st) => `${t(st)}: ${units.filter((u) => u.status === st).length}`).join(' · ')}
        </p>
      )}
      {units.length > 1 && (
        <div className="mb-2 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchField value={unitQuery} onChange={setUnitQuery} placeholder="ابحث عن وحدة" />
          </div>
          <select
            data-testid="units-state"
            value={unitState}
            onChange={(e) => setUnitState(e.target.value)}
            className="h-11 rounded-field border border-line bg-white px-2 text-[12.5px] font-extrabold text-brand"
          >
            {['الكل', 'شاغرة', 'مؤجرة', 'مسودة', 'ملغاة', 'متعدد الوحدات'].map((x) => (
              <option key={x} value={x}>
                {t(x)}
              </option>
            ))}
          </select>
        </div>
      )}
      {units.length > 0 && shownUnits.length === 0 && (
        <p className="rounded-inner bg-surface px-3 py-3 text-center text-[12.5px] font-bold text-muted">
          {t('لا توجد وحدات مطابقة للبحث أو الفلتر.')}
        </p>
      )}
      {shownGroups.length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {shownGroups.map((g) => (
            <MultiUnitCard key={g.key} group={g} onOpen={() => setMultiOpen(g.key)} />
          ))}
        </div>
      )}
      {gridUnits.length > 0 && (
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
                  <span className="truncate">{u.name || u.unitNumber || t('وحدة')}</span>
                </p>
                <p className="text-[11px] text-muted">
                  {[u.type, u.status]
                    .filter(Boolean)
                    .map((x) => t(x))
                    .join(' · ')}
                </p>
                {/* _unitDelegationLabel: مفوَّض أنا، أو فوّضت هذه الوحدة لغيري. */}
                {(delegation || unitOutgoingBadge(outgoing, u.unitNumber ?? '', u.name ?? '', i)) && (
                  <p className="mt-0.5 text-[10.5px] font-extrabold text-mod-people">
                    {t(
                      delegation ? DELEGATED_LABEL : unitOutgoingBadge(outgoing, u.unitNumber ?? '', u.name ?? '', i)!,
                    )}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      )}
      {property && (annexes.length > 0 || editable) && (
        <>
          <div className="mt-4 mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[14px] font-extrabold text-title">
              <span className="h-4 w-1 rounded-full bg-gold" />
              {t('المرافق العامة')}
            </p>
            {canGrow && (
              <button
                type="button"
                onClick={() => setAdding('facilities')}
                className="flex items-center gap-1 text-[12.5px] font-extrabold text-brand"
              >
                <Plus className="size-4" />
                {t('إضافة')}
              </button>
            )}
          </div>
          {annexes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {annexes.map(([k, v]) => (
                <span key={k} className="rounded-full bg-surface px-3 py-1 text-[12px] font-bold text-ink">
                  {t(k)} ({String(v)})
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-muted">{t('لا توجد بيانات حالياً')}</p>
          )}
        </>
      )}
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
      {unit && (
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
                  else
                    (setMultiError(''), setLeasing({ multi: vacant.map((u) => ({ key: unitKey(u), name: u.name })) }))
                }
              : undefined
          }
          onDone={(m) => {
            setUnit(null)
            onDone(m)
          }}
        />
      )}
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
function UnitSheet({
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
      setError(e instanceof AssetError ? e.message : errorText(e) || 'تعذّر الحفظ. حاول مرة أخرى.')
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
      {t(label)}
    </button>
  )
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[12px] font-bold text-brand">
        {t(unit.type)} · <span dir="auto">{asset.title}</span>
      </p>
      <h3 dir="auto" className="mt-1 text-[19px] font-extrabold text-title">
        {unit.name || t(unit.type)}
      </h3>
      <div className="mt-3">
        {/* المسودة حالة الإيجار لا حالة الوحدة: «حالة الإيجار: مسودة». */}
        {contract?.status === 'pending' && !contractClosed(contract) ? (
          <InfoRow label="حالة الإيجار" value={t('مسودة')} />
        ) : (
          <InfoRow label="الحالة" value={t(unit.status)} />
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
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(error)}</p>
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
              `${t('أُرشفت')} ${unit.name} — ${t('تجدها في صفحة «الأرشيف»')}`,
            )
          }}
        />
      )}
      <Confirm
        open={archiving}
        title="أرشفة"
        message={`«${unit.name}» — ${t('ستُنقل الوحدة إلى الأرشيف وتجدها في صفحة «الأرشيف». هل تريد الأرشفة؟')}`}
        busy={busy}
        error={error}
        onConfirm={() =>
          run(
            () => archiveUnit(asset.id, key, contracts.data ?? []),
            `${t('أُرشفت')} ${unit.name} — ${t('تجدها في صفحة «الأرشيف»')}`,
          )
        }
        onCancel={() => setArchiving(false)}
      />
    </Sheet>
  )
}

const CONTRACT_STATUS: Record<string, string> = {
  active: 'نشط',
  expired: 'منتهي',
  pending: 'مسودة',
  late: 'متأخر',
  ended: 'منتهي',
  cancelled: 'ملغى',
}

/** عقود وحدات الأصل ودفعاتها (property_unit_contracts / property_unit_payments). */
/** «التفاصيل المالية للوحدات»: الإيجارية والرسوم لكل وحدة، والتأمين منفصلًا (_breakdownSections). */
function UnitsFinanceTable({ contracts, payments }: { contracts: UnitContract[]; payments: UnitPayment[] }) {
  const { t } = useI18n()
  const byUnit = new Map<string, Record<string, [number, number]>>()
  for (const c of contracts) {
    const unit = (c.unit_name || c.unit_key || '').trim() || t('وحدة')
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
    return (
      <p className="text-[11.5px] font-bold leading-relaxed text-sub">
        {t('لا توجد دفعات بعد — يظهر الجدول عند إضافة عقد أو دفعة.')}
      </p>
    )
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
      rows.push({ cells: [unit, t(label), money(v[0]), money(v[1]), money(Math.max(0, v[0] - v[1]))] })
      u = [u[0] + v[0], u[1] + v[1]]
    }
    if (u[0] > 0 || u[1] > 0)
      rows.push({
        cells: [unit, t('إجمالي الوحدة'), money(u[0]), money(u[1]), money(Math.max(0, u[0] - u[1]))],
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
    cells: [t('الكل'), t('الإجمالي'), money(all[0]), money(all[1]), money(Math.max(0, all[0] - all[1]))],
    strong: true,
  })
  if (deposits.length)
    deposits.push({
      cells: [t('الإجمالي'), money(dep[0]), money(dep[1]), money(Math.max(0, dep[0] - dep[1]))],
      strong: true,
    })
  const table = (title: string, heads: string[], body: { cells: string[]; strong?: boolean }[]) => (
    <div className="mb-3">
      <p className="mb-1.5 text-[12.5px] font-extrabold text-brand">{t(title)}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-[11.5px]">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h} className="border border-line bg-brand px-2 py-1.5 text-start font-extrabold text-white">
                  {t(h)}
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

function AssetContracts({ asset, delegation }: { asset: Asset; delegation: DelegatedAsset | null }) {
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
    if (!live.length) return flash('لا يوجد عقد بعد — أنشئ العقد أولًا ثم أضف الدفعة.')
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
  return (
    <div className="mt-5">
      <p className="mb-2 flex items-center gap-2 text-[14px] font-extrabold text-title">
        <span className="h-4 w-1 rounded-full bg-gold" />
        {t('الحركات المالية')}
        {hasDue && <span data-dot="" title={t('مستحقات')} className="size-2.5 rounded-full bg-danger" />}
      </p>
      {done && (
        <p className="mb-2 flex items-center gap-2 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t(done)}
        </p>
      )}
      {/* ١) «التفاصيل المالية للوحدات» جدولًا. */}
      <div data-testid="asset-finance-table" className={box}>
        <p className="mb-2 flex items-center gap-2 text-[13.5px] font-extrabold text-title">
          <Table2 className="size-4 text-brand" />
          {t('التفاصيل المالية للوحدات')}
        </p>
        <UnitsFinanceTable contracts={mine} payments={payments.data ?? []} />
      </div>
      {/* ٢) «عرض / سداد الدفعات»: العقود ودفعاتها وسدادها كما كانت، وتحتها «+ إضافة دفعة». */}
      <div data-testid="asset-pay-box" className={box}>
        <p className="mb-2 flex items-center gap-2 text-[13.5px] font-extrabold text-title">
          <ListChecks className="size-4 text-brand" />
          {t('عرض / سداد الدفعات')}
          <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{mine.length}</span>
        </p>
        {mine.length === 0 ? (
          <p className="text-[11.5px] font-bold text-sub">{t('لا توجد دفعات بعد')}</p>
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
                        {t(CONTRACT_STATUS[c.status] ?? c.status)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {date(c.start_date)} — {date(c.end_date)} · {t('الإيجار السنوي')}:{' '}
                      {money(c.annual_rent, t(currency))} · {t(c.payment_cycle)}
                    </p>
                    {pays.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-sub">
                        {t('المدفوع')}: {money(paid, t(currency))} · {t('المتبقي')}:{' '}
                        {money(Math.max(0, due - paid), t(currency))}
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
                            <span className="font-bold text-ink">{money(p.amount_due, t(currency))}</span>
                            <span className={left > 0.009 ? 'font-bold text-gold-dark' : 'font-bold text-brand'}>
                              {left > 0.009 ? `${t('المتبقي')}: ${money(left)}` : t('مسددة')}
                            </span>
                            {left > 0.009 && asset.status !== ARCHIVED && canPay(delegation) && (
                              <button
                                type="button"
                                onClick={() => setPaying(p)}
                                className="h-7 rounded-inner bg-brand px-2.5 text-[11.5px] font-extrabold text-white hover:bg-brand-dark"
                              >
                                {t('تسجيل السداد')}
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
      {writable && (
        <button
          type="button"
          data-testid="asset-add-payment"
          onClick={startAdd}
          className="mt-2.5 flex h-11 w-full items-center justify-center gap-1.5 rounded-field border border-brand bg-white text-[13px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <Plus className="size-4" />
          {t('إضافة دفعة')}
        </button>
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('اختر العقد')}</p>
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
            flash('تم حفظ الدفعة بنجاح')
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
            flash('تم حفظ الدفعة بنجاح')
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

/** «نوع السداد»: كامل بالمتبقي أو جزئي بمبلغ مستلم (الشيك كامل فقط). */
