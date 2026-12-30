import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Archive,
  Building,
  CheckCircle2,
  LayoutGrid,
  Pencil,
  Plus,
  ReceiptText,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/lib/i18n'
import { moduleHidden, useSession } from '@/lib/session'
import { useCurrency, usePeople, usePersonal, type Person } from '@/lib/data'
import { MODULE_COLORS } from '@/lib/catalog'
import { date, matches, money } from '@/lib/format'
import { Chip, Empty, ErrorBox, InfoRow, Loading, PageHeader, SearchField, SectionTitle, Sheet } from '@/components/ui'
import { EntryCard } from '@/components/EntryCard'
import { FileButton } from '@/components/FileButton'
import { PersonEditor } from '@/components/PersonEditor'
import { PersonalEditor } from '@/components/PersonalEditor'
import { linkedAdds, recordLinkedTo, type LinkedAdd } from '@/lib/personalWrite'
import { Confirm } from '@/components/Confirm'
import { ModuleLinks } from '@/components/ModuleLinks'
import { PeopleError, deletePerson, isFrozen, setPersonArchived } from '@/lib/peopleWrite'
import { errorText } from '@/lib/supabase'

// people_directory_store.dart: الجهة نوعها يبدأ بـ entity_.
const isEntity = (p: Person) => String(p.typeKey ?? '').startsWith('entity_')
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export default function People() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { hidden } = useSession()
  const people = usePeople()
  const personal = usePersonal()
  const currency = useCurrency()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<'all' | 'people' | 'entities'>('all')
  const [search, setSearch] = useState('')
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Person | null>(null)
  const [action, setAction] = useState<'archive' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  // «+» في تفاصيل الفرد: بند في «أنا» مربوط به (الفرد المرتبط).
  const [addMenu, setAddMenu] = useState(false)
  const [linkedAdd, setLinkedAdd] = useState<LinkedAdd | null>(null)
  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 4000)
  }

  // فئتا «الأفراد» و«الجهات» المخفيتان (من الإدارة أو «تخصيص الصفحات») لا تظهر ولا سجلاتها.
  const peopleOff = hidden.has('category:people:الأفراد')
  const entitiesOff = hidden.has('category:people:الجهات')
  const shownPerson = (p: Person) => (isEntity(p) ? !entitiesOff : !peopleOff)
  const all = people.data ?? []
  const list = useMemo(
    () =>
      all
        .map((p, index) => ({ p, index }))
        .filter(
          ({ p }) =>
            shownPerson(p) &&
            (filter === 'all' || (filter === 'entities') === isEntity(p)) &&
            matches(search, p.fullName, p.nickName, p.roleTitle, p.categoryName),
        )
        .sort((a, b) => Number(!!b.p.isPinned) - Number(!!a.p.isPinned)),
    [all, filter, search, peopleOff, entitiesOff],
  )
  const openIndex = params.get('open')
  // «+ إضافة جديدة» في الرئيسية: ?add=1 يفتح نموذج الإضافة ثم يُحذف من الرابط.
  useEffect(() => {
    if (!params.get('add')) return
    setAdding(true)
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true })
  }, [params, setParams])
  // ?name= يفتح الشخص باسمه (من صفحة عقار أو أصل).
  const openName = params.get('name')
  const open =
    openIndex !== null
      ? all[Number(openIndex)]
      : openName
        ? all.find((p) => String(p.fullName ?? '').trim() === openName.trim())
        : undefined

  // «إضافة مستند» من صفحة المستندات (?open=…&doc=1): نموذج الشخص على «إرفاق مستندات».
  const [addDoc, setAddDoc] = useState(false)
  const wantsDoc = params.get('doc') === '1' && !!open
  useEffect(() => {
    if (!wantsDoc || !open) return
    if (!isFrozen(open)) {
      setAddDoc(true)
      setEditing(open)
    }
    const next = new URLSearchParams(params)
    next.delete('doc')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsDoc])

  async function runAction() {
    if (!open || !action) return
    setBusy(true)
    setActionError('')
    try {
      if (action === 'archive') await setPersonArchived(open, true)
      else await deletePerson(open)
      await qc.invalidateQueries({ queryKey: ['store'] })
      setAction(null)
      setParams({})
      flash(action === 'archive' ? t('pplPersonArchived') : t('webRecordDeleted'))
    } catch (e) {
      setActionError(e instanceof PeopleError ? e.message : errorText(e) || 'تعذّر حفظ التعديل. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }

  if (moduleHidden(hidden, 'people')) {
    return (
      <>
        <PageHeader icon={Users} color={MODULE_COLORS.people} title={t('commonPeople')} />
        <Empty icon={Users} text={t('setUnavailableNow')} />
      </>
    )
  }

  const renderLinkedItems = () =>
    (() => {
      const linked = (personal.data ?? []).filter((e) => recordLinkedTo(e, open))
      return (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[14px] font-extrabold text-title">
              {t('webLinkedItems')} {linked.length > 0 && <span className="text-muted">({linked.length})</span>}
            </p>
            {!isFrozen(open) && (
              <button
                type="button"
                onClick={() => setAddMenu(true)}
                className="flex h-9 items-center gap-1 rounded-inner bg-brand px-3 text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
              >
                <Plus className="size-4" />
                {t('commonAdd')}
              </button>
            )}
          </div>
          {linked.length === 0 ? (
            <p className="rounded-inner bg-surface px-3 py-2 text-[12px] text-muted">{t('webNoLinkedItemsAdd')}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {linked.map((e) => (
                <Link
                  key={e.id}
                  to={`/me?open=${e.id}`}
                  className="card-inner flex items-center justify-between gap-2 px-3 py-2 text-[12.5px] hover:bg-line/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold text-ink" dir="auto">
                      {e.title}
                    </span>
                    <span className="text-[11px] text-muted">
                      {t.stored(e.entry_type)}
                      {e.due_date ? ` · ${date(e.due_date)}` : ''}
                    </span>
                  </span>
                  {num(e.amount) > 0 && (
                    <span className="shrink-0 font-bold text-brand">{money(e.amount, t.stored(currency))}</span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )
    })()
  const renderDetailsSheet = () => (
    <Sheet open={!!open} onClose={() => setParams({})}>
      {open && (
        <div>
          <p className="text-[12px] font-bold" style={{ color: MODULE_COLORS.people }}>
            {isEntity(open) ? t('vocabEntity2') : t('vocabIndividual')}
            {open.categoryName ? ` · ${t.stored(open.categoryName)}` : ''}
          </p>
          <h2 className="mt-1 text-[20px] font-extrabold text-title">{open.fullName}</h2>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => (isFrozen(open) ? flash(t('pplCannotEditBecauseRecord')) : setEditing(open))}
              className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
            >
              <Pencil className="size-4" />
              {t('commonEdit')}
            </button>
            <button
              type="button"
              onClick={() => {
                setActionError('')
                setAction('archive')
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-surface text-[13px] font-extrabold text-body hover:bg-line"
            >
              <Archive className="size-4" />
              {t('noticeArchive')}
            </button>
            <button
              type="button"
              onClick={() => {
                setActionError('')
                setAction('delete')
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-danger-soft text-[13px] font-extrabold text-danger hover:bg-danger/15"
            >
              <Trash2 className="size-4" />
              {t('commonDelete')}
            </button>
          </div>
          <div className="mt-4">
            <InfoRow label={t('vocabTitle2')} value={open.nickName} />
            <InfoRow label={t('vocabCapacity2')} value={open.roleTitle ? t.stored(open.roleTitle) : ''} />
            <InfoRow
              label={t('webOwed')}
              value={num(open.dueToYou) > 0 ? money(open.dueToYou, t.stored(currency)) : ''}
            />
            <InfoRow
              label={t('webOwe')}
              value={num(open.dueOnYou) > 0 ? money(open.dueOnYou, t.stored(currency)) : ''}
            />
            <InfoRow label={t('vocabOpenTasks2')} value={num(open.openTasks) > 0 ? String(open.openTasks) : ''} />
            <InfoRow
              label={t('navDocuments')}
              value={num(open.documentsCount) > 0 ? String(open.documentsCount) : ''}
            />
            {Object.entries(open.details ?? {})
              .filter(
                ([k, v]) =>
                  String(v ?? '').trim() !== '' &&
                  !k.startsWith('مرفق ') &&
                  k !== 'مرفقات أخرى' &&
                  !(k.startsWith('تذكير ') && v === 'بلا تذكير'),
              )
              .slice(0, 30)
              .map(([k, v]) => (
                <InfoRow key={k} label={k} value={String(v)} ltr={/^[\d+\s()-]+$/.test(String(v))} />
              ))}
            {(() => {
              // مرفقات الوثائق و«مرفقات أخرى»: ملفات التطبيق بأسمائها.
              const d = open.details ?? {}
              const files = [
                ...Object.entries(d)
                  .filter(([k, v]) => k.startsWith('مرفق ') && String(v ?? '').trim())
                  .map(([k, v]) => [k.slice('مرفق '.length), String(v)] as const),
                ...String(d['مرفقات أخرى'] ?? '')
                  .split('|')
                  .filter((x) => x.trim())
                  .map((x) => [t('vocabOtherAttachments'), x] as const),
              ]
              return files.length ? (
                <div className="mt-3 flex flex-col gap-2">
                  {files.map(([label, path], i) => (
                    <FileButton key={i} file={{ localPath: path }} label={label} />
                  ))}
                </div>
              ) : null
            })()}
            <InfoRow label={t('astNote')} value={open.statusNote} />
            <InfoRow label={t('persLastUpdated')} value={date(open.lastUpdate)} />
          </div>
          {renderLinkedItems()}
          {!String(open.typeKey ?? '').startsWith('entity_') && (
            <Link
              to={`/salary?${new URLSearchParams({ ...(String(open.details?.['الرقم التعريفي'] ?? '').trim() ? { fnd: String(open.details?.['الرقم التعريفي']).trim() } : {}), name: open.fullName.trim() }).toString()}`}
              className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-inner border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
            >
              <ReceiptText className="size-4" />
              {t('salaryReceiptsTitle')}
            </Link>
          )}
          <Link
            to={`/delegations?new=${encodeURIComponent(open.fullName.trim())}`}
            className="mt-2 flex h-11 items-center justify-center gap-1.5 rounded-inner border border-line text-[13px] font-extrabold text-ink hover:bg-surface"
          >
            <ShieldCheck className="size-4" />
            {t('persDelegateOthers')}
          </Link>

          <Confirm
            open={!!action}
            title={action === 'archive' ? t('noticeArchive') : t('pplDeletePerson')}
            message={
              action === 'archive'
                ? `«${open.fullName}» — ${t('webMoveArchiveRestoreLater')}`
                : `${t('vocabDelete3')} «${open.fullName}»؟ ${t('webDeletionPermanentCannotUndone')}`
            }
            confirmLabel={action === 'archive' ? t('noticeArchive') : t('commonDelete')}
            danger={action === 'delete'}
            busy={busy}
            error={actionError}
            onConfirm={runAction}
            onCancel={() => setAction(null)}
          />
        </div>
      )}
    </Sheet>
  )
  return (
    <div>
      <PageHeader
        icon={Users}
        color={MODULE_COLORS.people}
        title={t('commonPeople')}
        subtitle={t('webRegisterPeopleTheirDocuments')}
      />
      <ModuleLinks modules={['الأفراد والجهات', 'الالتزامات الشخصية']} />

      {/* بطاقة «أنا» لا تظهر بين الأشخاص: «أنا» فئة رئيسية لها شريحتها (ملف المالك). */}
      {notice && (
        <p className="mb-3 flex items-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t.message(notice)}
        </p>
      )}

      <SectionTitle>{t('pplCategories')}</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Chip
          active={filter === 'all'}
          label={t('commonAll')}
          icon={LayoutGrid}
          count={all.filter(shownPerson).length}
          onClick={() => setFilter('all')}
        />
        {/* «أنا» (صفحة «أنا») ثم «الأشخاص» — بلا «الجهات» (تبقى الجهات القديمة في «الكل»). */}
        <Chip active={false} label={t('commonMe')} icon={UserRound} onClick={() => navigate('/me')} />
        {!peopleOff && (
          <Chip
            active={filter === 'people'}
            label={t('commonPeople')}
            icon={UsersRound}
            count={all.filter((p) => !isEntity(p)).length}
            onClick={() => setFilter('people')}
          />
        )}
      </div>
      {/* البحث تحت الفئات (كالتطبيق). */}
      <div className="mt-3">
        <SearchField value={search} onChange={setSearch} placeholder={t('pplSearchPeople')} />
      </div>

      <SectionTitle count={list.length}>{t('commonPeople')}</SectionTitle>
      {people.isLoading ? (
        <Loading />
      ) : people.error ? (
        <ErrorBox error={people.error} />
      ) : list.length === 0 ? (
        <Empty icon={Users} text={search ? t('vocabNoMatchingResults') : t('commonNoDataNow')} />
      ) : (
        <div className="grid gap-2 lg:grid-cols-2">
          {list.map(({ p, index }) => (
            <EntryCard
              key={index}
              icon={isEntity(p) ? Building : UserRound}
              color={MODULE_COLORS.people}
              title={p.fullName}
              type={t.stored(p.roleTitle || p.categoryName || '')}
              badge={p.badge || undefined}
              amount={num(p.dueToYou) > 0 ? `${t('webOwed')}: ${money(p.dueToYou, t.stored(currency))}` : undefined}
              meta={num(p.dueOnYou) > 0 ? `${t('webOwe')}: ${money(p.dueOnYou, t.stored(currency))}` : undefined}
              onClick={() => setParams({ open: String(index) })}
            />
          ))}
        </div>
      )}

      {renderDetailsSheet()}
      <Sheet open={addMenu && !!open} onClose={() => setAddMenu(false)}>
        {open && (
          <div>
            <p className="text-[18px] font-extrabold text-title">
              {t('commonAdd')} — {open.fullName}
            </p>
            <div className="mt-4 flex flex-col gap-4">
              {linkedAdds(open).map((g) => (
                <div key={g.group}>
                  <p className="text-[13px] font-extrabold text-title">{t.stored(g.group)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {g.items.map((x) => (
                      <button
                        key={x.label}
                        type="button"
                        onClick={() => {
                          setAddMenu(false)
                          setLinkedAdd(x)
                        }}
                        className="flex h-10 items-center gap-1.5 rounded-inner border border-line bg-white px-3 text-[13px] font-bold text-ink hover:border-brand hover:text-brand"
                      >
                        <Plus className="size-4" />
                        {x.label
                          .split(' — ')
                          .map((part) => t.stored(part))
                          .join(' — ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 rounded-inner bg-surface px-4 py-3 text-[12px] text-sub">
              {t('webFinancialCustodyRecordedMe')}
            </p>
          </div>
        )}
      </Sheet>
      <PersonalEditor
        open={!!linkedAdd}
        startType={linkedAdd?.type}
        prefill={linkedAdd?.prefill}
        link={linkedAdd?.link}
        onClose={() => setLinkedAdd(null)}
        onSaved={(message) => {
          setLinkedAdd(null)
          flash(message)
        }}
      />
      <PersonEditor
        open={adding || !!editing}
        person={editing ?? undefined}
        addDoc={addDoc && !!editing}
        onClose={() => {
          setAdding(false)
          setEditing(null)
          setAddDoc(false)
        }}
        onSaved={(message) => {
          setAdding(false)
          setEditing(null)
          setAddDoc(false)
          setParams({})
          flash(message)
        }}
      />
    </div>
  )
}
