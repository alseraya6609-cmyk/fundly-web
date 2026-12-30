import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Pin, PinOff, UserRound, Users, UsersRound, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useAssets, usePeople, usePersonal, useShared, useStore } from '@/lib/data'
import { MODULE_COLORS, sharedLabel } from '@/lib/catalog'
import { matches } from '@/lib/format'
import { mutateStore } from '@/lib/storeWrite'
import { errorText } from '@/lib/supabase'
import { IconBadge, SearchField, Sheet } from './ui'

/*
  «الوصول السريع» (المثبّتات في رئيسية التطبيق): القائمة نفسها
  home_pinned_shortcuts_v1 في fundly_user_store — قائمة نصوص JSON بشكل
  HomePinnedShortcut.toJson: {id, title, moduleId, subtitle, group}.
  المعرّفات كما في التطبيق: personal:<id>، shared:<id>، people:<الاسم الكامل>،
  assets:<id>، والفئة الكاملة <الوحدة>:group:<الفئة>.
*/

export const PINS_KEY = 'home_pinned_shortcuts_v1'

export type Pinned = { id: string; title: string; moduleId: string; subtitle: string; group: string }

export function parsePins(raw: unknown): Pinned[] {
  if (!Array.isArray(raw)) return []
  const out: Pinned[] = []
  for (const item of raw) {
    try {
      const j = typeof item === 'string' ? JSON.parse(item) : item
      const id = String(j?.id ?? '')
      if (!id) continue
      out.push({
        id,
        title: String(j.title ?? ''),
        moduleId: String(j.moduleId ?? '') || id.split(':')[0],
        subtitle: String(j.subtitle ?? ''),
        group: String(j.group ?? ''),
      })
    } catch {
      // عنصر تالف: يُتجاهل كما في التطبيق.
    }
  }
  return out
}

const MODULE_ICON: Record<string, LucideIcon> = {
  personal: UserRound,
  shared: UsersRound,
  people: Users,
  assets: Building2,
}
const MODULE_PATH: Record<string, string> = { personal: '/me', shared: '/shared', people: '/people', assets: '/assets' }

export function QuickAccessSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const store = useStore()
  const personal = usePersonal()
  const shared = useShared()
  const people = usePeople()
  const assets = useAssets()
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pins = parsePins(store.data?.[PINS_KEY])
  const pinnedIds = new Set(pins.map((p) => p.id))

  const candidates = useMemo<Pinned[]>(() => {
    const out: Pinned[] = []
    for (const e of personal.data ?? [])
      out.push({
        id: `personal:${e.id}`,
        title: e.title || e.entry_type,
        moduleId: 'personal',
        subtitle: e.entry_type,
        group: '',
      })
    for (const e of shared.data ?? [])
      out.push({
        id: `shared:${e.id}`,
        title: e.title,
        moduleId: 'shared',
        subtitle: sharedLabel(e.entry_type),
        group: e.entry_type,
      })
    for (const p of people.data ?? [])
      out.push({
        id: `people:${p.fullName}`,
        title: p.fullName,
        moduleId: 'people',
        subtitle: p.roleTitle || p.categoryName || '',
        group: '',
      })
    for (const a of assets.data ?? [])
      out.push({
        id: `assets:${a.id ?? a.title}`,
        title: a.title,
        moduleId: 'assets',
        subtitle: a.sub_type ?? '',
        group: '',
      })
    return out
  }, [personal.data, shared.data, people.data, assets.data])

  const results = search.trim()
    ? candidates.filter((c) => !pinnedIds.has(c.id) && matches(search, c.title, c.subtitle)).slice(0, 30)
    : []

  function openPin(p: Pinned) {
    // «أنا» أو «الأشخاص» كاملًا: المعرّف اسم الوحدة وحده (personal / people).
    const key = p.id.includes(':') ? p.id.slice(p.id.indexOf(':') + 1) : ''
    const base = MODULE_PATH[p.moduleId] ?? '/'
    onClose()
    if (p.id.includes(':group:') || !key) return navigate(base)
    if (p.moduleId === 'people') {
      const index = (people.data ?? []).findIndex((x) => x.fullName === key)
      return navigate(index >= 0 ? `${base}?open=${index}` : base)
    }
    navigate(`${base}?open=${encodeURIComponent(key)}`)
  }

  async function toggle(p: Pinned) {
    setBusy(true)
    setError('')
    try {
      // من أحدث نسخة في الخادم، فلا يُكتب فوق ما ثبّته التطبيق للتو.
      await mutateStore(PINS_KEY, (current) => {
        const list = parsePins(current?.v)
        const next = list.some((x) => x.id === p.id) ? list.filter((x) => x.id !== p.id) : [...list, p]
        return { t: 'l', v: next.map((x) => JSON.stringify(x)) }
      })
      await qc.invalidateQueries({ queryKey: ['store'] })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const row = (p: Pinned, pinned: boolean) => {
    const Icon = MODULE_ICON[p.moduleId] ?? Pin
    return (
      <div key={p.id} className="card flex items-center gap-3 p-3">
        <button type="button" onClick={() => openPin(p)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
          <IconBadge
            icon={Icon}
            color={MODULE_COLORS[p.moduleId as keyof typeof MODULE_COLORS] ?? '#0A5A50'}
            size={38}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-extrabold text-title">{p.title}</span>
            {p.subtitle && <span className="block truncate text-[12px] text-sub">{t.stored(p.subtitle)}</span>}
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => toggle(p)}
          aria-label={pinned ? t('homeUnpin') : t('pinPin')}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-brand hover:bg-line disabled:opacity-50"
        >
          {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
        </button>
      </div>
    )
  }

  // تثبيت القسم كاملًا («أنا» و«الأشخاص») كما في التطبيق.
  const modulePins: Pinned[] = [
    { id: 'personal', title: 'أنا', moduleId: 'personal', subtitle: 'القسم كاملًا', group: '' },
    { id: 'people', title: 'الأشخاص', moduleId: 'people', subtitle: 'القسم كاملًا', group: '' },
  ]

  return (
    <Sheet open={open} onClose={onClose}>
      <div data-testid="quick-access-sheet">
        <p className="text-[20px] font-extrabold text-title">{t('homeQuickAccess')}</p>
        {error && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12.5px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        {/* المثبّتات في أعلى النافذة بسطر واحد يُسحب يمينًا ويسارًا، وتحتها خيارات التثبيت. */}
        {pins.length === 0 ? (
          <p className="mt-3 rounded-inner bg-surface px-4 py-5 text-center text-[13px] text-sub">
            {t('homeNoPinned')}
          </p>
        ) : (
          <div data-testid="quick-pinned-row" className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {pins.map((p) => {
              const Icon = MODULE_ICON[p.moduleId] ?? Pin
              const color = MODULE_COLORS[p.moduleId as keyof typeof MODULE_COLORS] ?? '#0A5A50'
              return (
                <div key={p.id} className="relative w-[118px] shrink-0">
                  <button
                    type="button"
                    onClick={() => openPin(p)}
                    className="flex h-full w-full flex-col items-center gap-1.5 rounded-inner border border-line bg-white px-2 pb-2.5 pt-3 text-center hover:bg-surface"
                  >
                    <IconBadge icon={Icon} color={color} size={36} />
                    <span className="line-clamp-2 text-[12.5px] font-extrabold leading-snug text-title">
                      {t.stored(p.title)}
                    </span>
                    {p.subtitle && <span className="line-clamp-1 text-[10.5px] text-sub">{t.stored(p.subtitle)}</span>}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggle(p)}
                    aria-label={t('homeUnpin')}
                    className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-surface text-muted hover:text-danger disabled:opacity-50"
                  >
                    <PinOff className="size-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
        <p className="mb-2 mt-5 text-[14px] font-extrabold text-title">{t('pinPin')}</p>
        <div className="flex flex-col gap-2">
          {modulePins.map((m) => {
            const pinned = pinnedIds.has(m.id)
            const Icon = MODULE_ICON[m.moduleId]
            const color = MODULE_COLORS[m.moduleId as keyof typeof MODULE_COLORS] ?? '#0A5A50'
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`pin-whole-module-${m.id}`}
                disabled={busy}
                onClick={() => toggle(m)}
                className="flex items-center gap-3 rounded-inner border px-3 py-2.5 text-start disabled:opacity-50"
                style={{ borderColor: pinned ? `${color}73` : '#E4EAE8', background: pinned ? `${color}1a` : '#fff' }}
              >
                <Icon className="size-5" style={{ color }} />
                <span className="flex-1 text-[12.5px] font-extrabold text-title">
                  {t('pinPin')} «{t.stored(m.title)}» {t('vocabFull3')}
                </span>
                {pinned ? <PinOff className="size-4" style={{ color }} /> : <Pin className="size-4 text-muted" />}
              </button>
            )
          })}
        </div>
        <div className="mt-3">
          <SearchField value={search} onChange={setSearch} placeholder={t('vocabSearchItemPin')} />
        </div>
        <div className="mt-2 flex flex-col gap-2">{results.map((p) => row(p, false))}</div>
      </div>
    </Sheet>
  )
}
