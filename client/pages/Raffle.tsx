import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Dices, FileDown, Plus, Save, Trash2, Trophy, X } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useStore } from '@/lib/data'
import { mutateStore } from '@/lib/storeWrite'
import { PageHeader, SectionTitle } from '@/components/ui'
import { HtmlPreview } from '@/components/RecordShare'

/*
  القرعة (RaffleScreen في التطبيق): أسماء يكتبها المستخدم، ثم عجلة تختار
  فائزًا عشوائيًا وترتّب البقية. «حفظ النتيجة» يضيفها إلى «النتائج
  المحفوظة» أسفل الصفحة (raffle_saved_results_v2: نص JSON لقائمة
  {at, names} الأحدث أولًا، 50 نتيجة على الأكثر)، وكل نتيجة تُشارك PDF.
*/

const KEY = 'raffle_saved_results_v2'
const MAX_SAVED = 50
const PALETTE = ['#7FC7B9', '#0F1F1C', '#FFFFFF', '#E4EAE8']

type Saved = { at: string; names: string[] }

function parseSaved(value: unknown): Saved[] {
  let list: unknown = value
  if (typeof value === 'string') {
    try {
      list = value.trim() ? JSON.parse(value) : []
    } catch {
      list = []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .filter((x) => x && typeof x === 'object' && Array.isArray((x as Saved).names) && (x as Saved).names.length)
    .map((x) => ({ at: String((x as Saved).at ?? ''), names: (x as Saved).names.map(String) }))
}

/** وقت محلي بلا منطقة زمنية كما يكتبه Dart (toIso8601String). */
function localIso(d = new Date()) {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}

/** «يوم/شهر/سنة ساعة:دقيقة» كما في التطبيق (_stamp). */
function stamp(at: string) {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return at
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`
}

const esc = (v: string) =>
  v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

export default function Raffle() {
  const { t, dir } = useI18n()
  const store = useStore()
  const qc = useQueryClient()
  const [names, setNames] = useState<string[]>(['', ''])
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<string[]>([])
  const [currentSaved, setCurrentSaved] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [preview, setPreview] = useState<{ title: string; html: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)
  const timer = useRef<number | null>(null)

  const saved = useMemo(() => parseSaved(store.data?.[KEY]), [store.data])
  const entered = names.map((n) => n.trim()).filter(Boolean)
  const wheelNames = entered.length >= 2 ? entered : ['', '']

  const spin = () => {
    if (spinning) return
    if (entered.length < 2) {
      setNotice({ text: t('أدخل اسمين على الأقل لتنفيذ القرعة'), error: true })
      return
    }
    setNotice(null)
    const list = [...entered]
    const winnerIndex = Math.floor(Math.random() * list.length)
    const section = 360 / list.length
    // يقف مؤشر الأعلى على منتصف شريحة الفائز بعد 10–13 دورة.
    const turns = 10 + Math.floor(Math.random() * 4)
    const offset = (360 - (winnerIndex * section + section / 2)) % 360
    const base = rotation - (rotation % 360)
    const target = base + turns * 360 + offset
    setResult([])
    setSpinning(true)
    setRotation(target)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const winner = list[winnerIndex]
      const others = list.filter((_, i) => i !== winnerIndex)
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[others[i], others[j]] = [others[j], others[i]]
      }
      setResult([winner, ...others])
      setCurrentSaved(false)
      setSpinning(false)
    }, 5200)
  }

  const writeSaved = async (next: Saved[]) => {
    await mutateStore(KEY, (current) => ({ t: current?.t ?? 's', v: JSON.stringify(next) }))
    await qc.invalidateQueries({ queryKey: ['store'] })
  }

  const save = async () => {
    if (!result.length || currentSaved) return
    try {
      await writeSaved([{ at: localIso(), names: [...result] }, ...saved].slice(0, MAX_SAVED))
      setCurrentSaved(true)
      setNotice({ text: t('تم حفظ نتيجة القرعة') })
    } catch (e) {
      setNotice({ text: t(String((e as Error)?.message ?? e)), error: true })
    }
  }

  const remove = async (index: number) => {
    setConfirmDelete(null)
    try {
      await writeSaved(saved.filter((_, i) => i !== index))
    } catch (e) {
      setNotice({ text: t(String((e as Error)?.message ?? e)), error: true })
    }
  }

  /** PDF النتيجة كما يبنيه التطبيق (_shareResultPdf). */
  const pdf = (list: string[], at: string) => {
    const rows = list
      .map((n, i) => `<tr${i === 0 ? ' class="win"' : ''}><td>${i + 1}</td><td>${esc(n)}</td></tr>`)
      .join('')
    const html = `<!DOCTYPE html><html dir="${dir}"><head><meta charset="utf-8"><style>
@page{size:A4;margin:15mm 14mm}
body{font-family:Cairo,Tahoma,sans-serif;color:#022E2A;margin:0}
h1{font-size:22px;color:#0A5A50;margin:0 0 4px}
p{color:#5C6B68;font-size:12px;margin:0 0 16px}
table{width:100%;border-collapse:collapse;font-size:14px}
td{border:1px solid #E4EAE8;padding:9px 12px}
td:first-child{width:48px;text-align:center;color:#5C6B68}
tr.win td{background:#E2F2EE;font-weight:bold;color:#0A5A50}
</style></head><body><h1>${esc(t('نتيجة القرعة'))}</h1><p>${esc(stamp(at))}</p><table>${rows}</table></body></html>`
    setPreview({ title: t('نتيجة القرعة'), html })
  }

  const n = wheelNames.length
  const slice = 360 / n
  const gradient = `conic-gradient(${wheelNames.map((_, i) => `${PALETTE[i % PALETTE.length]} ${i * slice}deg ${(i + 1) * slice}deg`).join(', ')})`

  return (
    <div>
      <PageHeader icon={Dices} color="#A6691A" title="القرعة" subtitle="اختيار عشوائي بين الأسماء" />

      {notice && (
        <div
          role="status"
          data-testid="raffle-notice"
          className={`mb-3 rounded-inner px-4 py-3 text-[13px] font-bold ${notice.error ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-brand-dark'}`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <p className="text-[13px] font-bold text-sub">{t('أدخل الأسماء ثم نفّذ القرعة')}</p>
          <div className="mt-3 flex flex-col gap-2">
            {names.map((value, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 text-center text-[13px] font-bold text-muted">{i + 1}</span>
                <input
                  data-testid="raffle-name"
                  dir="auto"
                  value={value}
                  disabled={spinning}
                  onChange={(e) => setNames((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={t('الاسم')}
                  className="h-11 min-w-0 flex-1 rounded-field bg-field px-3 text-[14px] ring-1 ring-line focus:outline-none focus:ring-2 focus:ring-gold"
                />
                <button
                  type="button"
                  aria-label={t('حذف')}
                  disabled={names.length <= 1 || spinning}
                  onClick={() => setNames((list) => list.filter((_, j) => j !== i))}
                  className="grid size-9 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            data-testid="raffle-add"
            disabled={spinning}
            onClick={() => setNames((list) => [...list, ''])}
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-bold text-brand hover:underline"
          >
            <Plus className="size-4" />
            {t('إضافة اسم')}
          </button>
          <button
            type="button"
            data-testid="raffle-draw"
            disabled={spinning}
            onClick={spin}
            className="mt-4 h-12 w-full rounded-field bg-brand text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('تنفيذ القرعة')}
          </button>
        </div>

        <div className="card flex flex-col items-center p-4">
          <div className="relative size-64">
            <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2" aria-hidden>
              <div className="size-0 border-x-[10px] border-t-[16px] border-x-transparent border-t-gold" />
            </div>
            <div
              data-testid="raffle-wheel"
              className="size-64 rounded-full border-4 border-white shadow-lg"
              style={{
                background: gradient,
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? 'transform 5.2s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
              }}
            >
              {entered.length >= 2 &&
                wheelNames.map((name, i) => (
                  <span
                    key={i}
                    className="absolute left-1/2 top-1/2 origin-left whitespace-nowrap text-[11px] font-bold"
                    style={{
                      transform: `rotate(${i * slice + slice / 2 - 90}deg) translateX(34px)`,
                      color: PALETTE[i % PALETTE.length] === '#0F1F1C' ? '#fff' : '#022E2A',
                    }}
                  >
                    {name.length > 14 ? name.slice(0, 13) + '…' : name}
                  </span>
                ))}
            </div>
          </div>

          {result.length > 0 && (
            <div className="mt-4 w-full" data-testid="raffle-result">
              <div className="flex items-center justify-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-brand-dark">
                <Trophy className="size-5" />
                <span className="text-[15px] font-extrabold" dir="auto">
                  {result[0]}
                </span>
              </div>
              <ol className="mt-2 flex flex-col gap-1">
                {result.slice(1).map((name, i) => (
                  <li key={i} className="flex items-center gap-2 text-[13px] text-body">
                    <span className="w-6 text-center text-muted">{i + 2}</span>
                    <span dir="auto">{name}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="raffle-save"
                  disabled={currentSaved}
                  onClick={save}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-field bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
                >
                  <Save className="size-4" />
                  {t(currentSaved ? 'تم الحفظ' : 'حفظ النتيجة')}
                </button>
                <button
                  type="button"
                  data-testid="raffle-pdf"
                  onClick={() => pdf(result, localIso())}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-field bg-white text-[13px] font-extrabold text-brand ring-1 ring-line hover:bg-surface"
                >
                  <FileDown className="size-4" />
                  {t('مشاركة PDF')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <SectionTitle count={saved.length}>{t('النتائج المحفوظة')}</SectionTitle>
      {saved.length === 0 ? (
        <p className="text-[13px] text-muted">{t('لا توجد نتائج محفوظة بعد')}</p>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2" data-testid="raffle-saved">
          {saved.map((item, i) => (
            <div key={`${item.at}-${i}`} className="card p-4" data-testid="raffle-saved-item">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-title">
                    <Trophy className="size-4 text-gold" />
                    <span dir="auto">{item.names[0]}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">{stamp(item.at)}</p>
                  {item.names.length > 1 && (
                    <p dir="auto" className="mt-1 text-[12px] text-sub">
                      {item.names.slice(1).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={t('مشاركة PDF')}
                    title={t('مشاركة PDF')}
                    onClick={() => pdf(item.names, item.at)}
                    className="grid size-9 place-items-center rounded-full text-brand hover:bg-surface"
                  >
                    <FileDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="raffle-saved-delete"
                    aria-label={t('حذف')}
                    title={t('حذف')}
                    onClick={() => setConfirmDelete(i)}
                    className="grid size-9 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              {confirmDelete === i && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-inner bg-danger-soft px-3 py-2">
                  <span className="text-[12.5px] font-bold text-danger">{t('هل تريد حذف هذه النتيجة المحفوظة؟')}</span>
                  <span className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="text-[12.5px] font-bold text-body"
                    >
                      {t('إلغاء')}
                    </button>
                    <button
                      type="button"
                      data-testid="raffle-saved-delete-yes"
                      onClick={() => remove(i)}
                      className="text-[12.5px] font-extrabold text-danger"
                    >
                      {t('حذف')}
                    </button>
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {preview && <HtmlPreview title={preview.title} html={preview.html} onClose={() => setPreview(null)} />}
    </div>
  )
}
