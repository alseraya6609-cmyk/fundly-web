import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Building2 as Apartment, CheckCircle2, Circle, Loader2, PenLine as Edit3 } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { useCurrency } from '@/lib/data'
import { errorText } from '@/lib/supabase'
import { AssetError } from '@/lib/assetWrite'
import {
  AREA_UNIT_KEY,
  COMMON_FACILITIES,
  INNER_FACILITIES_KEY,
  OFFICIAL_FIELDS,
  PLACE_DESC_KEY,
  PROPERTY_SUBTYPE_KEY,
  PROPERTY_TYPES,
  REQUIRED_META,
  buildUnits,
  createProperty,
  draftAddress,
  emptyUnitForm,
  formInProgress,
  metaLabel,
  nextUnitNumber,
  singleUnitProperty,
  subTypeOptions,
  unitTypesFor,
  type PropertyDraft,
  type PropertyUnit,
  type UnitFormValues,
} from '@/lib/propertyWrite'
import { Confirm } from './Confirm'
import { Sheet } from './ui'
import {
  AreaField,
  FacilityForm,
  Field,
  MeterFields,
  Panel,
  SelectField,
  SideEntry,
  SideHeader,
  UnitForm,
  UnitReviewSheet,
  unitIcon,
} from './PropertyParts'

/*
  «إضافة عقار» كما في التطبيق (_openAddPropertyWizard):
  1) نوع الملكية (_PropertyOwnershipStepScreen) — خيار واحد «عقار».
  2) نوع العقار (_PropertyTypeGridScreen) — بلا ما أخفته الإدارة.
  3) بيانات العقار ثم الوحدات والمرافق (_AddPropertyStep1Screen): قائمة
     جانبية ونموذج؛ الوحدات والمرافق مقفولة حتى «التالي» في البيانات.
  4) المراجعة (_PropertyReviewScreen) ثم «حفظ».
*/

const DATA = '__data'
const FAC = '__f:'
const REAL_ESTATE_TITLE = 'العقارات'

/** سطر وحدة في المراجعة (_PropertyReviewScreen._unitLine). */
function unitLine(u: PropertyUnit) {
  return [
    `الاسم: ${u.name}`,
    u.unitNumber && `رقم ${u.unitNumber}`,
    u.area && `${u.area} ${u.extras[AREA_UNIT_KEY] ?? 'م²'}`,
    u.rooms > 0 && `${u.rooms} غرف`,
    u.halls > 0 && `${u.halls} صالات`,
    u.balconies > 0 && `${u.balconies} بلكونات`,
    u.bathrooms > 0 && `${u.bathrooms} حمامات`,
    u.parkingCount > 0 && `${u.parkingCount} مواقف`,
    u.notes,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function PropertyWizard({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const { t } = useI18n()
  const { hidden } = useSession()
  const qc = useQueryClient()
  const currency = useCurrency()
  const [step, setStep] = useState<'ownership' | 'type' | 'main' | 'review'>('ownership')
  const [propertyType, setPropertyType] = useState('')
  const [entry, setEntry] = useState(DATA)
  const [dataDone, setDataDone] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [meta, setMeta] = useState<Record<string, string>>({})
  const [units, setUnits] = useState<PropertyUnit[]>([])
  const [facilityCounts, setFacilityCounts] = useState<Record<string, number>>({})
  const [facilityNotes, setFacilityNotes] = useState<Record<string, string>>({})
  const [forms, setForms] = useState<Record<string, UnitFormValues>>({})
  const [facForms, setFacForms] = useState<Record<string, { count: string; notes: string }>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<{ type: string; units: PropertyUnit[]; rows: [string, string][] } | null>(null)
  const [unfinished, setUnfinished] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const unitTypes = unitTypesFor(propertyType)
  const single = singleUnitProperty(propertyType)
  const areaFeet = (meta[AREA_UNIT_KEY] ?? '') === 'قدم²'
  const officialMeta: Record<string, string> = Object.fromEntries(
    Object.entries(meta)
      .map(([k, v]) => [k, v.trim()] as [string, string])
      .filter(([, v]) => v),
  )
  const formOf = (type: string) => forms[type] ?? emptyUnitForm(nextUnitNumber(units, type))
  const say = (m: string) => {
    setNotice(m)
    window.setTimeout(() => setNotice(''), 4000)
  }
  const setM = (patch: Record<string, string>) => setMeta((x) => ({ ...x, ...patch }))

  function validateData(): boolean {
    if (!name.trim()) {
      setEntry(DATA)
      setError(t('astEnterPropertyDetails'))
      return false
    }
    const missing = REQUIRED_META.filter((k) => !(meta[k] ?? '').trim())
    if (missing.length) {
      setEntry(DATA)
      setError(`${t('webCompleteRequiredFields')} ${missing.map((k) => t.stored(k)).join('، ')}`)
      return false
    }
    return true
  }

  function commitUnit(type = entry) {
    setError('')
    const built = buildUnits({ type, form: formOf(type), existing: units, wizard: true, singleUnit: single, areaFeet })
    if (built.error !== undefined) return setError(built.error)
    setPending({ type, units: built.units, rows: built.review })
  }

  function confirmUnits() {
    if (!pending) return
    const all = [...units, ...pending.units]
    setUnits(all)
    setForms((x) => {
      const next = { ...x }
      delete next[pending.type]
      return next
    })
    setEntry(DATA)
    say(
      `${t('vocabAdded2')} ${pending.units.length} × ${t.stored(pending.type)} — ${t('salaryTotal')} ${all.length} ${t('vocabUnit3')}`,
    )
    setPending(null)
  }

  function commitFacility(facility: string) {
    setError('')
    const form = facForms[facility] ?? { count: '', notes: '' }
    const count = parseInt(form.count.trim(), 10) || 0
    if (count <= 0) return setError(t('astEnterCountFirst'))
    setFacilityCounts((x) => ({ ...x, [facility]: (x[facility] ?? 0) + count }))
    if (form.notes.trim()) setFacilityNotes((x) => ({ ...x, [facility]: form.notes.trim() }))
    setFacForms((x) => {
      const next = { ...x }
      delete next[facility]
      return next
    })
    setEntry(DATA)
    say(`${t('webFacilityAdded')} ${t.stored(facility)}`)
  }

  /** مرفق كُتب عدده ولم يُضغط «إضافة»: يُضاف تلقائيًا. */
  function commitPendingFacilities() {
    const counts = { ...facilityCounts }
    const notes = { ...facilityNotes }
    for (const [facility, form] of Object.entries(facForms)) {
      const count = parseInt(form.count.trim(), 10) || 0
      if (count <= 0) continue
      counts[facility] = (counts[facility] ?? 0) + count
      if (form.notes.trim()) notes[facility] = form.notes.trim()
    }
    setFacilityCounts(counts)
    setFacilityNotes(notes)
    setFacForms({})
    return { counts, notes }
  }

  const unitOpen = entry !== DATA && !entry.startsWith(FAC)
  function select(key: string) {
    if (key === entry) return
    setError('')
    if (unitOpen && formInProgress(forms[entry])) return setUnfinished(entry)
    setEntry(key)
  }

  function dataNext() {
    setError('')
    if (!validateData()) return
    setDataDone(true)
    if (unitTypes.length) setEntry(unitTypes[0])
  }

  function goNext() {
    setError('')
    if (unitOpen && formInProgress(forms[entry])) return setUnfinished(entry)
    commitPendingFacilities()
    if (!validateData()) return
    setDataDone(true)
    if (!units.length) {
      if (unitTypes.length) setEntry(unitTypes[0])
      setError(
        unitTypes.length
          ? `${t('webAddLeastOneUnit')} «${t.stored(unitTypes[0])}» ${t('vocabToYou')}`
          : t('astNoUnitTypesProperty'),
      )
      return
    }
    setStep('review')
  }

  const draft = (): PropertyDraft => ({
    isSublease: false,
    propertyType,
    name: name.trim(),
    description: description.trim(),
    units,
    facilities: { ...facilityCounts },
    facilityNotes: { ...facilityNotes },
    officialMeta,
  })

  async function save() {
    setBusy(true)
    setError('')
    try {
      await createProperty(draft(), currency)
      await qc.invalidateQueries({ queryKey: ['assets'] })
      onDone('تمت إضافة العقار')
    } catch (e) {
      setError(e instanceof AssetError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
    } finally {
      setBusy(false)
    }
  }

  if (step === 'ownership') {
    return (
      <Sheet open onClose={onClose}>
        <p className="text-[19px] font-extrabold text-title">{t('astAddProperty')}</p>
        <p className="mt-1 text-[12.5px] font-semibold text-sub">{t('vocabOwnershipType2')}</p>
        <div className="mt-4 flex items-center gap-3 rounded-inner border-[1.6px] border-brand bg-brand/5 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-extrabold text-title">{t('homeAddProperty')}</p>
            <p className="mt-0.5 text-[12px] font-semibold text-sub">{t('astPropertyRentWhetherOwner')}</p>
          </div>
          <CheckCircle2 className="size-5 text-brand" />
        </div>
        <button
          type="button"
          onClick={() => setStep('type')}
          className="mt-5 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
        >
          {t('delPickNext')}
        </button>
      </Sheet>
    )
  }

  if (step === 'type') {
    const types = PROPERTY_TYPES.filter((x) => !hidden.has(`item:assets:${REAL_ESTATE_TITLE}:${x}`))
    return (
      <Sheet open onClose={onClose}>
        <p className="text-[19px] font-extrabold text-title">{t('astPropertyType')}</p>
        <p className="mt-1 text-[12.5px] font-semibold text-sub">{t('astAddProperty')}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {types.map((x) => {
            const Icon = unitIcon(unitTypesFor(x).length === 1 ? unitTypesFor(x)[0] : '')
            return (
              <button
                key={x}
                type="button"
                onClick={() => {
                  setPropertyType(x)
                  setStep('main')
                }}
                className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-inner border border-line bg-white px-2 text-[13px] font-bold text-ink hover:border-brand hover:text-brand"
              >
                <Icon className="size-5 text-brand" />
                {t.stored(x)}
              </button>
            )
          })}
        </div>
        <button type="button" onClick={() => setStep('ownership')} className="mt-3 text-[12.5px] font-bold text-brand">
          {t('commonBack')}
        </button>
      </Sheet>
    )
  }

  if (step === 'review') {
    const d = draft()
    const address = draftAddress(officialMeta)
    const row = (k: string, v: string) => (
      <div key={k} className="flex gap-2 text-[12.5px] leading-relaxed">
        <span className="shrink-0 text-sub">{t.stored(k)}:</span>
        <span dir="auto" className="whitespace-pre-line font-bold text-ink">
          {v}
        </span>
      </div>
    )
    return (
      <Panel title={t('astReviewData')} onClose={() => setStep('main')}>
        <p className="mb-3 text-[13px] font-bold text-sub">{t('astReviewPropertyDetailsBefore')}</p>
        <div className="flex flex-col gap-1.5 rounded-inner border border-line p-4">
          <p className="mb-1 flex items-center gap-2 text-[16px] font-extrabold text-title">
            <Apartment className="size-5 text-brand" />
            <span dir="auto">{d.name || d.description || t('astUnnamed')}</span>
          </p>
          {row('نوع العقار', t.stored(propertyType))}
          {address && row('الموقع', address)}
          {Object.entries(officialMeta)
            .filter(([k]) => k !== AREA_UNIT_KEY)
            .map(([k, v]) =>
              row(
                k === 'رقم العقار' ? 'رقم الوحدة الرسمية' : metaLabel(k),
                k === 'مساحة العين' ? `${v} ${officialMeta[AREA_UNIT_KEY] ?? 'م²'}` : t.stored(v),
              ),
            )}
          {d.description && row('الملاحظات', d.description)}
          {[...new Set(units.map((u) => u.type))].map((type) => (
            <div key={type} className="mt-2">
              <p className="text-[13px] font-extrabold text-brand">
                {t.stored(type)} ({units.filter((u) => u.type === type).length})
              </p>
              {units
                .filter((u) => u.type === type)
                .map((u, i) => (
                  <p key={i} dir="auto" className="text-[12px] leading-relaxed text-ink">
                    • {t.stored(unitLine(u))}
                  </p>
                ))}
            </div>
          ))}
          {Object.keys(d.facilities).length > 0 &&
            row(
              'المرافق العامة',
              Object.entries(d.facilities)
                .map(([k, v]) => `${t.stored(k)} (${v})`)
                .join('، '),
            )}
        </div>
        <p className="mt-3 rounded-inner bg-gold/10 px-3 py-2 text-[12px] font-bold text-sub">
          {t('astCheckAllDetailsBefore')}
        </p>
        {error && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setStep('main')}
            className="h-12 flex-1 rounded-field border border-line text-[14px] font-extrabold text-ink"
          >
            {t('commonBack')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {t('commonSave')}
          </button>
        </div>
      </Panel>
    )
  }

  const facilityKey = entry.startsWith(FAC) ? entry.slice(FAC.length) : ''
  const subOptions = subTypeOptions(propertyType)
  const side = (
    <>
      <SideEntry label={t('astPropertyDetails')} icon={Edit3} active={entry === DATA} onClick={() => select(DATA)} />
      <div className={dataDone ? '' : 'opacity-60'}>
        <SideHeader>{t('astUnits')}</SideHeader>
        {unitTypes.map((type) => (
          <SideEntry
            key={type}
            label={t.stored(type)}
            icon={unitIcon(type)}
            active={entry === type}
            locked={!dataDone}
            badge={units.filter((u) => u.type === type).length}
            onClick={() => select(type)}
          />
        ))}
        <SideHeader>{t('astPublicFacilities')}</SideHeader>
        {COMMON_FACILITIES.map((f) => (
          <SideEntry
            key={f}
            label={t.stored(f)}
            icon={Circle}
            active={entry === FAC + f}
            locked={!dataDone}
            badge={facilityCounts[f] ?? 0}
            onClick={() => select(FAC + f)}
          />
        ))}
      </div>
    </>
  )

  const renderStep = () =>
    entry === DATA ? (
      <div>
        <Field
          label={t('vocabPropertyName')}
          required
          value={name}
          onChange={setName}
          hint={`${t('vocabExample2')} ${t.stored(propertyType)} ${t('vocabAlYasmin')}`}
        />
        {subOptions.length > 0 && (
          <SelectField
            label={t('calType')}
            value={meta[PROPERTY_SUBTYPE_KEY] ?? ''}
            options={subOptions}
            onChange={(v) => setM({ [PROPERTY_SUBTYPE_KEY]: v })}
          />
        )}
        <p className="mt-1 mb-2 text-[13px] font-extrabold text-title">{t('astPropertyDetails')}</p>
        {OFFICIAL_FIELDS.map((f) => (
          <div key={f.key}>
            {f.options ? (
              <SelectField
                label={t.stored(f.label)}
                value={meta[f.key] ?? ''}
                options={f.options}
                required={REQUIRED_META.includes(f.key)}
                onChange={(v) => setM({ [f.key]: v })}
              />
            ) : f.key === 'مساحة العين' ? (
              <AreaField
                label={t.stored(f.label)}
                value={meta[f.key] ?? ''}
                unit={meta[AREA_UNIT_KEY] ?? ''}
                onChange={(v) => setM({ [f.key]: v })}
                onUnit={(u) => setM({ [AREA_UNIT_KEY]: u })}
              />
            ) : (
              <Field
                label={t.stored(f.label)}
                value={meta[f.key] ?? ''}
                required={REQUIRED_META.includes(f.key)}
                numeric={f.numeric}
                onChange={(v) => setM({ [f.key]: v })}
              />
            )}
            {f.key === 'المنطقة' && (
              <>
                <Field
                  label={t.stored(PLACE_DESC_KEY)}
                  value={meta[PLACE_DESC_KEY] ?? ''}
                  onChange={(v) => setM({ [PLACE_DESC_KEY]: v })}
                  multiline
                />
                {single && (
                  <Field
                    label={t.stored(INNER_FACILITIES_KEY)}
                    value={meta[INNER_FACILITIES_KEY] ?? ''}
                    onChange={(v) => setM({ [INNER_FACILITIES_KEY]: v })}
                    multiline
                  />
                )}
              </>
            )}
          </div>
        ))}
        <MeterFields values={meta} onChange={setM} />
        <Field label={t('astNotes')} value={description} onChange={setDescription} multiline />
        {error && (
          <p className="mb-3 whitespace-pre-line rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <button
          type="button"
          onClick={dataNext}
          className="h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark"
        >
          {t('delPickNext')}
        </button>
      </div>
    ) : facilityKey ? (
      <FacilityForm
        facility={facilityKey}
        count={facForms[facilityKey]?.count ?? ''}
        notes={facForms[facilityKey]?.notes ?? ''}
        added={
          (facilityCounts[facilityKey] ?? 0) > 0
            ? `${t('webCurrentlyAdded')} ${facilityCounts[facilityKey]}${facilityNotes[facilityKey] ? ` — ${facilityNotes[facilityKey]}` : ''}`
            : undefined
        }
        error={error ? t.message(error) : undefined}
        onChange={(count, notes) => setFacForms((x) => ({ ...x, [facilityKey]: { count, notes } }))}
        onCommit={() => commitFacility(facilityKey)}
      />
    ) : (
      <UnitForm
        key={entry}
        type={entry}
        form={formOf(entry)}
        onChange={(f) => setForms((x) => ({ ...x, [entry]: f }))}
        wizard
        singleUnit={single}
        areaFeet={areaFeet}
        error={error ? t.message(error) : undefined}
        onCommit={() => commitUnit()}
      />
    )
  return (
    <>
      <Panel
        title={t('astAddProperty')}
        onClose={onClose}
        top={
          <div className="border-b border-line bg-surface/60 px-4 py-2 text-center">
            <p className="text-[11px] font-bold text-muted">{t('astPropertyType')}</p>
            <p className="text-[14px] font-extrabold text-brand">{t.stored(propertyType)}</p>
          </div>
        }
        side={side}
        footer={
          // زر الإكمال («التالي»، بلا «اضغط هنا لإكمال…») في الآخر فقط: بعد «التالي» وإضافة وحدة.
          dataDone && units.length > 0 ? (
            <div>
              {units.length > 0 && (
                <p className="mb-1.5 text-[12px] font-bold text-sub">
                  {t('webAdded')} {units.length} {t('vocabUnit3')} · {Object.keys(facilityCounts).length}{' '}
                  {t('attachmentDefaultName')}
                </p>
              )}
              <button
                type="button"
                onClick={goNext}
                className={`h-12 w-full rounded-field text-[14px] font-extrabold text-white ${units.length ? 'bg-brand hover:bg-brand-dark' : 'bg-[#9BA8A5]'}`}
              >
                {t('delPickNext')}
              </button>
            </div>
          ) : undefined
        }
      >
        {notice && (
          <p className="mb-3 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-bold text-brand">
            {t.message(notice)}
          </p>
        )}
        {renderStep()}
      </Panel>
      {pending && (
        <UnitReviewSheet
          type={pending.type}
          rows={pending.rows}
          onBack={() => setPending(null)}
          onConfirm={confirmUnits}
        />
      )}
      <Confirm
        open={!!unfinished}
        title={`${t('vocabNotAdded')} ${t.stored(unfinished ?? '')} ${t('vocabAfter')}`}
        message={`${t('vocabTap')} «${t('commonAdd')} ${t.stored(unfinished ?? '')}» ${t('webFirstSoAddAnother')}`}
        confirmLabel={`${t('commonAdd')} ${t.stored(unfinished ?? '')} ${t('vocabNow')}`}
        onCancel={() => setUnfinished(null)}
        onConfirm={() => {
          const type = unfinished!
          setUnfinished(null)
          commitUnit(type)
        }}
      />
    </>
  )
}
