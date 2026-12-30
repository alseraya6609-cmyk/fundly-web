import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Car,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plane,
  Store,
  UserPlus,
  UserRound,
  UsersRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { MODULE_COLORS, PERSONAL_GROUPS } from '@/lib/catalog'
import { ADD_MENU } from '@/lib/personalWrite'
import { IconBadge, Sheet } from './ui'

type AddType = { key: string; label: string; icon: LucideIcon; to: string }
type AddGroup = { title: string; icon: LucideIcon; color: string; types: AddType[] }

/** «+» من صفحة قسم: النافذة على فئات القسم وحده (كالتطبيق). */
export type AddSection = 'people' | 'shared' | 'assets'
const SECTION_TITLE: Record<AddSection, string> = {
  people: 'الأشخاص',
  shared: 'الالتزامات المشتركة',
  assets: 'العقارات والأنشطة التجارية والمركبات',
}

/**
 * «+ إضافة جديدة» (_openAddNewSheet في التطبيق): ثلاثة مستطيلات (الأشخاص،
 * الالتزامات المشتركة، العقارات والأنشطة والمركبات)، ثم فئات القسم مربعات،
 * وكل نوع يفتح صفحة قسمه على نموذج الإضافة مباشرة (?add=). «الأشخاص» ←
 * «أنا (التزاماتي الشخصية)» بأنواعها، و«الأشخاص» يفتح «إضافة شخص».
 * القسم الذي أخفته الإدارة لا يظهر.
 */
export function AddNewSheet({ open, onClose, section }: { open: boolean; onClose: () => void; section?: AddSection }) {
  const { t, dir } = useI18n()
  const navigate = useNavigate()
  const [step, setStep] = useState<'main' | 'personal'>('main')
  // المستطيلات الثلاثة أولًا، ثم فئات القسم المختار مربعات.
  const [group, setGroup] = useState<string | null>(null)
  const { hidden } = useSession()
  const on = (page: string) => !moduleHidden(hidden, page)
  const groups: AddGroup[] = (
    [
      {
        title: 'الأشخاص',
        icon: Users,
        color: MODULE_COLORS.people,
        // فئة واحدة «أشخاص» (كما طلب المالك): تفتح «إضافة شخص» وأنواع «أنا».
        types:
          on('people') || on('personal')
            ? [{ key: 'people', label: 'أشخاص', icon: Users, to: on('people') ? '/people?add=1' : '/me?add=1' }]
            : [],
      },
      {
        title: 'الالتزامات المشتركة',
        icon: UsersRound,
        color: MODULE_COLORS.shared,
        types: on('shared')
          ? [
              {
                key: 'shared-share',
                label: 'مشاركات',
                icon: UsersRound,
                to: `/shared?add=${encodeURIComponent('مشاركات مشتركة')}`,
              },
              {
                key: 'shared-trip',
                label: 'رحلة',
                icon: Plane,
                to: `/shared?add=${encodeURIComponent('الرحلة / السفر')}`,
              },
              {
                key: 'shared-roles',
                label: 'تحديد أدوار',
                icon: ClipboardList,
                to: `/shared?add=${encodeURIComponent('جمعية مالية')}`,
              },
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
              // بالترتيب: عقار، مركبة، نشاط تجاري (ملف المالك).
              { key: 'asset-vehicle', label: 'مركبة', icon: Car, to: '/assets?add=vehicle' },
              { key: 'asset-business', label: 'نشاط تجاري', icon: Store, to: '/assets?add=activity' },
            ]
          : [],
      },
    ] as AddGroup[]
  ).filter((g) => g.types.length > 0)

  // «أنا»: أنواعها كلها في قائمة واحدة داخل النافذة.
  const personalMenu = on('personal')
    ? ADD_MENU.filter(
        (c) => !hidden.has(`category:personal:${PERSONAL_GROUPS.find((g) => g.key === c.group)?.label ?? c.title}`),
      )
    : []
  const reset = () => {
    setGroup(null)
    setStep('main')
  }
  const go = (to: string) => {
    reset()
    onClose()
    navigate(to)
  }
  const Arrow = dir === 'rtl' ? ChevronLeft : ChevronRight
  const row = (key: string, label: string, Icon: LucideIcon, color: string, onClick: () => void) => (
    <button
      key={key}
      type="button"
      data-testid={`add-${key}`}
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-line py-3 text-start last:border-b-0 hover:bg-surface/60"
    >
      <IconBadge icon={Icon} color={color} size={36} />
      <span className="flex-1 text-[14.5px] font-extrabold text-title">{t.stored(label)}</span>
      <Arrow className="size-5 text-muted" />
    </button>
  )
  // مربع: أيقونة ملوّنة والاسم تحتها (المستطيلات الثلاثة ثم فئات القسم).
  const tile = (key: string, label: string, Icon: LucideIcon, color: string, onClick: () => void, sub?: string) => (
    <button
      key={key}
      type="button"
      data-testid={`add-${key}`}
      onClick={onClick}
      className="flex h-full flex-col items-center justify-center gap-2 rounded-inner border px-2 py-5 text-center hover:brightness-95"
      style={{ borderColor: `${color}4d`, background: `${color}14` }}
    >
      <IconBadge icon={Icon} color={color} size={44} />
      <span className="text-[12.5px] font-extrabold leading-snug text-title">{t.stored(label)}</span>
      {sub && <span className="-mt-1 text-[10.5px] font-bold text-muted">{t.stored(sub)}</span>}
    </button>
  )
  // من صفحة قسم: فئاته مباشرة، بلا رجوع إلى الأقسام الثلاثة.
  const opened = groups.find((g) => g.title === (group ?? (section ? SECTION_TITLE[section] : null))) ?? null
  const groupKey = (g: AddGroup) =>
    g.title === 'الأشخاص' ? 'people' : g.title === 'الالتزامات المشتركة' ? 'shared' : 'assets'
  const title = step === 'personal' ? 'أنا' : opened ? opened.title : 'إضافة جديدة'

  return (
    <Sheet
      open={open}
      // الستارة تصل إلى قرب منتصف الصفحة على الأقل.
      className="min-h-[50vh]"
      onClose={() => {
        reset()
        onClose()
      }}
    >
      <div data-testid="add-new-sheet">
        <div className="flex items-center gap-2">
          {(step === 'personal' || (opened && !section)) && (
            <button
              type="button"
              data-testid="add-back"
              aria-label={t('commonBack')}
              onClick={() => (step === 'personal' ? setStep('main') : setGroup(null))}
              className="grid size-8 place-items-center rounded-full bg-surface text-body"
            >
              {dir === 'rtl' ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
            </button>
          )}
          <p className="text-[19px] font-extrabold text-title">{t.stored(title)}</p>
        </div>
        {step === 'personal' ? (
          personalMenu.map((c) => (
            <div key={c.group} className="mt-4">
              <p className="text-[12.5px] font-extrabold text-muted">{t.stored(c.title)}</p>
              <div>
                {c.types.map((type) =>
                  row(
                    `personal-${type}`,
                    type,
                    PERSONAL_GROUPS.find((g) => g.key === c.group)?.icon ?? UserRound,
                    MODULE_COLORS.personal,
                    () => go(`/me?add=${encodeURIComponent(type)}`),
                  ),
                )}
              </div>
            </div>
          ))
        ) : opened ? (
          <div className="mt-4 grid auto-rows-fr grid-cols-3 gap-2.5">
            {opened.title === 'الأشخاص'
              ? [
                  on('personal') &&
                    tile(
                      'people-me',
                      'أنا',
                      UserRound,
                      opened.color,
                      () => (personalMenu.length ? setStep('personal') : go('/me?add=1')),
                      'التزاماتي الشخصية',
                    ),
                  on('people') &&
                    tile('people-person', 'الأشخاص', UserPlus, opened.color, () => go('/people?add=1'), 'إضافة شخص'),
                ]
              : opened.types.map((type) => tile(type.key, type.label, type.icon, opened.color, () => go(type.to)))}
          </div>
        ) : (
          // مربعات متساوية الحجم (auto-rows-fr) أيًّا كان طول الاسم.
          <div className="mt-4 grid auto-rows-fr grid-cols-3 gap-2.5">
            {groups.map((g) => tile(groupKey(g), g.title, g.icon, g.color, () => setGroup(g.title)))}
          </div>
        )}
      </div>
    </Sheet>
  )
}
