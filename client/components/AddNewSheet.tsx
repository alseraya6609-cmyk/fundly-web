import { useNavigate } from 'react-router-dom'
import { Building2, Car, ClipboardList, Plane, Store, UserRound, UsersRound, Users, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { MODULE_COLORS } from '@/lib/catalog'
import { IconBadge, Sheet } from './ui'

type AddType = { key: string; label: string; icon: LucideIcon; to: string }
type AddGroup = { title: string; icon: LucideIcon; color: string; types: AddType[] }

/**
 * «+ إضافة جديدة» (_openAddNewSheet في التطبيق): نافذة «أدواتي» بأقسامها
 * الثلاثة، وكل نوع يفتح صفحة قسمه على نموذج الإضافة مباشرة (?add=).
 * القسم الذي أخفته الإدارة لا يظهر.
 */
export function AddNewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { hidden } = useSession()
  const on = (page: string) => !moduleHidden(hidden, page)
  const groups: AddGroup[] = (
    [
      {
        title: 'الأشخاص',
        icon: Users,
        color: MODULE_COLORS.people,
        types: [
          ...(on('personal') ? [{ key: 'personal', label: 'أنا', icon: UserRound, to: '/me?add=1' }] : []),
          ...(on('people') ? [{ key: 'people', label: 'أشخاص', icon: Users, to: '/people?add=1' }] : []),
        ],
      },
      {
        title: 'الالتزامات المشتركة',
        icon: UsersRound,
        color: MODULE_COLORS.shared,
        types: on('shared')
          ? [
              { key: 'shared-share', label: 'مشاركات', icon: UsersRound, to: `/shared?add=${encodeURIComponent('مشاركات مشتركة')}` },
              { key: 'shared-trip', label: 'رحلة', icon: Plane, to: `/shared?add=${encodeURIComponent('الرحلة / السفر')}` },
              { key: 'shared-roles', label: 'تحديد أدوار', icon: ClipboardList, to: `/shared?add=${encodeURIComponent('جمعية مالية')}` },
            ]
          : [],
      },
      {
        title: 'العقارات والأنشطة التجارية والمركبات',
        icon: Building2,
        color: MODULE_COLORS.assets,
        types: on('assets')
          ? [
              { key: 'asset-property', label: 'عقار', icon: Building2, to: '/assets?add=property' },
              { key: 'asset-business', label: 'نشاط تجاري', icon: Store, to: '/assets?add=activity' },
              { key: 'asset-vehicle', label: 'مركبة', icon: Car, to: '/assets?add=vehicle' },
            ]
          : [],
      },
    ] as AddGroup[]
  ).filter((g) => g.types.length > 0)

  return (
    <Sheet open={open} onClose={onClose}>
      <div data-testid="add-new-sheet">
        <p className="text-[20px] font-extrabold text-title">{t('أدواتي')}</p>
        <p className="mt-0.5 text-[12.5px] text-sub">{t('اختر ما تريد إضافته')}</p>
        {groups.map((g) => (
          <div key={g.title} className="mt-5">
            <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-title">
              <g.icon className="size-[18px]" style={{ color: g.color }} />
              {t(g.title)}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {g.types.map((type) => (
                <button
                  key={type.key}
                  type="button"
                  data-testid={`add-${type.key}`}
                  onClick={() => {
                    onClose()
                    navigate(type.to)
                  }}
                  className="flex flex-col items-center gap-2 rounded-inner bg-surface px-2 py-3 hover:bg-line"
                >
                  <IconBadge icon={type.icon} color={g.color} size={38} />
                  <span className="text-[13px] font-extrabold text-title">{t(type.label)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  )
}
