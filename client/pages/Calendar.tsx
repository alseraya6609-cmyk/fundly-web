import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlarmClock,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  X,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import {
  COLORS,
  GROUP_FOLLOW,
  LEGEND,
  colorOf,
  groupOf,
  isOverdue,
  kindOf,
  sameDay,
  useCalendar,
  type CalItem,
} from '@/lib/calendar'
import { cn, date } from '@/lib/format'
import { Chevron, Chip, Empty, Loading, PageHeader, SectionTitle, Sheet } from '@/components/ui'

/** نص في سطر واحد يصغر ليتسع في عرضه بلا قطع (FittedBox scaleDown في التطبيق). */
function FitText({ text }: { text: string }) {
  const [scale, setScale] = useState(1)
  const fit = (box: HTMLSpanElement | null) => {
    if (!box) return
    const inner = box.firstElementChild as HTMLElement | null
    if (!inner) return
    const room = box.clientWidth - 2
    const need = inner.scrollWidth
    const next = need > room && need > 0 ? room / need : 1
    if (Math.abs(next - scale) > 0.01) setScale(next)
  }
  return (
    <span ref={fit} className="flex justify-center overflow-hidden px-px py-1">
      <span
        className="inline-block whitespace-nowrap"
        style={{ transform: `scale(${scale})`, transformOrigin: 'center' }}
      >
        {text}
      </span>
    </span>
  )
}

const MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
]
// الأسبوع يبدأ بالأحد كما في التطبيق.
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

export default function Calendar() {
  const { t, dir } = useI18n()
  const navigate = useNavigate()
  const calendar = useCalendar()
  const loading = calendar.loading
  // المهام والتذكيرات وحدها («المتابعة والتذكير» وما أُضيف في الكلندر).
  const items = useMemo(() => calendar.items.filter((i) => groupOf(i) === GROUP_FOLLOW), [calendar.items])
  // الفترة من التقويم نفسه: ضغط مطوّل على أول يوم (أو Shift مع الضغط) ثم
  // ضغطة على آخر يوم — كالتطبيق، بلا خانتي «من/إلى».
  const [range, setRange] = useState<[Date, Date] | null>(null)
  const [anchor, setAnchor] = useState<Date | null>(null)
  // «تحديد فترة من / إلى»: الضغطة الأولى أول يوم والثانية آخر يوم.
  const [rangeMode, setRangeMode] = useState(false)
  const ranged = !!range
  const pressTimer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const today = new Date()
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState<Date | null>(
    new Date(today.getFullYear(), today.getMonth(), today.getDate()),
  )
  const [group, setGroup] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const start = new Date(first)
    start.setDate(1 - first.getDay())
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [month])

  const inMonth = items.filter(
    (i) => i.date.getMonth() === month.getMonth() && i.date.getFullYear() === month.getFullYear(),
  )
  // الفلتر: متأخر، أو النوع (مهمة / تذكير — والأنواع القديمة تُحسب «مهمة»).
  const kindGroup = (i: CalItem) => (kindOf(i) === 'تذكير' ? 'تذكير' : 'مهمة')
  const filtered = (list: CalItem[]) =>
    group
      ? list.filter((i) =>
          group === 'متأخر'
            ? isOverdue(i)
            : group === 'مهمة' || group === 'تذكير'
              ? kindGroup(i) === group
              : groupOf(i) === group,
        )
      : list
  const dayOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dayInRange = (day: Date) => !!range && dayOnly(day) >= dayOnly(range[0]) && dayOnly(day) <= dayOnly(range[1])
  const inRange = (i: CalItem) => dayInRange(i.date)
  const startRange = (day: Date) => {
    setAnchor(day)
    setRange(null)
    setSelected(day)
  }
  const tapDay = (day: Date, shift: boolean) => {
    if (longPressed.current) {
      longPressed.current = false
      return
    }
    // Shift مع الضغط على الحاسوب: بداية الفترة من اليوم المختار.
    if (rangeMode && !anchor) {
      startRange(day)
      return
    }
    const start = anchor ?? (shift ? selected : null)
    if (start && !sameDay(start, day)) {
      setRange(dayOnly(start) < dayOnly(day) ? [start, day] : [day, start])
      setRangeMode(false)
      setAnchor(null)
      setSelected(null)
      return
    }
    setAnchor(null)
    setRange(null)
    setSelected(selected && sameDay(day, selected) && !anchor ? null : day)
  }
  const pressDown = (day: Date) => {
    longPressed.current = false
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true
      startRange(day)
    }, 500)
  }
  const pressEnd = () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
    pressTimer.current = null
  }
  const clearRange = () => {
    setRange(null)
    setAnchor(null)
    setRangeMode(false)
    // يعود اليوم الحالي مختارًا وتحته ما فيه.
    setSelected(new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  }
  // الأحدث أولًا: بالتاريخ ثم الوقت.
  const dayItems = filtered(
    ranged ? items.filter(inRange) : selected ? items.filter((i) => sameDay(i.date, selected)) : inMonth,
  ).sort((a, b) => b.date.getTime() - a.date.getTime() || b.time.localeCompare(a.time))

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const Prev = dir === 'rtl' ? ChevronRight : ChevronLeft
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight

  return (
    <div>
      <PageHeader
        icon={CalendarDays}
        color="#0A5A50"
        title="الكلندر الذكي"
        subtitle="المهام والتذكيرات في تقويم واحد"
        back={false}
      />
      {/* «+» واحد في أعلى المنتصف: مهمة أو تذكير فقط. */}
      <div className="mb-4 flex justify-center">
        <button
          type="button"
          data-testid="calendar-add"
          onClick={() => setAdding(true)}
          className="flex h-9 items-center justify-center gap-1 rounded-full bg-brand px-4 text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Plus className="size-4" />
          {t('مهمة أو تذكير')}
        </button>
      </div>
      <Sheet open={adding} onClose={() => setAdding(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('إضافة')}</p>
        <div className="mt-3 flex flex-col gap-2">
          {(
            [
              ['مهمة', 'إضافة مهمة', ClipboardList],
              ['تذكير', 'إضافة تذكير', AlarmClock],
            ] as const
          ).map(([type, label, Icon]) => (
            <button
              key={type}
              type="button"
              data-testid={`calendar-add-${type}`}
              onClick={() => navigate(`/me?group=organization&add=${encodeURIComponent(type)}`)}
              className="flex h-12 items-center gap-2 rounded-inner border border-line bg-white px-3 text-[14px] font-extrabold text-title hover:border-brand hover:text-brand"
            >
              <Icon className="size-5 text-brand" />
              {t(label)}
            </button>
          ))}
        </div>
      </Sheet>
      {loading ? (
        <Loading />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="card p-4">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shift(-1)}
                  className="grid size-9 place-items-center rounded-full hover:bg-line"
                  aria-label={t('الشهر السابق')}
                >
                  <Prev className="size-5 text-body" />
                </button>
                <p className="text-[17px] font-extrabold text-title">
                  {t(MONTHS[month.getMonth()])} {month.getFullYear()}
                </p>
                <button
                  type="button"
                  onClick={() => shift(1)}
                  className="grid size-9 place-items-center rounded-full hover:bg-line"
                  aria-label={t('الشهر التالي')}
                >
                  <Next className="size-5 text-body" />
                </button>
              </div>
              <div className="grid grid-cols-7 text-center text-[11px] font-bold text-sub">
                {/* أسماء الأيام كاملة، تصغر لتتسع في عمودها بلا قطع (FittedBox scaleDown). */}
                {DAYS.map((d) => (
                  <FitText key={d} text={t(d)} />
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day) => {
                  const own = day.getMonth() === month.getMonth()
                  const its = filtered(items.filter((i) => sameDay(i.date, day)))
                  const isSel =
                    (!ranged && selected && sameDay(day, selected)) ||
                    (anchor && sameDay(day, anchor)) ||
                    dayInRange(day)
                  const isToday = sameDay(day, today)
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      data-testid={`calendar-day-${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}`}
                      onClick={(e) => tapDay(day, e.shiftKey)}
                      onPointerDown={() => pressDown(day)}
                      onPointerUp={pressEnd}
                      onPointerLeave={pressEnd}
                      onContextMenu={(e) => e.preventDefault()}
                      className={cn(
                        'flex h-12 select-none flex-col items-center justify-center rounded-inner text-[13px] font-bold transition-colors',
                        !own && 'opacity-35',
                        isSel
                          ? 'bg-brand text-white'
                          : its.length
                            ? 'bg-brand-tint text-title'
                            : 'text-title hover:bg-line',
                      )}
                    >
                      {/* اليوم الحالي داخل دائرة. */}
                      <span
                        data-today={isToday ? '1' : undefined}
                        className={cn(
                          'grid size-6 place-items-center rounded-full',
                          isToday && (isSel ? 'border-2 border-white' : 'border-2 border-brand'),
                        )}
                      >
                        {day.getDate()}
                      </span>
                      <span className="mt-0.5 flex h-1.5 gap-0.5">
                        {its.slice(0, 3).map((i) => (
                          <span
                            key={i.key}
                            className="size-1.5 rounded-full"
                            style={{ background: isSel ? '#fff' : colorOf(i) }}
                          />
                        ))}
                      </span>
                    </button>
                  )
                })}
              </div>
              {/* تاريخان من التقويم نفسه: «تحديد فترة» ثم أول يوم ثم آخر يوم (أو ضغط مطوّل). */}
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  data-testid="calendar-range-mode"
                  onClick={() => {
                    setRangeMode((v) => !v)
                    setAnchor(null)
                    if (!rangeMode) setRange(null)
                  }}
                  className={cn(
                    'flex h-9 items-center gap-1.5 rounded-full border border-line px-4 text-[12.5px] font-extrabold text-brand',
                    rangeMode ? 'bg-brand-soft' : 'bg-white',
                  )}
                >
                  {rangeMode ? <X className="size-4" /> : <CalendarRange className="size-4" />}
                  {t(
                    rangeMode ? (anchor ? 'اضغط آخر يوم في الفترة' : 'اضغط أول يوم في الفترة') : 'تحديد فترة من / إلى',
                  )}
                </button>
              </div>
              <p className="mt-3 mb-2 text-[13px] font-extrabold text-title">{t('دليل الألوان')}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {LEGEND.filter(([, c]) => c === COLORS.overdue || c === COLORS.high || c === COLORS.follow).map(
                  ([label, color]) => (
                    <span key={label} className="flex items-center gap-1.5 text-[11px] text-sub">
                      <span className="size-2 rounded-full" style={{ background: color }} />
                      {t(label)}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>

          <div>
            {(ranged || anchor) && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-inner bg-brand-soft px-3 py-2 text-[12.5px] font-extrabold text-brand">
                <span data-testid="calendar-range-label">
                  {range
                    ? `${t('من')} ${date(range[0])} ${t('إلى')} ${date(range[1])}`
                    : t('اضغط على آخر يوم في الفترة')}
                </span>
                <button
                  type="button"
                  data-testid="calendar-range-clear"
                  onClick={clearRange}
                  className="flex items-center gap-1 text-[12px] hover:underline"
                >
                  <X className="size-3.5" />
                  {t('مسح الفترة')}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Chip active={!group} label="الكل" count={inMonth.length} onClick={() => setGroup(null)} />
              <Chip
                active={group === 'مهمة'}
                label="مهمة"
                count={inMonth.filter((i) => kindGroup(i) === 'مهمة').length}
                onClick={() => setGroup('مهمة')}
              />
              <Chip
                active={group === 'تذكير'}
                label="تذكير"
                count={inMonth.filter((i) => kindGroup(i) === 'تذكير').length}
                onClick={() => setGroup('تذكير')}
              />
              <Chip
                active={group === 'متأخر'}
                label="متأخر"
                count={items.filter(isOverdue).length}
                onClick={() => setGroup('متأخر')}
              />
            </div>
            <SectionTitle count={dayItems.length}>
              {range
                ? `${t('من')} ${date(range[0])} ${t('إلى')} ${date(range[1])}`
                : selected
                  ? date(selected)
                  : `${t(MONTHS[month.getMonth()])} ${month.getFullYear()}`}
            </SectionTitle>
            {dayItems.length === 0 ? (
              <Empty icon={CalendarDays} text="لا توجد عناصر في هذا اليوم" />
            ) : (
              <div className="flex flex-col gap-2">
                {dayItems.map((i, n) => (
                  <button
                    key={`${i.key}-${n}`}
                    type="button"
                    disabled={!i.to}
                    onClick={() => i.to && navigate(i.to)}
                    className="card flex items-center gap-3 p-3 text-start enabled:hover:bg-line/70"
                  >
                    <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(i) }} />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className="break-words text-[14px] font-extrabold text-title">
                        {i.title}
                      </p>
                      <p className="text-[11px] text-sub">
                        {t(kindOf(i) || 'موعد')} · {t(i.module)}
                        {(!selected || ranged) && ` · ${date(i.date)}`}
                        {i.time ? ` · ${i.time}` : ''}
                        {isOverdue(i) && (
                          <span className="font-bold" style={{ color: COLORS.overdue }}>
                            {' '}
                            · {t('متأخر')}
                          </span>
                        )}
                      </p>
                    </div>
                    {i.to && <Chevron />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
