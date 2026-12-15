import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BellRing,
  Check,
  LayoutGrid,
  LifeBuoy,
  MailCheck,
  MailOpen,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { useStore } from '@/lib/data'
import { CLOSED_STATUSES, NO_REMINDER, useMetrics, type CalItem } from '@/lib/metrics'
import { reminderSettings } from '@/lib/notify'
import { mutateStore } from '@/lib/storeWrite'
import { supabase, errorText } from '@/lib/supabase'
import { cn, date } from '@/lib/format'
import { Chevron, Chip, Empty, Loading, PageHeader } from '@/components/ui'

/*
  مركز التنبيهات (NotificationsCenterScreen في التطبيق): التبويبات الكل،
  غير المقروء، يحتاج متابعة، التحديثات، طلبات الدعم. البنود بحساب
  HomeDashboardService.isAlertDue، والمقروء والممسوح في المفتاحين نفسيهما
  في fundly_user_store (read_notifications_keys / dismissed_notifications_keys)
  فيتطابق الموقع والتطبيق. الضغط على تنبيه يفتح بنده.
*/

const READ_KEY = 'read_notifications_keys'
const DISMISSED_KEY = 'dismissed_notifications_keys'

/** ReadNotificationsStore.keyFor */
const keyFor = (i: CalItem) =>
  `${i.sourceId}|${i.module}|${i.title}|${i.date.getFullYear()}-${i.date.getMonth() + 1}-${i.date.getDate()}`

const LINGERING = new Set([
  'دين / قرض / سلفة',
  'ديون',
  'قسط',
  'اشتراك',
  'اشتراكات',
  'المصروفات الشخصية',
  'غرامة',
  'عهدة مالية',
  'مهمة',
])

/** HomeDashboardService.isAlertDue */
function isAlertDue(item: CalItem, today: Date, defaultLead: number, expiryEnabled: boolean) {
  if (!expiryEnabled && item.isExpiry) return false
  if (item.remindBeforeDays === NO_REMINDER) return false
  if (CLOSED_STATUSES.has(item.status.trim())) return false
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const due = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate())
  const lead = item.remindBeforeDays >= 0 ? item.remindBeforeDays : defaultLead
  const from = new Date(due.getFullYear(), due.getMonth(), due.getDate() - lead).getTime()
  const keep =
    item.isExpiry || LINGERING.has(item.entryType) || LINGERING.has(item.type) || item.module === 'الالتزامات المشتركة'
  const until = keep ? new Date(due.getFullYear(), due.getMonth(), due.getDate() + 30).getTime() : due.getTime()
  return day >= from && day <= until
}

type Tab = 'all' | 'unread' | 'attention' | 'updates' | 'support'
type Ticket = { id: string; category: string; subject: string; status: string; admin_reply: string; created_at: string }
const statusLabel = (s: string) => (s === 'in_progress' ? 'قيد المعالجة' : s === 'closed' ? 'مغلق' : 'جديد')

const listOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])

/** عدد التنبيهات غير المقروءة — للشارة في الشريط السفلي (كالتطبيق). */
export function useUnreadAlerts(): number {
  const store = useStore()
  const { metrics } = useMetrics()
  const settings = reminderSettings(store.data)
  return useMemo(() => {
    if (!settings.enabled) return 0
    const read = new Set(listOf(store.data?.[READ_KEY]))
    const dismissed = new Set(listOf(store.data?.[DISMISSED_KEY]))
    const today = new Date()
    return metrics.calendarItems.filter(
      (i) =>
        isAlertDue(i, today, settings.leadDays, settings.expiry) && !dismissed.has(keyFor(i)) && !read.has(keyFor(i)),
    ).length
  }, [metrics.calendarItems, settings.enabled, settings.leadDays, settings.expiry, store.data])
}

/** لحظة وصول التنبيه: موعده إن حلّ، وإلا بداية التذكير قبله. */
function alertMoment(item: CalItem, defaultLead: number) {
  const now = Date.now()
  const due = item.date.getTime()
  if (due <= now) return due
  if (item.leadMinutes >= 0) return Math.min(now, due - item.leadMinutes * 60_000)
  const lead = item.remindBeforeDays >= 0 ? item.remindBeforeDays : defaultLead
  const from = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate() - lead).getTime()
  return Math.min(now, from)
}

export default function Notifications() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { user } = useSession()
  const store = useStore()
  const { loading, metrics } = useMetrics()
  // يُفتح على «غير المقروء» (ملف المالك)، و«الكل» بضغطة.
  const [tab, setTab] = useState<Tab>('unread')
  const [error, setError] = useState('')
  const tickets = useQuery({
    queryKey: ['support', user?.id, 'center'],
    enabled: !!user,
    queryFn: async () => {
      const { data, error: e } = await supabase
        .from('fundly_support_tickets')
        .select('id, category, subject, status, admin_reply, created_at')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(50)
      if (e) throw e
      return (data ?? []) as Ticket[]
    },
  })

  const settings = reminderSettings(store.data)
  const read = new Set(listOf(store.data?.[READ_KEY]))
  const dismissed = new Set(listOf(store.data?.[DISMISSED_KEY]))
  const alerts = useMemo(() => {
    if (!settings.enabled) return []
    const today = new Date()
    return (
      metrics.calendarItems
        .filter((i) => isAlertDue(i, today, settings.leadDays, settings.expiry) && !dismissed.has(keyFor(i)))
        // الأحدث أولًا (ملف المالك): بلحظة وصول التنبيه لا بتاريخ الموعد.
        .sort(
          (a, b) =>
            alertMoment(b, settings.leadDays) - alertMoment(a, settings.leadDays) ||
            a.date.getTime() - b.date.getTime(),
        )
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics.calendarItems, settings.enabled, settings.leadDays, settings.expiry, store.data])

  const today = new Date()
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const attention = (i: CalItem) =>
    new Date(i.date.getFullYear(), i.date.getMonth(), i.date.getDate()).getTime() - startToday <= 86_400_000
  const shown =
    tab === 'unread'
      ? alerts.filter((i) => !read.has(keyFor(i)))
      : tab === 'attention'
        ? alerts.filter(attention)
        : tab === 'updates'
          ? alerts.filter((i) => !attention(i))
          : tab === 'support'
            ? []
            : alerts
  const unread = alerts.filter((i) => !read.has(keyFor(i))).length

  async function change(key: string, update: (list: string[]) => string[]) {
    setError('')
    try {
      await mutateStore(key, (current) => ({ t: 'l', v: update(listOf(current?.v)) }))
      await qc.invalidateQueries({ queryKey: ['store'] })
    } catch (e) {
      setError(errorText(e))
    }
  }
  const setRead = (i: CalItem, on: boolean) =>
    change(READ_KEY, (list) => (on ? [...new Set([...list, keyFor(i)])] : list.filter((k) => k !== keyFor(i))))
  const open = (i: CalItem) => {
    if (!read.has(keyFor(i))) void setRead(i, true)
    navigate(i.to || '/calendar')
  }

  return (
    <div>
      <PageHeader
        icon={Bell}
        color="#0A5A50"
        title="مركز التنبيهات"
        subtitle={
          alerts.length
            ? `${t('غير مقروءة')}: ${unread} ${t('من')} ${alerts.length}`
            : 'كل التنبيهات القادمة من الالتزامات والمستندات والمهام'
        }
      />
      {error && (
        <p className="mb-3 rounded-inner bg-danger-soft px-3 py-2 text-[12.5px] font-bold text-danger">{t(error)}</p>
      )}
      {!settings.enabled && (
        <p className="mb-3 rounded-inner bg-gold-soft px-4 py-3 text-[12.5px] font-bold text-gold-dark">
          {t('التنبيهات موقوفة من الإعدادات، لذلك لا تظهر هنا.')}
        </p>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip
          active={tab === 'all'}
          label="الكل"
          icon={LayoutGrid}
          count={alerts.length}
          onClick={() => setTab('all')}
        />
        <Chip
          active={tab === 'unread'}
          label="غير المقروء"
          icon={BellRing}
          count={unread}
          onClick={() => setTab('unread')}
        />
        <Chip
          active={tab === 'attention'}
          label="يحتاج متابعة"
          icon={TriangleAlert}
          count={alerts.filter(attention).length}
          onClick={() => setTab('attention')}
        />
        <Chip
          active={tab === 'updates'}
          label="التحديثات"
          icon={RefreshCw}
          count={alerts.filter((i) => !attention(i)).length}
          onClick={() => setTab('updates')}
        />
        <Chip
          active={tab === 'support'}
          label="طلبات الدعم"
          icon={LifeBuoy}
          count={tickets.data?.length}
          onClick={() => setTab('support')}
        />
      </div>

      {tab === 'support' ? (
        <div className="flex flex-col gap-2">
          <Link
            to="/support"
            data-testid="notifications-support-new"
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner border border-brand bg-white text-[13px] font-extrabold text-brand hover:bg-brand-soft"
          >
            <Plus className="size-4" />
            {t('إرسال بلاغ أو اقتراح')}
          </Link>
          {tickets.isLoading ? (
            <Loading />
          ) : (tickets.data ?? []).length === 0 ? (
            <Empty icon={LifeBuoy} text="لا توجد طلبات دعم" />
          ) : (
            (tickets.data ?? []).map((tk) => (
              <Link key={tk.id} to="/support" className="card flex items-center gap-3 p-3 hover:bg-line/70">
                {tk.admin_reply?.trim() ? (
                  <MailCheck className="size-5 shrink-0 text-brand" />
                ) : (
                  <LifeBuoy className="size-5 shrink-0 text-brand" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-extrabold text-title">{tk.subject || t(tk.category)}</p>
                  <p className="line-clamp-2 text-[11.5px] text-sub">
                    {t(statusLabel(tk.status))} · {date(new Date(tk.created_at))}
                    {tk.admin_reply?.trim() ? ` · ${t('الرد')}: ${tk.admin_reply.trim()}` : ''}
                  </p>
                </div>
                <Chevron />
              </Link>
            ))
          )}
        </div>
      ) : loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Empty icon={Bell} text="لا توجد بيانات حالياً" />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((i, n) => {
            const isRead = read.has(keyFor(i))
            return (
              <div key={`${keyFor(i)}-${n}`} className="card flex items-center gap-2 p-3">
                <button
                  type="button"
                  onClick={() => open(i)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-start"
                >
                  {isRead ? (
                    <Bell className="size-5 shrink-0 text-muted" />
                  ) : (
                    <BellRing className="size-5 shrink-0 text-brand" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      dir="auto"
                      className={cn(
                        'block break-words text-[14px]',
                        isRead ? 'font-bold text-muted' : 'font-extrabold text-title',
                      )}
                    >
                      {i.title}
                    </span>
                    <span className="block text-[11.5px] text-sub">
                      {t(i.module)} · {date(i.date)}
                      {i.time ? ` · ${i.time}` : ''}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRead(i, !isRead)}
                  aria-label={t(isRead ? 'وضع كغير مقروء' : 'وضع كمقروء')}
                  title={t(isRead ? 'وضع كغير مقروء' : 'وضع كمقروء')}
                  className="grid size-9 place-items-center rounded-full bg-surface text-brand hover:bg-line"
                >
                  {isRead ? <MailOpen className="size-4" /> : <Check className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    // «مسح»: يختفي حتى يتجدد استحقاقه، ويُعدّ مقروءًا (dismissAll).
                    await change(DISMISSED_KEY, (list) => [...new Set([...list, keyFor(i)])].slice(-500))
                    await setRead(i, true)
                  }}
                  aria-label={t('مسح التنبيه')}
                  title={t('مسح التنبيه')}
                  className="grid size-9 place-items-center rounded-full bg-surface text-danger hover:bg-line"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
