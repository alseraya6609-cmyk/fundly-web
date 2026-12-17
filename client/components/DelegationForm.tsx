// نموذج إنشاء التفويض وتعديله (نُقل من pages/Delegations.tsx).

import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AtSign, BadgeCheck, ChevronDown, ChevronUp, UserPlus } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { usePeople, useStore } from '@/lib/data'
import { cn } from '@/lib/format'
import { errorText } from '@/lib/supabase'
import { isValidFnd, nameForFnd, normalizeFnd } from '@/lib/personalWrite'
import {
  DURATIONS,
  EXTRAS,
  FULL_LEVEL,
  LEVELS,
  LEVEL_EXTRAS,
  NEEDS_APPROVAL,
  ORDERED,
  RECEIVED,
  SCOPES,
  SUB_SCOPES,
  answerOf,
  composeScope,
  coreOf,
  encodeTarget,
  endOf,
  fmtDay,
  fndOf,
  isReceived,
  levelOf,
  limitOf,
  loadTargets,
  mainScopeOf,
  ownerNameOf,
  plainPermissions,
  saveDelegation,
  startOf,
  subScopesOf,
  supportsTargets,
  targetKey,
  targetsOf,
  withLog,
  type Delegation,
  type Target,
} from '@/lib/delegations'
import { Loading, SearchField, Sheet } from '@/components/ui'
import { FndPickSheet } from '@/components/FndPick'
import { Confirm } from '@/components/Confirm'

export const input =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

export const fail = (e: unknown, fallback = 'تعذّر حفظ التفويض. حاول مرة أخرى.') => errorText(e) || fallback

export const fromInput = (v: string) => {
  const [y, m, d] = v.split('-').map((x) => parseInt(x, 10))
  return new Date(y, m - 1, d)
}

export const toInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const SCOPE_ORDER = [
  'كل الأقسام',
  'الالتزامات الشخصية',
  'الأفراد والجهات',
  'الالتزامات المشتركة',
  'العقارات والأنشطة والمركبات',
  'المستندات',
  'التقارير والأرشيف',
  'التنبيهات والكلندر ومراكز المتابعة',
  'الإعدادات والتفويضات',
]

/** اسم النطاق في القائمة كما في التطبيق. */
export function scopeShown(s: string, t: (x: string) => string) {
  if (s === 'كل الأقسام') return t('الكل')
  if (s === 'الالتزامات الشخصية') return `${t('الأشخاص')} — ${t('أنا')}`
  if (s === 'الأفراد والجهات') return `${t('الأشخاص')} — ${t('أشخاص')}`
  if (s === 'التنبيهات والكلندر ومراكز المتابعة') return t('التقويم والتنبيهات')
  return t(s)
}

/** ما تحتاجه أجزاء DelegationForm المرسومة خارجه من حالته وقيمه. */
type DelegationOptionsCtx = {
  perms: Set<string>
  t: (text: string) => string
  level: string
  toggle: (p: string) => void
  setDurationPreset: React.Dispatch<React.SetStateAction<string>>
  start: string
  setEnd: React.Dispatch<React.SetStateAction<string>>
  durationPreset: string
  setReceived: React.Dispatch<React.SetStateAction<boolean>>
  received: boolean
}

function renderPermissions(ctx: DelegationOptionsCtx) {
  const { perms, t, level, toggle } = ctx
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {ORDERED.map((p) => (
        <span
          key={p}
          className={cn(
            'rounded-full px-3 py-1.5 text-[11.5px] font-bold',
            perms.has(p) ? 'bg-brand text-white' : 'bg-surface text-muted',
          )}
        >
          {t(p)}
        </span>
      ))}
      {EXTRAS.map((p) => {
        const allowed = (LEVEL_EXTRAS[level] ?? []).includes(p)
        return (
          <button
            key={p}
            type="button"
            disabled={!allowed || level === FULL_LEVEL}
            onClick={() => toggle(p)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[11.5px] font-bold disabled:opacity-40',
              perms.has(p) ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-sub',
            )}
          >
            {t(p)}
          </button>
        )
      })}
    </div>
  )
}

function renderDurations(ctx: DelegationOptionsCtx) {
  const { setDurationPreset, start, setEnd, durationPreset, t } = ctx
  return (
    <div className="flex flex-wrap gap-1.5">
      {DURATIONS.map(([label, days]) => (
        <button
          key={label}
          type="button"
          onClick={() => {
            setDurationPreset(label)
            if (days > 0) {
              const s = fromInput(start)
              setEnd(toInput(new Date(s.getFullYear(), s.getMonth(), s.getDate() + days)))
            }
          }}
          className={cn(
            'h-9 rounded-full border px-3 text-[12px] font-bold',
            durationPreset === label ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-sub',
          )}
        >
          {t(label)}
        </button>
      ))}
    </div>
  )
}

function renderDirection(ctx: DelegationOptionsCtx) {
  const { setReceived, received, t } = ctx
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      {(
        [
          [false, 'تفويض منحتُه'],
          [true, 'تفويض مُنح لي'],
        ] as const
      ).map(([value, label]) => (
        <button
          key={label}
          type="button"
          onClick={() => setReceived(value)}
          className={cn(
            'h-11 rounded-inner border text-[13px] font-extrabold',
            received === value ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-sub',
          )}
        >
          {t(label)}
        </button>
      ))}
    </div>
  )
}

function renderApproval(ctx: DelegationOptionsCtx) {
  const { perms, toggle, t } = ctx
  return (
    <label className="mt-3 flex items-start gap-3 rounded-inner bg-field px-3 py-3">
      <input
        type="checkbox"
        checked={perms.has(NEEDS_APPROVAL)}
        onChange={() => toggle(NEEDS_APPROVAL)}
        className="mt-1 size-5 accent-brand"
      />
      <span>
        <span className="block text-[13px] font-extrabold text-title">{t('يتطلب موافقة المالك')}</span>
        <span className="block text-[11.5px] text-sub">
          {t(
            perms.has(NEEDS_APPROVAL)
              ? 'ما يدخله المفوَّض يُرسل للمالك ولا يُعتمد إلا بعد موافقته.'
              : 'المفوَّض يكتب ويعتمد مباشرة بلا موافقة المالك.',
          )}
        </span>
      </span>
    </label>
  )
}

// ---------------- إنشاء التفويض وتعديله ----------------

export function DelegationForm({
  existing,
  preset,
  presetTarget = null,
  direction,
  onClose,
  onDone,
}: {
  existing?: Delegation
  preset?: string
  presetTarget?: Target | null
  direction: 'granted' | 'received'
  onClose: () => void
  onDone: (m: string, dir: 'granted' | 'received') => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const { user, profile } = useSession()
  const uid = user?.id ?? ''
  const me = profile?.fnd_id ?? ''
  const store = useStore()
  const people = usePeople()
  const [received, setReceived] = useState(existing ? isReceived(existing, uid) : direction === 'received')
  const [name, setName] = useState(existing?.delegate_name ?? preset ?? '')
  // «مقدم الطلب»: اسمي كما يظهر للمفوَّض (يكتبه صاحب التفويض).
  const [requester, setRequester] = useState(
    () =>
      (existing ? ownerNameOf(existing.permissions) : '') ||
      String(store.data?.['settings_profile_name'] ?? '').trim() ||
      profile?.display_name ||
      '',
  )
  const [fnd, setFnd] = useState(existing ? fndOf(existing.permissions) : '')
  // الرقم التعريفي للمفوَّض من «الأفراد والجهات» إن كان مسجلًا.
  useEffect(() => {
    if (existing || !preset || fnd) return
    const p = (people.data ?? []).find((x) => x.fullName?.trim() === preset.trim())
    const id = String(p?.details?.['الرقم التعريفي'] ?? '').trim()
    if (id) setFnd(id)
  }, [people.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const [owner, setOwner] = useState<string | null>(null)
  const [checked, setChecked] = useState('')
  const [looking, setLooking] = useState(false)
  const [picking, setPicking] = useState(false)
  // «شخص جديد» أو «تغيير»: الرقم التعريفي أو اسم المستخدم.
  const [askingFnd, setAskingFnd] = useState(false)
  const [subsOpen, setSubsOpen] = useState(true)
  const presetMain = presetTarget
    ? presetTarget.kind === 'personal'
      ? 'الالتزامات الشخصية'
      : presetTarget.kind === 'shared'
        ? 'الالتزامات المشتركة'
        : 'العقارات والأنشطة والمركبات'
    : null
  const [main, setMain] = useState(presetMain ?? mainScopeOf(existing?.scope ?? null))
  const [subs, setSubs] = useState<string[]>(
    existing ? subScopesOf(existing.scope) : presetTarget ? [presetTarget.sub] : [],
  )
  const [perms, setPerms] = useState<Set<string>>(() => {
    const initial = new Set(existing ? plainPermissions(existing.permissions) : ['عرض البيانات'])
    return applyLevel(initial, levelOf([...initial]))
  })
  const [targets, setTargets] = useState<Target[]>(() =>
    existing ? targetsOf(existing.permissions) : presetTarget ? [presetTarget] : [],
  )
  const [targetsFor, setTargetsFor] = useState<string | null>(null)
  const [limit, setLimit] = useState(() => {
    const l = existing ? limitOf(existing.permissions) : null
    return l === null ? '' : String(l)
  })
  const [start, setStart] = useState(toInput(existing ? startOf(existing) : new Date()))
  const [end, setEnd] = useState(toInput(existing ? endOf(existing) : new Date(Date.now() + 365 * 86400000)))
  const [durationPreset, setDurationPreset] = useState('مخصص')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const level = levelOf([...perms])

  function applyLevel(current: Set<string>, lvl: string): Set<string> {
    const approval = current.has(NEEDS_APPROVAL)
    const allowed = LEVEL_EXTRAS[lvl] ?? []
    const kept = lvl === FULL_LEVEL ? EXTRAS : [...current].filter((p) => allowed.includes(p))
    const next = new Set([...coreOf(lvl), ...kept])
    if (approval) next.add(NEEDS_APPROVAL)
    return next
  }

  // صاحب الرقم التعريفي يُعرض تحته.
  useEffect(() => {
    const id = normalizeFnd(fnd)
    if (!isValidFnd(id)) {
      setChecked('')
      setOwner(null)
      return
    }
    if (id === checked) return
    let alive = true
    setLooking(true)
    nameForFnd(id).then((n) => {
      if (!alive) return
      setLooking(false)
      setChecked(id)
      setOwner(n || null)
    })
    return () => {
      alive = false
    }
  }, [fnd]) // eslint-disable-line react-hooks/exhaustive-deps

  const previousAnswer = existing ? answerOf(existing.permissions) : ''
  const answerLabel = existing && fndOf(existing.permissions) === normalizeFnd(fnd) ? previousAnswer : ''

  function check(): string | null {
    if (!name.trim()) return 'أدخل اسم الشخص أو الجهة المفوضة.'
    if (perms.size === 0) return 'اختر صلاحية واحدة على الأقل.'
    if (!(fromInput(end) > fromInput(start))) return 'يجب أن يكون تاريخ النهاية بعد تاريخ البداية.'
    const id = normalizeFnd(fnd)
    if (!received && !id) return 'أدخل الرقم التعريفي للمفوَّض — التفويض يصل ويُقبل بالرقم التعريفي فقط.'
    if (!received && !isValidFnd(id)) return 'الرقم التعريفي بصيغة FND-XXXX-XXXX'
    if (!received && id === me) return 'لا يمكن تفويض نفسك'
    return null
  }

  async function save() {
    setBusy(true)
    setError('')
    const id = normalizeFnd(fnd)
    const scope = composeScope(main, subs)
    const startDate = fromInput(start)
    const endDate = fromInput(end)
    const fullName = String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name || ''
    const idMeta =
      !received && isValidFnd(id)
        ? [
            `@fnd:${id}`,
            `@ownername:${requester.trim() || fullName}`,
            `@accept:${existing && fndOf(existing.permissions) === id && previousAnswer ? previousAnswer : 'pending'}`,
          ]
        : []
    const limitN = parseInt(limit.trim(), 10)
    const event = (() => {
      if (!existing) return 'إنشاء التفويض'
      const before = new Set(plainPermissions(existing.permissions))
      const after = new Set([...perms].filter((p) => !p.startsWith('@')))
      const added = [...after].filter((p) => !before.has(p))
      const removed = [...before].filter((p) => !after.has(p))
      const oldTargets = new Set(existing.permissions.filter((p) => p.startsWith('@target:')))
      const newTargets = new Set(targets.filter((x) => subs.includes(x.sub)).map(encodeTarget))
      const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
      const parts = [
        added.length ? `أُضيفت صلاحية: ${added.join('، ')}` : '',
        removed.length ? `أُزيلت صلاحية: ${removed.join('، ')}` : '',
        !sameDay(startOf(existing), startDate) || !sameDay(endOf(existing), endDate)
          ? `المدة: ${fmtDay(startDate)} - ${fmtDay(endDate)}`
          : '',
        existing.scope !== scope ? `النطاق: ${scope}` : '',
        oldTargets.size !== newTargets.size || ![...newTargets].every((x) => oldTargets.has(x))
          ? 'تغيّرت العناصر المفوَّض بها'
          : '',
        existing.delegate_name.trim() !== name.trim() ? `المفوَّض: ${name.trim()}` : '',
      ].filter(Boolean)
      return parts.length ? `تعديل التفويض — ${parts.join(' · ')}` : 'تعديل التفويض'
    })()
    const permissions = withLog(
      [
        ...perms,
        ...(existing?.permissions.filter((p) => p.startsWith('@log:')) ?? []),
        ...targets.filter((x) => subs.includes(x.sub)).map(encodeTarget),
        ...idMeta,
        ...(perms.has('تنفيذ المدفوعات والتحويلات') && limitN > 0 ? [`@limit:${limitN}`] : []),
      ],
      event,
    )
    try {
      await saveDelegation({
        id: existing?.id,
        delegate_name: name.trim(),
        delegate_ref: received
          ? RECEIVED
          : existing && isReceived(existing, uid)
            ? null
            : (existing?.delegate_ref ?? null),
        scope,
        permissions,
        start: startDate,
        end: endDate,
        is_paused: existing?.is_paused ?? false,
        notes: notes.trim() || null,
      })
      await qc.invalidateQueries({ queryKey: ['delegations'] })
      setConfirming(false)
      onDone(existing ? 'تم حفظ التعديل' : 'تمت إضافة التفويض', received ? 'received' : 'granted')
    } catch (e) {
      setConfirming(false)
      setError(fail(e))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (p: string) =>
    setPerms((x) => {
      const next = new Set(x)
      if (next.has(p)) next.delete(p)
      else next.add(p)
      // اختيار أي صلاحية يعني ضمنًا «عرض البيانات».
      if ([...next].some((q) => q !== NEEDS_APPROVAL)) next.add('عرض البيانات')
      return next
    })
  const peopleList = (people.data ?? []).filter((p) => p.fullName?.trim() && p.fullName.trim() !== 'أنا')
  const section = (n: string) => <p className="mt-5 mb-2 text-[14px] font-extrabold text-title">{t(n)}</p>

  const renderSubScopes = () =>
    (SUB_SCOPES[main] ?? []).length > 0 && (
      <>
        {/* سهم يطوي الأقسام الفرعية، ومطويةً يظهر عددها. */}
        <button
          type="button"
          data-testid="delegation-subs-toggle"
          onClick={() => setSubsOpen((o) => !o)}
          className="mt-2 flex w-full items-center gap-2 text-start"
        >
          <span className="flex-1 text-[11.5px] text-muted">
            {t('أقسام فرعية داخل النطاق (اتركها فارغة = النطاق كاملًا)')}
          </span>
          {!subsOpen && (
            <span data-testid="delegation-subs-count" className="text-[11.5px] font-extrabold text-brand">
              {(SUB_SCOPES[main] ?? []).length} {t('عناصر')}
            </span>
          )}
          {subsOpen ? <ChevronUp className="size-4 text-brand" /> : <ChevronDown className="size-4 text-brand" />}
        </button>
        {subsOpen && (
          <div className="mt-1 flex flex-col gap-1.5">
            {(SUB_SCOPES[main] ?? []).map((s) => {
              const on = subs.includes(s)
              const count = targets.filter((x) => x.sub === s).length
              return (
                <div key={s} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubs((x) => (on ? x.filter((y) => y !== s) : [...x, s]))
                      if (on) setTargets((x) => x.filter((y) => y.sub !== s))
                    }}
                    className={cn(
                      'h-10 flex-1 rounded-inner border px-3 text-start text-[12.5px] font-bold',
                      on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-sub',
                    )}
                  >
                    {t(s)}
                  </button>
                  {on && supportsTargets(main, s) && (
                    <button
                      type="button"
                      onClick={() => setTargetsFor(s)}
                      className="h-10 shrink-0 rounded-inner border border-line bg-white px-3 text-[11.5px] font-extrabold text-brand"
                    >
                      {count ? `${count} ${t('عنصر محدد')}` : t('عناصر محددة')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </>
    )
  const renderDelegatePicker = () =>
    !received && (
      <div className="mt-3 flex flex-col gap-1">
        {/* بلا خانة رقم منفصلة: سطر الرقم وصاحبه مع «تغيير»، أو زر إضافته (كالتطبيق). */}
        {isValidFnd(normalizeFnd(fnd)) ? (
          <div
            data-testid="delegate-fnd-line"
            className="flex items-center gap-2 rounded-inner border border-brand/40 bg-brand-soft/50 px-3 py-2.5"
          >
            <BadgeCheck className="size-5 shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-extrabold text-brand">
                {looking ? t('جارٍ التحقق من صاحب الرقم...') : owner || normalizeFnd(fnd)}
              </span>
              <span className="block text-[11.5px] font-bold text-muted" dir="ltr">
                {normalizeFnd(fnd)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setAskingFnd(true)}
              className="h-9 shrink-0 rounded-inner border border-brand bg-white px-3 text-[12px] font-extrabold text-brand"
            >
              {t('تغيير')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="delegate-fnd-add"
            onClick={() => setAskingFnd(true)}
            className="flex h-12 items-center justify-center gap-2 rounded-field border border-dashed border-brand text-[12.5px] font-extrabold text-brand"
          >
            <AtSign className="size-4" />
            {t('أضف الرقم التعريفي أو اسم المستخدم (به يصله التفويض)')}
          </button>
        )}
        {!looking && checked && owner === null && (
          <span className="text-[11.5px] font-bold text-danger">{t('لم يُعثر على صاحب هذا الرقم — تأكد منه')}</span>
        )}
        {answerLabel && (
          <span className="text-[11.5px] font-bold text-sub">
            {t(
              answerLabel === 'accepted'
                ? 'قبِل المفوَّض هذا التفويض'
                : answerLabel === 'rejected'
                  ? 'رفض المفوَّض هذا التفويض'
                  : 'بانتظار قبول المفوَّض',
            )}
          </span>
        )}
      </div>
    )
  const renderPeopleSheet = () => (
    <Sheet open={picking} onClose={() => setPicking(false)}>
      <p className="text-[17px] font-extrabold text-title">{t('جلب من الأفراد')}</p>
      {!received && (
        <button
          type="button"
          data-testid="delegate-new-person"
          onClick={() => {
            setPicking(false)
            setAskingFnd(true)
          }}
          className="mt-3 flex w-full items-center gap-2 rounded-inner border border-brand px-3 py-2.5 text-start text-[13px] font-extrabold text-brand"
        >
          <UserPlus className="size-4" />
          {t('شخص جديد — بالرقم التعريفي أو اسم المستخدم')}
        </button>
      )}
      <div className="mt-3 flex max-h-96 flex-col gap-1 overflow-y-auto">
        {peopleList.length === 0 && (
          <p className="py-3 text-center text-[12px] text-muted">{t('لا يوجد أفراد بعد في «الأفراد والجهات»')}</p>
        )}
        {peopleList.map((p) => {
          const id = String(p.details?.['الرقم التعريفي'] ?? '').trim()
          return (
            <button
              key={p.fullName}
              type="button"
              onClick={() => {
                setName(p.fullName.trim())
                if (id) setFnd(id)
                setPicking(false)
              }}
              className="flex flex-col rounded-inner px-3 py-2 text-start hover:bg-line/60"
            >
              <span className="text-[13px] font-bold text-ink">{p.fullName}</span>
              <span className="text-[11px] text-muted">
                {t(String(p.categoryName ?? ''))}
                {id ? ` · ${id}` : ''}
              </span>
            </button>
          )
        })}
      </div>
    </Sheet>
  )
  const renderScopeSelect = () => (
    <select
      value={main}
      onChange={(e) => {
        setMain(e.target.value)
        setSubs([])
        setTargets([])
      }}
      className={input}
    >
      {/* الترتيب والأسماء: الكل، الأشخاص (أنا / أشخاص)، المشتركة... والقيمة المحفوظة كما هي. */}
      {[...SCOPE_ORDER.filter((s) => SCOPES.includes(s)), ...SCOPES.filter((s) => !SCOPE_ORDER.includes(s))].map(
        (s) => (
          <option key={s} value={s}>
            {scopeShown(s, t)}
          </option>
        ),
      )}
    </select>
  )
  const ctx: DelegationOptionsCtx = {
    perms,
    t,
    level,
    toggle,
    setDurationPreset,
    start,
    setEnd,
    durationPreset,
    setReceived,
    received,
  }
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[18px] font-extrabold text-title">{t(existing ? 'تعديل التفويض' : 'إنشاء تفويض')}</p>
      <p className="mt-0.5 text-[12px] text-muted">
        {t('امنح وصولًا محددًا ولمدة واضحة. يمكنك إيقاف التفويض في أي وقت.')}
      </p>
      {renderDirection(ctx)}

      {!received && (
        <label className="mt-3 flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('مقدم الطلب (اسمي كما يظهر للطرف الآخر)')}</span>
          <input
            dir="auto"
            data-testid="delegation-requester"
            value={requester}
            onChange={(e) => setRequester(e.target.value)}
            className={input}
          />
        </label>
      )}
      {section('1. الشخص أو الجهة المفوضة')}
      <div className="flex gap-2">
        <input
          dir="auto"
          value={name}
          placeholder={t('الاسم')}
          onChange={(e) => setName(e.target.value)}
          className={input}
        />
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="h-12 shrink-0 rounded-field border border-brand px-3 text-[12.5px] font-extrabold text-brand"
        >
          {t('جلب من الأفراد')}
        </button>
      </div>
      {renderDelegatePicker()}

      {section('2. نطاق التفويض')}
      {renderScopeSelect()}
      {renderSubScopes()}

      {section('3. الصلاحيات')}
      <select value={level} onChange={(e) => setPerms((x) => applyLevel(x, e.target.value))} className={input}>
        {Object.keys(LEVELS).map((l) => (
          <option key={l} value={l}>
            {t(l)}
          </option>
        ))}
      </select>
      <p className="mt-2 text-[11.5px] text-muted">
        {t('الإجراءات')}: {t('تتحدد حسب')} «{t(level)}» — {t('الرمادي غير مسموح به في هذا المستوى.')}
      </p>
      {renderPermissions(ctx)}
      {perms.has('تنفيذ المدفوعات والتحويلات') && (
        <label className="mt-3 flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('سقف المبلغ للعملية الواحدة (اختياري)')}</span>
          <input
            dir="ltr"
            inputMode="numeric"
            value={limit}
            placeholder={t('اتركه فارغًا بلا سقف')}
            onChange={(e) => setLimit(e.target.value.replace(/[^0-9]/g, ''))}
            className={input}
          />
        </label>
      )}
      {renderApproval(ctx)}

      {section('4. مدة التفويض')}
      {renderDurations(ctx)}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('تاريخ البداية')}</span>
          <input
            type="date"
            value={start}
            onChange={(e) => e.target.value && setStart(e.target.value)}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('تاريخ النهاية')}</span>
          <input type="date" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} className={input} />
        </label>
      </div>

      {section('5. الغرض من التفويض')}
      <textarea
        dir="auto"
        rows={2}
        value={notes}
        placeholder={t('مثال: متابعة تحصيل الإيجار أثناء سفري (اختياري)')}
        onChange={(e) => setNotes(e.target.value)}
        className={`${input} h-auto py-2.5`}
      />

      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(error)}</p>
      )}
      <button
        type="button"
        onClick={() => {
          const problem = check()
          if (problem) return setError(problem)
          setError('')
          setConfirming(true)
        }}
        className="mt-5 flex w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t(existing ? 'حفظ التعديل' : 'حفظ التفويض')}
      </button>
      <Confirm
        open={confirming}
        title={existing ? 'حفظ التعديل' : 'حفظ التفويض'}
        message={`«${name.trim()}» — ${t(existing ? 'هل تريد حفظ تعديل هذا التفويض؟' : 'هل تريد حفظ هذا التفويض؟')}`}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
      <FndPickSheet
        open={askingFnd}
        title="شخص جديد — بالرقم التعريفي أو اسم المستخدم"
        onClose={() => setAskingFnd(false)}
        onPick={(id, owner) => {
          setFnd(id)
          if (!name.trim() && owner && owner !== id) setName(owner)
        }}
      />
      {renderPeopleSheet()}
      {targetsFor && (
        <TargetsPicker
          main={main}
          sub={targetsFor}
          uid={uid}
          selected={targets.filter((x) => x.sub === targetsFor)}
          onClose={() => setTargetsFor(null)}
          onDone={(picked) => {
            setTargets((x) => [...x.filter((y) => y.sub !== targetsFor), ...picked])
            setTargetsFor(null)
          }}
        />
      )}
    </Sheet>
  )
}

/** اختيار عناصر بعينها داخل القسم الفرعي (عهدة، رحلة، فرد، عقار، وحدة...). */
export function TargetsPicker({
  main,
  sub,
  uid,
  selected,
  onClose,
  onDone,
}: {
  main: string
  sub: string
  uid: string
  selected: Target[]
  onClose: () => void
  onDone: (picked: Target[]) => void
}) {
  const { t } = useI18n()
  const q = useQuery({ queryKey: ['delegation-targets', main, sub, uid], queryFn: () => loadTargets(main, sub, uid) })
  const [picked, setPicked] = useState<Map<string, Target>>(() => new Map(selected.map((x) => [targetKey(x), x])))
  const [search, setSearch] = useState('')
  const list = useMemo(
    () =>
      (q.data ?? []).filter(
        (x) => !search.trim() || x.label.includes(search.trim()) || (x.subtitle ?? '').includes(search.trim()),
      ),
    [q.data, search],
  )
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">
        {t('عناصر محددة')} — {t(sub)}
      </p>
      <p className="mt-0.5 text-[11.5px] text-muted">{t('اتركها فارغة ليشمل التفويض القسم كاملًا.')}</p>
      <div className="mt-3">
        <SearchField value={search} onChange={setSearch} placeholder="بحث" />
      </div>
      <div className="mt-2 flex max-h-96 flex-col gap-1 overflow-y-auto">
        {q.isLoading ? (
          <Loading />
        ) : list.length === 0 ? (
          <p className="py-3 text-center text-[12px] text-muted">{t('لا توجد عناصر')}</p>
        ) : (
          list.map((x) => {
            const on = picked.has(targetKey(x))
            return (
              <label
                key={targetKey(x)}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-inner px-3 py-2',
                  on ? 'bg-brand-soft' : 'hover:bg-line/60',
                  (x.kind === 'unit' || x.kind === 'section') && 'ms-5',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    setPicked((m) => {
                      const next = new Map(m)
                      if (next.has(targetKey(x))) next.delete(targetKey(x))
                      else next.set(targetKey(x), { sub: x.sub, kind: x.kind, id: x.id, label: x.label })
                      return next
                    })
                  }
                  className="mt-1 size-4 accent-brand"
                />
                <span>
                  <span dir="auto" className="block text-[13px] font-bold text-ink">
                    {x.label}
                  </span>
                  {x.subtitle && <span className="block text-[11px] text-muted">{x.subtitle}</span>}
                </span>
              </label>
            )
          })
        )}
      </div>
      <button
        type="button"
        onClick={() => onDone([...picked.values()])}
        className="mt-4 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white"
      >
        {t('اعتماد')} ({picked.size})
      </button>
    </Sheet>
  )
}
