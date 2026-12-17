import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  AtSign,
  BadgeCheck,
  Building,
  ChevronDown,
  ChevronUp,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/format'
import { errorText } from '@/lib/supabase'
import type { Person } from '@/lib/data'
import {
  DOC_REMINDERS,
  PeopleError,
  createPerson,
  emptyDoc,
  formOf,
  isEntityKey,
  typesFor,
  updatePerson,
  validatePerson,
  type DocForm,
  type PersonForm,
} from '@/lib/peopleWrite'
import { FileError, uploadDeviceFile } from '@/lib/files'
import { Sheet } from './ui'
import { Confirm } from './Confirm'
import { PersonPlaceButton } from './PlaceModes'
import { FndPickSheet } from './FndPick'
import { namedFile } from '@/components/DocName'

/*
  نموذج الفرد والجهة كما في التطبيق (_openContactFormSheet): النوع أولًا،
  ثم الاسم والهاتف والبريد والجنسية (للأفراد) وتاريخ الميلاد أو التأسيس
  والعنوان والموقع والتصنيفات الإضافية والملاحظات والمعلومات الإضافية.
  والوثائق: للفرد الهوية وجواز السفر والضمان الصحي (رقم وانتهاء وتذكير ومرفق)
  و«مرفقات أخرى»، وللجهة وثائق بأسمائها. المرفق يُرفع كملفات التطبيق
  (fundly-files) ويُحفظ اسمه.
*/

const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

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

function Field({
  label,
  required,
  children,
  wide = true,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
  wide?: boolean
}) {
  const { t } = useI18n()
  return (
    <label className={cn('flex flex-col gap-1', wide && 'col-span-2')}>
      <span className="text-[12px] font-bold text-sub">
        {t(label)}
        {required && <span className="text-danger"> *</span>}
      </span>
      {children}
    </label>
  )
}

/** زر مرفق: يرفع الملف فورًا ويعيد اسمه. */
function FilePick({ file, onChange, label }: { file: string; onChange: (name: string) => void; label: string }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (file)
    return (
      <span className="flex h-10 items-center justify-between gap-2 rounded-inner bg-white px-3 text-[12px] font-bold text-ink">
        <span className="flex min-w-0 items-center gap-1.5">
          <Paperclip className="size-3.5 shrink-0 text-brand" />
          <span className="truncate" dir="auto">
            {file.split(/[\\/]/).pop()}
          </span>
        </span>
        <button type="button" aria-label={t('إزالة')} onClick={() => onChange('')} className="text-danger">
          <X className="size-4" />
        </button>
      </span>
    )
  return (
    <div>
      <label className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-inner border border-brand text-[12.5px] font-extrabold text-brand hover:bg-brand-soft">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
        {t(label)}
        <input
          type="file"
          className="hidden"
          accept="image/*,application/pdf"
          disabled={busy}
          onChange={async (e) => {
            const picked = await namedFile(e.target.files?.[0])
            e.target.value = ''
            if (!picked) return
            setBusy(true)
            setError('')
            try {
              onChange(await uploadDeviceFile(picked))
            } catch (err) {
              setError(err instanceof FileError ? err.message : 'تعذّر رفع الملف. حاول مرة أخرى.')
            } finally {
              setBusy(false)
            }
          }}
        />
      </label>
      {error && <p className="mt-1 text-[11px] font-bold text-danger">{t(error)}</p>}
    </div>
  )
}

/** مستطيل يُفتح بالسهم (_foldHeader): «حقول إضافية» و«إرفاق مستندات». */
function FoldButton({
  title,
  open,
  onClick,
  count = 0,
}: {
  title: string
  open: boolean
  onClick: () => void
  count?: number
}) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      data-testid={`fold-${title}`}
      onClick={onClick}
      className="col-span-2 flex h-12 items-center gap-2 rounded-field bg-field px-3 text-start text-[13.5px] font-extrabold text-title hover:bg-line/60"
    >
      <span className="flex-1">
        {t(title)}
        {count > 0 ? ` (${count})` : ''}
      </span>
      {open ? <ChevronUp className="size-5 text-brand" /> : <ChevronDown className="size-5 text-brand" />}
    </button>
  )
}

/** التذكير: الخيارات الثابتة، و«مخصص» بعدد الأيام ← «قبل N يوم». */
function ReminderSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n()
  const custom = !DOC_REMINDERS.includes(value) || value === 'مخصص'
  const days = value.match(/\d+/)?.[0] ?? ''
  return (
    <div className="flex flex-col gap-1">
      <select
        value={custom ? 'مخصص' : value}
        onChange={(e) => onChange(e.target.value === 'مخصص' ? 'مخصص' : e.target.value)}
        className={cn(inputClass, 'h-10 bg-white')}
      >
        {DOC_REMINDERS.map((o) => (
          <option key={o} value={o}>
            {t(o)}
          </option>
        ))}
      </select>
      {custom && (
        <input
          type="number"
          min={1}
          data-testid="reminder-custom-days"
          value={days}
          placeholder={t('عدد الأيام')}
          onChange={(e) => onChange(e.target.value ? `قبل ${parseInt(e.target.value, 10)} يوم` : 'مخصص')}
          className={cn(inputClass, 'h-10 bg-white')}
        />
      )}
    </div>
  )
}

/** كتلة وثيقة: رقم أو اسم، وتاريخ الانتهاء، والتذكير، والمرفق (_identityDocBlock، _entityDocsBlock). */
function DocBlock({
  doc,
  entity,
  onChange,
  onRemove,
}: {
  doc: DocForm
  entity: boolean
  onChange: (d: DocForm) => void
  onRemove?: () => void
}) {
  const { t } = useI18n()
  const set = <K extends keyof DocForm>(k: K, v: DocForm[K]) => onChange({ ...doc, [k]: v })
  return (
    <div className="col-span-2 flex flex-col gap-2 rounded-inner bg-field p-3">
      <div className="flex items-center justify-between">
        {entity ? (
          <input
            dir="auto"
            value={doc.name}
            placeholder={t('اسم الوثيقة')}
            onChange={(e) => set('name', e.target.value)}
            className={cn(inputClass, 'h-10 bg-white')}
          />
        ) : (
          // بلا كلمة «الاسم»: مثال رمادي (ملف المالك).
          <input
            dir="auto"
            data-testid="person-doc-name"
            aria-label={t('الاسم')}
            value={doc.name}
            placeholder={t('مثال: هوية')}
            onChange={(e) => set('name', e.target.value)}
            className={cn(inputClass, 'h-10 flex-1 bg-white')}
          />
        )}
        {onRemove && (
          <button
            type="button"
            aria-label={t('حذف')}
            onClick={onRemove}
            className="ms-2 grid size-9 shrink-0 place-items-center rounded-inner text-danger hover:bg-danger-soft"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {!entity && (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-sub">{t('الرقم')}</span>
          <input
            dir="ltr"
            value={doc.number}
            placeholder={t('رقم الهوية')}
            onChange={(e) => set('number', e.target.value)}
            className={cn(inputClass, 'h-10 bg-white')}
          />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-sub">{t(entity ? 'تاريخ الانتهاء' : 'التاريخ')}</span>
          <input
            type="date"
            value={toInputDate(doc.expiry)}
            onChange={(e) => set('expiry', fromInputDate(e.target.value))}
            className={cn(inputClass, 'h-10 bg-white')}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-sub">{t('تذكير')}</span>
          <ReminderSelect value={doc.reminder || 'بلا تذكير'} onChange={(v) => set('reminder', v)} />
        </label>
      </div>
      <FilePick file={doc.file} onChange={(name) => set('file', name)} label={entity ? 'إضافة مرفق' : 'إضافة مستند'} />
    </div>
  )
}

function Body({
  person,
  entity,
  onDone,
  linkDetails,
  addDoc,
}: {
  person?: Person
  entity: boolean
  onDone: (message: string) => void
  linkDetails?: Record<string, string>
  addDoc?: boolean
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const shown = useMemo(() => formOf(person, entity), [person, entity])
  // «إضافة مستند» من صفحة المستندات: «إرفاق مستندات» مفتوح وفيه مستند جديد فارغ.
  const [f, setF] = useState<PersonForm>(() =>
    addDoc && !entity ? { ...shown, docs: [...shown.docs.filter((d) => d.name.trim() || d.file), emptyDoc()] } : shown,
  )
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [pickingFnd, setPickingFnd] = useState(false)
  // «حقول إضافية» و«إرفاق مستندات» (مستطيلان يُفتحان بالسهم).
  const [extraOpen, setExtraOpen] = useState(false)
  const [docsOpen, setDocsOpen] = useState(() => !!addDoc || (!!person && shown.docs.some((d) => d.name.trim())))
  const [fndOwner, setFndOwner] = useState('')
  const set = <K extends keyof PersonForm>(k: K, v: PersonForm[K]) => setF((x) => ({ ...x, [k]: v }))
  const types = typesFor(entity, shown.typeKey, !!(linkDetails?.['الأصل المرتبط'] ?? '').trim())
  const typeLabel = types.find((x) => x.key === f.typeKey)?.label ?? ''

  function ask() {
    const problem = validatePerson(f, !person, entity)
    setError(problem ?? '')
    if (!problem) {
      setSaveError('')
      setConfirming(true)
    }
  }

  async function save() {
    setBusy(true)
    setSaveError('')
    try {
      if (person) await updatePerson(person, shown, f)
      else await createPerson(f, linkDetails)
      await qc.invalidateQueries({ queryKey: ['store'] })
      setConfirming(false)
      onDone(person ? 'تم تحديث بيانات الشخص' : 'تم الحفظ بنجاح')
    } catch (e) {
      setSaveError(e instanceof PeopleError ? e.message : errorText(e) || 'تعذّر حفظ التعديل. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  const name = f.name.trim()
  return (
    <div>
      <p className="text-[18px] font-extrabold text-title">
        {t(person ? (entity ? 'تعديل بيانات جهة' : 'تعديل بيانات شخص') : entity ? 'إضافة جهة' : 'إضافة شخص')}
        {typeLabel ? ` · ${t(typeLabel)}` : ''}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {/* الجهة: النوع أولًا؛ والشخص: النوع داخل «حقول إضافية» (اختياري). */}
        {entity && (
          <>
            <Field label={entity ? 'نوع الجهة' : 'النوع'} required>
              <select
                value={f.typeKey}
                onChange={(e) => {
                  const key = e.target.value
                  const label = types.find((x) => x.key === key)?.label
                  setF((x) => ({ ...x, typeKey: key, additional: x.additional.filter((a) => a !== label) }))
                }}
                className={inputClass}
              >
                <option value="">{t('اختر')}</option>
                {types.map((x) => (
                  <option key={x.key} value={x.key}>
                    {t(x.label)}
                  </option>
                ))}
              </select>
            </Field>
            {f.typeKey.endsWith('_other') && (
              <Field label={entity ? 'اكتب نوع الجهة' : 'اكتب النوع'}>
                <input
                  dir="auto"
                  data-testid="person-custom-type"
                  value={f.customType}
                  onChange={(e) => set('customType', e.target.value)}
                  className={inputClass}
                />
              </Field>
            )}
          </>
        )}
        <Field label={entity ? 'اسم الجهة' : 'الاسم'} required>
          <input dir="auto" value={f.name} onChange={(e) => set('name', e.target.value)} className={inputClass} />
        </Field>
        <Field label="رقم الهاتف" required={!person} wide={entity ? false : true}>
          <input
            dir="ltr"
            inputMode="tel"
            value={f.phone}
            onChange={(e) => set('phone', e.target.value)}
            className={inputClass}
          />
        </Field>
        {/* ربطه بحسابه في فوندلي: بالرقم التعريفي أو بالاسم المختصر (Nickname). */}
        {/* الرقم التعريفي واسم المستخدم في سطر واحد (ملف المالك). */}
        {!entity && (
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-sub">{t('الرقم التعريفي')}</span>
            <button
              type="button"
              data-testid="person-fnd-box"
              onClick={() => setPickingFnd(true)}
              className={cn(
                'flex h-12 w-full items-center gap-2 rounded-field border bg-field px-3 text-start',
                f.fnd ? 'border-brand' : 'border-line',
              )}
            >
              {f.fnd ? (
                <BadgeCheck className="size-5 shrink-0 text-brand" />
              ) : (
                <AtSign className="size-5 shrink-0 text-muted" />
              )}
              <span className="min-w-0 flex-1 truncate">
                {f.fnd ? (
                  <span className="ltr text-[12.5px] font-extrabold text-brand">
                    {fndOwner ? `${fndOwner} · ${f.fnd}` : f.fnd}
                  </span>
                ) : (
                  <span className="ltr text-[13px] font-semibold text-muted">FND-XXXX-XXXX</span>
                )}
              </span>
              {f.fnd && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={t('إزالة')}
                  title={t('إزالة')}
                  onClick={(e) => {
                    e.stopPropagation()
                    set('fnd', '')
                    setFndOwner('')
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-line/60"
                >
                  <X className="size-4" />
                </span>
              )}
            </button>
            <FndPickSheet
              open={pickingFnd}
              title="الرقم التعريفي أو الاسم المختصر"
              confirmLabel="ربط"
              onPick={(id, owner) => {
                setF((x) => ({ ...x, fnd: id, name: x.name.trim() ? x.name : owner }))
                setFndOwner(owner)
              }}
              onClose={() => setPickingFnd(false)}
            />
          </div>
        )}
        {!entity && (
          <Field label="اسم المستخدم (اختياري)" wide={false}>
            <input
              dir="ltr"
              data-testid="person-nick"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={f.nick}
              placeholder="@username"
              onChange={(e) => set('nick', e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        {/* البريد للجهة هنا؛ وللشخص مع الجنسية داخل «حقول إضافية» (ملف المالك). */}
        {entity && (
          <Field label="البريد الإلكتروني" wide={false}>
            <input
              dir="ltr"
              type="email"
              value={f.email}
              onChange={(e) => set('email', e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        {entity ? (
          <>
            <Field label={entity ? 'تاريخ التأسيس' : 'تاريخ الميلاد'} required={!person && entity} wide={entity}>
              <input
                type="date"
                value={toInputDate(f.birthday)}
                onChange={(e) => set('birthday', fromInputDate(e.target.value))}
                className={inputClass}
              />
            </Field>
            <Field label="الموقع">
              <span className="relative block">
                <input
                  dir="auto"
                  value={f.location}
                  placeholder={t('الموقع')}
                  onChange={(e) => set('location', e.target.value)}
                  className={cn(inputClass, 'pe-11')}
                />
                <PersonPlaceButton value={f.location} onValue={(value) => set('location', value)} />
              </span>
            </Field>
            <div className="col-span-2">
              <p className="mb-1.5 text-[12px] font-bold text-sub">{t('تصنيفات إضافية (اختياري)')}</p>
              <div className="flex flex-wrap gap-2">
                {types
                  .filter((x) => x.key !== f.typeKey)
                  .map((x) => {
                    const on = f.additional.includes(x.label)
                    return (
                      <button
                        key={x.key}
                        type="button"
                        onClick={() =>
                          set('additional', on ? f.additional.filter((a) => a !== x.label) : [...f.additional, x.label])
                        }
                        className={cn(
                          'h-9 rounded-full border px-3 text-[12px] font-bold',
                          on
                            ? 'border-brand bg-brand-soft text-brand'
                            : 'border-line bg-white text-sub hover:border-hairline',
                        )}
                      >
                        {t(x.label)}
                      </button>
                    )
                  })}
              </div>
            </div>
            <Field label="ملاحظات">
              <textarea
                rows={2}
                dir="auto"
                value={f.notes}
                onChange={(e) => set('notes', e.target.value)}
                className={cn(inputClass, 'h-auto py-3')}
              />
            </Field>
            {/* «معلومات إضافية» حُذفت من النموذج (ملف المالك)؛ المحفوظ منها يبقى. */}
          </>
        ) : (
          <>
            <FoldButton title="حقول إضافية" open={extraOpen} onClick={() => setExtraOpen(!extraOpen)} />
            {extraOpen && (
              <>
                <Field label="البريد الإلكتروني" wide={false}>
                  <input
                    dir="ltr"
                    type="email"
                    data-testid="person-email"
                    value={f.email}
                    onChange={(e) => set('email', e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="الجنسية" wide={false}>
                  <input
                    dir="auto"
                    value={f.nationality}
                    onChange={(e) => set('nationality', e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label={entity ? 'نوع الجهة' : 'النوع'}>
                  <select
                    value={f.typeKey}
                    onChange={(e) => {
                      const key = e.target.value
                      const label = types.find((x) => x.key === key)?.label
                      setF((x) => ({ ...x, typeKey: key, additional: x.additional.filter((a) => a !== label) }))
                    }}
                    className={inputClass}
                  >
                    <option value="">{t('اختر')}</option>
                    {types.map((x) => (
                      <option key={x.key} value={x.key}>
                        {t(x.label)}
                      </option>
                    ))}
                  </select>
                </Field>
                {f.typeKey.endsWith('_other') && (
                  <Field label={entity ? 'اكتب نوع الجهة' : 'اكتب النوع'}>
                    <input
                      dir="auto"
                      data-testid="person-custom-type"
                      value={f.customType}
                      onChange={(e) => set('customType', e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                )}
                <Field label={entity ? 'تاريخ التأسيس' : 'تاريخ الميلاد'} required={!person && entity} wide={entity}>
                  <input
                    type="date"
                    value={toInputDate(f.birthday)}
                    onChange={(e) => set('birthday', fromInputDate(e.target.value))}
                    className={inputClass}
                  />
                </Field>
                <Field label="الموقع">
                  <span className="relative block">
                    <input
                      dir="auto"
                      value={f.location}
                      placeholder={t('الموقع')}
                      onChange={(e) => set('location', e.target.value)}
                      className={cn(inputClass, 'pe-11')}
                    />
                    <PersonPlaceButton value={f.location} onValue={(value) => set('location', value)} />
                  </span>
                </Field>
                <div className="col-span-2">
                  <p className="mb-1.5 text-[12px] font-bold text-sub">{t('تصنيفات إضافية (اختياري)')}</p>
                  <div className="flex flex-wrap gap-2">
                    {types
                      .filter((x) => x.key !== f.typeKey)
                      .map((x) => {
                        const on = f.additional.includes(x.label)
                        return (
                          <button
                            key={x.key}
                            type="button"
                            onClick={() =>
                              set(
                                'additional',
                                on ? f.additional.filter((a) => a !== x.label) : [...f.additional, x.label],
                              )
                            }
                            className={cn(
                              'h-9 rounded-full border px-3 text-[12px] font-bold',
                              on
                                ? 'border-brand bg-brand-soft text-brand'
                                : 'border-line bg-white text-sub hover:border-hairline',
                            )}
                          >
                            {t(x.label)}
                          </button>
                        )
                      })}
                  </div>
                </div>
                <Field label="ملاحظات">
                  <textarea
                    rows={2}
                    dir="auto"
                    value={f.notes}
                    onChange={(e) => set('notes', e.target.value)}
                    className={cn(inputClass, 'h-auto py-3')}
                  />
                </Field>
                {/* «معلومات إضافية» حُذفت من النموذج (ملف المالك)؛ المحفوظ منها يبقى. */}
              </>
            )}
          </>
        )}
      </div>
      {entity ? (
        <>
          <p className="mb-2 mt-5 text-[14px] font-extrabold text-title">{t('الوثائق')}</p>
          <div className="grid grid-cols-2 gap-3">
            {f.docs.map((doc, i) => (
              <DocBlock
                key={entity ? i : doc.name}
                doc={doc}
                entity={entity}
                onChange={(d) =>
                  set(
                    'docs',
                    f.docs.map((x, j) => (j === i ? d : x)),
                  )
                }
                onRemove={
                  entity
                    ? () =>
                        set(
                          'docs',
                          f.docs.filter((_, j) => j !== i),
                        )
                    : undefined
                }
              />
            ))}
            {entity && (
              <button
                type="button"
                onClick={() =>
                  set('docs', [...f.docs, { name: '', number: '', expiry: '', reminder: 'بلا تذكير', file: '' }])
                }
                className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-inner border border-dashed border-brand text-[12.5px] font-extrabold text-brand hover:bg-brand-soft"
              >
                <Plus className="size-4" />
                {t('إضافة وثيقة أخرى')}
              </button>
            )}
            {!entity && (
              <div className="col-span-2 flex flex-col gap-2 rounded-inner bg-field p-3">
                <p className="text-[13px] font-extrabold text-title">{t('مرفقات أخرى')}</p>
                {f.otherFiles.map((file, i) => (
                  <FilePick
                    key={file}
                    file={file}
                    label=""
                    onChange={(name) =>
                      set(
                        'otherFiles',
                        name
                          ? f.otherFiles.map((x, j) => (j === i ? name : x))
                          : f.otherFiles.filter((_, j) => j !== i),
                      )
                    }
                  />
                ))}
                <FilePick
                  file=""
                  label="إضافة مرفق"
                  onChange={(name) => name && set('otherFiles', [...f.otherFiles, name])}
                />
              </div>
            )}
          </div>
        </>
      ) : (
        /* «إرفاق مستندات»: لكل مستند الاسم والرقم والتاريخ والتذكير والمرفق، و«إرفاق مستند آخر». */
        <div className="mt-3 grid grid-cols-2 gap-3">
          <FoldButton
            title="إرفاق مستندات"
            count={f.docs.filter((d) => d.name.trim() || d.file).length}
            open={docsOpen}
            onClick={() => setDocsOpen(!docsOpen)}
          />
          {docsOpen && (
            <>
              {f.docs.map((doc, i) => (
                <DocBlock
                  key={i}
                  doc={doc}
                  entity={false}
                  onChange={(d) =>
                    set(
                      'docs',
                      f.docs.map((x, j) => (j === i ? d : x)),
                    )
                  }
                  onRemove={
                    f.docs.length > 1
                      ? () =>
                          set(
                            'docs',
                            f.docs.filter((_, j) => j !== i),
                          )
                      : undefined
                  }
                />
              ))}
              <button
                type="button"
                data-testid="person-doc-another"
                onClick={() => set('docs', [...f.docs, emptyDoc()])}
                className="col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-inner border border-dashed border-brand text-[12.5px] font-extrabold text-brand hover:bg-brand-soft"
              >
                <Plus className="size-4" />
                {t('إرفاق مستند آخر')}
              </button>
            </>
          )}
          {/* مرفقات قديمة حُفظت قبل «إرفاق مستندات». */}
          {f.otherFiles.length > 0 && (
            <div className="col-span-2 flex flex-col gap-2 rounded-inner bg-field p-3">
              <p className="text-[13px] font-extrabold text-title">{t('مرفقات أخرى')}</p>
              {f.otherFiles.map((file, i) => (
                <FilePick
                  key={file}
                  file={file}
                  label=""
                  onChange={(name) =>
                    set(
                      'otherFiles',
                      name ? f.otherFiles.map((x, j) => (j === i ? name : x)) : f.otherFiles.filter((_, j) => j !== i),
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {error
            .split('|')
            .map((part) => t(part))
            .join('')}
        </p>
      )}
      <button
        type="button"
        onClick={ask}
        className="mt-5 flex h-13 w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t('حفظ')}
      </button>
      <Confirm
        open={confirming}
        title="تأكيد الحفظ"
        message={`«${name}» — ${t(person ? 'هل تريد حفظ التعديل؟' : 'هل تريد حفظ البيانات؟')}`}
        confirmLabel="حفظ"
        busy={busy}
        error={saveError}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}

/** إضافة: اختيار فرد أو جهة ثم النموذج. تعديل: النموذج مباشرة. */
/** linkDetails: تفاصيل تُضاف للفرد الجديد (الأصل المرتبط مثلًا) كما في التطبيق. */
export function PersonEditor({
  open,
  person,
  onClose,
  onSaved,
  linkDetails,
  addDoc,
}: {
  open: boolean
  person?: Person
  onClose: () => void
  onSaved: (message: string) => void
  linkDetails?: Record<string, string>
  addDoc?: boolean
}) {
  const { t } = useI18n()
  const [entity, setEntity] = useState<boolean | null>(null)
  useEffect(() => {
    // الإضافة: «إضافة شخص» مباشرة؛ والاختيار بين فرد وجهة من الأصول وحدها.
    if (open) setEntity(person ? isEntityKey(String(person.typeKey ?? '')) : linkDetails ? null : false)
  }, [open, person, linkDetails])
  return (
    <Sheet open={open} onClose={onClose}>
      {entity === null ? (
        <div>
          <p className="text-[18px] font-extrabold text-title">{t('إضافة شخص')}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[
              { value: false, label: 'إضافة شخص', icon: UserRound },
              { value: true, label: 'إضافة جهة', icon: Building },
            ].map((x) => (
              <button
                key={x.label}
                type="button"
                onClick={() => setEntity(x.value)}
                className="card flex flex-col items-center gap-2 px-3 py-6 text-[14px] font-extrabold text-ink hover:bg-line/70"
              >
                <x.icon className="size-7 text-brand" />
                {t(x.label)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Body
          key={`${entity}-${person?.fullName ?? 'new'}-${addDoc ? 'doc' : ''}`}
          person={person}
          entity={entity}
          onDone={onSaved}
          linkDetails={linkDetails}
          addDoc={addDoc}
        />
      )}
    </Sheet>
  )
}
