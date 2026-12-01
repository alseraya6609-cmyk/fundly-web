import { useMemo, useRef, useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlarmClock, ArrowDownLeft, LayoutGrid, Rows3, ArrowUpRight, Bell, Building2, CalendarDays, ClipboardList, FileText, FilterX, Inbox, LayoutDashboard, ListFilter, Plus, UsersRound, UserRound, Wallet, X, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { useAssets, useInbox, usePeople, usePersonal, useShared, useStore } from '@/lib/data'
import { ASSET_GROUPS, MODULE_COLORS, assetGroup, personalGroup, PERSONAL_GROUPS, sharedLabel, SHARED_GROUPS } from '@/lib/catalog'
import { cn, matches } from '@/lib/format'
import { useMetrics } from '@/lib/metrics'
import { useRequestLists } from '@/lib/requestsList'
import { imageSrc } from '@/lib/settingsWrite'
import { Chevron, IconBadge, SectionTitle } from '@/components/ui'
import { QuickAccessSheet, PINS_KEY, parsePins } from '@/components/QuickAccess'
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

  const name =
    String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name?.trim() || ''
  const photo = String(store.data?.['settings_profile_photo'] ?? '')
  const pins = parsePins(store.data?.[PINS_KEY])

  // ترتيب الأقسام وإخفاؤها كما اختارها المستخدم في التطبيق، ثم ما أخفته الإدارة.
  const order = useMemo<ModuleId[]>(() => {
    const saved = store.data?.['home_layout_order_v2']
    const savedHidden = store.data?.['home_layout_hidden_v1']
    const list = Array.isArray(saved) ? (saved as string[]) : []
    const off = new Set(Array.isArray(savedHidden) ? (savedHidden as string[]) : [])
    const result: ModuleId[] = []
    for (const id of [...list, ...DEFAULT_ORDER]) {
      if ((DEFAULT_ORDER as readonly string[]).includes(id) && !result.includes(id as ModuleId)) result.push(id as ModuleId)
    }
    return result.filter((id) => !off.has(id) && !moduleHidden(hidden, id))
  }, [store.data, hidden])

  const modules: Record<ModuleId, { title: string; subtitle: string; icon: LucideIcon; color: string; to: string; count?: number }> = {
    people: {
      title: 'الأشخاص',
      subtitle: 'تسجيل ومتابعة',
      icon: UserRound,
      color: MODULE_COLORS.people,
      to: '/people',
      count: people.data ? people.data.length + (personal.data?.length ?? 0) : undefined,
    },
    shared: {
      title: 'الالتزامات المشتركة',
      subtitle: 'شارك الآخرين واحفظ حقوقك',
      icon: UsersRound,
      color: MODULE_COLORS.shared,
      to: '/shared',
      count: shared.data?.length,
    },
    assets: {
      title: 'العقارات والأنشطة التجارية والمركبات',
      subtitle: 'تسجيل وإدارة الممتلكات',
      icon: Building2,
      color: MODULE_COLORS.assets,
      to: '/assets',
      count: assets.data?.length,
    },
  }
  const shownOrder = moduleFilter === 'all' ? order : order.filter((id) => id === moduleFilter)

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
        {/* السطر الأول: «الحياة أسهل بكثير» والتقويم والتنبيهات والمنبّه. */}
        <div className="relative flex items-center gap-2">
          <p className="min-w-0 flex-1 text-[16px] font-extrabold leading-relaxed text-white/90">{t('الحياة أسهل بكثير')}</p>
          <Link to="/calendar" aria-label={t('التقويم الذكي')} title={t('التقويم')} className={headerIcon}>
            <CalendarDays className="size-5" />
          </Link>
          <Link to="/notifications" aria-label={t('الإشعارات')} title={t('التنبيهات')} className={cn(headerIcon, 'relative')}>
            <Bell className="size-5" />
            {incoming > 0 && <span className="absolute end-1.5 top-1.5 size-2 rounded-full border border-white bg-danger" />}
          </Link>
          <Link to="/me?group=organization" aria-label={t('المتابعة والتذكير')} title={t('المنبّه')} data-testid="home-alarm" className={headerIcon}>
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
              <button type="button" data-testid="home-filter-clear" onClick={() => setModuleFilter('all')} aria-label={t('مسح الفلتر')} title={t('مسح الفلتر')} className="text-muted hover:text-danger">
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
              {moduleFilter !== 'all' && <span className="absolute end-3 top-3.5 size-2.5 rounded-full border-2 border-white bg-gold" />}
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
          {/* ثلاثة مستطيلات رمادية: ملخص شامل، الوصول السريع، الطلبات. */}
          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            <Link to="/summary" data-testid="home-summary" className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-card bg-surface px-2 py-3 text-center hover:bg-line/70">
              <IconBadge icon={LayoutDashboard} color="#0A5A50" size={46} solid />
              <span className="text-[15px] font-extrabold leading-tight text-brand-dark">{t('ملخص شامل')}</span>
              <span className="text-[11.5px] font-bold text-muted">{t('عرض البيانات')}</span>
            </Link>
            <button type="button" data-testid="home-quick" onClick={() => setQuickOpen(true)} className="flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-card bg-surface px-2 py-3 text-center hover:bg-line/70">
              <span className="grid size-[46px] place-items-center rounded-inner border border-brand/30 bg-brand-soft text-brand-dark">
                <Plus className="size-7" />
              </span>
              <span className="text-[15px] font-extrabold leading-tight text-brand-dark">{t('الوصول السريع')}</span>
              <span className="text-[11.5px] font-bold text-muted">{pins.length ? `${t('المثبتة')}: ${pins.length}` : t('ثبّت ما تستخدمه كثيرًا')}</span>
            </button>
            <div data-testid="home-requests" className="flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-card bg-surface px-2 py-3 text-center">
              <Link to="/requests" className="flex flex-col items-center gap-2">
                <IconBadge icon={Inbox} color="#A6691A" size={46} />
                <span className="text-[15px] font-extrabold leading-tight text-brand-dark">
                  {t('الطلبات')} ({incoming + outgoing})
                </span>
              </Link>
              <Link to="/requests?f=mine" className={cn('flex items-center gap-1 text-[11.5px] font-extrabold hover:underline', incoming ? 'text-danger' : 'text-muted')}>
                <ArrowDownLeft className="size-3.5" />
                {t('الواردة')}: {incoming}
              </Link>
              <Link to="/requests?f=others" className="flex items-center gap-1 text-[11.5px] font-extrabold text-muted hover:underline">
                <ArrowUpRight className="size-3.5" />
                {t('الصادرة')}: {outgoing}
              </Link>
            </div>
          </div>
          {pins.length > 0 && (
            <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
              {pins.map((p) => (
                <button key={p.id} type="button" onClick={() => setQuickOpen(true)} className="shrink-0 rounded-inner bg-surface px-3 py-2 text-[12.5px] font-extrabold text-title hover:bg-line">
                  {p.title}
                </button>
              ))}
            </div>
          )}
          <QuickAccessSheet open={quickOpen} onClose={() => setQuickOpen(false)} />

          <div className="flex items-center justify-between gap-2">
            <SectionTitle>{t('أدواتي')}</SectionTitle>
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
                  className={cn('grid size-8 place-items-center rounded-full', grid === value ? 'bg-brand text-white' : 'text-muted hover:text-brand')}
                >
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
          </div>
          <div className={cn('grid gap-3', grid ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-1')}>
            {/* قبل وصول إعدادات الحساب لا تُرسم الأقسام الافتراضية، وإلا ظهر المخفي منها ثم اختفى. */}
            {store.isPending &&
              DEFAULT_ORDER.map((id) => <div key={id} aria-hidden className="card h-[178px] animate-pulse bg-line/60" />)}
            {!store.isPending && shownOrder.map((id) => {
              const m = modules[id]
              return (
                <Link key={id} to={m.to} data-testid={`home-module-${id}`} className={cn('card flex gap-3 p-4 transition-colors hover:bg-line/70', grid ? 'flex-col' : 'flex-col sm:flex-row sm:items-center')}>
                  <div className={cn('flex gap-2', grid ? 'items-start justify-between' : 'min-w-0 flex-1 items-center gap-3')}>
                    <IconBadge icon={m.icon} color={m.color} size={46} solid />
                    {grid ? (
                      <Chevron className="mt-1" />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-extrabold leading-snug text-title">{t(m.title)}</p>
                        <p className="mt-0.5 text-[12px] font-bold text-muted">{t(m.subtitle)}</p>
                      </div>
                    )}
                  </div>
                  {grid && (
                    <div className="-mt-1">
                      <p className="text-[15px] font-extrabold leading-snug text-title">{t(m.title)}</p>
                      <p className="mt-0.5 text-[12px] font-bold text-muted">{t(m.subtitle)}</p>
                    </div>
                  )}
                  <div className={cn('grid grid-cols-2 gap-2', !grid && 'sm:w-[300px] sm:shrink-0')}>
                    {(
                      [
                        ['مالية تحتاج متابعة', Wallet, '#A6691A', follow[id][0]],
                        ['مستندات تحتاج متابعة', FileText, '#0A5A50', follow[id][1]],
                      ] as const
                    ).map(([label, Icon, color, n]) => (
                      <div key={label} className="card-inner flex flex-col gap-1 px-2.5 py-2">
                        <span className="text-[11px] leading-snug text-sub">{t(label)}</span>
                        <span className="flex items-center gap-1.5">
                          <span className="text-[17px] font-extrabold text-title">{metricsLoading ? '…' : n}</span>
                          <Icon className="size-4" style={{ color }} />
                        </span>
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
      out.push({ key: `p${e.id}`, icon: group?.icon ?? ClipboardList, color: MODULE_COLORS.personal, title: e.title, sub: `${t('أنا')} · ${t(e.entry_type)}`, to: `/me?open=${e.id}` })
    }
    for (const e of shared.data ?? []) {
      if (!matches(query, e.title, e.entry_type)) continue
      const group = SHARED_GROUPS.find((g) => g.key === e.entry_type)
      out.push({ key: `s${e.id}`, icon: group?.icon ?? UsersRound, color: MODULE_COLORS.shared, title: e.title, sub: `${t('الالتزامات المشتركة')} · ${t(sharedLabel(e.entry_type))}`, to: `/shared?open=${e.id}` })
    }
    for (const a of assets.data ?? []) {
      if (!matches(query, a.title, a.sub_type, a.location_or_type, a.tenant, a.owner)) continue
      const group = ASSET_GROUPS.find((g) => g.key === assetGroup(a.category))
      out.push({ key: `a${a.id}`, icon: group?.icon ?? Building2, color: MODULE_COLORS.assets, title: a.title, sub: `${t(group?.label ?? '')} · ${t(a.sub_type)}`, to: `/assets?open=${a.id}` })
    }
    ;(people.data ?? []).forEach((p, i) => {
      if (!matches(query, p.fullName, p.nickName, p.roleTitle, p.categoryName)) return
      out.push({ key: `h${i}`, icon: UserRound, color: MODULE_COLORS.people, title: p.fullName, sub: `${t('الأشخاص')} · ${t(p.categoryName || p.roleTitle || '')}`, to: `/people?open=${i}` })
    })
    return out
  }, [query, personal.data, shared.data, assets.data, people.data, t])

  return (
    <div className="mt-5">
      <SectionTitle count={results.length}>{t('نتائج البحث')}</SectionTitle>
      {results.length === 0 ? (
        <p className="rounded-card bg-surface px-5 py-10 text-center text-[14px] text-sub">{t('لا توجد نتائج مطابقة')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {results.slice(0, 80).map((r) => (
            <button key={r.key} type="button" onClick={() => navigate(r.to)} className="card flex items-center gap-3 p-3 text-start hover:bg-line/70">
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
