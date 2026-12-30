import { useEffect, useMemo, useRef, useState } from 'react'
import { BadgeCheck, PenLine, Printer, X } from 'lucide-react'
import { cn } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { useStore } from '@/lib/data'
import { signatureStrokes } from '@/lib/lease'
import { signatureSvg } from '@/lib/leasePdf'
import { buildReportHtml, useReportSettings, type ReportDocument } from '@/lib/reports'

/**
 * معاينة التقرير (ReportPreviewScreen): المستند نفسه في التطبيق، والطباعة أو
 * الحفظ PDF من نافذة الطباعة في المتصفح.
 */
export function ReportPreview({ doc, onClose }: { doc: ReportDocument | null; onClose: () => void }) {
  const { t, lang, dir } = useI18n()
  const settings = useReportSettings()
  const store = useStore()
  const frame = useRef<HTMLIFrameElement>(null)
  // خيارات الملف (كالتطبيق): اسم Fundly، وتوقيعي المحفوظ.
  const [showBrand, setShowBrand] = useState(true)
  const [signed, setSigned] = useState(false)
  const [notice, setNotice] = useState('')
  const mySignature = useMemo(
    () => signatureSvg(signatureStrokes(store.data?.['user_signature_strokes_v1'])),
    [store.data],
  )

  const html = useMemo(
    () =>
      doc
        ? buildReportHtml(doc, {
            t,
            lang,
            dir,
            currency: settings.currency,
            hideAmounts: settings.hideAmounts,
            userLogo: settings.userLogo,
            origin: window.location.origin,
            showBrand,
            signatureSvg: signed ? mySignature : '',
          })
        : '',
    [doc, t, lang, dir, settings, showBrand, signed, mySignature],
  )

  useEffect(() => {
    if (!doc) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [doc, onClose])

  if (!doc) return null

  function print() {
    const win = frame.current?.contentWindow
    if (!win) return
    win.focus()
    win.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-page" role="dialog" aria-modal="true">
      <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-body hover:bg-line"
          aria-label={t('commonClose')}
        >
          <X className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p dir="auto" className="truncate text-[15px] font-extrabold text-title">
            {doc.title}
          </p>
          <p className="text-[11px] text-muted">
            {doc.archive ? t('menuArchiveLabel') : t('vocabReport')} · {doc.reference} · {doc.items.length}{' '}
            {t('vocabItems3')}
          </p>
        </div>
        <button
          type="button"
          onClick={print}
          className="flex h-11 shrink-0 items-center gap-2 rounded-field bg-brand px-4 text-[13px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Printer className="size-4" />
          <span>{t('webPrintSavePdf')}</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-4 py-2">
        {(
          [
            ['report-show-brand', 'اسم Fundly على التقرير', BadgeCheck, showBrand, () => setShowBrand((v) => !v)],
            [
              'report-signed',
              'توقيعي',
              PenLine,
              signed,
              () => {
                if (!signed && !mySignature) return setNotice(t('repNoSignature'))
                setNotice('')
                setSigned((v) => !v)
              },
            ],
          ] as const
        ).map(([id, label, Icon, on, toggle]) => (
          <button
            key={id}
            type="button"
            data-testid={id}
            aria-pressed={on}
            onClick={toggle}
            className={cn(
              'flex h-9 items-center gap-1.5 rounded-full border border-brand px-3 text-[12.5px] font-extrabold',
              on ? 'bg-brand text-white' : 'bg-white text-brand',
            )}
          >
            <Icon className="size-4" />
            {t.stored(label)}
          </button>
        ))}
        {notice && <span className="text-[12px] font-bold text-danger">{t.message(notice)}</span>}
      </div>
      <iframe ref={frame} title={doc.title} srcDoc={html} className="min-h-0 w-full flex-1 border-0 bg-[#E9EEED]" />
    </div>
  )
}
