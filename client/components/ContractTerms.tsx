import { useLayoutEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Bold, Gavel, Heading, List, ListOrdered, Loader2, Paperclip, Pencil, X } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { docDisplayName, useStore } from '@/lib/data'
import { cn } from '@/lib/format'
import { errorText } from '@/lib/supabase'
import { uploadDeviceFile } from '@/lib/files'
import {
  addTermsVersion,
  decodeTerms,
  dmyOf,
  TERMS_KEY,
  TERMS_KINDS,
  type TermsKind,
  type TermsVersion,
} from '@/lib/contractTerms'
import { FileButton } from './FileButton'
import { Confirm } from './Confirm'
import { namedFile } from './DocName'
import { PageHeader, Sheet } from './ui'

/** نص الشروط بتنسيقه: **غامق**، وسطر «# » عنوان، و«• » نقطة (ContractTermsText). */
export function TermsText({ text }: { text: string }) {
  const spans = (line: string) =>
    line.split('**').map((part, i) =>
      i % 2 ? (
        <b key={i} className="font-black">
          {part}
        </b>
      ) : (
        <span key={i}>{part}</span>
      ),
    )
  return (
    <div dir="auto" className="text-[13.5px] font-semibold leading-7 text-body">
      {text.split('\n').map((line, i) =>
        !line.trim() ? (
          <div key={i} className="h-2" />
        ) : line.startsWith('# ') ? (
          <p key={i} className="mt-1.5 text-[15px] font-black text-title">
            {spans(line.slice(2))}
          </p>
        ) : (
          <p key={i}>{spans(line)}</p>
        ),
      )}
    </div>
  )
}

/** «الشروط والأحكام» لعقد العقار والمركبات البرية والبحرية بإصدارات (ContractTermsScreen). */
export function ContractTermsPage() {
  const { t } = useI18n()
  const store = useStore()
  const all = decodeTerms(store.data?.[TERMS_KEY])
  const [kind, setKind] = useState<TermsKind>('property')
  const [editing, setEditing] = useState(false)
  const [viewing, setViewing] = useState<TermsVersion | null>(null)
  const [notice, setNotice] = useState('')
  const versions = all[kind]
  const current = versions.length ? versions[versions.length - 1] : null
  const title = TERMS_KINDS.find(([k]) => k === kind)![1]
  return (
    <div>
      <PageHeader icon={Gavel} color="#0A5A50" title={t('astTermsConditions')} />
      {notice && (
        <p className="mb-3 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          {t.message(notice)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {TERMS_KINDS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            data-testid={`terms-kind-${k}`}
            onClick={() => setKind(k)}
            className={cn(
              'h-9 rounded-full px-4 text-[12.5px] font-extrabold',
              kind === k ? 'bg-brand text-white' : 'bg-surface text-body hover:bg-line',
            )}
          >
            {t.stored(label)}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-field bg-surface p-4">
        <p className="text-[15px] font-black text-title">{t.stored(title)}</p>
        <p data-testid="terms-current" className="mt-1 text-[12px] font-extrabold text-brand-mid">
          {current
            ? `${t('persLastUpdated')}: ${dmyOf(current.date)} · ${t('vocabVersion')} ${current.version} (${t('astCurrentlyApproved')})`
            : t('astNoTermsConditionsAdded')}
        </p>
        {current?.text.trim() && (
          <div className="mt-3 rounded-inner bg-white p-3">
            <TermsText text={current.text} />
          </div>
        )}
        {current?.file && (
          <FileButton className="mt-3" file={{ localPath: current.file }} label={docDisplayName(current.file)} />
        )}
        <button
          type="button"
          data-testid="terms-edit"
          onClick={() => setEditing(true)}
          className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-field bg-brand text-[13.5px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Pencil className="size-4" />
          {t('astAddEdit')}
        </button>
        <p className="mt-2 text-[11px] font-semibold leading-5 text-muted">{t('astCurrentlyApprovedVersionPrinted')}</p>
      </div>
      {versions.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-[14px] font-black text-title">{t('astVersionHistory')}</p>
          {[...versions].reverse().map((v) => (
            <div
              key={v.version}
              data-testid={`terms-version-${v.version}`}
              className="mb-2 flex items-center gap-2 rounded-inner border border-line px-3 py-2.5"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-black text-title">
                  {t('vocabVersion')} {v.version}
                </span>
                <span className="block text-[11.5px] font-bold text-body">{dmyOf(v.date)}</span>
              </span>
              <span className={cn('text-[11.5px] font-black', v === current ? 'text-brand-mid' : 'text-muted')}>
                {v === current ? t('astCurrentlyApproved') : t('astPrevious')}
              </span>
              <button
                type="button"
                onClick={() => setViewing(v)}
                className="px-2 text-[12.5px] font-extrabold text-brand"
              >
                {t('astView')}
              </button>
            </div>
          ))}
        </div>
      )}
      <Sheet open={!!viewing} onClose={() => setViewing(null)}>
        {viewing && (
          <div>
            <p className="text-[16px] font-black text-title">
              {t('vocabVersion')} {viewing.version} · {dmyOf(viewing.date)}
            </p>
            <p className={cn('mt-1 text-[12px] font-extrabold', viewing === current ? 'text-brand-mid' : 'text-muted')}>
              {viewing === current ? t('astCurrentlyApproved') : t('astPrevious')}
            </p>
            <div className="mt-3">
              <TermsText text={viewing.text} />
            </div>
            {viewing.file && (
              <FileButton className="mt-3" file={{ localPath: viewing.file }} label={docDisplayName(viewing.file)} />
            )}
          </div>
        )}
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)}>
        {editing && (
          <TermsEditor
            kind={kind}
            current={current}
            onSaved={(v) => {
              setEditing(false)
              setNotice(`${t('vocabChangesSavedVersion')} ${v.version} ${t('astCurrentlyApproved')}`)
              window.setTimeout(() => setNotice(''), 4000)
            }}
          />
        )}
      </Sheet>
    </div>
  )
}

function TermsEditor({
  kind,
  current,
  onSaved,
}: {
  kind: TermsKind
  current: TermsVersion | null
  onSaved: (v: TermsVersion) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const area = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(current?.text ?? '')
  const [file, setFile] = useState(current?.file ?? '')
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const next = (current?.version ?? 0) + 1

  // المؤشر بعد التنسيق يُضبط بعد رسم النص الجديد مباشرة.
  const pending = useRef<[number, number] | null>(null)
  useLayoutEffect(() => {
    if (!pending.current || !area.current) return
    area.current.focus()
    area.current.setSelectionRange(pending.current[0], pending.current[1])
    pending.current = null
  }, [text])
  const apply = (value: string, cursor: number, end = cursor) => {
    pending.current = [cursor, end]
    setText(value)
  }
  const bold = () => {
    const el = area.current!
    const [a, b] = [el.selectionStart, el.selectionEnd]
    const picked = text.slice(a, b)
    apply(text.slice(0, a) + `**${picked}**` + text.slice(b), picked ? a : a + 2, picked ? b + 4 : a + 2)
  }
  const prefix = (make: (lineStart: number) => string) => {
    const el = area.current!
    const pos = el.selectionStart
    const start = text.lastIndexOf('\n', pos - 1) + 1
    const p = make(start)
    if (text.slice(start).startsWith(p))
      apply(text.slice(0, start) + text.slice(start + p.length), Math.max(start, pos - p.length))
    else apply(text.slice(0, start) + p + text.slice(start), pos + p.length)
  }
  // رقم السطر التالي: بعد آخر «N. » فوقه.
  const numberFor = (start: number) => {
    const above =
      text
        .slice(0, Math.max(0, start - 1))
        .split('\n')
        .pop() ?? ''
    const m = /^(\d+)\. /.exec(above)
    return `${m ? Number(m[1]) + 1 : 1}. `
  }

  async function pick(f: File | undefined) {
    const named = await namedFile(f)
    if (!named) return
    setUploading(true)
    setError('')
    try {
      setFile(await uploadDeviceFile(named))
    } catch (e) {
      setError(errorText(e) || t('webFileUploadFailed'))
    } finally {
      setUploading(false)
    }
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      const v = await addTermsVersion(kind, text, file)
      await qc.invalidateQueries({ queryKey: ['store'] })
      setConfirming(false)
      onSaved(v)
    } catch (e) {
      setError(errorText(e) || t('vocabCouldntSaveCheckInternet'))
    } finally {
      setBusy(false)
    }
  }

  const tool = (label: string, Icon: typeof Bold, onClick: () => void, testid?: string) => (
    // mousedown بلا أثر: يبقى المؤشر والتحديد في خانة الكتابة.
    <button
      type="button"
      title={t.stored(label)}
      aria-label={t.stored(label)}
      data-testid={testid}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-inner text-brand hover:bg-white"
    >
      <Icon className="size-[18px]" />
    </button>
  )

  return (
    <div>
      <p className="text-[18px] font-extrabold text-title">{t.stored(TERMS_KINDS.find(([k]) => k === kind)![1])}</p>
      <div className="mt-3 flex items-center gap-1 rounded-inner bg-surface p-1">
        {tool('غامق', Bold, bold, 'terms-bold')}
        {tool('عنوان', Heading, () => prefix(() => '# '))}
        {tool('نقاط', List, () => prefix(() => '• '))}
        {tool('ترقيم', ListOrdered, () => prefix(numberFor))}
        <span className="flex-1" />
        {tool('إرفاق ملف', Paperclip, () => fileRef.current?.click())}
        <input ref={fileRef} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      <textarea
        ref={area}
        dir="auto"
        data-testid="terms-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('astWriteTermsConditions')}
        className="mt-2 min-h-72 w-full rounded-field bg-field p-3 text-[14px] leading-7 text-title outline-none focus:ring-1 focus:ring-gold"
      />
      {(file || uploading) && (
        <div className="mt-2 flex items-center gap-2 text-[12.5px] font-extrabold text-title">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4 text-brand" />}
          <span className="min-w-0 flex-1 truncate">{uploading ? t('vocabUploading') : docDisplayName(file)}</span>
          {!uploading && (
            <button type="button" aria-label={t('commonDelete')} onClick={() => setFile('')} className="text-danger">
              <X className="size-4" />
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <button
        type="button"
        data-testid="terms-save"
        disabled={uploading}
        onClick={() => {
          if (!text.trim() && !file) return setError(t('astWriteTermsConditionsAttach'))
          setError('')
          setConfirming(true)
        }}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-field bg-brand text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {t('profSaveChanges')}
      </button>
      <Confirm
        open={confirming}
        title={t('profSaveChanges')}
        message={`${t('vocabVersion2')} ${next} ${t('vocabSavedBecomeCurrentlyApproved')}`}
        confirmLabel={t('profSaveChanges')}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}
