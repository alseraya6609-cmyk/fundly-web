import { Link } from 'react-router-dom'
import { FileBarChart, LayoutDashboard, Plus, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { Chevron, IconBadge } from './ui'

/**
 * «الملخص الشامل» و«التقارير / الأرشيف» بجانب بعض في صفحة كل قسم
 * (ModuleSummaryCard في التطبيق): التقارير والأرشيف خرجا من الشريط السفلي.
 */
/** modules: أقسام الصفحة (تقاريرها وأرشيفها وحدها، كالتطبيق). */
/** onAdd: «+ إضافة» في سطر الملخص نفسه (كالأشخاص في التطبيق). */
export function ModuleLinks({ modules = [], onAdd }: { modules?: string[]; onAdd?: () => void }) {
  const { t } = useI18n()
  const card = (to: string, icon: LucideIcon, label: string, id: string) => (
    <Link to={to} data-testid={id} className="card flex items-center gap-2 px-3 py-3 hover:bg-line/70">
      <IconBadge icon={icon} color="#0E7161" size={34} />
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-extrabold text-title">{t.stored(label)}</span>
      <Chevron />
    </Link>
  )
  return (
    <div
      className={onAdd ? 'mb-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2' : 'mb-4 grid grid-cols-2 gap-2'}
    >
      {card('/summary', LayoutDashboard, 'الملخص الشامل', 'module-summary')}
      {card(
        modules.length ? `/reports?m=${encodeURIComponent(modules.join('|'))}` : '/reports',
        FileBarChart,
        'التقارير / الأرشيف',
        'module-reports',
      )}
      {onAdd && (
        <button
          type="button"
          data-testid="module-summary-add"
          onClick={onAdd}
          className="flex items-center gap-1 rounded-card bg-brand px-3 text-[13px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Plus className="size-4" />
          {t('commonAdd')}
        </button>
      )}
    </div>
  )
}
