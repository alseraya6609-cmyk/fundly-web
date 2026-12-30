import { CalendarDays, Cake, Diamond, Gift, Hourglass, PartyPopper, Star, Sun } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { Sheet } from './ui'

/*
  معلومات الميلاد (BirthdayInfo و_BirthdaySheet في birthday_screen.dart):
  من «تاريخ الميلاد» المحفوظ يوم/شهر/سنة (settings_profile_birthday) —
  العمر الآن والقادم، العدّ التنازلي، البرج، حجر الميلاد، الفصل، والميلاد القادم.
*/

// date.weekday في Dart يبدأ بالاثنين؛ getDay في JS يبدأ بالأحد.
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const fmt = (d: Date) =>
  `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`

export type BirthdayInfo = { birth: Date; next: Date; age: number; daysLeft: number }

export function birthdayInfo(raw: string): BirthdayInfo | null {
  const parts = raw.trim().split('/')
  if (parts.length < 3) return null
  const [day, month, year] = parts.map((p) => parseInt(p, 10))
  if (!day || !month || !year || month < 1 || month > 12 || day < 1 || day > 31) return null
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let next = new Date(today.getFullYear(), month - 1, day)
  if (next < today) next = new Date(today.getFullYear() + 1, month - 1, day)
  let age = today.getFullYear() - year
  const had = today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day)
  if (!had) age -= 1
  return {
    birth: new Date(year, month - 1, day),
    next,
    age: Math.max(age, 0),
    daysLeft: Math.round((next.getTime() - today.getTime()) / 86_400_000),
  }
}

function zodiac(d: Date): [string, string] {
  const day = d.getDate()
  const m = d.getMonth() + 1
  const inRange = (m1: number, d1: number, m2: number, d2: number) => (m === m1 && day >= d1) || (m === m2 && day <= d2)
  if (inRange(3, 21, 4, 19)) return ['الحمل', '♈']
  if (inRange(4, 20, 5, 20)) return ['الثور', '♉']
  if (inRange(5, 21, 6, 20)) return ['الجوزاء', '♊']
  if (inRange(6, 21, 7, 22)) return ['السرطان', '♋']
  if (inRange(7, 23, 8, 22)) return ['الأسد', '♌']
  if (inRange(8, 23, 9, 22)) return ['العذراء', '♍']
  if (inRange(9, 23, 10, 22)) return ['الميزان', '♎']
  if (inRange(10, 23, 11, 21)) return ['العقرب', '♏']
  if (inRange(11, 22, 12, 21)) return ['القوس', '♐']
  if (inRange(12, 22, 1, 19)) return ['الجدي', '♑']
  if (inRange(1, 20, 2, 18)) return ['الدلو', '♒']
  return ['الحوت', '♓']
}

const STONES = [
  'العقيق الأحمر',
  'الجمشت',
  'الأكوامارين',
  'الألماس',
  'الزمرد',
  'اللؤلؤ',
  'الياقوت الأحمر',
  'الزبرجد',
  'الياقوت الأزرق',
  'الأوبال',
  'التوباز',
  'الفيروز',
]
const seasonOf = (m: number) =>
  [3, 4, 5].includes(m) ? 'ربيع' : [6, 7, 8].includes(m) ? 'صيف' : [9, 10, 11].includes(m) ? 'خريف' : 'شتاء'
function countdown(n: number) {
  if (n === 0) return 'اليوم'
  if (n === 1) return 'باقي يوم واحد'
  if (n === 2) return 'باقي يومان'
  return n <= 10 ? `باقي ${n} أيام` : `باقي ${n} يومًا`
}

export function BirthdaySheet({
  open,
  onClose,
  raw,
  name,
}: {
  open: boolean
  onClose: () => void
  raw: string
  name: string
}) {
  const { t } = useI18n()
  const info = birthdayInfo(raw)
  const [sign, symbol] = info ? zodiac(info.birth) : ['', '']
  const rows: [typeof Cake, string, string][] = info
    ? [
        [CalendarDays, 'تاريخ الميلاد', `${t.stored(WEEKDAYS[info.birth.getDay()])} · ${fmt(info.birth)}`],
        [Cake, 'عمرك الآن', `${info.age} ${t('delFormYear')}`],
        [PartyPopper, 'العمر القادم', `${info.age + 1} ${t('delFormYear')}`],
        [Hourglass, 'العدّ التنازلي', t.stored(countdown(info.daysLeft))],
        [Star, 'البرج', `${symbol} ${t.stored(sign)}`],
        [Diamond, 'حجر الميلاد', t.stored(STONES[info.birth.getMonth()])],
        [Sun, 'الفصل', t.stored(seasonOf(info.birth.getMonth() + 1))],
        [Gift, 'ميلادك القادم', `${t.stored(WEEKDAYS[info.next.getDay()])} · ${fmt(info.next)}`],
      ]
    : []
  return (
    <Sheet open={open} onClose={onClose}>
      <div data-testid="birthday-sheet">
        {!info ? (
          <p className="py-6 text-center text-[14px] font-bold text-sub">{t('bdayNotSet')}</p>
        ) : (
          <>
            <p className="text-center text-[19px] font-extrabold text-title">
              {info.daysLeft === 0 ? `${t('vocabHappyBirthday')}${name ? ` ${name}` : ''}` : t('profBirthday')}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {rows.map(([Icon, label, value]) => (
                <div key={label} className="card-inner flex items-center gap-3 px-3 py-2.5">
                  <Icon className="size-5 shrink-0 text-brand" />
                  <span className="flex-1 text-[13px] font-bold text-sub">{t.stored(label)}</span>
                  <span className="text-[14px] font-extrabold text-title">{value}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
