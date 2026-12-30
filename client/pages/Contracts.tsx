import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileSearch } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useAssets, useUnitContracts, type UnitContract } from '@/lib/data'
import { cn, date, matches } from '@/lib/format'
import { CONTRACT_STATES, contractNumberOf, contractSearchState } from '@/lib/contractState'
import { Empty, ErrorBox, Loading, PageHeader, SearchField } from '@/components/ui'

type Row = { c: UnitContract; number: string; state: string; asset: string; units: string }

const tone = (s: string) =>
  s === 'ساري'
    ? 'text-brand-mid'
    : s === 'قارب على الانتهاء'
      ? 'text-gold-dark'
      : s === 'منتهي' || s === 'ملغي'
        ? 'text-danger'
        : 'text-muted'

/** البحث في العقود (ContractsSearchScreen): برقم العقد الفريد، وبالفترة، وبالحالة. */
export default function Contracts() {
  const { t } = useI18n()
  const assets = useAssets()
  const contracts = useUnitContracts()
  const [query, setQuery] = useState('')
  const [state, setState] = useState<string>('الكل')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const rows = useMemo<Row[]>(() => {
    const titles = new Map((assets.data ?? []).filter((a) => a.status !== 'محذوف').map((a) => [a.id, a.title]))
    const out: Row[] = []
    const groups = new Map<string, UnitContract[]>()
    for (const c of contracts.data ?? []) {
      if (!titles.has(c.asset_id)) continue
      const g = (c.group_key ?? '').trim()
      if (g) groups.set(g, [...(groups.get(g) ?? []), c])
      else
        out.push({
          c,
          number: contractNumberOf(c),
          state: contractSearchState(c),
          asset: titles.get(c.asset_id) ?? '',
          units: (c.unit_name ?? '').trim(),
        })
    }
    for (const list of groups.values()) {
      const main = list.find((c) => contractNumberOf(c)) ?? list[0]
      out.push({
        c: main,
        number: contractNumberOf(main),
        state: contractSearchState(main),
        asset: titles.get(main.asset_id) ?? '',
        units: list
          .map((c) => (c.unit_name ?? '').trim())
          .filter(Boolean)
          .join('، '),
      })
    }
    return out.sort((a, b) => (b.c.start_date ?? '').localeCompare(a.c.start_date ?? ''))
  }, [assets.data, contracts.data])

  const shown = rows.filter((r) => {
    if (state !== 'الكل' && r.state !== state) return false
    const start = (r.c.start_date ?? '').slice(0, 10)
    const end = (r.c.end_date ?? r.c.start_date ?? '').slice(0, 10)
    // الفترة: العقد الذي يتقاطع مع «من/إلى».
    if (from && end && end < from) return false
    if (to && start && start > to) return false
    return matches(query, r.number, r.c.tenant_name ?? '', r.asset, r.units)
  })

  return (
    <div>
      <PageHeader icon={FileSearch} color="#0A5A50" title={t('astSearchContracts')} />
      <SearchField value={query} onChange={setQuery} placeholder={t('astContractNumberTenantProperty')} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[11.5px] font-bold text-sub">
          {t('reqFrom')}
          <input
            type="date"
            data-testid="contracts-from"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-11 rounded-field border border-line bg-field px-3 text-[13px] font-bold text-title"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11.5px] font-bold text-sub">
          {t('reqTo')}
          <input
            type="date"
            data-testid="contracts-to"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-11 rounded-field border border-line bg-field px-3 text-[13px] font-bold text-title"
          />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {CONTRACT_STATES.map((s) => (
          <button
            key={s}
            type="button"
            data-testid={`contracts-state-${s}`}
            onClick={() => setState(s)}
            className={cn(
              'h-9 rounded-full px-4 text-[12.5px] font-extrabold',
              state === s ? 'bg-brand text-white' : 'bg-surface text-body hover:bg-line',
            )}
          >
            {t.stored(s)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {assets.isLoading || contracts.isLoading ? (
          <Loading />
        ) : contracts.error ? (
          <ErrorBox error={contracts.error} />
        ) : shown.length === 0 ? (
          <Empty icon={FileSearch} text={t('astNoMatchingContracts')} />
        ) : (
          <div className="grid gap-2 lg:grid-cols-2">
            {shown.map((r) => (
              <Link
                key={r.c.id}
                to={`/assets?open=${r.c.asset_id}`}
                data-testid="contract-row"
                className="card block p-3 hover:bg-line/60"
              >
                <span className="flex items-center gap-2">
                  <b className="flex-1 text-[14px] font-black text-title">
                    {r.number ? `${t('vocabContractNumber')}: ${r.number}` : t('astContractWithoutNumber')}
                  </b>
                  <span className={cn('text-[11.5px] font-black', tone(r.state))}>{t.stored(r.state)}</span>
                </span>
                <span dir="auto" className="mt-1 block text-[12px] font-extrabold text-body">
                  {[r.asset, r.units].filter(Boolean).join(' · ')}
                </span>
                {r.c.tenant_name && (
                  <span dir="auto" className="block text-[12px] font-bold text-body">
                    {t('vocabTenant2')}: {r.c.tenant_name}
                  </span>
                )}
                <span className="block text-[11.5px] font-bold text-muted">
                  {r.c.start_date ? date(r.c.start_date) : '—'} — {r.c.end_date ? date(r.c.end_date) : '—'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
