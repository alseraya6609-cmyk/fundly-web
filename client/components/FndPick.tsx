import { useEffect, useRef, useState } from 'react'
import { AtSign, BadgeCheck } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/format'
import { useSession } from '@/lib/session'
import { usePeople } from '@/lib/data'
import { isValidFnd, nameForFnd, normalizeFnd } from '@/lib/personalWrite'
import { cleanNickname, findByNickname, looksLikeNickname } from '@/lib/nickname'
import { Sheet } from './ui'

const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

/**
  المكتوب رقم تعريفي أو اسم مختصر (Nickname): الرقم الناتج وصاحبه.
  id فارغ ما لم يُعرف الرقم (اسم مختصر لم يُعثر عليه بعد).
*/
export function useFndOrNickname(text: string, me = '') {
  const raw = normalizeFnd(text)
  const nick = !isValidFnd(raw) && looksLikeNickname(text) ? cleanNickname(text) : ''
  const [hit, setHit] = useState<{ key: string; fnd: string; name: string } | null>(null)
  const [looking, setLooking] = useState(false)
  useEffect(() => {
    setHit(null)
    const key = nick || raw
    if (!nick && (!isValidFnd(raw) || raw === me)) {
      setLooking(false)
      return
    }
    let alive = true
    setLooking(true)
    const timer = window.setTimeout(
      async () => {
        if (nick) {
          const found = await findByNickname(nick)
          if (!alive) return
          setHit(found ? { key, ...found } : { key, fnd: '', name: '' })
        } else {
          const name = await nameForFnd(raw)
          if (!alive) return
          setHit({ key, fnd: raw, name })
        }
        setLooking(false)
      },
      nick ? 450 : 0,
    )
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [nick, raw, me])
  const key = nick || raw
  const current = hit?.key === key ? hit : null
  const id = nick ? (current?.fnd ?? '') : raw
  return {
    id,
    nick,
    found: current?.name ?? '',
    looking,
    /** اسم مختصر بُحث عنه ولا صاحب له. */
    nickMissing: !!nick && !looking && !!current && !current.fnd,
    checked: !!current,
  }
}

/**
  نافذة «البحث بالاسم المختصر أو الرقم التعريفي» (askFndPerson): يكتب
  المستخدم الرقم أو ‎@الاسم فيظهر صاحبه، ثم «استخدام».
*/
export function FndPickSheet({
  open,
  title = 'البحث بالاسم المختصر أو الرقم التعريفي',
  confirmLabel = 'استخدام',
  onPick,
  onClose,
}: {
  open: boolean
  title?: string
  confirmLabel?: string
  onPick: (fnd: string, name: string) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const { profile } = useSession()
  const me = profile?.fnd_id ?? ''
  // خانتان: الرقم التعريفي أو اسم المستخدم — واحدة منهما (كالتطبيق).
  const [fnd, setFnd] = useState('')
  const [name, setName] = useState('')
  const [gen, setGen] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) {
      setFnd('')
      setName('')
      setError('')
      setGen((g) => g + 1)
    }
  }, [open])
  const valid = isValidFnd(fnd)
  const isSelf = valid && !!me && fnd === me
  const confirm = () => {
    if (isSelf) return setError('هذا رقمك التعريفي — اكتب رقم الشخص الآخر')
    if (!valid) return setError('اكتب الرقم التعريفي أو اسم المستخدم — واحدًا منهما — ويظهر صاحبه')
    onPick(fnd, name || fnd)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t(title)}</p>
      <div className="mt-3">
        <FndOrNicknameField
          key={gen}
          testId="fnd-pick"
          value={fnd}
          onChange={(v) => {
            setFnd(v)
            setName('')
            setError('')
          }}
          onName={setName}
          fndLabel="الرقم التعريفي"
          nickLabel="اسم المستخدم"
        />
      </div>
      {error && (
        <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(error)}</p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-11 flex-1 rounded-field border border-line text-[13px] font-extrabold text-sub"
        >
          {t('إلغاء')}
        </button>
        <button
          type="button"
          data-testid="fnd-pick-confirm"
          disabled={!valid || isSelf}
          onClick={confirm}
          className="h-11 flex-1 rounded-field bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {t(confirmLabel)}
        </button>
      </div>
    </Sheet>
  )
}

/** زر «@» بجانب خانة الرقم التعريفي: البحث بالاسم المختصر، ثم يُكتب رقم صاحبه. */
export function NicknameButton({
  onPick,
  className,
}: {
  onPick: (fnd: string, name: string) => void
  className?: string
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        title={t('البحث بالاسم المختصر')}
        aria-label={t('البحث بالاسم المختصر')}
        data-testid="nickname-button"
        onClick={() => setOpen(true)}
        className={cn(
          'flex h-12 w-12 shrink-0 items-center justify-center rounded-field border border-brand text-brand hover:bg-brand-soft',
          className,
        )}
      >
        <AtSign className="size-5" />
      </button>
      <FndPickSheet open={open} onPick={onPick} onClose={() => setOpen(false)} />
    </>
  )
}

/**
  خانتان متبادلتان: الرقم التعريفي أو اسم المستخدم — واحدة منهما تكفي، وكتابة
  إحداهما تُعطّل الأخرى (FndOrNicknameField في التطبيق). القيمة دائمًا الرقم
  التعريفي، ويُبلَّغ اسم صاحبه عند معرفته.
*/
export function FndOrNicknameField({
  value,
  onChange,
  onName,
  fndLabel = 'الرقم التعريفي للطرف الآخر',
  nickLabel = 'اسم المستخدم للطرف الآخر',
  required = false,
  allowSelf = false,
  testId = 'fnd-or-nick',
}: {
  value: string
  onChange: (fnd: string) => void
  onName?: (name: string) => void
  fndLabel?: string
  nickLabel?: string
  required?: boolean
  allowSelf?: boolean
  testId?: string
}) {
  const { t } = useI18n()
  const { profile } = useSession()
  const me = profile?.fnd_id ?? ''
  const [fndText, setFndText] = useState(value)
  const [nickText, setNickText] = useState('')
  // رقم يُكتب من خارج الخانة (جلب من الأفراد مثلًا) يظهر فيها.
  useEffect(() => {
    if (!nickText && normalizeFnd(value) !== normalizeFnd(fndText)) setFndText(value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const usingNick = nickText.trim() !== ''
  const usingFnd = !usingNick && fndText.trim() !== ''
  const r = useFndOrNickname(usingNick ? `@${cleanNickname(nickText)}` : fndText, allowSelf ? '' : me)
  const valid = isValidFnd(r.id)
  const isSelf = !allowSelf && valid && !!me && r.id === me
  const latestName = useRef(onName)
  latestName.current = onName
  useEffect(() => {
    if (usingNick) onChange(valid && !isSelf ? r.id : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usingNick, r.id, valid, isSelf])
  useEffect(() => {
    if (r.found && valid && !isSelf) latestName.current?.(r.found)
  }, [r.found, valid, isSelf])
  const badNick = usingNick && !looksLikeNickname(nickText)
  return (
    <div className="col-span-2 flex flex-col gap-2" data-testid={testId}>
      {/* الرقم التعريفي واسم المستخدم في سطر واحد. */}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">
            {t(fndLabel)}
            {required && <span className="text-danger"> *</span>}
          </span>
          <input
            dir="ltr"
            data-testid={`${testId}-id`}
            value={fndText}
            disabled={usingNick}
            placeholder="FND-XXXX-XXXX"
            onChange={(e) => {
              setFndText(e.target.value)
              onChange(normalizeFnd(e.target.value))
            }}
            className={cn(inputClass, usingNick && 'opacity-50')}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">
            {t(nickLabel)}
            {required && <span className="text-danger"> *</span>}
          </span>
          <input
            dir="ltr"
            data-testid={`${testId}-nick`}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={nickText}
            disabled={usingFnd}
            placeholder="@username"
            onChange={(e) => setNickText(e.target.value)}
            className={cn(inputClass, usingFnd && 'opacity-50')}
          />
        </label>
      </div>
      {r.looking && <p className="text-[11.5px] text-muted">{t('جارٍ البحث...')}</p>}
      {!r.looking && isSelf && (
        <p className="text-[11.5px] font-bold text-gold-dark">
          {t(usingNick ? 'هذا اسمك أنت — اكتب اسم الطرف الآخر' : 'هذا رقمك التعريفي — اكتب رقم الشخص الآخر')}
        </p>
      )}
      {!r.looking && valid && !isSelf && r.found && (
        <p
          className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-brand-mid"
          data-testid={`${testId}-found`}
        >
          <BadgeCheck className="size-4" />
          {r.found}
          {usingNick && <span className="ltr text-[11px] font-bold text-muted">· {r.id}</span>}
        </p>
      )}
      {!r.looking && (r.nickMissing || badNick) && (
        <p className="text-[11.5px] font-bold text-gold-dark">{t('لا يوجد مستخدم بهذا الاسم')}</p>
      )}
      {!r.looking && usingFnd && valid && !isSelf && r.checked && !r.found && (
        <p className="text-[11.5px] font-bold text-gold-dark">{t('لم يُعثر على اسم لهذا الرقم — تأكد منه')}</p>
      )}
      {!usingNick && !usingFnd && (
        <p className="text-[11px] text-muted">{t('اكتب الرقم التعريفي أو اسم المستخدم — واحدًا منهما — ويظهر صاحبه')}</p>
      )}
    </div>
  )
}

/** «جلب من الأفراد»: اسم الفرد ورقمه التعريفي (إن حُفظ في تفاصيله). */
export function PeoplePickSheet({
  open,
  onPick,
  onClose,
}: {
  open: boolean
  onPick: (name: string, fnd: string) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const people = usePeople()
  const list = people.data ?? []
  return (
    <Sheet open={open} onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('جلب من الأفراد')}</p>
      <div className="mt-3 flex max-h-96 flex-col gap-1 overflow-y-auto" data-testid="people-pick-list">
        {list.length === 0 && (
          <p className="py-3 text-center text-[12px] text-muted">{t('لا يوجد أفراد بعد في «الأفراد والجهات»')}</p>
        )}
        {list.map((p) => {
          const id = String(p.details?.['الرقم التعريفي'] ?? '').trim()
          return (
            <button
              key={p.fullName}
              type="button"
              onClick={() => {
                onPick(p.fullName.trim(), id)
                onClose()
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
}
