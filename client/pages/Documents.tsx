import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Car,
  FileImage,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  LayoutGrid,
  FolderPlus,
  MoreHorizontal,
  Plus,
  StickyNote,
  Upload,
  Store,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import {
  DOC_MODULES,
  daysLeft,
  hasFile,
  isExpired,
  isExpiringSoon,
  needsFollowup,
  parseDate,
  useDocuments,
  type AppDocument,
  type GeneralDoc,
} from '@/lib/documents'
import { cn, date, matches } from '@/lib/format'
import { Chevron, Chip, Empty, IconBadge, Loading, PageHeader, SearchField, SectionTitle, Sheet } from '@/components/ui'
import { useQueryClient } from '@tanstack/react-query'
import {
  NOTES_FOLDER_ID,
  addGeneralItem,
  copyFileToGeneral,
  copyGeneralItems,
  descendantsOf,
  moveGeneralItems,
} from '@/lib/generalDocsWrite'
import { useAssets, usePeople, useShared } from '@/lib/data'
import { FileError, uploadDeviceFile } from '@/lib/files'
import { namedFile } from '@/components/DocName'
import { errorText } from '@/lib/supabase'
import { docDisplayName } from '@/lib/data'
import { FileButton } from '@/components/FileButton'

const MODULE_LOOK: Record<string, { icon: LucideIcon; color: string; label: string; page: string }> = {
  'الالتزامات الشخصية': { icon: UserRound, color: '#0A5A50', label: 'أنا', page: 'personal' },
  'الالتزامات المشتركة': { icon: UsersRound, color: '#2B8CB0', label: 'الالتزامات المشتركة', page: 'shared' },
  'الأفراد والجهات': { icon: Users, color: '#6B6FC7', label: 'الأفراد والجهات', page: 'people' },
  العقارات: { icon: Building2, color: '#D9902A', label: 'العقارات', page: 'assets' },
  'الأنشطة التجارية': { icon: Store, color: '#CE8422', label: 'الأنشطة التجارية', page: 'assets' },
  'المركبات ووسائل النقل': { icon: Car, color: '#0E7161', label: 'المركبات ووسائل النقل', page: 'assets' },
}

/** حالة المستند بلون التطبيق: منتهٍ بالأحمر، قريب بالبرتقالي. */
function ExpiryBadge({ doc }: { doc: AppDocument }) {
  const { t } = useI18n()
  if (!doc.expiry) return null
  const left = daysLeft(doc.expiry) ?? 0
  if (isExpired(doc))
    return (
      <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger">
        {t('delStatusEnded')}
      </span>
    )
  if (isExpiringSoon(doc))
    return (
      <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-bold text-gold-dark">
        {left === 0 ? t('calExpiresToday') : `${t('vocabExpiresWithin')} ${left} ${t('astDay')}`}
      </span>
    )
  return (
    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">{t('vocabValid')}</span>
  )
}

const PERSONAL = 'الالتزامات الشخصية'
const PEOPLE = 'الأفراد والجهات'

export default function Documents() {
  const { t } = useI18n()
  const { hidden } = useSession()
  const { loading, docs, general } = useDocuments()
  const [module, setModule] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [onlyFollowup, setOnlyFollowup] = useState(false)
  const [folder, setFolder] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)

  const visibleModules = DOC_MODULES.filter((m) => !moduleHidden(hidden, MODULE_LOOK[m].page))
  const visibleDocs = docs.filter((d) => visibleModules.includes(d.module as (typeof DOC_MODULES)[number]))
  // «أنا» (الالتزامات الشخصية) قسم داخل «الأشخاص» بدل مربع مستقل.
  const meInPeople = visibleModules.includes(PEOPLE) && visibleModules.includes(PERSONAL)
  const inModule = (d: AppDocument, m: string) =>
    d.module === m || (meInPeople && m === PEOPLE && d.module === PERSONAL)
  const tiles = visibleModules.filter((m) => !(meInPeople && m === PERSONAL))
  const followups = visibleDocs.filter(needsFollowup).length

  const list = useMemo(
    () =>
      visibleDocs
        .filter((d) => (!module || inModule(d, module)) && (!onlyFollowup || needsFollowup(d)))
        .filter((d) => matches(search, d.title, d.owner, d.group, d.number, d.section))
        .sort((a, b) => (a.expiry?.getTime() ?? Infinity) - (b.expiry?.getTime() ?? Infinity)),
    [visibleDocs, module, onlyFollowup, search],
  )

  const sections = useMemo(() => {
    const map = new Map<string, AppDocument[]>()
    for (const d of list) {
      const key = module ? (module === PEOPLE && d.module === PERSONAL ? 'أنا' : d.section) : d.module
      map.set(key, [...(map.get(key) ?? []), d])
    }
    // «أنا» أولًا داخل «الأشخاص».
    return [...map.entries()].sort(([a], [b]) => Number(b === 'أنا') - Number(a === 'أنا'))
  }, [list, module])

  const browsing = !module && !search.trim() && !onlyFollowup

  return (
    <div>
      <PageHeader
        icon={FileText}
        color="#0A5A50"
        title={t('navDocuments')}
        subtitle={t('docAllDocumentsOrganizedSection')}
        back={false}
      />

      {browsing && (
        <div className="relative mb-4 overflow-hidden rounded-card bg-brand px-5 py-5 text-white">
          <div className="absolute -end-10 -top-10 size-32 rounded-full bg-white/5" />
          <div className="relative flex items-center gap-3">
            <FolderOpen className="size-9 shrink-0" />
            <div>
              <p className="text-[18px] font-extrabold">{t('docAllDocumentsOnePlace')}</p>
              <p className="text-[12px] text-white/75">{t('docAllDocumentsOrganizedSection')}</p>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          data-testid="docs-notice"
          className={`mb-3 rounded-inner px-4 py-3 text-[13px] font-bold ${notice.error ? 'bg-danger-soft text-danger' : 'bg-brand-soft text-brand-dark'}`}
        >
          {notice.text}
        </div>
      )}
      <SearchField value={search} onChange={setSearch} placeholder={t('commonSearch')} />

      <div className="mt-4 flex flex-wrap gap-2">
        <Chip
          active={!onlyFollowup}
          label={t('commonAll')}
          icon={LayoutGrid}
          count={visibleDocs.length}
          onClick={() => setOnlyFollowup(false)}
        />
        <Chip
          active={onlyFollowup}
          label={t('homeFollowDocs')}
          icon={FileText}
          count={followups}
          onClick={() => setOnlyFollowup(true)}
        />
      </div>

      {loading ? (
        <Loading />
      ) : browsing ? (
        <>
          <SectionTitle>{t('filterModules')}</SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {tiles.map((m) => {
              const look = MODULE_LOOK[m]
              const n = visibleDocs.filter((d) => inModule(d, m)).length
              const late = visibleDocs.filter((d) => inModule(d, m) && needsFollowup(d)).length
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModule(m)}
                  className="card flex items-center gap-3 p-4 text-start hover:bg-line/70"
                >
                  <IconBadge icon={look.icon} color={look.color} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-extrabold leading-snug text-title">{t.stored(look.label)}</p>
                    <p className="text-[11px] text-muted">
                      {n} {t('shrDocument')}
                      {late ? (
                        <span className="ms-1 font-bold text-gold-dark">
                          · {late} {t('vocabNeedsFollowUp')}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
          <GeneralDocs items={general} folder={folder} setFolder={setFolder} onNotice={setNotice} />
        </>
      ) : (
        <>
          {module && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setModule(null)}
                className="text-[13px] font-bold text-brand underline"
              >
                {t('vocabAllSections')}
              </button>
              <Chevron className="size-4" />
              <span className="text-[13px] font-extrabold text-title">{t.stored(MODULE_LOOK[module].label)}</span>
            </div>
          )}
          {sections.length === 0 ? (
            <div className="mt-6">
              <Empty icon={FileText} text={search ? t('vocabNoMatchingResults') : t('docNoDocuments')} />
            </div>
          ) : (
            sections.map(([section, items]) => (
              <div key={section}>
                <SectionTitle count={items.length}>
                  {t.stored(module ? section : (MODULE_LOOK[section]?.label ?? section))}
                </SectionTitle>
                <div className="grid gap-2 lg:grid-cols-2">
                  {items.map((d) => (
                    <DocCard key={d.key} doc={d} general={general} onNotice={setNotice} />
                  ))}
                </div>
              </div>
            ))
          )}
        </>
      )}
      {/* «+ إضافة» زر عائم أسفل يسار الصفحة: في الصفحة الرئيسية للمستندات
          مجلد/ملف/ملاحظة في «عام»، وداخل قسم «إضافة مستند» بنموذج القسم نفسه. */}
      <DocsAddButton module={browsing ? null : module} folder={folder} onNotice={setNotice} />
    </div>
  )
}

const ASSET_CATEGORY: Record<string, string[]> = {
  العقارات: ['real_estate', 'project'],
  'الأنشطة التجارية': ['business', 'activity'],
  'المركبات ووسائل النقل': ['equipment'],
}

function DocsAddButton({
  module,
  folder,
  onNotice,
}: {
  module: string | null
  folder: string | null
  onNotice: (n: { text: string; error?: boolean }) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const people = usePeople()
  const shared = useShared()
  const assets = useAssets()
  const [menu, setMenu] = useState(false)
  const [naming, setNaming] = useState<'folder' | 'note' | null>(null)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [picking, setPicking] = useState(false)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const done = async (message: string) => {
    await qc.invalidateQueries({ queryKey: ['store'] })
    onNotice({ text: t.message(message) })
  }
  const fail = (e: unknown) =>
    onNotice({ text: e instanceof FileError ? t.stored(e.message) : t.stored(errorText(e)), error: true })

  async function upload(file: File | undefined) {
    const named = await namedFile(file)
    if (!named) return
    setBusy(true)
    try {
      const stored = await uploadDeviceFile(named)
      const image = /^image\//.test(named.type) || /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(named.name)
      await addGeneralItem({
        type: image ? 'image' : 'file',
        name: named.name.replace(/\.[^.]+$/, ''),
        path: stored,
        parentId: folder,
      })
      await done('تمت الإضافة')
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  async function saveNamed() {
    const kind = naming
    if (!kind) return
    setBusy(true)
    try {
      await addGeneralItem({ type: kind, name, text, parentId: folder })
      setNaming(null)
      await done(kind === 'note' ? 'تم حفظ الملاحظة في مجلد «ملاحظات»' : 'تمت الإضافة')
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  // «إضافة مستند» داخل قسم: العنصر ثم نموذج المستند في صفحة قسمه (كالتطبيق).
  type Target = { key: string; label: string; sub: string; to: string }
  const targets: Target[] = useMemo(() => {
    if (!module) return []
    if (module === PERSONAL) return []
    if (module === PEOPLE) {
      const out: Target[] = [
        { key: 'me', label: 'أنا', sub: 'مستند شخصي', to: `/me?add=${encodeURIComponent('مستند')}` },
      ]
      ;(people.data ?? []).forEach((p, i) =>
        out.push({
          key: `p${i}`,
          label: p.fullName,
          sub: p.roleTitle || p.categoryName || '',
          to: `/people?open=${i}&doc=1`,
        }),
      )
      return out
    }
    if (module === 'الالتزامات المشتركة')
      return (shared.data ?? []).map((e) => ({
        key: e.id,
        label: e.title,
        sub: e.entry_type,
        to: `/shared?open=${encodeURIComponent(e.id)}&doc=1`,
      }))
    const cats = ASSET_CATEGORY[module] ?? []
    return (assets.data ?? [])
      .filter((a) => a.id && cats.includes(a.category))
      .map((a) => ({
        key: a.id!,
        label: a.title,
        sub: a.sub_type ?? '',
        to: `/assets?open=${encodeURIComponent(a.id!)}&doc=1`,
      }))
  }, [module, people.data, shared.data, assets.data])

  const press = () => {
    if (!module) return setMenu(true)
    if (module === PERSONAL) return navigate(`/me?add=${encodeURIComponent('مستند')}`)
    setSearch('')
    setPicking(true)
  }
  const shownTargets = targets.filter((x) => matches(search, x.label, x.sub))

  return (
    <>
      <button
        type="button"
        data-testid="general-docs-add"
        disabled={busy}
        onClick={press}
        // أسفل يسار الصفحة (فوق الشريط السفلي في الجوال).
        className="fixed bottom-24 left-4 z-30 flex h-12 items-center gap-1.5 rounded-full bg-brand px-5 text-[14px] font-extrabold text-white shadow-lg hover:bg-brand-dark disabled:opacity-60 print:hidden lg:bottom-8 lg:left-8"
      >
        <Plus className="size-5" />
        {module ? t('docAddDocument') : t('commonAdd')}
      </button>
      <input
        ref={fileInput}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void upload(file)
        }}
      />
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <p className="text-[18px] font-extrabold text-title">{t('commonAdd')}</p>
        <div className="mt-3">
          {(
            [
              ['folder', 'مجلد', FolderPlus],
              ['file', 'ملف أو صورة', Upload],
              ['note', 'ملاحظة', StickyNote],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              data-testid={`general-add-${key}`}
              onClick={() => {
                setMenu(false)
                if (key === 'file') return fileInput.current?.click()
                setName('')
                setText('')
                setNaming(key)
              }}
              className="flex w-full items-center gap-3 border-b border-line py-3 text-start text-[14px] font-bold text-title last:border-b-0 hover:bg-surface/60"
            >
              <Icon className="size-5 text-brand" />
              {t.stored(label)}
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet open={!!naming} onClose={() => setNaming(null)}>
        <p className="text-[17px] font-extrabold text-title">
          {naming === 'note' ? t('astNote') : t('vocabNewFolder')}
        </p>
        <input
          autoFocus
          data-testid="general-add-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={naming === 'note' ? t('delInFieldTitle') : t('webFolderName')}
          className="mt-3 h-12 w-full rounded-field border border-line bg-field px-3 text-[14px] text-title outline-none focus:border-brand"
        />
        {naming === 'note' && (
          <textarea
            data-testid="general-add-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder={t('webWriteNote')}
            className="mt-3 w-full rounded-field border border-line bg-field p-3 text-[14px] text-title outline-none focus:border-brand"
          />
        )}
        <button
          type="button"
          data-testid="general-add-save"
          disabled={busy}
          onClick={saveNamed}
          className="mt-4 h-12 w-full rounded-field bg-brand text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('commonSave')}
        </button>
      </Sheet>
      <Sheet open={picking} onClose={() => setPicking(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('docWhereAddDocument')}</p>
        <div className="mt-3">
          <SearchField value={search} onChange={setSearch} placeholder={t('commonSearch')} />
        </div>
        <div className="mt-2 max-h-[50vh] overflow-y-auto">
          {shownTargets.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">{t('vocabNoItemsSection')}</p>
          ) : (
            shownTargets.map((x) => (
              <button
                key={x.key}
                type="button"
                data-testid="docs-add-target"
                onClick={() => {
                  setPicking(false)
                  navigate(x.to)
                }}
                className="flex w-full items-center gap-3 border-b border-line py-3 text-start last:border-b-0 hover:bg-surface/60"
              >
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate text-[14px] font-extrabold text-title">
                    {x.label}
                  </span>
                  {x.sub && <span className="block truncate text-[11.5px] text-muted">{t.stored(x.sub)}</span>}
                </span>
                <Chevron className="size-4" />
              </button>
            ))
          )}
        </div>
      </Sheet>
    </>
  )
}

function DocCard({
  doc,
  general,
  onNotice,
}: {
  doc: AppDocument
  general: GeneralDoc[]
  onNotice: (n: { text: string; error?: boolean }) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [picking, setPicking] = useState(false)
  const look = MODULE_LOOK[doc.module]
  const saveTo = async (target: string | null, path: string) => {
    setPicking(false)
    try {
      const fromFile = docDisplayName(doc.localPath || doc.path || '')
      await copyFileToGeneral(
        { bucket: doc.bucket, path: doc.path, localPath: doc.localPath },
        doc.title || fromFile,
        target,
      )
      await qc.invalidateQueries({ queryKey: ['store'] })
      onNotice({ text: `${t('vocabSaved2')} «${path}»` })
    } catch (e) {
      onNotice({ text: t.stored(String((e as Error)?.message ?? e)), error: true })
    }
  }
  return (
    <div className="card flex items-start gap-3 p-4">
      <IconBadge icon={FileText} color={look?.color ?? '#0A5A50'} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p dir="auto" className="break-words text-[14px] font-extrabold text-title">
            {doc.title}
          </p>
          <ExpiryBadge doc={doc} />
        </div>
        <p className="mt-0.5 text-[12px] font-bold" style={{ color: look?.color }}>
          {t.stored(doc.group)}
        </p>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-muted">
          {doc.owner && <span dir="auto">{doc.owner}</span>}
          {doc.number && (
            <span>
              {t('vocabNumber2')}: <span className="ltr">{doc.number}</span>
            </span>
          )}
          {doc.expiry && (
            <span>
              {t('calExpiryDate')}: {date(doc.expiry)}
            </span>
          )}
        </div>
        {hasFile(doc) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <FileButton file={{ bucket: doc.bucket, path: doc.path, localPath: doc.localPath }} />
            <button
              type="button"
              data-testid="doc-save-to-folder"
              onClick={() => setPicking(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[12px] font-bold text-brand ring-1 ring-line hover:bg-brand-soft"
            >
              <FolderInput className="size-4" />
              {t('docSaveFolder')}
            </button>
          </div>
        )}
      </div>
      <FolderPicker
        open={picking}
        title={t('docSaveFolder')}
        action="حفظ هنا"
        items={general}
        exclude={new Set()}
        onClose={() => setPicking(false)}
        onPick={saveTo}
      />
    </div>
  )
}

/**
 * اختيار المجلد كتطبيقات الملفات (_pickFolder): يبدأ من «عام» ويدخل المجلدات
 * واحدًا واحدًا مع «رجوع» والمسار أعلاه، ثم زر الإجراء في المكان الحالي.
 */
function FolderPicker({
  open,
  title,
  action,
  items,
  exclude,
  onClose,
  onPick,
}: {
  open: boolean
  title: string
  action: string
  items: GeneralDoc[]
  exclude: Set<string>
  onClose: () => void
  onPick: (id: string | null, path: string) => void
}) {
  const { t } = useI18n()
  const [current, setCurrent] = useState<string | null>(null)
  const pathOf = (id: string | null) => {
    const names: string[] = []
    let at = id
    for (let guard = 0; at && guard < 50; guard++) {
      const f = items.find((i) => i.id === at)
      if (!f) break
      names.unshift(t.stored(f.name))
      at = f.parentId ?? null
    }
    return [t('vocabGeneral'), ...names].join(' › ')
  }
  const folders = items.filter((i) => i.type === 'folder' && (i.parentId ?? null) === current && !exclude.has(i.id))
  const close = () => {
    setCurrent(null)
    onClose()
  }
  return (
    <Sheet open={open} onClose={close}>
      <div data-testid="folder-picker">
        <p className="text-[17px] font-extrabold text-title">{t.stored(title)}</p>
        <div className="mt-2 flex items-center gap-2 text-[12.5px] font-bold text-sub">
          {current && (
            <button
              type="button"
              data-testid="folder-picker-back"
              onClick={() => setCurrent(items.find((i) => i.id === current)?.parentId ?? null)}
              className="text-brand underline"
            >
              {t('commonBack')}
            </button>
          )}
          <span dir="auto" data-testid="folder-picker-path">
            {pathOf(current)}
          </span>
        </div>
        <div className="mt-3 max-h-[45vh] overflow-y-auto">
          {folders.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">{t('webNoFolders')}</p>
          ) : (
            folders.map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid="folder-picker-item"
                onClick={() => setCurrent(f.id)}
                className="flex w-full items-center gap-3 border-b border-line py-3 text-start last:border-b-0 hover:bg-surface/60"
              >
                <Folder className="size-7 shrink-0" style={{ color: '#CE8422' }} fill="#F2A93F" strokeWidth={1.2} />
                <span dir="auto" className="min-w-0 flex-1 truncate text-[14px] font-bold text-title">
                  {t.stored(f.name)}
                </span>
                <Chevron className="size-4" />
              </button>
            ))
          )}
        </div>
        <button
          type="button"
          data-testid="folder-picker-confirm"
          onClick={() => {
            const at = current
            setCurrent(null)
            onPick(at, pathOf(at))
          }}
          className="mt-4 h-12 w-full rounded-field bg-brand text-[15px] font-extrabold text-white hover:bg-brand-dark"
        >
          {t.stored(action)}
        </button>
      </div>
    </Sheet>
  )
}

/** «عام»: مجلدات وملفات وملاحظات أضافها المستخدم في التطبيق. */
function GeneralDocs({
  items,
  folder,
  setFolder,
  onNotice,
}: {
  items: GeneralDoc[]
  folder: string | null
  setFolder: (id: string | null) => void
  onNotice: (n: { text: string; error?: boolean }) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  // «•••» على العنصر: نقل أو نسخ (مجلد «ملاحظات» ثابت فلا خيارات له).
  const [menuFor, setMenuFor] = useState<GeneralDoc | null>(null)
  const [mode, setMode] = useState<'move' | 'copy' | null>(null)
  const [target, setTarget] = useState<GeneralDoc | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (dest: string | null, path: string) => {
    const item = target
    setMode(null)
    setTarget(null)
    if (!item) return
    setBusy(true)
    try {
      if (mode === 'move') await moveGeneralItems([item.id], dest)
      else await copyGeneralItems([item.id], dest, t('vocabCopy2'))
      await qc.invalidateQueries({ queryKey: ['store'] })
      onNotice({ text: `${mode === 'move' ? t('vocabMoved') : t('vocabCopied')} «${path}»` })
    } catch (e) {
      onNotice({ text: t.stored(String((e as Error)?.message ?? e)), error: true })
    } finally {
      setBusy(false)
    }
  }
  // سحب عنصر وإفلاته على مجلد يُدخله فيه؛ والضغط المطوّل (الجوال) يفتح «نقل إلى مجلد».
  const dragId = useRef<string | null>(null)
  const [dropOn, setDropOn] = useState<string | null>(null)
  const pressTimer = useRef<number | null>(null)
  const moveInto = async (id: string, dest: GeneralDoc) => {
    if (id === dest.id || descendantsOf(items, id).has(dest.id)) return
    setBusy(true)
    try {
      await moveGeneralItems([id], dest.id)
      await qc.invalidateQueries({ queryKey: ['store'] })
      onNotice({ text: `${t('vocabMoved')} «${t.stored(dest.name)}»` })
    } catch (e) {
      onNotice({ text: t.stored(String((e as Error)?.message ?? e)), error: true })
    } finally {
      setBusy(false)
    }
  }
  const dragProps = (item: GeneralDoc) =>
    item.id === NOTES_FOLDER_ID
      ? {}
      : {
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            dragId.current = item.id
            e.dataTransfer.effectAllowed = 'move'
          },
          onDragEnd: () => {
            dragId.current = null
            setDropOn(null)
          },
          onPointerDown: (e: React.PointerEvent) => {
            if (e.pointerType === 'mouse') return
            if (pressTimer.current) window.clearTimeout(pressTimer.current)
            pressTimer.current = window.setTimeout(() => {
              setTarget(item)
              setMode('move')
            }, 550)
          },
          onPointerUp: () => pressTimer.current && window.clearTimeout(pressTimer.current),
          onPointerLeave: () => pressTimer.current && window.clearTimeout(pressTimer.current),
          onPointerMove: () => pressTimer.current && window.clearTimeout(pressTimer.current),
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
        }
  const dropProps = (folderItem: GeneralDoc) =>
    folderItem.id === NOTES_FOLDER_ID
      ? {}
      : {
          onDragOver: (e: React.DragEvent) => {
            if (!dragId.current || dragId.current === folderItem.id) return
            e.preventDefault()
            setDropOn(folderItem.id)
          },
          onDragLeave: () => setDropOn((v) => (v === folderItem.id ? null : v)),
          onDrop: (e: React.DragEvent) => {
            e.preventDefault()
            const id = dragId.current
            dragId.current = null
            setDropOn(null)
            if (id) void moveInto(id, folderItem)
          },
        }
  const options = (item: GeneralDoc) =>
    item.id === NOTES_FOLDER_ID ? null : (
      <button
        type="button"
        data-testid="general-item-menu"
        aria-label={t('repOptions')}
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation()
          setMenuFor(item)
        }}
        className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-brand disabled:opacity-50"
      >
        <MoreHorizontal className="size-5" />
      </button>
    )
  const current = items.filter((i) => (i.parentId ?? null) === folder)
  const folderName = items.find((i) => i.id === folder)?.name
  const parent = items.find((i) => i.id === folder)?.parentId ?? null
  if (!items.length) return null
  return (
    <>
      <SectionTitle>{t('vocabGeneral')}</SectionTitle>
      {folder && (
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFolder(parent)}
            className="text-[13px] font-bold text-brand underline"
          >
            {t('commonBack')}
          </button>
          <Chevron className="size-4" />
          <span className="text-[13px] font-extrabold text-title">{t.stored(folderName ?? '')}</span>
        </div>
      )}
      {current.length === 0 ? (
        <Empty icon={Folder} text={t('webFolderEmpty')} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {current.map((item) => {
            const isFolder = item.type === 'folder'
            const isNote = item.type === 'note'
            const Icon = isFolder ? Folder : isNote ? StickyNote : item.type === 'image' ? FileImage : FileText
            const count = isFolder ? items.filter((i) => i.parentId === item.id).length : 0
            const expiry = parseDate(item.expiry)
            // المجلد كبير بلا مستطيل حوله (كمجلدات الجوال)، واسمه وعدد ما فيه تحته.
            if (isFolder)
              return (
                <div
                  key={item.id}
                  className={cn('relative rounded-inner', dropOn === item.id && 'ring-2 ring-brand')}
                  {...dragProps(item)}
                  {...dropProps(item)}
                >
                  <button
                    type="button"
                    data-testid="general-folder"
                    onClick={() => setFolder(item.id)}
                    className="flex w-full flex-col items-center gap-1 rounded-inner p-2 text-center hover:bg-surface"
                  >
                    <Folder className="size-20" style={{ color: '#CE8422' }} fill="#F2A93F" strokeWidth={1.2} />
                    <span dir="auto" className="line-clamp-2 break-words text-[13px] font-extrabold text-title">
                      {t.stored(item.name)}
                    </span>
                    <span className="text-[11px] text-muted">
                      {count ? `${count} ${t('vocabItems3')}` : t('docNoItems')}
                    </span>
                  </button>
                  {/* «•••» تحت المجلد. */}
                  <div className="flex justify-center">{options(item)}</div>
                </div>
              )
            return (
              <div
                key={item.id}
                role={isFolder ? 'button' : undefined}
                onClick={isFolder ? () => setFolder(item.id) : undefined}
                data-testid="general-file"
                {...dragProps(item)}
                className="card relative flex flex-col items-center gap-2 p-4 text-center hover:bg-line/70"
              >
                <Icon
                  className="size-9"
                  style={{ color: isFolder ? '#F2A93F' : '#0A5A50' }}
                  fill={isFolder ? '#F2A93F33' : 'none'}
                />
                <p dir="auto" className="break-words text-[13px] font-extrabold text-title">
                  {t.stored(item.name)}
                </p>
                {isFolder && (
                  <p className="text-[11px] text-muted">
                    {count} {t('vocabItems3')}
                  </p>
                )}
                {isNote && item.data && (
                  <p dir="auto" className="line-clamp-3 text-[11px] text-sub">
                    {noteText(item.data)}
                  </p>
                )}
                {expiry && (
                  <p className="text-[11px] text-muted">
                    {t('calExpiryDate')}: {date(expiry)}
                  </p>
                )}
                {!isFolder && !isNote && item.path && (
                  <FileButton file={{ localPath: item.path }} label={t('commonOpen')} />
                )}
                {/* «•••» تحت كل صورة وملف: نقل إلى مجلد أو نسخ. */}
                {options(item)}
              </div>
            )
          })}
        </div>
      )}
      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)}>
        <p dir="auto" className="text-[16px] font-extrabold text-title">
          {menuFor ? t.stored(menuFor.name) : ''}
        </p>
        <div className="mt-3">
          {(
            [
              ['move', 'نقل إلى مجلد'],
              ['copy', 'نسخ إلى مجلد'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              data-testid={`general-${m}`}
              onClick={() => {
                setTarget(menuFor)
                setMenuFor(null)
                setMode(m)
              }}
              className="flex w-full items-center gap-3 border-b border-line py-3 text-start text-[14px] font-bold text-title last:border-b-0 hover:bg-surface/60"
            >
              <FolderInput className="size-5 text-brand" />
              {t.stored(label)}
            </button>
          ))}
        </div>
      </Sheet>
      <FolderPicker
        open={!!mode && !!target}
        title={mode === 'move' ? t('docMove2') : t('docCopy2')}
        action={mode === 'move' ? 'نقل إلى هنا' : 'نسخ إلى هنا'}
        items={items}
        exclude={target && target.type === 'folder' ? descendantsOf(items, target.id) : new Set()}
        onClose={() => {
          setMode(null)
          setTarget(null)
        }}
        onPick={run}
      />
    </>
  )
}

function noteText(data: string): string {
  try {
    const parsed = JSON.parse(data)
    if (parsed && typeof parsed === 'object') return String(parsed.text ?? parsed.body ?? parsed.content ?? '')
  } catch {
    // نص عادي.
  }
  return data
}
