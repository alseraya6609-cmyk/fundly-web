import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Car, ChevronLeft, ChevronRight, ClipboardList, Plane, Store, UserPlus, UserRound, UsersRound, Users, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { MODULE_COLORS, PERSONAL_GROUPS } from '@/lib/catalog'
import { ADD_MENU } from '@/lib/personalWrite'
import { IconBadge, Sheet } from './ui'

type AddType = { key: string; label: string; icon: LucideIcon; to: string }
type AddGroup = { title: string; icon: LucideIcon; color: string; types: AddType[] }

/**
 * «+ إضافة جديدة» (_openAddNewSheet في التطبيق): قائمة بأقسامها الثلاثة
 * (صف لكل نوع)، وكل نوع يفتح صفحة قسمه على نموذج الإضافة مباشرة (?add=)،
 * و«أنا» تعرض أنواعها كلها في النافذة نفسها.
 * القسم الذي أخفته الإدارة لا يظهر.
 */
export function AddNewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, dir } = useI18n()
  const navigate = useNavigate()
  const [step, setStep] = useState<'main' | 'personal'>('main')
  const { hidden } = useSession()
  const on = (page: string) => !moduleHidden(hidden, page)
  const groups: AddGroup[] = (
    [
      {
        title: 'الأشخاص',
        icon: Users,
        color: MODULE_COLORS.people,
        // فئة واحدة «أشخاص» (كما طلب المالك): تفتح «إضافة شخص» وأنواع «أنا».
        types: on('people') || on('personal') ? [{ key: 'people', label: 'أشخاص', icon: Users, to: on('people') ? '/people?add=1' : '/me?add=1' }] : [],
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

  // «أنا»: أنواعها كلها في قائمة واحدة داخل النافذة (خطوة واحدة بدل «أنا» ← الفئة ← النوع).
  const personalMenu = on('personal')
    ? ADD_MENU.filter((c) => !hidden.has(`category:personal:${PERSONAL_GROUPS.find((g) => g.key === c.group)?.label ?? c.title}`))
    : []
  const go = (to: string) => {
    setStep('main')
    onClose()
    navigate(to)
  }
  const Arrow = dir === 'rtl' ? ChevronLeft : ChevronRight
  const row = (key: string, label: string, Icon: LucideIcon, color: string, onClick: () => void) => (
    <button key={key} type="button" data-testid={`add-${key}`} onClick={onClick} className="flex w-full items-center gap-3 border-b border-line py-3 text-start last:border-b-0 hover:bg-surface/60">
      <IconBadge icon={Icon} color={color} size={36} />
      <span className="flex-1 text-[14.5px] font-extrabold text-title">{t(label)}</span>
      <Arrow className="size-5 text-muted" />
    </button>
  )

  return (
    <Sheet
      open={open}
      onClose={() => {
        setStep('main')
        onClose()
      }}
    >
      <div data-testid="add-new-sheet">
        <div className="flex items-center gap-2">
          {step === 'personal' && (
            <button type="button" data-testid="add-back" aria-label={t('رجوع')} onClick={() => setStep('main')} className="grid size-8 place-items-center rounded-full bg-surface text-body">
              {dir === 'rtl' ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
            </button>
          )}
          <p className="text-[19px] font-extrabold text-title">{t(step === 'personal' ? 'أشخاص' : 'إضافة جديدة')}</p>
        </div>
        {step === 'main'
          ? groups.map((g) => (
              <div key={g.title} className="mt-4">
                <p className="text-[12.5px] font-extrabold text-muted">{t(g.title)}</p>
                <div>
                  {g.types.map((type) =>
                    row(type.key, type.label, type.icon, g.color, type.key === 'people' && personalMenu.length ? () => setStep('personal') : () => go(type.to)),
                  )}
                </div>
              </div>
            ))
          : [
              ...(on('people')
                ? [
                    <div key="people" className="mt-4">
                      <p className="text-[12.5px] font-extrabold text-muted">{t('الأشخاص')}</p>
                      <div>{row('people-person', 'إضافة شخص', UserPlus, MODULE_COLORS.people, () => go('/people?add=1'))}</div>
                    </div>,
                  ]
                : []),
              ...personalMenu.map((c) => (
              <div key={c.group} className="mt-4">
                <p className="text-[12.5px] font-extrabold text-muted">
                  {t('أنا')} — {t(c.title)}
                </p>
                <div>{c.types.map((type) => row(`personal-${type}`, type, PERSONAL_GROUPS.find((g) => g.key === c.group)?.icon ?? UserRound, MODULE_COLORS.personal, () => go(`/me?add=${encodeURIComponent(type)}`)))}</div>
              </div>
              )),
            ]}
      </div>
    </Sheet>
  )
}
