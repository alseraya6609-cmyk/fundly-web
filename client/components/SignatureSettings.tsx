// التوقيع والختم في الإعدادات (نُقلا من pages/Settings.tsx).

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Eraser, Image as ImageIcon, Loader2, PenLine, Stamp, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useStore } from '@/lib/data'
import {
  PAD_HEIGHT,
  PAD_WIDTH,
  imageSrc,
  imageToBase64,
  saveLogo,
  saveSignature,
  saveStamp,
  type Point,
} from '@/lib/settingsWrite'
import { signatureStrokes } from '@/lib/lease'
import { Confirm } from '@/components/Confirm'
import { PageHeader } from '@/components/ui'
import { messageOf, useRefresh, Notice } from '@/components/SettingsParts'

// ======================= التوقيع والختم والشعار =======================

export function SignatureSettings() {
  const { t } = useI18n()
  const store = useStore()
  const refresh = useRefresh()
  const d = store.data ?? {}
  const savedStrokes = useMemo(() => signatureStrokes(d['user_signature_strokes_v1']) as Point[][], [d])
  const savedStamp = String(d['user_stamp_image_v1'] ?? '')
  const savedLogo = String(d['user_logo_image_v1'] ?? '')
  const [strokes, setStrokes] = useState<Point[][] | null>(null)
  const [stamp, setStamp] = useState<string | null>(null)
  const [logo, setLogo] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const pad = useRef<HTMLDivElement>(null)
  const drawing = useRef(false)
  const stampRef = useRef<HTMLInputElement>(null)
  const logoRef = useRef<HTMLInputElement>(null)
  const lines = strokes ?? savedStrokes
  const stampNow = stamp ?? savedStamp
  const logoNow = logo ?? savedLogo
  const changed = strokes !== null || stamp !== null || logo !== null
  // نقاط بمقياس لوحة التطبيق (عرض PAD_WIDTH) لتُعرض هناك كما رُسمت.
  const point = (e: React.PointerEvent): Point => {
    const rect = pad.current!.getBoundingClientRect()
    const k = PAD_WIDTH / rect.width
    return [
      Math.max(0, Math.min(PAD_WIDTH, (e.clientX - rect.left) * k)),
      Math.max(0, Math.min(PAD_HEIGHT, (e.clientY - rect.top) * k)),
    ]
  }
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true)
    setNotice(null)
    try {
      await fn()
      await refresh()
      setNotice({ text: message, tone: 'ok' })
    } catch (e) {
      setNotice({ text: messageOf(e), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  async function pick(file: File | undefined, set: (v: string) => void, quality: number) {
    if (!file) return
    try {
      set(await imageToBase64(file, 900, quality))
    } catch (e) {
      setNotice({ text: messageOf(e), tone: 'error' })
    }
  }
  const box = (title: string, hint: string, children: ReactNode, Icon: LucideIcon) => (
    <div className="card mb-3 p-4">
      <p className="flex items-center gap-2 text-[15px] font-extrabold text-title">
        <Icon className="size-5 text-brand" />
        {t(title)}
      </p>
      <p className="mt-1 text-[12px] leading-relaxed text-sub">{t(hint)}</p>
      <div className="mt-3">{children}</div>
    </div>
  )
  const renderSignatureBox = () =>
    box(
      'التوقيع الإلكتروني',
      'ارسم توقيعك داخل المساحة، وارفع صورة ختمك أسفلها. يبقيان محفوظين حتى تستخدمهما في نموذج أو مستند تختاره أنت.',
      <>
        <div
          ref={pad}
          data-testid="signature-pad"
          className="relative w-full max-w-[520px] touch-none select-none overflow-hidden rounded-inner border border-line bg-white"
          style={{ aspectRatio: `${PAD_WIDTH} / ${PAD_HEIGHT}` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drawing.current = true
            setStrokes([...lines, [point(e)]])
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return
            const p = point(e)
            setStrokes((x) => {
              const cur = x ?? []
              if (!cur.length) return cur
              return [...cur.slice(0, -1), [...cur[cur.length - 1], p]]
            })
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        >
          {lines.length === 0 && (
            <span className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] font-bold text-muted">
              <span className="flex items-center gap-2">
                <PenLine className="size-4" />
                {t('ارسم توقيعك هنا')}
              </span>
            </span>
          )}
          <svg viewBox={`0 0 ${PAD_WIDTH} ${PAD_HEIGHT}`} className="absolute inset-0 size-full">
            {lines.map((st, i) =>
              st.length === 1 ? (
                <circle key={i} cx={st[0][0]} cy={st[0][1]} r={1.6} fill="#0F2420" />
              ) : (
                <polyline
                  key={i}
                  points={st.map(([x, y]) => `${x},${y}`).join(' ')}
                  fill="none"
                  stroke="#0F2420"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ),
            )}
          </svg>
        </div>
        <button
          type="button"
          disabled={!lines.length}
          onClick={() => setStrokes([])}
          className="mt-2 flex items-center gap-1.5 text-[12.5px] font-bold text-danger disabled:opacity-40"
        >
          <Eraser className="size-4" />
          {t('مسح التوقيع')}
        </button>
      </>,
      PenLine,
    )
  return (
    <div>
      <PageHeader icon={PenLine} color="#0A5A50" title="التوقيع الإلكتروني والختم الإلكتروني" />
      {notice && <Notice text={notice.text} tone={notice.tone} />}
      {renderSignatureBox()}
      {box(
        'الختم الإلكتروني',
        'أضف صورة ختمك أو ارفعها من المعرض، ثم احفظها لتظهر مع التوقيع في المستندات.',
        <>
          <button
            type="button"
            onClick={() => stampRef.current?.click()}
            className="grid h-36 w-full max-w-[520px] place-items-center rounded-inner border-2 border-dashed border-line bg-white hover:border-brand"
          >
            {stampNow ? (
              <img src={imageSrc(stampNow)} alt="" className="max-h-32 object-contain" />
            ) : (
              <span className="flex items-center gap-2 text-[13px] font-bold text-muted">
                <Stamp className="size-5" />
                {t('اضغط لإضافة أو رفع صورة الختم')}
              </span>
            )}
          </button>
          <input
            ref={stampRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => (pick(e.target.files?.[0], setStamp, 0.88), (e.target.value = ''))}
          />
          {stampNow && (
            <div className="mt-2 flex gap-4 text-[12.5px] font-bold">
              <button type="button" onClick={() => stampRef.current?.click()} className="text-brand">
                {t('استبدال صورة الختم')}
              </button>
              <button type="button" onClick={() => setStamp('')} className="text-danger">
                {t('حذف الختم')}
              </button>
            </div>
          )}
        </>,
        Stamp,
      )}
      {box(
        'الشعار (لوجو)',
        'يظهر في منتصف أعلى الصفحة الأولى من المستندات والتقارير.',
        <>
          <button
            type="button"
            onClick={() => logoRef.current?.click()}
            className="grid h-36 w-full max-w-[520px] place-items-center rounded-inner border-2 border-dashed border-line bg-white hover:border-brand"
          >
            {logoNow ? (
              <img src={imageSrc(logoNow)} alt="" className="max-h-32 object-contain" />
            ) : (
              <span className="flex items-center gap-2 text-[13px] font-bold text-muted">
                <ImageIcon className="size-5" />
                {t('اضغط لإضافة الشعار')}
              </span>
            )}
          </button>
          <input
            ref={logoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => (pick(e.target.files?.[0], setLogo, 0.92), (e.target.value = ''))}
          />
          {logoNow && (
            <button type="button" onClick={() => setLogo('')} className="mt-2 text-[12.5px] font-bold text-danger">
              {t('حذف الشعار')}
            </button>
          )}
        </>,
        ImageIcon,
      )}
      <button
        type="button"
        disabled={!changed || busy}
        onClick={() => setConfirm(true)}
        className="flex h-13 w-full items-center justify-center gap-2 rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {busy && <Loader2 className="size-4 animate-spin" />}
        {t('حفظ التوقيع والختم')}
      </button>
      <Confirm
        open={confirm}
        title="حفظ التوقيع والختم"
        message={t('سيتم حفظ التوقيع والختم واستعمالهما في المستندات. تأكيد؟')}
        confirmLabel="تأكيد"
        busy={busy}
        onConfirm={async () => {
          await run(async () => {
            if (strokes !== null) await saveSignature(strokes)
            if (stamp !== null && stamp !== savedStamp) await saveStamp(stamp)
            if (logo !== null && logo !== savedLogo) await saveLogo(logo)
            setStrokes(null)
            setStamp(null)
            setLogo(null)
          }, 'تم حفظ التوقيع والختم')
          setConfirm(false)
        }}
        onCancel={() => setConfirm(false)}
      />
    </div>
  )
}
