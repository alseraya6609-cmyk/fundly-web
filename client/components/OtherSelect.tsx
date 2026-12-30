import { cn } from '@/lib/format'
import { useI18n } from '@/lib/i18n'

export const OTHER_OPTION = 'أخرى'

/** قائمة فيها «أخرى»: اختيارها يفتح خانة يكتب فيها المستخدم الاسم، وما
 *  يُكتب يصير القيمة (كالتطبيق OtherAwareDropdown). الخانة الفارغة = «أخرى». */
export function OtherSelect({
  value,
  options,
  onChange,
  className,
  label = '',
  blank = true,
  blankLabel = '—',
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  className?: string
  label?: string
  blank?: boolean
  blankLabel?: string
}) {
  const { t } = useI18n()
  const v = value ?? ''
  const hasOther = options.includes(OTHER_OPTION)
  const custom = hasOther && v.trim() !== '' && !options.includes(v)
  const selected = custom ? OTHER_OPTION : options.includes(v) ? v : ''
  return (
    <>
      <select value={selected} onChange={(e) => onChange(e.target.value)} className={className}>
        {blank && <option value="">{blankLabel}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {t.stored(o)}
          </option>
        ))}
      </select>
      {hasOther && selected === OTHER_OPTION && (
        <input
          dir="auto"
          data-testid="other-value-input"
          value={custom ? v : ''}
          placeholder={label ? `${t('vocabEnter2')} ${t.stored(label)}` : t('otherWriteName')}
          onChange={(e) => onChange(e.target.value.trim() ? e.target.value : OTHER_OPTION)}
          className={cn(className, 'mt-2')}
        />
      )}
    </>
  )
}
