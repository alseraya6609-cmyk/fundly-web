import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Printer, Loader2, X } from 'lucide-react'

import { useI18n } from '@/lib/i18n'

import { docDisplayName, useCurrency, useStore, type Asset, type UnitContract } from '@/lib/data'
import { currentTerms, TERMS_KEY, termsKindFor } from '@/lib/contractTerms'
import { usePageContracts } from '@/lib/delegatedAssets'
import {
  ACTIVITY_UNIT_KEY,
  activityMetaFromLease,
  activityReminders,
  createActivityAsset,
  createBranchAsset,
  mergeActivityMeta,
} from '@/lib/activityWrite'
import { errorText } from '@/lib/supabase'
import { AssetError } from '@/lib/assetWrite'
import { VEHICLE_UNIT_KEY, setVehicleTenant, splitLogs } from '@/lib/vehicleWrite'
import { discardDraftContract } from '@/lib/leaseActions'
import {
  AREA_UNIT_KEY,
  INNER_FACILITIES_KEY,
  METER_FIELDS,
  setUnitStatus,
  setUnitsStatus,
  unitKey,
  type PropertyUnit,
} from '@/lib/propertyWrite'
import {
  SUBJECT_VEHICLE,
  activityMissing,
  ADMIN_FEE_FIELDS,
  DEPOSIT_FIELDS,
  K,
  PAYMENT_FIELDS,
  adminFeesTaxRate,
  adminFeesTaxable,
  cloneLease,
  contractNumber,
  contractNumbers,
  decodeLease,
  ensureRowIds,
  syncLeasePeople,
  fillPropertyFrom,
  isoDay,
  mergeMobileIntoPhone,
  migrateMeters,
  missingRequired,
  parseDay,
  pretty,
  rentTaxable,
  rowProblem,
  saveUnitLease,
  expireContract,
  signatureStrokes,
  syncDerived,
  syncEndDate,
  taxRate,
  totals,
  type Lease,
  type Row,
} from '@/lib/lease'
import { Confirm } from './Confirm'

import { leasePrintTitle, useLeasePrint } from './LeasePrint'

import { DirectoryPicker, RowEditor, DistributeSheet, SignatureChoice } from '@/components/LeaseFormParts'
import {
  Scope,
  storeOf,
  VehicleMode,
  LeaseDocument,
  LeaseFormCtx,
  renderReviewSheet,
  renderBody,
} from '@/components/LeaseFormSections'

/** بيانات العقار والوحدة لعقد الإيجار (_leaseMeta). */
function leaseMetaOf(asset: Asset, unit: PropertyUnit): Row {
  const meta: Row = {}
  for (const [k, v] of Object.entries(splitLogs(asset.logs_json).meta)) if (v.trim()) meta[k] = v.trim()
  for (const key of ['نوع العين', 'رقم العقار', INNER_FACILITIES_KEY])
    if ((unit.extras[key] ?? '').trim()) meta[key] = unit.extras[key]
  if (unit.area.trim()) {
    meta['مساحة العين'] = unit.area.trim()
    meta[AREA_UNIT_KEY] = unit.extras[AREA_UNIT_KEY] ?? 'م²'
  }
  for (const [countKey, numbersKey] of METER_FIELDS) {
    if ((unit.extras[countKey] ?? '').trim()) meta[countKey] = unit.extras[countKey]
    if ((unit.extras[numbersKey] ?? '').trim()) meta[numbersKey] = unit.extras[numbersKey]
  }
  return meta
}

/** expireId: عقد النشاط السابق يصبح «منتهيًا» بعد حفظ التجديد (_openActivityLease). */
export type Renewal = { notes: string | null; start: Date; end: Date; oldNo: string; expireId?: string }

type Mode = {
  multi?: { key: string; name: string }[]
  activity?: { prefill?: string }
  vehicle?: VehicleMode
  document?: LeaseDocument
}

function initialLease(
  asset: Asset | undefined,
  unit: PropertyUnit | undefined,
  existing: UnitContract | undefined,
  renewal: Renewal | undefined,
  mode: Mode,
): Lease {
  const l = decodeLease(
    existing?.notes ?? renewal?.notes ?? mode.document?.prefill ?? mode.activity?.prefill ?? mode.vehicle?.template,
  )
  // التجديد: نسخة من السابق بلا تواريخه ورقمه وتوقيعه ودفعاته ورسومه.
  if (!existing && renewal) {
    const oldNo = (l.contract[K.newNo] ?? '').trim()
    for (const key of [K.startDate, K.endDate, K.newNo, K.signedAt, K.signedBy]) delete l.contract[key]
    delete l.signature
    delete l.stamp
    if (oldNo) l.contract[K.oldNo] = oldNo
    l.payments = []
    l.adminFees = []
    for (const row of l.deposits) {
      if ((row[K.collectMethod] ?? '').trim() === 'شيك') {
        delete row[K.paymentChequeDate]
        delete row[K.paymentDue]
      }
    }
    l.contract[K.startDate] = isoDay(renewal.start)
    l.contract[K.endDate] = isoDay(renewal.end)
    if (renewal.oldNo.trim()) l.contract[K.oldNo] = renewal.oldNo.trim()
  }
  if (asset) {
    if (unit) fillPropertyFrom(l, leaseMetaOf(asset, unit))
    else if (mode.multi) {
      const meta: Row = {}
      for (const [k, v] of Object.entries(splitLogs(asset.logs_json).meta)) if (v.trim()) meta[k] = v.trim()
      fillPropertyFrom(l, meta)
    }
  }
  if (existing) {
    if (!(l.contract[K.value] ?? '') && Number(existing.annual_rent) > 0)
      l.contract[K.value] = Number(existing.annual_rent).toFixed(2)
    if (!(l.contract[K.startDate] ?? '') && existing.start_date)
      l.contract[K.startDate] = existing.start_date.slice(0, 10)
    if (!(l.contract[K.endDate] ?? '') && existing.end_date) l.contract[K.endDate] = existing.end_date.slice(0, 10)
    if (!(l.tenant[K.name] ?? '') && (existing.tenant_name ?? '')) l.tenant[K.name] = existing.tenant_name!
    if (!(l.tenant[K.phone] ?? '') && (existing.tenant_phone ?? '')) l.tenant[K.phone] = existing.tenant_phone!
  }
  // عقد جديد للعقار أو المركبة: تذكير نهاية العقد «قبل شهر» افتراضيًا.
  if (!existing && !mode.activity && !(l.contract[K.leaseReminder] ?? '').trim())
    l.contract[K.leaseReminder] = 'قبل شهر'
  if (mode.vehicle) {
    l.contract[K.subject] = SUBJECT_VEHICLE
    delete l.contract[K.purpose]
    fillPropertyFrom(l, mode.vehicle.values)
    return l
  }
  if (mode.activity) {
    // التذكيران «قبل شهر» افتراضيًا في العقد الجديد.
    if (!existing)
      for (const key of [K.leaseReminder, K.licenseReminder])
        if (!(l.license[key] ?? '').trim()) l.license[key] = 'قبل شهر'
    return l
  }
  migrateMeters(l.property)
  if (mode.multi) {
    if (!existing) {
      if (!(l.contract[K.termMode] ?? '').trim()) l.contract[K.termMode] = 'سنوي'
      syncEndDate(l.contract)
    }
    return l
  }
  if (!unit) return l
  if (!(l.property['رقم العين'] ?? '')) l.property['رقم العين'] = unit.name
  if (!(l.property['بيانات العين المؤجرة'] ?? '').trim()) l.property['بيانات العين المؤجرة'] = unit.name
  return l
}

/**
  asset: العقار أو النشاط (بلا قيمة = نشاط تجاري جديد يُنشأ من رخصته).
  unit: الوحدة (لا في متعدد الوحدات ولا في النشاط).
*/
export function LeaseForm({
  asset,
  unit,
  propertyType,
  existing,
  renewal,
  multi,
  activity,
  vehicle,
  document: doc,
  onClose,
  onDone,
}: {
  asset?: Asset
  unit?: PropertyUnit
  propertyType: string
  existing?: UnitContract
  renewal?: Renewal
  multi?: { key: string; name: string }[]
  /** branch: «إضافة فرع» لنشاط رئيسي (_addBranch) — يُنشأ الفرع من رخصته عند الحفظ. */
  activity?: { classOptions: string[]; prefill?: string; branch?: { parent: Asset; count: number } }
  vehicle?: VehicleMode
  document?: LeaseDocument
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const contracts = usePageContracts()
  const store = useStore()
  const currency = useCurrency()
  const isMulti = !!multi && !existing
  const key = unit ? unitKey(unit) : activity ? ACTIVITY_UNIT_KEY : vehicle ? VEHICLE_UNIT_KEY : ''
  const unitName = unit?.name ?? ((activity || vehicle) && asset ? asset.title : '')
  const branch = !asset ? activity?.branch : undefined
  const propertyTitle = asset?.title ?? (branch ? `${t('webNewBranch')} ${branch.parent.title}` : 'نشاط تجاري جديد')
  const numbers = useMemo(
    () =>
      contractNumbers(
        (contracts.data ?? []).filter((c) => !!asset && c.asset_id === asset.id),
        key,
        existing,
      ),
    [contracts.data, asset, key, existing],
  )
  const [lease, setLease] = useState<Lease>(() =>
    initialLease(asset, unit, existing, renewal, { multi, activity, vehicle, document: doc }),
  )
  const [chosen, setChosen] = useState<string[]>([])
  const chosenList = (multi ?? []).filter((u) => chosen.includes(u.key))
  const [lines, setLines] = useState<string[]>(() => {
    const list = (lease.license[K.activities] ?? '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
    while (list.length < 3) list.push('')
    return list
  })
  const tradeName = (lease.license[K.tradeName] ?? '').trim()
  const subjectName = unitName.trim() ? unitName : tradeName || propertyTitle
  // _fillContractNumbers: بعد تحميل العقود، مرة واحدة.
  const loaded = contracts.isSuccess
  useEffect(() => {
    if (!loaded || existing || doc) return
    setLease((prev) => {
      const next = cloneLease(prev)
      const current = (next.contract[K.newNo] ?? '').trim()
      if (!current || current.length > 6) next.contract[K.newNo] = numbers.next
      if (!(next.contract[K.oldNo] ?? '').trim() && numbers.previous) next.contract[K.oldNo] = numbers.previous
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])
  const oldLocked = (!!numbers.previous || !!renewal?.oldNo.trim()) && !!(lease.contract[K.oldNo] ?? '').trim()
  const update = (fn: (l: Lease) => void) =>
    setLease((prev) => {
      const next = cloneLease(prev)
      fn(next)
      return next
    })
  const [picker, setPicker] = useState<{ scope: Scope; nameKey: string } | null>(null)
  const [rowEdit, setRowEdit] = useState<{ list: 'deposits' | 'payments' | 'adminFees'; index: number | null } | null>(
    null,
  )
  const [taxAsk, setTaxAsk] = useState<{ fees: boolean; then: () => void } | null>(null)
  const [distributing, setDistributing] = useState(false)
  const [signing, setSigning] = useState(false)
  const [review, setReview] = useState<{ draft: boolean } | null>(null)
  // طباعة العقد بكل إدخالاته على ورقة A4 (buildLeasePdf).
  const leasePrint = useLeasePrint()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // «إلغاء المسودة» (_discardDraft): للعقد المحفوظ مسودة إذا فُتح للإكمال.
  const openDraft = !!existing && existing.status === 'pending'
  const [discarding, setDiscarding] = useState(false)
  const [discardError, setDiscardError] = useState('')
  async function discardDraft() {
    if (!existing) return
    setBusy(true)
    setDiscardError('')
    try {
      const keys = await discardDraftContract(existing)
      if (!activity && !vehicle) await setUnitsStatus(existing.asset_id, keys, 'شاغرة').catch(() => {})
      await Promise.all(
        ['assets', 'unit-contracts', 'unit-payments'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      )
      setDiscarding(false)
      onDone('أُلغيت المسودة')
    } catch (e) {
      setDiscardError(`${t('astCouldntDiscardDraftTry')} ${errorText(e)}`)
    } finally {
      setBusy(false)
    }
  }
  // نشاط أُنشئ ثم تعذّر حفظ عقده: لا يُنشأ مرة ثانية.
  const [createdId, setCreatedId] = useState('')
  const tot = totals(lease)

  /** _taxGate: نسبة غير مكتوبة مع ضريبة مفعّلة، ثم تأكيد. */
  const withTaxGate = (fees: boolean, then: () => void) => {
    const enabled = fees ? adminFeesTaxable(lease) : rentTaxable(lease)
    const rate = fees ? adminFeesTaxRate(lease) : taxRate(lease)
    setError('')
    if (enabled && rate <= 0)
      return setError(
        `${t('vocabEnterTaxRateBox')} ${fees ? t('astAdministrativeFeeAmounts') : t('astRentPaymentAmounts')} ${t('vocabFirst')}`,
      )
    setTaxAsk({ fees, then })
  }

  const money = (v: number) => v.toFixed(2)

  /* ---------- الحفظ ---------- */
  function startSave(asDraft: boolean) {
    setError('')
    const start = parseDay(lease.contract[K.startDate])
    const end = parseDay(lease.contract[K.endDate])
    if (start && end && end.getTime() < start.getTime())
      return setError('تاريخ نهاية العقد قبل تاريخ بدايته — صحّحه أولًا')
    if (isMulti && chosen.length < 2) return setError('اختر وحدتين على الأقل في «اختر الوحدات المشمولة»')
    if (activity && !asset && !doc && !tradeName) return setError('اكتب الاسم التجاري في «بيانات الرخصة»')
    const probe = cloneLease(lease)
    if (activity) {
      probe.license[K.activities] = lines
        .map((x) => x.trim())
        .filter(Boolean)
        .join('\n')
      if (!(probe.tenant[K.name] ?? '').trim() && tradeName) probe.tenant[K.name] = tradeName
      if (!asDraft) {
        const missing = activityMissing(probe)
        if (missing.length) return setError(`${t('webCompleteRequiredFields')} ${missing.join('، ')}`)
      }
    }
    if (isMulti) {
      const names = chosenList.map((u) => u.name).join('، ')
      probe.contract[K.multiUnits] = names
      if (!(probe.property['بيانات العين المؤجرة'] ?? '').trim()) probe.property['بيانات العين المؤجرة'] = names
    }
    // دفعات «شيك» (ومنها ما وزّعه التوزيع التلقائي): رقم الشيك وبنكه وتاريخه
    // إلزامية قبل الحفظ، بشروط نافذة الدفعة نفسها.
    if (!asDraft) {
      for (const [title, list, fields] of [
        ['الدفعة', probe.payments, PAYMENT_FIELDS],
        ['الرسم', probe.adminFees, ADMIN_FEE_FIELDS],
        ['التأمين', probe.deposits, DEPOSIT_FIELDS],
      ] as const) {
        for (let i = 0; i < list.length; i++) {
          if ((list[i][K.collectMethod] ?? '').trim() !== 'شيك') continue
          const problem = rowProblem(fields, list[i])
          if (!problem) continue
          const name = (list[i][K.paymentFee] ?? '').trim()
          return setError(`${t.stored(title)} ${name ? `«${name}»` : i + 1}: ${t.stored(problem)}`)
        }
      }
    }
    syncDerived(probe)
    // «الشروط والأحكام» المعتمدة حاليًا لنوع العقد تُنسخ داخله عند إنشائه فقط.
    if (!probe.termsVersion) {
      const terms = currentTerms(
        store.data?.[TERMS_KEY],
        termsKindFor(!!vehicle, vehicle?.vehicleClass === 'مركبات بحرية'),
      )
      if (terms) {
        probe.terms =
          `${terms.text}${terms.file ? `\n${t('attachmentDefaultName')}: ${docDisplayName(terms.file)}` : ''}`.trim()
        probe.termsVersion = String(terms.version)
      }
    }
    setLease(probe)
    if (asDraft) {
      update((l) => {
        delete l.contract[K.signedAt]
        delete l.contract[K.signedBy]
        delete l.signature
        delete l.stamp
      })
      setReview({ draft: true })
    } else setSigning(true)
  }

  function marked(sign: boolean, stamp: boolean) {
    setSigning(false)
    update((l) => {
      if (sign || stamp) {
        const now = new Date()
        l.contract[K.signedAt] = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`
        l.contract[K.signedBy] = [sign && 'توقيع', stamp && 'ختم'].filter(Boolean).join(' و')
        // التوقيع والختم المختاران داخل العقد نفسه: يصل موقَّعًا لمن يُشارَك معه.
        const d = store.data ?? {}
        const strokes = sign ? signatureStrokes(d['user_signature_strokes_v1']) : []
        const stampImage =
          stamp && typeof d['user_stamp_image_v1'] === 'string' ? (d['user_stamp_image_v1'] as string) : ''
        if (strokes.length) l.signature = JSON.stringify(strokes)
        else delete l.signature
        if (stampImage) l.stamp = stampImage
        else delete l.stamp
      } else {
        delete l.contract[K.signedAt]
        delete l.contract[K.signedBy]
        delete l.signature
        delete l.stamp
      }
    })
    setReview({ draft: false })
  }

  async function save(markedDraft: boolean) {
    setBusy(true)
    setError('')
    try {
      const draft = missingRequired(lease).length > 0 || markedDraft
      const l = cloneLease(lease)
      if (doc) {
        ensureRowIds(l)
        await doc.save(l, draft)
        await syncLeasePeople(l, doc.title).catch(() => {})
        await qc.invalidateQueries({ queryKey: ['people'] })
        onDone(draft ? 'حُفظت المسودة — افتحها من «النماذج المحفوظة» لإكمالها' : 'تم حفظ العقد')
        return
      }
      let assetId = asset?.id ?? createdId
      let createdTitle = ''
      if (!assetId && activity) {
        const created = branch
          ? await createBranchAsset(l, branch.parent, branch.count)
          : await createActivityAsset(l, currency)
        assetId = created.id
        createdTitle = created.title
        setCreatedId(created.id)
      }
      const { saved, paymentsIssue } = await saveUnitLease({
        lease: l,
        draft,
        assetId: assetId!,
        unitKey: key,
        unitName: activity ? subjectName : unitName,
        propertyTitle,
        existing,
        multi: isMulti ? chosenList : undefined,
        peopleSource: activity ? `عقد إيجار النشاط — ${subjectName}` : undefined,
      })
      if (renewal?.expireId && renewal.expireId !== saved.id) {
        await expireContract(renewal.expireId)
      }
      if (activity) {
        const leaseMeta = activityMetaFromLease(l)
        await activityReminders(assetId!, createdTitle || asset?.title || subjectName, leaseMeta)
        if (asset) await mergeActivityMeta(asset.id, leaseMeta).catch(() => {})
      } else if (vehicle) {
        // المستأجر على المركبة نفسها كما في التطبيق.
        await setVehicleTenant(assetId!, (saved.tenant_name ?? '').trim()).catch(() => {})
      } else if (isMulti) {
        await setUnitsStatus(
          assetId!,
          chosenList.map((u) => u.key),
          saved.status === 'pending' ? 'مسودة' : 'مؤجرة',
        ).catch(() => {})
      } else await setUnitStatus(assetId!, key, saved.status === 'pending' ? 'مسودة' : 'مؤجرة').catch(() => {})
      await Promise.all(
        ['assets', 'unit-contracts', 'unit-payments', 'store'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      )
      const missing = missingRequired(l)
      const base = draft
        ? missing.length
          ? `${t('webContractSavedDraftMissing')} ${missing.map((m) => t.stored(m)).join('، ')}`
          : t('astContractSavedDraft')
        : renewal
          ? `${t('webContractRenewedNewContract')} ${contractNumber(saved)} (${t('vocabPrevious')} ${renewal.oldNo})`
          : branch
            ? `${t('webBranchCreated')} ${createdTitle || tradeName}`
            : activity && !asset
              ? t('astBusinessActivityLeaseContract')
              : t('webContractSaved')
      onDone(paymentsIssue ? `${base}\n${t('vocabContractSavedButPayments')} (${paymentsIssue})` : base)
    } catch (e) {
      setReview(null)
      setError(e instanceof AssetError ? e.message : `${t('webCouldNotSaveContract')} ${errorText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const title = doc
    ? doc.title
    : renewal
      ? 'تجديد العقد'
      : vehicle
        ? `${t('vocabRentalContract')} ${t.stored(vehicle.vehicleClass)}`
        : multi && !existing
          ? 'عقد متعدد الوحدات'
          : branch
            ? 'عقد إيجار الفرع'
            : activity
              ? 'عقد إيجار النشاط'
              : 'عقد الإيجار'
  const printTitle = activity ? title : leasePrintTitle(lease, false, title)
  const vehicleMeta = vehicle?.meta
  const payDue = (row: Row) => {
    const cheque = (row[K.collectMethod] ?? '') === 'شيك' ? (row[K.paymentChequeDate] ?? '').trim() : ''
    const due = cheque || (row[K.paymentDue] ?? '').trim()
    return `${t('webDueDate')} ${due ? pretty(due) : t('repUnspecified')}`
  }
  const renderDialog = () => (
    <div
      role="dialog"
      aria-modal="true"
      className="flex h-[96vh] w-full flex-col overflow-hidden rounded-t-card bg-page shadow-2xl sm:h-[92vh] sm:max-w-3xl sm:rounded-card"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-white px-4 py-3">
        <p className="min-w-0 flex-1 text-[17px] font-extrabold text-title">{t.stored(title)}</p>
        <button
          type="button"
          onClick={() =>
            leasePrint.open({
              lease,
              title: printTitle,
              activity: !!activity,
              assetMeta: vehicleMeta,
              assetId: asset?.id,
            })
          }
          aria-label={t('astPrintContract')}
          title={t('astPrintContract')}
          className="grid size-9 place-items-center rounded-full bg-surface text-brand"
        >
          <Printer className="size-4" />
        </button>
        {leasePrint.ui}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('commonClose')}
          className="grid size-9 place-items-center rounded-full bg-surface text-body"
        >
          <X className="size-4" />
        </button>
      </div>
      {renderBody(ctx)}
      <div className="border-t border-line bg-white px-4 py-3">
        {error && (
          <p className="mb-2 whitespace-pre-line rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.stored(error)}
          </p>
        )}
        <div className="flex gap-2">
          {openDraft && (
            <button
              type="button"
              disabled={busy}
              onClick={() => (setDiscardError(''), setDiscarding(true))}
              className="h-12 flex-1 rounded-field border border-danger text-[14px] font-extrabold text-danger disabled:opacity-60"
            >
              {t('astDiscardDraft')}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => startSave(true)}
            className="h-12 flex-1 rounded-field border border-gold text-[14px] font-extrabold text-gold-dark disabled:opacity-60"
          >
            {t('docSaveDraft')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => startSave(false)}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy
              ? t('profSaving')
              : renewal
                ? t('astRenewContract')
                : activity
                  ? t('astSaveActivityContract')
                  : t('astSaveContract')}
          </button>
        </div>
      </div>
    </div>
  )
  const ctx: LeaseFormCtx = {
    lease,
    vehicle,
    activity,
    t,
    update,
    oldLocked,
    setPicker,
    money,
    setRowEdit,
    withTaxGate,
    lines,
    setLines,
    review,
    busy,
    setReview,
    error,
    save,
    setDistributing,
    tot,
    payDue,
    doc,
    propertyType,
    propertyTitle,
    isMulti,
    chosenList,
    unit,
    unitName,
    multi,
    chosen,
    setChosen,
    asset,
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-deep/40 sm:items-center sm:p-4">
      {renderDialog()}

      {picker && (
        <DirectoryPicker
          onClose={() => setPicker(null)}
          onPick={(name, details) => {
            const { scope, nameKey } = picker
            setPicker(null)
            update((l) => {
              const st = storeOf(l, scope)
              st[nameKey] = name
              for (const [k, v] of Object.entries(details)) if (String(v ?? '').trim()) st[k] = String(v).trim()
              if (scope === 'lessor' || scope === 'tenant') mergeMobileIntoPhone(st)
            })
          }}
        />
      )}
      {rowEdit && (
        <RowEditor
          list={rowEdit.list}
          initial={rowEdit.index === null ? undefined : lease[rowEdit.list][rowEdit.index]}
          number={rowEdit.index === null ? lease[rowEdit.list].length + 1 : rowEdit.index + 1}
          onClose={() => setRowEdit(null)}
          onSave={(row, another) => {
            const { list, index } = rowEdit
            update((l) => {
              if (index === null) l[list].push(row)
              else l[list][index] = row
            })
            setRowEdit(another ? { list, index: null } : null)
          }}
        />
      )}
      <Confirm
        open={discarding}
        title="إلغاء المسودة"
        message={t('astDraftPaymentsDeletedUnit')}
        confirmLabel="إلغاء المسودة"
        danger
        busy={busy}
        error={discardError}
        onConfirm={discardDraft}
        onCancel={() => setDiscarding(false)}
      />
      {taxAsk && (
        <Confirm
          open
          title="تأكيد الضريبة"
          message={
            (taxAsk.fees ? adminFeesTaxable(lease) : rentTaxable(lease))
              ? `${t('vocabItemRecordedTax')} ${(() => {
                  const r = taxAsk.fees ? adminFeesTaxRate(lease) : taxRate(lease)
                  return r.toFixed(r % 1 === 0 ? 0 : 2)
                })()}%. ${t('vocabContinue')}`
              : t('astTaxNotEnabledSo')
          }
          confirmLabel="متابعة"
          onCancel={() => setTaxAsk(null)}
          onConfirm={() => {
            const then = taxAsk.then
            setTaxAsk(null)
            then()
          }}
        />
      )}
      {distributing && (
        <DistributeSheet
          startDate={lease.contract[K.startDate] ?? ''}
          total={lease.contract[K.value] ?? ''}
          existing={lease.payments.length}
          onClose={() => setDistributing(false)}
          onDone={(rows) => {
            setDistributing(false)
            update((l) => void l.payments.splice(0, l.payments.length, ...rows))
          }}
        />
      )}
      {signing && <SignatureChoice store={store.data ?? {}} onClose={() => setSigning(false)} onPick={marked} />}
      {renderReviewSheet(ctx)}
    </div>
  )
}

/** طباعة نص العقد على A4 (أو حفظه PDF من المتصفح). */
export function printText(title: string, text: string) {
  const frame = document.createElement('iframe')
  frame.style.position = 'fixed'
  frame.style.width = '0'
  frame.style.height = '0'
  frame.style.border = '0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  doc.open()
  doc.write(
    `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:16mm}body{font-family:Cairo,Tahoma,sans-serif;font-size:12.5px;line-height:1.9;color:#0F1F1C;white-space:pre-wrap}</style></head><body>${esc(text)}</body></html>`,
  )
  doc.close()
  window.setTimeout(() => {
    frame.contentWindow?.focus()
    frame.contentWindow?.print()
    window.setTimeout(() => frame.remove(), 1000)
  }, 300)
}
