import { Link } from 'react-router-dom'
import {
  AlarmClock,
  Building2,
  ClipboardList,
  FileDown,
  HandCoins,
  LayoutDashboard,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import {
  currencyOf,
  useAssets,
  useCurrency,
  usePeople,
  usePersonal,
  usePersonalAll,
  useShared,
  type Entry,
} from '@/lib/data'
import { DEBT_TYPES, EXPENSE_TYPES, INCOME_TYPES, MODULE_COLORS } from '@/lib/catalog'
import { money } from '@/lib/format'
import { Chevron, IconBadge, Loading, PageHeader, SectionTitle } from '@/components/ui'

/** مجموع المبالغ لكل عملة على حدة — لا تُجمع عملتان مختلفتان. */
// كما في HomeDashboardService: الملغى بلا مبلغ، والدين المغلق لا يُحسب.
const CLOSED = new Set(['مكتملة', 'مكتمل', 'مؤرشف', 'ملغاة', 'ملغى', 'محذوف', 'تمت التسوية', 'مسددة'])

function totals(entries: Entry[], types: string[], fallback: string, openOnly = false): [string, number][] {
  const map = new Map<string, number>()
  for (const e of entries) {
    if (!types.includes(e.entry_type)) continue
    if (e.status === 'ملغاة' || e.status === 'ملغى') continue
    if (openOnly && CLOSED.has(e.status)) continue
    const c = currencyOf(e.details, fallback)
    map.set(c, (map.get(c) ?? 0) + (Number(e.amount) || 0))
  }
  return [...map.entries()].filter(([, v]) => v > 0)
}

export default function Summary() {
  const { t } = useI18n()
  const { hidden } = useSession()
  const personal = usePersonal()
  const shared = useShared()
  const assets = useAssets()
  const people = usePeople()
  const currency = useCurrency()

  const loading = personal.isLoading || shared.isLoading || assets.isLoading || people.isLoading
  // الإجماليات من كل السجلات كالتطبيق (ومنها المؤرشف)، والأعداد بلا المؤرشف.
  const all = usePersonalAll()
  const entries = all.data ?? []

  const money_cards: { title: string; icon: LucideIcon; color: string; rows: [string, number][] }[] = [
    { title: 'إجمالي الدخل', icon: TrendingUp, color: '#0A5A50', rows: totals(entries, INCOME_TYPES, currency) },
    { title: 'إجمالي المصروفات', icon: TrendingDown, color: '#C4392E', rows: totals(entries, EXPENSE_TYPES, currency) },
    { title: 'إجمالي الديون', icon: HandCoins, color: '#A6691A', rows: totals(entries, DEBT_TYPES, currency, true) },
  ]

  // «المتابعة والتذكير»: المهام والتذكيرات فقط (كالتطبيق).
  const followOf = (kind: string) => entries.filter((e) => e.status !== 'محذوف' && e.entry_type.includes(kind)).length
  const follow: [string, number, LucideIcon][] = [
    ['عدد المهام', followOf('مهمة'), ClipboardList],
    ['عدد التذكيرات', followOf('تذكير'), AlarmClock],
  ]

  const modules = [
    {
      id: 'personal',
      title: 'أنا',
      icon: UserRound,
      color: MODULE_COLORS.personal,
      to: '/me',
      n: personal.data?.length,
    },
    // «أنا» وبجانبها «الأشخاص» (ملف المالك).
    { id: 'people', title: 'الأشخاص', icon: Users, color: MODULE_COLORS.people, to: '/people', n: people.data?.length },
    {
      id: 'shared',
      title: 'الالتزامات المشتركة',
      icon: UsersRound,
      color: MODULE_COLORS.shared,
      to: '/shared',
      n: shared.data?.length,
    },
    {
      id: 'assets',
      title: 'إجمالي الأصول',
      icon: Building2,
      color: MODULE_COLORS.assets,
      to: '/assets',
      n: assets.data?.length,
    },
  ].filter((m) => !moduleHidden(hidden, m.id))

  return (
    <div>
      <PageHeader
        icon={LayoutDashboard}
        color="#0A5A50"
        title={t('repSummaryAll')}
        subtitle={t('vocabViewAllData')}
        back={false}
      />
      {/* تصدير الملخص PDF: نافذة الطباعة في المتصفح («حفظ بصيغة PDF»). */}
      <button
        type="button"
        data-testid="summary-pdf"
        onClick={() => window.print()}
        className="mb-3 flex h-10 items-center gap-1.5 rounded-inner border border-brand bg-white px-4 text-[13px] font-extrabold text-brand hover:bg-brand-soft print:hidden"
      >
        <FileDown className="size-4" />
        {t('vocabExportPdf')}
      </button>
      {loading ? (
        <Loading />
      ) : (
        <>
          {!moduleHidden(hidden, 'personal') && (
            <>
              <SectionTitle>{t('webMe')}</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                {money_cards.map((card) => (
                  <div key={card.title} className="card p-4">
                    <div className="flex items-center gap-2">
                      <IconBadge icon={card.icon} color={card.color} size={38} />
                      <p className="text-[14px] font-extrabold text-title">{t.stored(card.title)}</p>
                    </div>
                    <div className="mt-3 flex flex-col gap-1">
                      {card.rows.length === 0 ? (
                        <p className="text-[18px] font-extrabold text-muted">{money(0)}</p>
                      ) : (
                        card.rows.map(([c, v]) => (
                          <p key={c} className="text-[18px] font-extrabold" style={{ color: card.color }}>
                            {money(v, t.stored(c))}
                          </p>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {!moduleHidden(hidden, 'personal') && (
            <>
              <SectionTitle>{t('catOrganization')}</SectionTitle>
              <div data-testid="summary-follow" className="grid grid-cols-2 gap-3">
                {follow.map(([label, n, Icon]) => (
                  <Link
                    key={label}
                    to="/me?group=organization"
                    className="card flex items-center gap-3 p-4 hover:bg-line/70"
                  >
                    <IconBadge icon={Icon} color="#0E7161" size={38} />
                    <p className="min-w-0 flex-1 text-[14px] font-extrabold text-title">{t.stored(label)}</p>
                    <span className="text-[20px] font-extrabold text-brand">{n}</span>
                  </Link>
                ))}
              </div>
            </>
          )}

          <SectionTitle>{t('vocabUnitsInformation')}</SectionTitle>
          <div className="grid gap-2 sm:grid-cols-2">
            {modules.map((m) => (
              <Link key={m.id} to={m.to} className="card flex items-center gap-3 p-4 hover:bg-line/70">
                <IconBadge icon={m.icon} color={m.color} size={44} />
                <p className="min-w-0 flex-1 text-[15px] font-extrabold text-title">{t.stored(m.title)}</p>
                <span className="text-[20px] font-extrabold" style={{ color: m.color }}>
                  {m.n ?? 0}
                </span>
                <Chevron />
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
