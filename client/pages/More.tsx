import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  AtSign,
  Bell,
  CalendarDays,
  Dices,
  ReceiptText,
  Check,
  Copy,
  Ellipsis,
  Pencil,
  FileBarChart,
  FileText,
  Gavel,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  PenLine,
  QrCode,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { LANGS, useI18n, type Lang } from '@/lib/i18n'
import { WEB_VERSION, useSession } from '@/lib/session'
import { useStore } from '@/lib/data'
import { cn } from '@/lib/format'
import { Chevron, IconBadge, PageHeader, SectionTitle } from '@/components/ui'
import { SITE, StoreLinks } from './Gates'
import { NotificationsCard } from '@/components/Notifier'
import { imageSrc } from '@/lib/settingsWrite'
import { useMyNickname } from '@/lib/nickname'
import { NicknameEditor } from '@/components/NicknameEditor'

/** اختيار اللغة — اللغات الخمس نفسها في التطبيق. */
export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n()
  if (compact) {
    return (
      <label className="flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-[13px] font-bold text-body">
        <Globe className="size-4" />
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className="bg-transparent outline-none"
          aria-label={t('اللغة')}
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          className={cn(
            'flex h-11 items-center gap-2 rounded-inner border px-4 text-[14px] font-bold',
            lang === l.code
              ? 'border-brand bg-brand text-white'
              : 'border-line bg-white text-body hover:border-hairline',
          )}
        >
          {lang === l.code && <Check className="size-4" />}
          {l.label}
        </button>
      ))}
    </div>
  )
}

export default function More() {
  const { t, lang } = useI18n()
  const { profile, signOut } = useSession()
  const store = useStore()
  const [copied, setCopied] = useState(false)
  const q = lang === 'ar' ? '' : `?lang=${lang}`

  const name = String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name || ''
  const photo = String(store.data?.['settings_profile_photo'] ?? '')

  const nickname = useMyNickname()
  const [nickCopied, setNickCopied] = useState(false)
  const [nickOpen, setNickOpen] = useState(false)
  async function copyNick() {
    try {
      await navigator.clipboard.writeText(nickname)
      setNickCopied(true)
      setTimeout(() => setNickCopied(false), 1500)
    } catch {
      // الحافظة غير متاحة: لا شيء.
    }
  }

  async function copyId() {
    if (!profile?.fnd_id) return
    try {
      await navigator.clipboard.writeText(profile.fnd_id)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // الحافظة غير متاحة: لا شيء.
    }
  }

  const links = [
    { icon: ShieldCheck, label: 'سياسة الخصوصية وشروط الاستخدام', to: '/legal' },
    { icon: LifeBuoy, label: 'الدعم الفني', href: 'mailto:support@fundlyglobal.com' },
  ]

  return (
    <div>
      <PageHeader icon={Ellipsis} color="#0A5A50" title="المزيد" back={false} />

      <div className="card p-5">
        <div className="flex items-center gap-3">
          {/* بلا الاسم: الاسم في الملف الشخصي وحده (كما في التطبيق). */}
          <IconBadge icon={QrCode} color="#0A5A50" size={48} />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold text-sub">{t('الرقم التعريفي')}</p>
            {profile?.fnd_id && (
              <button
                type="button"
                onClick={copyId}
                className="mt-0.5 flex items-center gap-1.5 text-[13px] font-bold text-gold-dark"
              >
                <span className="ltr">{profile.fnd_id}</span>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
            )}
            {profile?.fnd_id && (
              <button
                type="button"
                data-testid="copy-id-hint"
                onClick={copyId}
                className="mt-1 flex items-center gap-1 text-[11.5px] font-extrabold text-brand-mid hover:underline"
              >
                <Copy className="size-3" />
                {t(copied ? 'نُسخ الرقم التعريفي' : 'انسخ رقمك التعريفي من هنا')}
              </button>
            )}
          </div>
          <Link
            to="/settings"
            className="flex shrink-0 items-center gap-1 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-extrabold text-brand hover:bg-brand/15"
          >
            <Settings className="size-4" />
            {t('الإعدادات')}
            <Chevron className="size-3.5" />
          </Link>
        </div>
      </div>
      {/* اسم المستخدم في مستطيل مستقل تحت الرقم التعريفي، للنسخ: يضيفك به الآخرون أيضًا.
          البريد والهاتف في «البيانات الشخصية» وحدها. */}
      {/* دائمًا: مسجّلًا يُنسخ ويُعدَّل، وغير مسجّل «اسم المستخدم (اختياري)» ويُسجَّل من هنا. */}
      <div data-testid="more-nickname" className="card mt-2 flex items-center gap-3 p-4">
        <IconBadge icon={AtSign} color="#0A5A50" size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold text-sub">{t('اسم المستخدم (اختياري)')}</p>
          {nickname ? (
            <p className="ltr text-start text-[15px] font-extrabold text-title">@{nickname}</p>
          ) : (
            <p className="text-[12px] font-bold text-body">{t('سجّل اسمًا يضيفك به الآخرون بدل الرقم التعريفي')}</p>
          )}
        </div>
        {nickname && (
          <button
            type="button"
            data-testid="more-nickname-copy"
            onClick={copyNick}
            aria-label={t('نسخ')}
            className="grid size-9 place-items-center rounded-full text-brand-mid hover:bg-surface"
          >
            {nickCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
          </button>
        )}
        {nickname ? (
          <button
            type="button"
            data-testid="more-nickname-edit"
            onClick={() => setNickOpen(true)}
            aria-label={t('تعديل')}
            className="grid size-9 place-items-center rounded-full text-brand-mid hover:bg-surface"
          >
            <Pencil className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            data-testid="more-nickname-set"
            onClick={() => setNickOpen(true)}
            className="rounded-full bg-brand-soft px-3 py-1.5 text-[12.5px] font-extrabold text-brand"
          >
            {t('تسجيل')}
          </button>
        )}
      </div>
      {nickOpen && <NicknameEditor open current={nickname} onClose={() => setNickOpen(false)} />}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(
          [
            ['/calendar', 'الكلندر الذكي', CalendarDays],
            ['/requests', 'الطلبات', Bell],
            ['/summary', 'الملخص الشامل', LayoutDashboard],
            ['/reports', 'التقارير', FileBarChart],
            ['/archive', 'الأرشيف', Archive],
            ['/salary', 'سندات القبض والرواتب', ReceiptText],
            ['/raffle', 'القرعة', Dices],
            ['/delegations', 'التفويضات', ShieldCheck],
            ['/trash', 'سلة المهملات', Trash2],
            ['/support', 'إرسال بلاغ أو اقتراح', LifeBuoy],
            ['/settings', 'الإعدادات', Settings],
            ['/settings/pages', 'تخصيص الصفحات', SlidersHorizontal],
            ['/settings/signature', 'التوقيع والختم والشعار', PenLine],
            ['/settings/terms', 'الشروط والأحكام للعقود', Gavel],
            ['/templates', 'قوالب المستندات والايصالات', FileText],
          ] as const
        ).map(([to, label, Icon]) => (
          <Link
            key={to}
            to={to}
            className="card flex flex-col items-center gap-2 px-2 py-4 text-center hover:bg-line/70"
          >
            <Icon className="size-6 text-brand" />
            <span className="text-[12px] font-bold text-ink">{t(label)}</span>
          </Link>
        ))}
      </div>

      <SectionTitle>{t('اللغة')}</SectionTitle>
      <LanguagePicker />

      <SectionTitle>{t('الإشعارات')}</SectionTitle>
      <NotificationsCard />

      <SectionTitle>{t('روابط')}</SectionTitle>
      <div className="card divide-y divide-line overflow-hidden">
        {links.map((l) =>
          'to' in l && l.to ? (
            <Link key={l.label} to={l.to} className="flex items-center gap-3 px-4 py-4 hover:bg-line/60">
              <l.icon className="size-5 text-brand" />
              <span className="flex-1 text-[14px] font-bold text-ink">{t(l.label)}</span>
            </Link>
          ) : (
            <a
              key={l.label}
              href={'href' in l ? l.href : undefined}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 px-4 py-4 hover:bg-line/60"
            >
              <l.icon className="size-5 text-brand" />
              <span className="flex-1 text-[14px] font-bold text-ink">{t(l.label)}</span>
            </a>
          ),
        )}
      </div>

      <SectionTitle>{t('التطبيق')}</SectionTitle>
      <div className="card flex items-start gap-3 p-4">
        <Smartphone className="mt-0.5 size-5 text-brand" />
        <div className="flex-1 text-[13px] leading-relaxed text-sub">
          {t('ما تفعله في الموقع يُحفظ في حسابك ويظهر في التطبيق.')}
          <StoreLinks className="mt-3" />
        </div>
      </div>

      <button
        type="button"
        onClick={signOut}
        className="mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-field bg-danger-soft py-3.5 text-[15px] font-extrabold text-danger hover:bg-danger/15"
      >
        <LogOut className="size-5" />
        {t('تسجيل الخروج')}
      </button>
      <p className="mt-4 text-center text-[11px] text-muted">
        {t('إصدار الموقع')} <span className="ltr">{WEB_VERSION}</span>
      </p>
    </div>
  )
}
