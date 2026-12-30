// أجزاء مشتركة لتفاصيل الالتزامات المشتركة: الكتلة، الرقم، واختيار الإيصال.

import { type ReactNode } from 'react'
import { Paperclip, X } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { namedFile } from '@/components/DocName'

export function Block({
  title,
  count,
  action,
  children,
}: {
  title: string
  count?: number
  action?: ReactNode
  children: ReactNode
}) {
  const { t } = useI18n()
  return (
    <div className="mt-5">
      <p className="mb-2 flex items-center gap-2 text-[14px] font-extrabold text-title">
        <span className="h-4 w-1 rounded-full bg-gold" />
        {t.stored(title)}
        {count !== undefined && <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{count}</span>}
        {action && <span className="ms-auto">{action}</span>}
      </p>
      <div className="flex flex-col gap-2 rounded-inner bg-surface p-2">{children}</div>
    </div>
  )
}

export function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { t } = useI18n()
  return (
    <div className="card-inner px-3 py-2">
      <p className="text-[11px] text-muted">{t.stored(label)}</p>
      <p className="text-[15px] font-extrabold" style={{ color: color ?? '#0F1F1C' }}>
        {value}
      </p>
    </div>
  )
}

/** زر إرفاق صورة الإيصال/الفاتورة (يُرفع عند الحفظ). */
export function ReceiptPicker({
  file,
  onChange,
  label,
}: {
  file: File | null
  onChange: (f: File | null) => void
  label: string
}) {
  const { t } = useI18n()
  return (
    <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-field border border-brand px-3 text-[13px] font-extrabold text-brand hover:bg-brand-soft">
      <Paperclip className="size-4" />
      <span className="truncate">{file ? file.name : t.stored(label)}</span>
      {file && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            onChange(null)
          }}
          aria-label={t('homeRemove')}
        >
          <X className="size-4" />
        </button>
      )}
      <input
        type="file"
        className="hidden"
        accept="image/*,application/pdf"
        onChange={async (e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          const named = await namedFile(picked)
          if (named) onChange(named)
        }}
      />
    </label>
  )
}
