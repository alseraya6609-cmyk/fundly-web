// أدوات مشتركة لصفحات الإعدادات: الحقل والتنبيه وتحديث البيانات.

import { type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/format'
import { errorText } from '@/lib/supabase'
import { StoreError } from '@/lib/storeWrite'
import { SettingsError } from '@/lib/settingsWrite'

/*
  «الإعدادات» كما في التطبيق (SettingsHubPage وما يتفرع منها)، على نفس
  مفاتيح الحساب فتظهر التغييرات في التطبيق بالمزامنة:
  /settings                  القائمة
  /settings/profile          البيانات الشخصية (ProfileDataSettingsPage)
  /settings/notifications    التنبيهات والتذكير
  /settings/language         اللغة والعملة والتقويم
  /settings/pages            تخصيص الصفحات (+ /settings/pages/home و /settings/pages/<page>)
  /settings/signature        التوقيع الإلكتروني والختم والشعار
  /settings/terms            الشروط والأحكام للعقود (بإصدارات)
  /settings/faq              الأسئلة الشائعة
  /settings/about            حول التطبيق
  قفل التطبيق وحجم النص والمزامنة خاصة بالجوال فلا تُنقل.
*/

export const inputClass =
  'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none placeholder:font-semibold placeholder:text-muted focus:border-gold'

export const messageOf = (e: unknown) =>
  e instanceof SettingsError || e instanceof StoreError ? e.message : errorText(e) || 'تعذّر الحفظ. حاول مرة أخرى.'

export function useRefresh() {
  const qc = useQueryClient()
  const { refresh } = useSession()
  return async () => {
    await qc.invalidateQueries({ queryKey: ['store'] })
    await refresh()
  }
}

export function Notice({ text, tone = 'ok' }: { text: string; tone?: 'ok' | 'error' }) {
  const { t } = useI18n()
  if (!text) return null
  return (
    <p
      className={cn(
        'mb-3 whitespace-pre-line rounded-inner px-4 py-3 text-[13px] font-bold',
        tone === 'ok' ? 'bg-brand-soft text-brand' : 'bg-danger-soft text-danger',
      )}
    >
      {t.message(text)}
    </p>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <label className="flex flex-col gap-1">
      <span className="ps-1 text-[12px] font-bold text-sub">{t.stored(label)}</span>
      {children}
    </label>
  )
}
