import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Building2,
  Cake,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  FileText,
  Globe,
  Home as HomeIcon,
  Info,
  LifeBuoy,
  Loader2,
  LogOut,
  PenLine,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { LANGS, useI18n, type Lang } from '@/lib/i18n'
import { WEB_VERSION, moduleHidden, useSession } from '@/lib/session'
import { useStore } from '@/lib/data'
import { ContractTermsPage } from '@/components/ContractTerms'
import { cn } from '@/lib/format'
import { useMyNickname } from '@/lib/nickname'
import { NicknameEditor } from '@/components/NicknameEditor'
import { BirthdaySheet } from '@/components/Birthday'

import {
  CALENDARS,
  CURRENCIES,
  HOME_TITLES,
  LEAD_TIMES,
  PAGE_CATALOG,
  PAGE_TITLES,
  deleteMyAccount,
  imageSrc,
  itemKey,
  loadFaq,
  normalizeOrder,
  saveHomeLayout,
  savePageHidden,
  setCalendar,
  setCurrency,
  setExpiryNotices,
  setLeadDays,
  validHidden,
} from '@/lib/settingsWrite'
import { reminderSettings } from '@/lib/notify'

import { Confirm } from '@/components/Confirm'
import { AlarmSettingsBox, NotificationsCard } from '@/components/Notifier'
import { Empty, ErrorBox, Loading, PageHeader, Sheet } from '@/components/ui'

import { ProfileSettings } from '@/components/ProfileSettings'
import { inputClass, messageOf, useRefresh, Notice, Field } from '@/components/SettingsParts'
import { SignatureSettings } from '@/components/SignatureSettings'

function Switch({
  on,
  onChange,
  disabled,
  label,
}: {
  on: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        'relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40',
        on ? 'bg-brand-light' : 'bg-line',
      )}
    >
      <span
        className={cn('absolute top-1 size-5 rounded-full bg-white shadow transition-all', on ? 'start-6' : 'start-1')}
      />
    </button>
  )
}

function LinkRow({
  to,
  href,
  icon: Icon,
  color = '#0A5A50',
  title,
  subtitle,
  danger,
  onClick,
}: {
  to?: string
  href?: string
  icon: LucideIcon
  color?: string
  title: string
  subtitle?: string
  danger?: boolean
  onClick?: () => void
}) {
  const { t } = useI18n()
  const body = (
    <>
      <span
        className="grid size-10 shrink-0 place-items-center rounded-inner"
        style={{ background: `${danger ? '#C4392E' : color}1a`, color: danger ? '#C4392E' : color }}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className={cn('block text-[14px] font-extrabold', danger ? 'text-danger' : 'text-title')}>
          {t(title)}
        </span>
        {subtitle && <span className="mt-0.5 block text-[12px] text-sub">{t(subtitle)}</span>}
      </span>
    </>
  )
  const cls = 'card flex w-full items-center gap-3 px-4 py-3.5 hover:bg-line/60'
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {body}
      </a>
    )
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}

// ======================= القائمة =======================

function SettingsHub() {
  const { t, lang } = useI18n()
  const { profile, signOut } = useSession()
  const store = useStore()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const faq = useQuery({ queryKey: ['faq'], queryFn: loadFaq, staleTime: 300_000 })
  const q = lang === 'ar' ? '' : `?lang=${lang}`
  const d = store.data ?? {}
  const name = String(d['settings_profile_name'] ?? '').trim() || profile?.display_name || ''
  const photo = String(d['settings_profile_photo'] ?? '')
  const currencyLabel = String(d['settings_currency'] ?? '')
  const suffix = CURRENCIES.find(([k]) => k === currencyLabel)?.[1] ?? ''
  const lead = LEAD_TIMES.find(([, n]) => n === reminderSettings(d).leadDays)?.[0] ?? ''
  const birthday = String(d['settings_profile_birthday'] ?? '').trim()
  const [showBirthday, setShowBirthday] = useState(false)
  const nickname = useMyNickname()
  const [nickOpen, setNickOpen] = useState(false)
  // أول حرف من كل كلمة كبير (الأسماء بالإنجليزية).
  const capitalize = (v: string) =>
    v
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
      .join(' ')
  return (
    <div>
      <PageHeader icon={SettingsIcon} color="#0A5A50" title="الإعدادات" />
      {/* الاسم، وتحته الرقم التعريفي وبجانبه اسم المستخدم (تلقائيًا)، وتحتهما
          تاريخ الميلاد زرًّا يفتح معلوماته. البريد في «البيانات الشخصية» وحدها. */}
      <div className="card mb-3 p-4">
        {/* بلا سهم ولا رابط: «البيانات الشخصية» تحته للعرض والتعديل. */}
        <div data-testid="settings-profile-header" className="flex items-center gap-3">
          {photo ? (
            <img src={imageSrc(photo)} alt="" className="size-14 rounded-full object-cover" />
          ) : (
            <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand">
              <UserRound className="size-7" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-extrabold text-title">
              {name ? capitalize(name) : t('صاحب الحساب')}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px]">
              {profile?.fnd_id && (
                <span data-testid="profile-header-fnd" className="ltr font-extrabold text-brand">
                  {profile.fnd_id}
                </span>
              )}
              {/* بجانب الرقم: اسم المستخدم، أو «اسم المستخدم (اختياري)» يُضغط لتسجيله. */}
              <button
                type="button"
                data-testid="profile-header-nickname"
                onClick={() => setNickOpen(true)}
                className={
                  nickname ? 'ltr font-bold text-muted' : 'text-[12px] font-extrabold text-brand-mid underline'
                }
              >
                {nickname ? `@${nickname}` : t('اسم المستخدم (اختياري)')}
              </button>
            </span>
          </span>
        </div>
        {nickOpen && <NicknameEditor open current={nickname} onClose={() => setNickOpen(false)} />}
        <button
          type="button"
          data-testid="profile-header-birthday"
          onClick={() => (birthday ? setShowBirthday(true) : navigate('/settings/profile'))}
          className="mt-3 flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <Cake className="size-4" />
          {birthday ? `${t('تاريخ الميلاد')}: ${birthday}` : t('أضف تاريخ ميلادك')}
        </button>
        <BirthdaySheet open={showBirthday} onClose={() => setShowBirthday(false)} raw={birthday} name={name} />
      </div>
      <div className="flex flex-col gap-2">
        <LinkRow
          to="/settings/profile"
          icon={UserRound}
          title="البيانات الشخصية"
          subtitle="الاسم والصورة ووسائل التواصل"
        />
        <LinkRow
          to="/settings/notifications"
          icon={Bell}
          title="التنبيهات والتذكير"
          subtitle={`${t('وقت التذكير الافتراضي')}: ${lead ? t(lead) : `${t('قبل')} ${reminderSettings(d).leadDays} ${t('يوم')}`}`}
        />
        <LinkRow
          to="/settings/language"
          icon={Globe}
          title="اللغة والعملة والتقويم"
          subtitle={[LANGS.find((l) => l.code === lang)?.label, suffix && t(suffix)].filter(Boolean).join(' · ')}
        />
        <LinkRow
          to="/settings/pages"
          icon={SlidersHorizontal}
          title="تخصيص الصفحات"
          subtitle="الصفحة الرئيسية وإخفاء الفئات والعناصر في كل صفحة"
        />
        <LinkRow
          to="/settings/signature"
          icon={PenLine}
          title="التوقيع الإلكتروني والختم الإلكتروني"
          subtitle="إدارة التوقيع والختم المستخدمَين في المستندات"
        />
        <LinkRow
          to="/templates"
          icon={FileText}
          title="قوالب المستندات والايصالات"
          subtitle="العقود والإيصالات والفواتير الجاهزة"
        />
        <LinkRow to="/settings/about" icon={Info} title="حول التطبيق" subtitle={`${t('الإصدار')} ${WEB_VERSION}`} />
        <LinkRow
          to="/legal"
          icon={ShieldCheck}
          title="سياسة الخصوصية وشروط الاستخدام"
          subtitle="بياناتك وحقوقك وشروط الخدمة"
        />
        <LinkRow to="/support" icon={LifeBuoy} title="تواصل معنا" subtitle="إرسال ملاحظة أو طلب دعم" />
        {(faq.data?.length ?? 0) > 0 && (
          <LinkRow
            to="/settings/faq"
            icon={CircleHelp}
            title="الأسئلة الشائعة"
            subtitle="إجابات سريعة عن استخدام فَندلي"
          />
        )}
        <LinkRow
          icon={Trash2}
          danger
          title="حذف الحساب"
          subtitle="حذف حسابك وكل بياناته نهائيًا"
          onClick={() => setDeleting(true)}
        />
        <LinkRow
          icon={LogOut}
          danger
          title="تسجيل الخروج"
          subtitle="الخروج من الحساب على هذا الجهاز"
          onClick={() => setLeaving(true)}
        />
      </div>
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} />}
      <Confirm
        open={leaving}
        title="تسجيل الخروج"
        message={t('هل تريد تسجيل الخروج من حسابك؟')}
        confirmLabel="تسجيل الخروج"
        danger
        onConfirm={async () => {
          await signOut()
          navigate('/login', { replace: true })
        }}
        onCancel={() => setLeaving(false)}
      />
    </div>
  )
}

// ======================= التنبيهات والتذكير =======================

function NotificationSettings() {
  const { t } = useI18n()
  const store = useStore()
  const refresh = useRefresh()
  const [error, setError] = useState('')
  const settings = reminderSettings(store.data)
  async function run(fn: () => Promise<unknown>) {
    setError('')
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }
  return (
    <div>
      <PageHeader icon={Bell} color="#0A5A50" title="التنبيهات والتذكير" />
      <Notice text={error} tone="error" />
      <NotificationsCard />
      <div className="card mt-3 flex flex-col gap-4 p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-extrabold text-title">{t('تنبيهات انتهاء المستندات والعقود')}</p>
            <p className="mt-0.5 text-[12px] text-sub">{t('تنبيهات انتهاء الإقامات والرخص والعقود والتأمين')}</p>
          </div>
          <Switch
            on={settings.expiry}
            label={t('تنبيهات انتهاء المستندات والعقود')}
            onChange={(v) => run(() => setExpiryNotices(v))}
          />
        </div>
        <Field label="وقت التذكير الافتراضي">
          {/* الخيارات الجاهزة و«مخصص» بعدد أيام يكتبه المستخدم (كالتطبيق). */}
          <select
            value={settings.leadDays}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (v !== -1) return run(() => setLeadDays(v))
              const typed = window.prompt(t('كم يومًا قبل الموعد؟'), '')
              const days = parseInt(String(typed ?? '').trim(), 10)
              if (Number.isInteger(days) && days >= 0 && days <= 365) run(() => setLeadDays(days))
            }}
            className={inputClass}
          >
            {LEAD_TIMES.map(([label, days]) => (
              <option key={days} value={days}>
                {t(label)}
              </option>
            ))}
            {!LEAD_TIMES.some(([, n]) => n === settings.leadDays) && (
              <option value={settings.leadDays}>
                {t('مخصص')}: {t('قبل')} {settings.leadDays} {t('يوم')}
              </option>
            )}
            <option value={-1}>{t('مخصص')}</option>
          </select>
          <span className="ps-1 text-[11.5px] text-muted">
            {t('يُستخدم للعناصر التي لم تُحدَّد لها مدة تذكير خاصة بها')}
          </span>
        </Field>
        <AlarmSettingsBox />
      </div>
    </div>
  )
}

// ======================= اللغة والعملة والتقويم =======================

function LanguageSettings() {
  const { t, lang, setLang } = useI18n()
  const store = useStore()
  const refresh = useRefresh()
  const [error, setError] = useState('')
  const d = store.data ?? {}
  const currency = String(d['settings_currency'] ?? '')
  const calendar = String(d['settings_calendar'] ?? '') || 'ميلادي'
  const suffix = CURRENCIES.find(([k]) => k === currency)?.[1] ?? ''
  async function run(fn: () => Promise<unknown>) {
    setError('')
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(messageOf(e))
    }
  }
  return (
    <div>
      <PageHeader icon={Globe} color="#0A5A50" title="اللغة والعملة والتقويم" />
      <Notice text={error} tone="error" />
      <div className="card flex flex-col gap-4 p-4">
        <Field label="لغة التطبيق">
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className={inputClass}>
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <span className="ps-1 text-[11.5px] text-muted">
            {t('لغة الموقع في هذا المتصفح، وللتطبيق لغته في كل جوال.')}
          </span>
        </Field>
        <Field label="العملة الافتراضية">
          <select
            value={currency}
            onChange={(e) => e.target.value && run(() => setCurrency(e.target.value))}
            className={inputClass}
          >
            {!currency && <option value="">—</option>}
            {CURRENCIES.map(([label]) => (
              <option key={label} value={label}>
                {t(label)}
              </option>
            ))}
          </select>
          <span className="ps-1 text-[11.5px] text-muted">{t('تظهر بجانب كل مبلغ في التطبيق')}</span>
        </Field>
        <div className="flex items-center gap-2 rounded-field bg-surface px-4 py-3">
          <span className="text-[12px] text-sub">{t('معاينة المبلغ:')}</span>
          <span className="text-[13px] font-extrabold text-title">1,250 {suffix ? t(suffix) : ''}</span>
        </div>
        <Field label="نوع التقويم الافتراضي">
          <select value={calendar} onChange={(e) => run(() => setCalendar(e.target.value))} className={inputClass}>
            {CALENDARS.map((c) => (
              <option key={c} value={c}>
                {t(c)}
              </option>
            ))}
          </select>
        </Field>
        {calendar === 'هجري' && (
          <p className="rounded-inner bg-surface px-3 py-2 text-[12px] text-sub">
            {t('التواريخ المدخلة والمخزّنة تبقى ميلادية؛ التقويم الهجري خيار عرض سيُطبَّق تدريجيًا على الشاشات.')}
          </p>
        )}
      </div>
    </div>
  )
}

// ======================= تخصيص الصفحات =======================

const PAGE_LOOK: Record<string, [LucideIcon, string]> = {
  personal: [UserRound, '#0E7161'],
  shared: [UsersRound, '#34A894'],
  people: [Users, '#5C6B68'],
  assets: [Building2, '#F2A93F'],
}

function PagesSettings() {
  const { t } = useI18n()
  const { adminHidden } = useSession()
  const store = useStore()
  return (
    <div>
      <PageHeader icon={SlidersHorizontal} color="#0A5A50" title="تخصيص الصفحات" />
      <p className="mb-3 text-[12px] text-muted">
        {t('اختر الصفحة التي تريد تخصيصها: أخفِ ما لا تستخدمه من فئات، ويعود كل شيء متى أظهرته.')}
      </p>
      <div className="flex flex-col gap-2">
        <LinkRow
          to="/settings/pages/home"
          icon={HomeIcon}
          title="تخصيص الصفحة الرئيسية"
          subtitle="إخفاء الأقسام التي لا تستخدمها وترتيبها"
        />
        {/* «أنا» داخل «الأشخاص»: بعدها مباشرة بإزاحة (كالتطبيق). */}
        {['people', 'personal', 'shared', 'assets']
          .filter((page) => page in PAGE_CATALOG && !moduleHidden(adminHidden, page))
          .map((page) => {
            const count = validHidden(page, store.data?.[`page_custom_hidden_v1_${page}`]).length
            return (
              <div key={page} className={page === 'personal' ? 'ms-6' : ''}>
                <LinkRow
                  to={`/settings/pages/${page}`}
                  icon={PAGE_LOOK[page][0]}
                  color={PAGE_LOOK[page][1]}
                  title={
                    page === 'personal'
                      ? `${t('تخصيص «أنا» (داخل الأشخاص)')}`
                      : `${t('تخصيص صفحة')} ${t(PAGE_TITLES[page])}`
                  }
                  subtitle={count === 0 ? 'كل الفئات والعناصر ظاهرة' : `${t('المخفي:')} ${count}`}
                />
              </div>
            )
          })}
      </div>
    </div>
  )
}

function HomeLayoutSettings() {
  const { t } = useI18n()
  const { adminHidden } = useSession()
  const store = useStore()
  const refresh = useRefresh()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(false)
  const order = normalizeOrder(store.data?.['home_layout_order_v2'])
  const off = new Set(
    Array.isArray(store.data?.['home_layout_hidden_v1'])
      ? (store.data!['home_layout_hidden_v1'] as unknown[]).map(String)
      : [],
  )
  async function save(nextOrder: string[], nextOff: Set<string>) {
    setBusy(true)
    setError('')
    try {
      await saveHomeLayout(nextOrder, [...nextOff])
      await refresh()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const visibleCount = order.filter((id) => !off.has(id) && !moduleHidden(adminHidden, id)).length
  return (
    <div>
      <PageHeader icon={HomeIcon} color="#0A5A50" title="تخصيص الصفحة الرئيسية" />
      <p className="mb-3 text-[12px] text-muted">
        {t('أخفِ الأقسام التي لا تستخدمها، ورتّبها بالأسهم؛ يظهر الترتيب نفسه في الصفحة الرئيسية.')}
      </p>
      <Notice text={error} tone="error" />
      <div className="flex flex-col gap-2">
        {order.map((id, i) => {
          const admin = moduleHidden(adminHidden, id)
          const shown = !off.has(id) && !admin
          return (
            <div key={id} className={cn('card flex items-center gap-3 px-4 py-3', admin && 'opacity-60')}>
              <Switch
                on={shown}
                disabled={busy || admin}
                label={t(HOME_TITLES[id])}
                onChange={(v) => {
                  if (!v && visibleCount <= 1) return setError('يجب أن يبقى قسم واحد على الأقل ظاهرًا')
                  const next = new Set(off)
                  if (v) next.delete(id)
                  else next.add(id)
                  void save(order, next)
                }}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-extrabold text-title">{t(HOME_TITLES[id])}</p>
                <p className="text-[11.5px] text-sub">
                  {t(admin ? 'غير متاح حاليًا' : shown ? 'ظاهر في الرئيسية' : 'مخفي من الرئيسية')}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('أعلى')}
                disabled={busy || i === 0}
                onClick={() =>
                  save(
                    order.map((x, j) => (j === i - 1 ? id : j === i ? order[i - 1] : x)),
                    off,
                  )
                }
                className="grid size-9 place-items-center rounded-inner text-sub hover:bg-line disabled:opacity-30"
              >
                <ArrowUp className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('أسفل')}
                disabled={busy || i === order.length - 1}
                onClick={() =>
                  save(
                    order.map((x, j) => (j === i + 1 ? id : j === i ? order[i + 1] : x)),
                    off,
                  )
                }
                className="grid size-9 place-items-center rounded-inner text-sub hover:bg-line disabled:opacity-30"
              >
                <ArrowDown className="size-4" />
              </button>
            </div>
          )
        })}
      </div>
      <button type="button" onClick={() => setReset(true)} className="mt-4 text-[13px] font-bold text-brand">
        {t('استعادة الترتيب الافتراضي')}
      </button>
      <Confirm
        open={reset}
        title="استعادة الترتيب الافتراضي"
        message={t('ستظهر كل الأقسام بترتيبها الأصلي.')}
        confirmLabel="استعادة"
        busy={busy}
        onConfirm={async () => {
          await save(['people', 'shared', 'assets'], new Set())
          setReset(false)
        }}
        onCancel={() => setReset(false)}
      />
    </div>
  )
}

function PageCategoriesSettings({ page }: { page: string }) {
  const { t } = useI18n()
  const { adminHidden } = useSession()
  const store = useStore()
  const refresh = useRefresh()
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(false)
  const hidden = new Set(validHidden(page, store.data?.[`page_custom_hidden_v1_${page}`]))
  // ما أخفته الإدارة لا يظهر هنا.
  const categories = (PAGE_CATALOG[page] ?? [])
    .filter((c) => !adminHidden.has(`category:${page}:${c.title}`))
    .map((c) => ({ ...c, items: c.items.filter((i) => !adminHidden.has(`item:${page}:${c.title}:${i}`)) }))
  async function change(fn: (list: string[]) => string[]) {
    setBusy(true)
    setError('')
    try {
      await savePageHidden(page, fn)
      await refresh()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  if (!PAGE_CATALOG[page]) return <Empty icon={SlidersHorizontal} text="لا توجد بيانات حالياً" />
  const visibleCount = categories.filter((c) => !hidden.has(c.title)).length
  return (
    <div>
      <PageHeader
        icon={PAGE_LOOK[page][0]}
        color={PAGE_LOOK[page][1]}
        title={`${t('تخصيص صفحة')} ${t(PAGE_TITLES[page])}`}
      />
      <Notice text={error} tone="error" />
      <div className="flex flex-col gap-2">
        {categories.map((c) => {
          const visible = !hidden.has(c.title)
          const hiddenItems = c.items.filter((i) => hidden.has(itemKey(c.title, i))).length
          const expanded = open === c.title && visible && c.items.length > 0
          return (
            <div key={c.title} className="card overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3">
                <Switch
                  on={visible}
                  disabled={busy}
                  label={t(c.title)}
                  onChange={(v) => {
                    if (!v && visibleCount <= 1) return setError('يجب أن تبقى فئة واحدة على الأقل ظاهرة')
                    void change((list) =>
                      v ? list.filter((k) => k !== c.title) : [...list.filter((k) => k !== c.title), c.title],
                    )
                  }}
                />
                <button
                  type="button"
                  disabled={!visible || !c.items.length}
                  onClick={() => setOpen(expanded ? null : c.title)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-start"
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[13.5px] font-extrabold', visible ? 'text-title' : 'text-muted')}>
                      {t(c.title)}
                    </span>
                    <span className="block text-[11px] text-muted">
                      {!visible
                        ? t('الفئة كلها مخفية')
                        : !c.items.length
                          ? t('ظاهرة في الصفحة')
                          : hiddenItems === 0
                            ? `${t('كل العناصر ظاهرة')} (${c.items.length})`
                            : `${t('مخفي')} ${hiddenItems} ${t('من')} ${c.items.length}`}
                    </span>
                  </span>
                  {visible &&
                    c.items.length > 0 &&
                    (expanded ? (
                      <ChevronUp className="size-4 text-muted" />
                    ) : (
                      <ChevronDown className="size-4 text-muted" />
                    ))}
                </button>
              </div>
              {expanded && (
                <div className="border-t border-line">
                  {c.items.map((item) => {
                    const key = itemKey(c.title, item)
                    const on = !hidden.has(key)
                    return (
                      <div key={item} className="flex items-center gap-3 px-6 py-2.5">
                        <Switch
                          on={on}
                          disabled={busy}
                          label={t(item)}
                          onChange={(v) =>
                            change((list) =>
                              v ? list.filter((k) => k !== key) : [...list.filter((k) => k !== key), key],
                            )
                          }
                        />
                        <span className="text-[12.5px] font-bold text-title">{t(item)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <button type="button" onClick={() => setReset(true)} className="mt-4 text-[13px] font-bold text-brand">
        {t('إظهار الكل')}
      </button>
      <Confirm
        open={reset}
        title="إظهار الكل"
        message={t('ستظهر كل الفئات والعناصر في هذه الصفحة.')}
        confirmLabel="إظهار الكل"
        busy={busy}
        onConfirm={async () => {
          await change(() => [])
          setReset(false)
        }}
        onCancel={() => setReset(false)}
      />
    </div>
  )
}

// ======================= حول / الأسئلة الشائعة / حذف الحساب =======================

function AboutSettings() {
  const { t } = useI18n()
  return (
    <div>
      <PageHeader icon={Info} color="#0A5A50" title="حول التطبيق" />
      <div className="card flex flex-col items-center gap-2 p-6 text-center">
        <img src="/img/logo.png" alt="" className="h-16 w-auto" />
        <p className="text-[20px] font-extrabold text-title">Fundly</p>
        <p className="text-[13px] font-bold text-sub">
          {t('الموقع')} {WEB_VERSION}
        </p>
        <p className="mt-2 rounded-inner bg-surface px-4 py-3 text-[13px] text-sub">
          {t('تطبيق عربي لإدارة الأموال والأصول والالتزامات والعلاقات في مكان واحد.')}
        </p>
        <p className="mt-2 text-[12px] text-muted" dir="ltr">
          FUNDLY E TRANSACTION COMPLEX · support@fundlyglobal.com
        </p>
      </div>
    </div>
  )
}

function FaqSettings() {
  const { t } = useI18n()
  const faq = useQuery({ queryKey: ['faq'], queryFn: loadFaq, staleTime: 300_000 })
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div>
      <PageHeader icon={CircleHelp} color="#0A5A50" title="الأسئلة الشائعة" />
      {faq.isLoading ? (
        <Loading />
      ) : faq.error ? (
        <ErrorBox error={faq.error} />
      ) : !faq.data?.length ? (
        <Empty icon={CircleHelp} text="لا توجد أسئلة بعد" />
      ) : (
        <div className="flex flex-col gap-2">
          {faq.data.map((f, i) => (
            <div key={i} className="card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-start"
              >
                <span dir="auto" className="min-w-0 flex-1 text-[14px] font-extrabold text-title">
                  {f.question}
                </span>
                {open === i ? (
                  <ChevronUp className="size-4 text-muted" />
                ) : (
                  <ChevronDown className="size-4 text-muted" />
                )}
              </button>
              {open === i && (
                <p
                  dir="auto"
                  className="whitespace-pre-line border-t border-line px-4 py-3 text-[13px] leading-relaxed text-sub"
                >
                  {f.answer}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-[12px] text-muted">
        {t('لم تجد إجابتك؟')}{' '}
        <Link to="/support" className="font-bold text-brand">
          {t('تواصل معنا')}
        </Link>
      </p>
    </div>
  )
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const { signOut } = useSession()
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (step === 1)
    return (
      <Confirm
        open
        title="حذف الحساب نهائيًا"
        message={t(
          'سيُحذف حسابك وكل بياناته نهائيًا من خوادمنا: التزاماتك، والأفراد والجهات، والعقارات والمركبات والأنشطة، والمستندات والملفات، والتفويضات، والالتزامات المشتركة التي أنشأتها (تُحذف عند كل أعضائها). لا يمكن التراجع عن الحذف ولا استرجاع البيانات.',
        )}
        confirmLabel="حذف الحساب"
        danger
        onConfirm={() => setStep(2)}
        onCancel={onClose}
      />
    )
  return (
    <Sheet open onClose={busy ? () => undefined : onClose}>
      <div className="flex flex-col items-center text-center">
        <span className="grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
          <Trash2 className="size-7" />
        </span>
        <p className="mt-3 text-[18px] font-extrabold text-title">{t('حذف الحساب نهائيًا')}</p>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-inner bg-surface p-3 text-[13px] font-extrabold text-title">
        <input
          type="checkbox"
          checked={understood}
          disabled={busy}
          onChange={(e) => (setUnderstood(e.target.checked), setError(''))}
          className="mt-0.5 size-4 accent-[#C4392E]"
        />
        {t('أفهم أن الحذف نهائي ولا يمكن التراجع عنه')}
      </label>
      {busy && <p className="mt-3 text-center text-[12.5px] font-bold text-muted">{t('جارٍ حذف الحساب...')}</p>}
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-center text-[12.5px] font-bold text-danger">
          {t(error)}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-12 flex-1 rounded-field border border-line text-[14px] font-extrabold text-body disabled:opacity-60"
        >
          {t('إلغاء')}
        </button>
        <button
          type="button"
          disabled={!understood || busy}
          onClick={async () => {
            setBusy(true)
            setError('')
            try {
              await deleteMyAccount()
              await signOut().catch(() => undefined)
              navigate('/login', { replace: true })
            } catch (e) {
              setError(messageOf(e))
              setBusy(false)
            }
          }}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-field bg-danger text-[14px] font-extrabold text-white disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('حذف الحساب')}
        </button>
      </div>
    </Sheet>
  )
}

// ======================= الموجّه =======================

export default function Settings() {
  const { section, page } = useParams()
  if (section === 'profile') return <ProfileSettings />
  if (section === 'notifications') return <NotificationSettings />
  if (section === 'language') return <LanguageSettings />
  if (section === 'pages' && page === 'home') return <HomeLayoutSettings />
  if (section === 'pages' && page) return <PageCategoriesSettings page={page} />
  if (section === 'pages') return <PagesSettings />
  if (section === 'signature') return <SignatureSettings />
  if (section === 'terms') return <ContractTermsPage />
  if (section === 'faq') return <FaqSettings />
  if (section === 'about') return <AboutSettings />
  return <SettingsHub />
}
