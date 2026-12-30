import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  Ban,
  Building2,
  CheckCircle2,
  FileSearch,
  LayoutGrid,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserCog,
  UserRoundCheck,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { ARCHIVED, assetMeta, type Asset, type AssetEntry, type UnitContract } from '@/lib/data'
import {
  DELEGATED_LABEL,
  allowsEntryKind,
  allowsSection,
  canAdd,
  canDelete,
  canEdit,
  canWrite,
  delegatedOf,
  sectionsOnly,
  usePageAssets,
  usePageContracts,
  usePageEntries,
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
  useOutgoingDelegations,
  usePendingIncoming,
} from '@/lib/outgoing'
import { ASSET_GROUPS, MODULE_COLORS, assetGroup } from '@/lib/catalog'
import { date, matches } from '@/lib/format'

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
  type AssetGroup,
} from '@/lib/assetWrite'
import { errorText } from '@/lib/supabase'
import { VehicleForm, VehicleTypePicker } from '@/components/VehicleForm'
import { vehicleClassOf, vehicleDraftOf, vehicleTypeOf } from '@/lib/vehicleWrite'
import { archiveAsset, cancelAsset, cancelBlockedMessage, isCancelledAsset } from '@/lib/assetStatus'
import { PropertyWizard } from '@/components/PropertyWizard'
import { PropertyEditor } from '@/components/PropertyEditor'

import { decodeUnits, unitIsLive, unitKey } from '@/lib/propertyWrite'
import { LeaseForm, type Renewal } from '@/components/LeaseForm'

import { UnitMaintList, maintIsOpen, unitMaintRows } from '@/components/PropertyFollow'
import { ActivityLeaseBox, activityPrefill, branchPrefill } from '@/components/ActivityLease'
import { ActivityBranches, ActivityEditSheet, ActivityEmployees } from '@/components/ActivityParts'
import { VehicleLeaseBox, vehicleLeaseMode, vehicleTermsTemplate } from '@/components/VehicleLease'
import { AnnexesBox, AssetPeopleBox } from '@/components/AssetExtras'
import { AssetLogBox } from '@/components/LogBox'
import { branchesOf, isBranch } from '@/lib/activityWrite'
import { ACTIVITY_TYPES } from '@/lib/lease'

import {
  flexDate,
  todayStart,
  docNeedsAttention,
  OPEN_UNIT_EVENT,
  RECORDS_KIND_EVENT,
  AssetUnits,
  AssetContracts,
} from '@/components/AssetUnits'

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
        ? `${t.message(message)} — ${t('vocabSavedNotified')} ${d.ownerName.trim() || d.ownerFnd} ${t('vocabWhatDid')}`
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
        <PageHeader icon={Building2} color={MODULE_COLORS.assets} title={t('astRealEstateBusinessesVehicles')} />
        <Empty icon={Building2} text={t('setUnavailableNow')} />
      </>
    )
  }

  const renderList = () =>
    assets.isLoading ? (
      <Loading />
    ) : assets.error ? (
      <ErrorBox error={assets.error} />
    ) : list.length === 0 ? (
      <Empty icon={Building2} text={search ? t('vocabNoMatchingResults') : t('commonNoDataNow')} />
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
              type={[t.stored(a.sub_type), a.location_or_type].filter(Boolean).join(' · ')}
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
                    ? t.stored(DELEGATED_LABEL)
                    : outgoingBadge(outgoing.get(a.id))
                      ? t.stored(outgoingBadge(outgoing.get(a.id))!)
                      : '',
                  a.end_date ? `${t('calExpiryDate')}: ${date(a.end_date)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              onClick={() => setParams({ open: a.id })}
            />
          )
        })}
      </div>
    )
  const renderFilters = () => (
    <div className="flex flex-wrap gap-2">
      <Chip
        active={filter === 'all'}
        label={t('commonAll')}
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
  )
  const renderSheetTitle = () => (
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
  )
  const renderDetailsSheet = () => (
    <Sheet open={!!open} onClose={() => setParams({})}>
      {open && (
        <div>
          <p
            className="text-[12px] font-bold"
            style={{ color: ASSET_GROUPS.find((g) => g.key === assetGroup(open.category))?.color }}
          >
            {isBranch(open)
              ? t('astBranch2')
              : t.stored(ASSET_GROUPS.find((g) => g.key === assetGroup(open.category))?.label ?? '')}
          </p>
          {renderSheetTitle()}
          <div className="mt-4">
            <InfoRow label={t('calType')} value={t.stored(open.sub_type)} />
            <InfoRow label={t('vocabLocation')} value={open.location_or_type} />
            <InfoRow label={t('commonStatus')} value={t.stored(open.status)} />
            <InfoRow label={t('astOwner')} value={open.owner} />
            <InfoRow label={t('vocabTenant2')} value={open.tenant} />
            <InfoRow label={t('vocabRentAmount')} value={open.rent_value} />
            <InfoRow label={t('commonAmount')} value={open.amount_label} />
            <InfoRow label={t('calExpiryDate')} value={date(open.end_date)} />
            <InfoRow label={t('astFollowUpNote')} value={open.followup_note} />
            <InfoRow label={t('astGeneralDescription')} value={open.description} />
            <InfoRow label={t('webDateAdded')} value={date(open.created_at)} />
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
              {t('vocabDelegatedSections')} {openDelegation!.sections!.map((x) => t.stored(x)).join('، ')}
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
            {openDelegation ? t('webWhatSaveSavedUnder') : t('webChangesSavedAccountAppear')}
          </p>
        </div>
      )}
    </Sheet>
  )
  const renderIncomingDelegations = () =>
    pendingIncoming.map((d) => (
      <Link
        key={d.id}
        to={`/delegations?incoming=${d.id}`}
        className="mt-3 flex items-start gap-3 rounded-inner bg-gold-soft px-4 py-3 hover:ring-1 hover:ring-gold"
      >
        <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-gold-dark" />
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block text-[13px] font-extrabold leading-relaxed text-title">
            {t('vocabDelegated')} {incomingOwnerName(d) || t('vocabDelegationOwner')} {t('vocabManage')}{' '}
            {incomingTargetsText(d, t)}
          </span>
          <span className="mt-0.5 block text-[11.5px] font-bold leading-relaxed text-gold-dark">
            {t('webAwaitingAcceptanceTapView')}
          </span>
        </span>
      </Link>
    ))
  const renderVehicleLease = () =>
    vehicleLease && (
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
    )
  return (
    <div>
      <PageHeader
        icon={Building2}
        color={MODULE_COLORS.assets}
        title={t('astRealEstateBusinessesVehicles')}
        subtitle={t('astManageFollowUpEverything')}
      />
      <ModuleLinks modules={['العقارات', 'الأنشطة التجارية', 'المركبات ووسائل النقل']} />
      {/* البحث في العقود: برقم العقد الفريد، وبالفترة، وبالحالة. */}
      <Link
        to="/contracts"
        data-testid="contracts-search-open"
        className="mb-3 flex h-11 items-center justify-center gap-1.5 rounded-inner border border-line bg-white text-[13px] font-extrabold text-brand hover:bg-brand-soft"
      >
        <FileSearch className="size-4" />
        {t('astSearchContracts')}
      </Link>
      {notice && (
        <p className="mb-3 flex items-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t.message(notice)}
        </p>
      )}

      <SectionTitle>{t('pplCategories')}</SectionTitle>
      {renderFilters()}
      {/* البحث تحت الفئات (كالتطبيق). */}
      <div className="mt-3">
        <SearchField value={search} onChange={setSearch} placeholder={t('commonSearch')} />
      </div>

      {/* تفويض وصلني على عقار/نشاط/مركبة ولم أقبله بعد — يظهر ولو لم يكن عندي أصول. */}
      {renderIncomingDelegations()}

      <SectionTitle count={list.length}>{t('scopeItems')}</SectionTitle>
      {renderList()}

      {renderDetailsSheet()}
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
      {renderVehicleLease()}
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
      {t.stored(label)}
    </button>
  )
  return (
    <>
      <button
        type="button"
        aria-label={t('repOptions')}
        onClick={() => setMenu(true)}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-sub hover:text-brand"
      >
        <MoreVertical className="size-5" />
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <p className="text-[18px] font-extrabold text-title">{t('repOptions')}</p>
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
        <p className="text-[18px] font-extrabold text-title">{t('commonCancel')}</p>
        <p className="mt-3 whitespace-pre-line text-[13px] font-bold text-sub" dir="auto">
          {blocked}
        </p>
        <button
          type="button"
          onClick={() => setBlocked('')}
          className="mt-5 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white"
        >
          {t('commonOk')}
        </button>
      </Sheet>
      <Confirm
        open={!!action}
        title={action === 'cancel' ? t('commonCancel') : t('noticeArchive')}
        message={action === 'cancel' ? `«${asset.title}» — ${t('webIfCancelCannotRestore')}` : t('menuArchiveConfirm')}
        confirmLabel={action === 'cancel' ? t('vocabCancelItem') : t('commonConfirm')}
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
            setError(e instanceof AssetError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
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
          {t('webRecords')}
        </p>
        {writable && canAdd(delegation) && groups.length > 0 && (
          <button
            type="button"
            onClick={() => setMenu(true)}
            className="flex h-9 items-center gap-1 rounded-inner bg-brand px-3 text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
          >
            <Plus className="size-4" />
            {t('commonAdd')}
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
                  <p className="mt-1 text-[12.5px] font-extrabold text-gold-dark">{t('astPropertyMaintenance')}</p>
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
        <p className="text-[18px] font-extrabold text-title">{t('commonAdd')}</p>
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
              {t.stored(g.addTitle ?? g.title)}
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
        title={t('commonDelete')}
        message={`«${String(removing?.data?.[groupOf(removing!)?.fields[0].label ?? ''] ?? '')}» — ${t('vocabDelete2')}`}
        confirmLabel={t('commonDelete')}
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
            setError(e instanceof AssetError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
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
          <span className="text-muted">{t.stored(k)}: </span>
          <span dir="auto" className="font-semibold text-ink">
            {SENSITIVE.test(k) ? t('webHiddenWebsite') : String(v)}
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
              {t('commonEdit')}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="flex h-8 items-center gap-1 rounded-inner bg-danger-soft px-3 text-[12px] font-extrabold text-danger"
            >
              <Trash2 className="size-3.5" />
              {t('commonDelete')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** «نوع السداد»: كامل بالمتبقي أو جزئي بمبلغ مستلم (الشيك كامل فقط). */
