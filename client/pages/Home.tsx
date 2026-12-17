import { useMemo, useRef, useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlarmClock,
  LayoutGrid,
  Rows3,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  FilterX,
  Inbox,
  LayoutDashboard,
  ListFilter,
  Plus,
  UsersRound,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { useAssets, useInbox, usePeople, usePersonal, useShared, useStore } from '@/lib/data'
import {
  ASSET_GROUPS,
  MODULE_COLORS,
  assetGroup,
  personalGroup,
  PERSONAL_GROUPS,
  sharedLabel,
  SHARED_GROUPS,
} from '@/lib/catalog'
import { cn, matches } from '@/lib/format'
import { useMetrics } from '@/lib/metrics'
import { useRequestLists } from '@/lib/requestsList'
import { imageSrc } from '@/lib/settingsWrite'
import { Chevron, IconBadge, SectionTitle } from '@/components/ui'
import { QuickAccessSheet } from '@/components/QuickAccess'
import { useQueryClient } from '@tanstack/react-query'
import { mutateStore } from '@/lib/storeWrite'

/** شكل الأيقونات الثلاث كما في التطبيق (home_layout_grid_v1): مربعات أو مستطيلات تحت بعض، ويُحفظ آخر اختيار. */
const LAYOUT_KEY = 'home_layout_grid_v1'

// home_layout_store.dart: الترتيب الافتراضي ومفاتيح الحفظ.
const DEFAULT_ORDER = ['people', 'shared', 'assets'] as const
type ModuleId = (typeof DEFAULT_ORDER)[number]

/** الاسم كما هو، وأول حرف من كل كلمة لاتينية كبير (_capitalizedName). */
const capitalized = (name: string) =>
  name
    .trim()
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')

/** ألوان بطاقات «أدواتي» (صورة المالك): أزرق، أخضر، برتقالي. */
const TILE_COLORS = { people: '#3D6FE3', shared: '#1E9E78', assets: '#F28A2E' } as const

/** Color.lerp كما في التطبيق: من a إلى b بنسبة t. */
function lerp(a: string, b: string, t: number) {
  const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const x = c(a)
  const y = c(b)
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`
}
const tint = (color: string, t: number) => lerp('#ffffff', color, t)

export default function Home() {
  const { t } = useI18n()
  const { profile, hidden } = useSession()
  const store = useStore()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const savedGrid = store.data?.[LAYOUT_KEY]
  const [gridChoice, setGridChoice] = useState<boolean | null>(null)
  const grid = gridChoice ?? (typeof savedGrid === 'boolean' ? savedGrid : true)
  const chooseLayout = (next: boolean) => {
    if (next === grid) return
    setGridChoice(next)
    mutateStore(LAYOUT_KEY, () => ({ t: 'b', v: next }))
      .then(() => qc.invalidateQueries({ queryKey: ['store'] }))
      .catch(() => {
        // الاختيار يبقى ظاهرًا في هذه الجلسة ولو تعذّر حفظه.
      })
  }
  const personal = usePersonal()
  const shared = useShared()
  const assets = useAssets()
  const people = usePeople()
  const inbox = useInbox()
  const lists = useRequestLists()
  const [query, setQuery] = useState('')
  // فلتر الرئيسية: قسم واحد أو الكل، وزر مسحه داخل شريط البحث.
  const [moduleFilter, setModuleFilter] = useState<ModuleId | 'all'>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!filterOpen) return
    const close = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setFilterOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [filterOpen])

  const name = String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name?.trim() || ''
  const photo = String(store.data?.['settings_profile_photo'] ?? '')

  // ترتيب الأقسام وإخفاؤها كما اختارها المستخدم في التطبيق، ثم ما أخفته الإدارة.
  const order = useMemo<ModuleId[]>(() => {
    const saved = store.data?.['home_layout_order_v2']
    const savedHidden = store.data?.['home_layout_hidden_v1']
    const list = Array.isArray(saved) ? (saved as string[]) : []
    const off = new Set(Array.isArray(savedHidden) ? (savedHidden as string[]) : [])
    const result: ModuleId[] = []
    for (const id of [...list, ...DEFAULT_ORDER]) {
      if ((DEFAULT_ORDER as readonly string[]).includes(id) && !result.includes(id as ModuleId))
        result.push(id as ModuleId)
    }
    return result.filter((id) => !off.has(id) && !moduleHidden(hidden, id))
  }, [store.data, hidden])

  const modules: Record<
    ModuleId,
    { title: string; subtitle: string; icon: LucideIcon; color: string; to: string; count?: number }
  > = {
    people: {
      title: 'الأشخاص',
      subtitle: 'تسجيل ومتابعة',
      icon: UserRound,
      color: TILE_COLORS.people,
      to: '/people',
      count: people.data ? people.data.length + (personal.data?.length ?? 0) : undefined,
    },
    shared: {
      title: 'الالتزامات المشتركة',
      subtitle: 'شارك الآخرين واحفظ حقوقك',
      icon: UsersRound,
      color: TILE_COLORS.shared,
      to: '/shared',
      count: shared.data?.length,
    },
    assets: {
      // بسطرين كاملًا (ملف المالك).
      title: 'العقارات / المركبات / الأنشطة التجارية',
      subtitle: 'تسجيل وإدارة الممتلكات',
      icon: Building2,
      color: TILE_COLORS.assets,
      to: '/assets',
      count: assets.data?.length,
    },
  }
  const shownOrder = moduleFilter === 'all' ? order : order.filter((id) => id === moduleFilter)
  // ثلاثة أعمدة في الشاشة الكبيرة (lg): لا يبقى قسم وحده فلا تُعرَّض البطاقة الأخيرة.
  const [largeScreen, setLargeScreen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const on = () => setLargeScreen(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // الطلبات: الواردة (بانتظار ردك أو اعتمادك) والصادرة (ما أرسلته).
  const incoming = (inbox.data?.length ?? 0) + lists.approvals.length
  const outgoing = lists.sent.length

  // «مالية تحتاج متابعة» و«مستندات تحتاج متابعة» بحساب التطبيق نفسه (metrics.ts).
  const { metrics, loading: metricsLoading } = useMetrics()
  const follow: Record<ModuleId, [number, number]> = {
    people: [metrics.peopleMoney, metrics.peopleDocs],
    shared: [metrics.sharedMoney, metrics.sharedDocs],
    assets: [metrics.assetsMoney, metrics.assetsDocs],
  }

  const headerIcon = 'grid size-10 place-items-center rounded-inner bg-white/15 text-white hover:bg-white/25'

  return (
    <div>
      {/* الترويسة الخضراء كما في رئيسية التطبيق */}
      <section className="relative -mx-4 -mt-4 rounded-b-[28px] bg-brand px-5 pb-6 pt-6 sm:-mx-6 sm:px-8 lg:mx-0 lg:mt-0 lg:rounded-card">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[28px] lg:rounded-card">
          <div className="absolute -end-16 -top-16 size-56 rounded-full bg-white/5" />
          <div className="absolute -bottom-20 start-10 size-44 rounded-full bg-white/5" />
        </div>
        {/* السطر الأول: «الحياة أسهل بكثير» والتقويم والمنبّه. */}
        <div className="relative flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-extrabold leading-relaxed text-white/90">{t('الحياة أسهل بكثير')}</p>
            {/* سطر تعريفي تحتها (ملف المالك). */}
            <p data-testid="home-tagline-sub" className="text-[12px] font-semibold leading-snug text-white/75">
              {t('تسجيل وإدارة أموالك ومستنداتك في مكان واحد')}
            </p>
          </div>
          <Link to="/calendar" aria-label={t('التقويم الذكي')} title={t('التقويم')} className={headerIcon}>
            <CalendarDays className="size-5" />
          </Link>
          {/* المنبّه صفحة مستقلة (تنبيهاتها لا تظهر في «أنا» ولا في أي قسم). */}
          <Link
            to="/alarms"
            aria-label={t('المنبّه')}
            title={t('المنبّه')}
            data-testid="home-alarm"
            className={headerIcon}
          >
            <AlarmClock className="size-5" />
          </Link>
        </div>
        {/* الحساب: صورة أكبر والاسم كاملًا. */}
        <Link to="/settings" className="relative mt-3 flex items-center gap-3">
          {photo ? (
            <img src={imageSrc(photo)} alt="" className="size-14 rounded-full border-2 border-white/60 object-cover" />
          ) : (
            <span className="grid size-14 place-items-center rounded-full border-2 border-white/60 bg-white/15 text-white">
              <UserRound className="size-6" />
            </span>
          )}
          <span className="min-w-0">
            {name && <span className="block truncate text-[20px] font-extrabold text-white">{capitalized(name)}</span>}
            {profile?.fnd_id && (
              <span className="block text-[12px] font-bold text-gold-light">
                <span className="ltr">{profile.fnd_id}</span>
              </span>
            )}
          </span>
        </Link>
        {/* البحث، وداخله زر الفلتر (يسارًا) وزر مسحه. */}
        <div ref={filterRef} className="relative mt-5">
          <label className="flex h-14 items-center gap-3 rounded-field border border-line bg-white ps-4 focus-within:border-gold">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('أبحث عن أي شيء')}
              className="min-w-0 flex-1 bg-transparent text-[14px] text-title outline-none placeholder:text-muted"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label={t('مسح')} className="text-muted">
                <X className="size-4" />
              </button>
            )}
            {moduleFilter !== 'all' && (
              <button
                type="button"
                data-testid="home-filter-clear"
                onClick={() => setModuleFilter('all')}
                aria-label={t('مسح الفلتر')}
                title={t('مسح الفلتر')}
                className="text-muted hover:text-danger"
              >
                <FilterX className="size-5" />
              </button>
            )}
            <span className="h-6 w-px bg-line" />
            <button
              type="button"
              data-testid="home-filter"
              onClick={() => setFilterOpen((v) => !v)}
              aria-label={t('الفلتر')}
              className="relative grid h-14 w-13 place-items-center text-brand-mid"
            >
              <ListFilter className="size-6" />
              {moduleFilter !== 'all' && (
                <span className="absolute end-3 top-3.5 size-2.5 rounded-full border-2 border-white bg-gold" />
              )}
            </button>
          </label>
          {filterOpen && (
            <div className="absolute end-0 top-16 z-30 w-64 rounded-inner border border-line bg-white p-2 shadow-xl">
              {(['all', ...order] as const).flatMap((id) => {
                const option = (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setModuleFilter(id)
                      setFilterOpen(false)
                    }}
                    className={cn(
                      'flex w-full items-center rounded-inner px-3 py-2.5 text-start text-[13.5px] font-bold',
                      moduleFilter === id ? 'bg-brand-soft text-brand' : 'text-body hover:bg-surface',
                    )}
                  >
                    {t(id === 'all' ? 'الكل' : modules[id].title)}
                  </button>
                )
                // «أنا» قسم داخل «الأشخاص»: بعدها مباشرة «الأشخاص › أنا» (كما في فلتر التطبيق).
                if (id !== 'people' || moduleHidden(hidden, 'personal')) return [option]
                return [
                  option,
                  <button
                    key="me"
                    type="button"
                    data-testid="home-filter-me"
                    onClick={() => {
                      setFilterOpen(false)
                      navigate('/me')
                    }}
                    className="flex w-full items-center rounded-inner px-3 py-2.5 ps-7 text-start text-[13.5px] font-bold text-body hover:bg-surface"
                  >
                    {t('الأشخاص')} › {t('أنا')}
                  </button>,
                ]
              })}
            </div>
          )}
        </div>
      </section>

      {query.trim() ? (
        <SearchResults query={query} />
      ) : (
        <>
          {moduleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setModuleFilter('all')}
              className="mt-4 flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-[12px] font-extrabold text-brand"
            >
              {t('الفلتر')}: {t(modules[moduleFilter].title)}
              <X className="size-3.5" />
            </button>
          )}
          {/* ثلاثة مستطيلات فاتحة بأيقونات رمادية — أخف من بطاقات «أدواتي» (ملف المالك):
              ملخص شامل، الوصول السريع (المثبّتات داخله)، الطلبات بعددها فقط. */}
          {/* «نظرة سريعة» فوق المستطيلات الثلاثة. */}
          <div data-testid="home-quick-look-title">
            <SectionTitle bar={false}>{t('نظرة سريعة')}</SectionTitle>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Link
              to="/summary"
              data-testid="home-summary"
              className="flex min-h-[124px] flex-col items-center justify-center gap-2 rounded-card border border-line bg-field px-2 py-3 text-center hover:bg-surface"
            >
              <GrayIcon icon={LayoutDashboard} />
              <span className="text-[14px] font-bold leading-tight text-body">{t('ملخص شامل')}</span>
            </Link>
            <button
              type="button"
              data-testid="home-quick"
              onClick={() => setQuickOpen(true)}
              className="flex min-h-[124px] flex-col items-center justify-center gap-2 rounded-card border border-line bg-field px-2 py-3 text-center hover:bg-surface"
            >
              <GrayIcon icon={Plus} small />
              <span className="text-[14px] font-bold leading-tight text-body">{t('الوصول السريع')}</span>
            </button>
            <Link
              to="/requests"
              data-testid="home-requests"
              className="flex min-h-[124px] flex-col items-center justify-center gap-2 rounded-card border border-line bg-field px-2 py-3 text-center hover:bg-surface"
            >
              <GrayIcon icon={Inbox} />
              <span className="text-[14px] font-bold leading-tight text-body">
                {t('الطلبات')} ({incoming + outgoing})
              </span>
            </Link>
          </div>
          <QuickAccessSheet open={quickOpen} onClose={() => setQuickOpen(false)} />

          <div className="flex items-center justify-between gap-2">
            <div>
              {/* بلا الخط البرتقالي بجانب «أدواتي». */}
              <SectionTitle bar={false}>{t('أدواتي')}</SectionTitle>
              <p data-testid="home-tools-subtitle" className="-mt-2 mb-3 text-[12px] font-bold text-muted">
                {t('إدارة شؤونك المالية والإدارية')}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1 rounded-full bg-surface p-1 ring-1 ring-line">
              {(
                [
                  [true, LayoutGrid, 'مربعات'],
                  [false, Rows3, 'مستطيلات'],
                ] as const
              ).map(([value, Icon, label]) => (
                <button
                  key={label}
                  type="button"
                  data-testid={`home-layout-${value ? 'grid' : 'list'}`}
                  aria-pressed={grid === value}
                  aria-label={t(label)}
                  title={t(label)}
                  onClick={() => chooseLayout(value)}
                  className={cn(
                    'grid size-8 place-items-center rounded-full',
                    grid === value ? 'bg-brand text-white' : 'text-muted hover:text-brand',
                  )}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </div>
          <div className={cn('grid gap-3', grid ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-1')}>
            {/* قبل وصول إعدادات الحساب لا تُرسم الأقسام الافتراضية، وإلا ظهر المخفي منها ثم اختفى. */}
            {store.isPending &&
              DEFAULT_ORDER.map((id) => (
                <div key={id} aria-hidden className="card h-[178px] animate-pulse bg-line/60" />
              ))}
            {!store.isPending &&
              shownOrder.map((id, idx) => {
                const m = modules[id]
                // القسم الأخير إن بقي وحده في المربعات: 80% من عرض السطر في المنتصف بشكل بطاقة القائمة (ملف المالك).
                const wide = grid && !largeScreen && shownOrder.length % 2 === 1 && idx === shownOrder.length - 1
                const g = grid && !wide
                return (
                  <Link
                    key={id}
                    to={m.to}
                    data-testid={`home-module-${id}`}
                    // صورة المالك: البطاقة كلها بلون القسم الفاتح وحدّ رفيع منه.
                    style={{
                      background: `linear-gradient(180deg, ${tint(m.color, 0.05)}, ${tint(m.color, 0.11)})`,
                      borderColor: tint(m.color, 0.24),
                    }}
                    className={cn(
                      'flex gap-3 rounded-card border p-4 transition-[filter] hover:brightness-[0.97]',
                      wide && 'col-span-2 w-[80%] justify-self-center',
                      g ? 'min-h-[206px] flex-col' : 'min-h-[150px] flex-col sm:flex-row sm:items-center',
                    )}
                  >
                    {/* الأيقونة والعنوان (بسطرين إن لزم) وسطره الرمادي؛ السهم صار بجانب «مالية تحتاج متابعة». */}
                    <div className={cn('flex gap-3', g ? 'flex-col' : 'min-w-0 items-start sm:flex-1 sm:items-center')}>
                      <span
                        className="grid size-[46px] shrink-0 place-items-center rounded-icon text-white"
                        style={{
                          background: `linear-gradient(135deg, ${lerp(m.color, '#ffffff', 0.14)}, ${lerp(m.color, '#000000', 0.08)})`,
                        }}
                      >
                        <m.icon className="size-[23px]" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            'line-clamp-3 font-extrabold leading-snug text-title',
                            g ? 'text-[15.5px] sm:text-[16.5px]' : 'text-[16.5px]',
                          )}
                        >
                          {t(m.title)}
                        </p>
                        <p className="mt-0.5 text-[12px] font-bold text-muted">{t(m.subtitle)}</p>
                      </div>
                    </div>
                    <div className={cn('mt-auto flex flex-col gap-1', !g && 'sm:mt-0 sm:w-[300px] sm:shrink-0')}>
                      {(
                        [
                          ['مالية تحتاج متابعة', Wallet, '#A6691A', follow[id][0]],
                          ['مستندات تحتاج متابعة', FileText, '#0A5A50', follow[id][1]],
                        ] as const
                      ).map(([label, Icon, color, n], i) => (
                        <div key={label} data-testid={`home-follow-${id}-${i}`} className="flex items-center gap-1.5">
                          <Icon className="size-4 shrink-0" style={{ color }} />
                          {/* بسطر واحد: يصغر الخط في المربعات الضيقة بدل القطع. */}
                          <span
                            className={cn(
                              'min-w-0 flex-1 whitespace-nowrap font-extrabold text-body',
                              g ? 'text-[10.5px] min-[420px]:text-[12.5px] sm:text-[13px]' : 'text-[13px]',
                            )}
                          >
                            {t(label)}:{' '}
                            <span className={g ? 'text-[12px] sm:text-[15px]' : 'text-[15px]'} style={{ color }}>
                              {metricsLoading ? '…' : n}
                            </span>
                          </span>
                          {/* السهم في مكانه، أكبر ومرفوع قليلًا. */}
                          {i === 0 ? (
                            <Chevron className="-mt-1.5 size-6 shrink-0" />
                          ) : (
                            <span className="w-6 shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  </Link>
                )
              })}
          </div>
        </>
      )}
    </div>
  )
}

/** البحث في كل الأقسام — نفس فكرة «أبحث عن أي شيء» في التطبيق. */
function SearchResults({ query }: { query: string }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const personal = usePersonal()
  const shared = useShared()
  const assets = useAssets()
  const people = usePeople()

  const results = useMemo(() => {
    const out: { key: string; icon: LucideIcon; color: string; title: string; sub: string; to: string }[] = []
    for (const e of personal.data ?? []) {
      if (!matches(query, e.title, e.entry_type)) continue
      const group = PERSONAL_GROUPS.find((g) => g.key === personalGroup(e.entry_type, e.category))
      out.push({
        key: `p${e.id}`,
        icon: group?.icon ?? ClipboardList,
        color: MODULE_COLORS.personal,
        title: e.title,
        sub: `${t('أنا')} · ${t(e.entry_type)}`,
        to: `/me?open=${e.id}`,
      })
    }
    for (const e of shared.data ?? []) {
      if (!matches(query, e.title, e.entry_type)) continue
      const group = SHARED_GROUPS.find((g) => g.key === e.entry_type)
      out.push({
        key: `s${e.id}`,
        icon: group?.icon ?? UsersRound,
        color: MODULE_COLORS.shared,
        title: e.title,
        sub: `${t('الالتزامات المشتركة')} · ${t(sharedLabel(e.entry_type))}`,
        to: `/shared?open=${e.id}`,
      })
    }
    for (const a of assets.data ?? []) {
      if (!matches(query, a.title, a.sub_type, a.location_or_type, a.tenant, a.owner)) continue
      const group = ASSET_GROUPS.find((g) => g.key === assetGroup(a.category))
      out.push({
        key: `a${a.id}`,
        icon: group?.icon ?? Building2,
        color: MODULE_COLORS.assets,
        title: a.title,
        sub: `${t(group?.label ?? '')} · ${t(a.sub_type)}`,
        to: `/assets?open=${a.id}`,
      })
    }
    ;(people.data ?? []).forEach((p, i) => {
      if (!matches(query, p.fullName, p.nickName, p.roleTitle, p.categoryName)) return
      out.push({
        key: `h${i}`,
        icon: UserRound,
        color: MODULE_COLORS.people,
        title: p.fullName,
        sub: `${t('الأشخاص')} · ${t(p.categoryName || p.roleTitle || '')}`,
        to: `/people?open=${i}`,
      })
    })
    return out
  }, [query, personal.data, shared.data, assets.data, people.data, t])

  return (
    <div className="mt-5">
      <SectionTitle count={results.length}>{t('نتائج البحث')}</SectionTitle>
      {results.length === 0 ? (
        <p className="rounded-card bg-surface px-5 py-10 text-center text-[14px] text-sub">
          {t('لا توجد نتائج مطابقة')}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {results.slice(0, 80).map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => navigate(r.to)}
              className="card flex items-center gap-3 p-3 text-start hover:bg-line/70"
            >
              <IconBadge icon={r.icon} color={r.color} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-extrabold text-title">{r.title}</p>
                <p className="truncate text-[12px] text-sub">{r.sub}</p>
              </div>
              <Chevron />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** أيقونة رمادية في مربع رمادي (المستطيلات الثلاثة في الرئيسية). */
function GrayIcon({ icon: Icon, small }: { icon: LucideIcon; small?: boolean }) {
  return (
    <span className="grid size-[44px] place-items-center rounded-[14px] bg-white text-[#9AA8A5]">
      <Icon className={small ? 'size-5' : 'size-6'} strokeWidth={2} />
    </span>
  )
}
