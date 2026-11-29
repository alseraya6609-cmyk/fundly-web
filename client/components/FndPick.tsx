import { useEffect, useState } from 'react'
import { AtSign, BadgeCheck } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/format'
import { useSession } from '@/lib/session'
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
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) {
      setText('')
      setError('')
    }
  }, [open])
  const r = useFndOrNickname(text, me)
  const valid = isValidFnd(r.id)
  const isSelf = valid && !!me && r.id === me
  const confirm = () => {
    if (isSelf) return setError('هذا رقمك التعريفي — اكتب رقم الشخص الآخر')
    if (r.nick && !valid) return setError('لا يوجد مستخدم بهذا الاسم المختصر')
    if (!valid) return setError('الصيغة الصحيحة FND-XXXX-XXXX أو @الاسم المختصر')
    onPick(r.id, r.found || r.id)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t(title)}</p>
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[12px] font-bold text-sub">{t('الرقم التعريفي أو الاسم المختصر')}</span>
        <input
          dir="ltr"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          data-testid="fnd-pick-input"
          value={text}
          placeholder="FND-XXXX-XXXX / @nickname"
          onChange={(e) => {
            setText(e.target.value)
            setError('')
          }}
          className={inputClass}
        />
      </label>
      {error && <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(error)}</p>}
      {isSelf && !error && <p className="mt-2 rounded-inner bg-gold-soft px-3 py-2 text-[12px] font-bold text-gold-dark">{t('هذا رقمك التعريفي — اكتب رقم الشخص الآخر')}</p>}
      {r.looking && <p className="mt-2 text-[12px] text-muted">{t('جارٍ البحث...')}</p>}
      {!r.looking && valid && !isSelf && r.found && (
        <div className="mt-2 flex items-center gap-2 rounded-inner bg-brand-soft p-3" data-testid="fnd-pick-found">
          <BadgeCheck className="size-5 text-brand" />
          <div className="min-w-0">
            <p className="text-[14px] font-extrabold text-brand">{r.found}</p>
            {r.nick && <p className="ltr text-[11.5px] font-bold text-muted">@{r.nick} · {r.id}</p>}
          </div>
        </div>
      )}
      {r.nickMissing && <p className="mt-2 text-[11.5px] font-bold text-gold-dark">{t('لا يوجد مستخدم بهذا الاسم المختصر')}</p>}
      {!r.looking && !r.nick && valid && !isSelf && r.checked && !r.found && <p className="mt-2 text-[11.5px] font-bold text-gold-dark">{t('لم يُعثر على صاحب هذا الرقم — تأكد منه')}</p>}
      {!valid && !r.nick && <p className="mt-2 text-[11.5px] text-muted">{t('اكتب الرقم بصيغة FND-XXXX-XXXX أو الاسم المختصر مثل @zain ويظهر صاحبه')}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onClose} className="h-11 flex-1 rounded-field border border-line text-[13px] font-extrabold text-sub">
          {t('إلغاء')}
        </button>
        <button
          type="button"
          data-testid="fnd-pick-confirm"
          disabled={r.looking || !valid}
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
export function NicknameButton({ onPick, className }: { onPick: (fnd: string, name: string) => void; className?: string }) {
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
        className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-field border border-brand text-brand hover:bg-brand-soft', className)}
      >
        <AtSign className="size-5" />
      </button>
      <FndPickSheet open={open} onPick={onPick} onClose={() => setOpen(false)} />
    </>
  )
}
