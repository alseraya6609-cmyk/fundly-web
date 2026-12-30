import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { NICK_RULES, filterNickInput, nicknameProblem, setNickname } from '@/lib/nickname'
import { Sheet } from './ui'

/** «اسم المستخدم (اختياري)»: تسجيله أو تغييره أو حذفه (showNicknameEditor في التطبيق). */
export function NicknameEditor({
  open,
  current,
  onClose,
  onSaved,
}: {
  open: boolean
  current: string
  onClose: () => void
  onSaved?: (v: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [value, setValue] = useState(current)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const problem = nicknameProblem(value)
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      const saved = await setNickname(value)
      await qc.invalidateQueries({ queryKey: ['my-nickname'] })
      onSaved?.(saved)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذّر حفظ اسم المستخدم — حاول مرة أخرى')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('setNicknameOptional')}</p>
      <div
        className="mt-3 flex h-12 items-center rounded-field border border-line bg-field px-3 focus-within:border-brand"
        dir="ltr"
      >
        <span className="text-muted">@</span>
        <input
          data-testid="nickname-editor-field"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          placeholder="zain99"
          onChange={(e) => setValue(filterNickInput(e.target.value))}
          onKeyDown={(e) => e.key === 'Enter' && !busy && save()}
          className="min-w-0 flex-1 bg-transparent px-1 text-[15px] text-title outline-none"
        />
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{t.stored(NICK_RULES)}</p>
      {error && (
        <p className="mt-2 rounded-inner bg-danger-soft px-3 py-2 text-[12.5px] font-bold text-danger">
          {t.stored(error)}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          data-testid="nickname-editor-save"
          disabled={busy}
          onClick={save}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('commonSave')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-11 flex-1 rounded-field bg-surface text-[14px] font-bold text-body"
        >
          {t('commonCancel')}
        </button>
      </div>
    </Sheet>
  )
}
