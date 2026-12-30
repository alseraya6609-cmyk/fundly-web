import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlarmClock,
  Archive,
  BadgeCheck,
  Ban,
  CheckCircle2,
  ClipboardList,
  FileText,
  HandCoins,
  LayoutGrid,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Table2,
  Trash2,
  TrendingUp,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useI18n, type Translate } from '@/lib/i18n'
import { encodeTarget, personalTarget } from '@/lib/delegations'
import { moduleHidden, useSession } from '@/lib/session'
import {
  assignmentPendingLabel,
  currencyOf,
  custodyRole,
  useCommitmentExtras,
  useCurrency,
  usePersonal,
  useShared,
  useStore,
  type CommitmentExtras,
  type Entry,
} from '@/lib/data'
import { MODULE_COLORS, PERSONAL_GROUPS, personalGroup, SHARED_GROUPS, sharedLabel } from '@/lib/catalog'
import { date, matches, money, newestFirst, rowMoment } from '@/lib/format'
import { Chip, Empty, ErrorBox, InfoRow, Loading, PageHeader, SearchField, SectionTitle, Sheet } from '@/components/ui'
import { EntryCard } from '@/components/EntryCard'
import { FileButton } from '@/components/FileButton'
import { SharedDetails } from '@/components/SharedDetails'
import { PersonalEditor } from '@/components/PersonalEditor'
import { Confirm } from '@/components/Confirm'
import {
  archiveEntry,
  canEdit,
  custodyNumber,
  debtPartyLine,
  FORMS,
  paymentActions,
  remainingOf,
  totalPaid,
  trashEntry,
} from '@/lib/personalWrite'
import { publicName } from '@/lib/requestsWrite'
import { IncreaseForm, PaymentForm } from '@/components/PaymentForm'
import { CustodyPanel, SettleDialog } from '@/components/CustodyPanel'
import { FollowupPanel } from '@/components/FollowupPanel'
import { DebtRequests } from '@/components/DebtRequests'
import {
  cancelDebt,
  custodyRemaining,
  isOwnerView,
  needsSettlement,
  settleBeforeDelete,
  settleCustody,
  type SettleMode,
} from '@/lib/custodyWrite'
import { EntryError, MEDICATION_ACTIONS, logMedication } from '@/lib/personalWrite'
import { LEDGER_TYPES, archivedForMe, inHistoryForMe } from '@/lib/sharedWrite'
import { awaitingCount } from '@/lib/shared'
import { commitmentDoc } from '@/lib/sharedPdf'
import { useRecordShare } from '@/components/RecordShare'
import { SharedActions, SharedBanners, SharedListFooter } from '@/components/SharedLifecycle'
import { ExpenseForm } from '@/components/ExpenseForm'
import { SharedEditor } from '@/components/SharedEditor'
import { ModuleLinks } from '@/components/ModuleLinks'
import { SHARED_FORMS } from '@/lib/sharedForm'
import { iAmManager } from '@/lib/shared'
import { errorText } from '@/lib/supabase'
import { datedTypeStatus } from '@/lib/metrics'

type Group = { key: string; label: string; icon: LucideIcon }

/** صفحة «أنا» — الالتزامات الشخصية (personal_entries). */
/** مصروف راتب (_isSalaryExpense في التطبيق): تصنيفه «رواتب» أو من سند قبض راتب. */
function isSalaryExpense(e: Entry) {
  const d = e.details ?? {}
  return (
    String(d['التصنيف الرئيسي'] ?? '').trim() === 'رواتب' ||
    (String(d['سند القبض'] ?? '').trim() !== '' && e.title.startsWith('راتب'))
  )
}

export function Personal() {
  const { t } = useI18n()
  const q = usePersonal()
  return (
    <EntriesPage
      page="personal"
      icon={UserRound}
      color={MODULE_COLORS.personal}
      title={t('pplMeAccountOwner')}
      subtitle={t('webPersonalCommitmentsPage')}
      query={q}
      groups={PERSONAL_GROUPS}
      groupOf={(e) => personalGroup(e.entry_type, e.category)}
      typeLabel={(e) => e.entry_type}
      adminTitle={(g) => g.label}
    />
  )
}

/** الالتزامات المشتركة (shared_entries). */
export function Shared() {
  const { t } = useI18n()
  const q = useShared()
  return (
    <EntriesPage
      page="shared"
      icon={UsersRound}
      color={MODULE_COLORS.shared}
      title={t('planModuleShared')}
      subtitle={t('webManageTrackFinancialCommitments')}
      query={q}
      groups={SHARED_GROUPS}
      groupOf={(e) => e.entry_type}
      typeLabel={(e) => sharedLabel(e.entry_type)}
      adminTitle={(g) => g.key}
    />
  )
}

function EntriesPage({
  page,
  icon,
  color,
  title,
  subtitle,
  query,
  groups,
  groupOf,
  typeLabel,
  adminTitle,
}: {
  page: string
  icon: LucideIcon
  color: string
  title: string
  subtitle: string
  query: ReturnType<typeof usePersonal>
  groups: Group[]
  groupOf: (e: Entry) => string
  typeLabel: (e: Entry) => string
  /** اسم الفئة كما في لوحة التحكم (VISIBILITY_PAGES). */
  adminTitle: (g: Group) => string
}) {
  const { t } = useI18n()
  const { hidden, profile, user } = useSession()
  const fnd = profile?.fnd_id ?? ''
  // سجل لم أنشئه: التزام مشترك دُعيت إليه، أو عهدة/دين أُسند إليّ.
  const badgeOf = (e: Entry) => {
    if (page === 'shared') {
      const creator = String(e.details?.['معرف المنشئ'] ?? '').trim()
      const waiting = awaitingCount(e.details ?? {}, e.created_at, fnd)
      if (waiting > 0) return `${t('vocabAwaitingApproval4')} (${waiting})`
      return creator && fnd && creator !== fnd ? 'مشترك معك' : undefined
    }
    const pending = assignmentPendingLabel(e, fnd, t)
    if (pending) return pending
    return custodyRole(e.details, fnd).role === 'holder' ? 'مسندة إليك' : undefined
  }
  const currency = useCurrency()
  const [params, setParams] = useSearchParams()
  // ?group= يفتح الصفحة على فئة (مثل «المنبّه» في الرئيسية ← المتابعة والتذكير).
  const [filter, setFilter] = useState(() => params.get('group') || 'all')
  const [search, setSearch] = useState('')
  // العهدة: «فوّضت غيري بها» (owner) أو «أنا مفوّض بها» (holder)؛ وفئة الأدوية: «كلمات السر».
  const [side, setSide] = useState('')
  useEffect(() => setSide(''), [filter])
  // الإضافة والتعديل في «أنا» وفي المشتركة.
  const [adding, setAdding] = useState(false)
  // نوع المشتركة المختار من «+ إضافة جديدة» في الرئيسية (?add=النوع).
  const [addType, setAddType] = useState<string | undefined>()
  const [sharedEditing, setSharedEditing] = useState<Entry | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)
  // «بدء عهدة جديدة» / «بدء كورس جديد»: نموذج السجل نفسه، والحالي إلى السجل.
  const [newCourse, setNewCourse] = useState(false)
  const [expenseFor, setExpenseFor] = useState<Entry | null>(null)
  const [notice, setNotice] = useState('')
  const flash = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 4000)
  }

  // الفئات التي أخفتها الإدارة من لوحة التحكم لا تظهر (category:page:الفئة).
  const visibleGroups = groups.filter((g) => !hidden.has(`category:${page}:${adminTitle(g)}`))
  const all = (query.data ?? []).filter(
    (e) => visibleGroups.some((g) => g.key === groupOf(e)) || !groups.some((g) => g.key === groupOf(e)),
  )
  // المشتركة: ما في «السجل التاريخي» عندي خارج القائمة، ويُفتح من «سجل تاريخي».
  const history = page === 'shared' ? all.filter((e) => inHistoryForMe(e, fnd)) : []
  const shownAll = history.length ? all.filter((e) => !history.includes(e)) : all
  const list = useMemo(
    () =>
      shownAll.filter(
        (e) =>
          (filter === 'all' || groupOf(e) === filter) &&
          matches(search, e.title, e.entry_type, typeLabel(e)) &&
          (!side ||
            (side === 'salary'
              ? isSalaryExpense(e)
              : side === 'passwords'
                ? e.entry_type === 'كلمات سر'
                : side === 'medicines'
                  ? e.entry_type === 'أدوية'
                  : e.entry_type === 'عهدة مالية' && custodyRole(e.details, fnd).role === side)),
      ),
    [shownAll, filter, search, groupOf, typeLabel, side, fnd],
  )
  const open = all.find((e) => e.id === params.get('open'))
  const salaryPdf = useRecordShare()
  /** «جدول الرواتب»: الاسم والبيان والمبلغ والتاريخ والحالة لكل راتب معروض. */
  const salaryTableDoc = (rows: Entry[], letterhead: boolean) => {
    const total = rows.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
    return {
      title: t('persSalariesTable'),
      subtitle: 'SALARIES',
      letterhead,
      sections: [
        {
          title: t('vocabSalaries'),
          pairs: [
            [t('astCount'), String(rows.length)],
            [t('commonTotal'), money(total, t.stored(currency))],
          ] as [string, string][],
          heads: ['الاسم', 'البيان', 'المبلغ', 'التاريخ', 'الحالة'].map((h) => t.stored(h)),
          rows: rows.map((e) => [
            String(e.details?.['الفرد المرتبط'] ?? e.details?.['جهة الصرف'] ?? '—'),
            e.title.split(' — ')[0],
            money(e.amount, t.stored(currencyOf(e.details, currency))),
            e.due_date ? date(e.due_date) : '—',
            t.stored(e.status),
          ]),
        },
      ],
    }
  }

  // «+ إضافة جديدة» في الرئيسية: ?add= يفتح نموذج الإضافة ثم يُحذف من الرابط.
  useEffect(() => {
    const add = params.get('add')
    if (!add) return
    if (page === 'personal' || page === 'shared') {
      // «أنا»: ?add=1 يفتح اختيار النوع، و?add=مهمة يفتح نموذجها مباشرة.
      setAddType(page === 'shared' || add !== '1' ? add : undefined)
      setAdding(true)
    }
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true })
  }, [params, page, setParams])

  if (moduleHidden(hidden, page)) {
    return (
      <>
        <PageHeader icon={icon} color={color} title={title} subtitle={subtitle} />
        <Empty icon={icon} text={t('setUnavailableNow')} />
      </>
    )
  }

  const renderDetailsSheet = () => (
    <Sheet open={!!open} onClose={() => setParams({})}>
      {open && (
        <EntryDetails
          entry={open}
          color={color}
          typeLabel={typeLabel(open)}
          currency={currency}
          page={page}
          editable={page === 'personal' && canEdit(open, user?.id)}
          onEdit={() => {
            setNewCourse(false)
            setEditing(open)
          }}
          onNewCourse={() => {
            setNewCourse(true)
            setEditing(open)
          }}
          onAddExpense={() =>
            // لا يُستعمل الالتزام حتى يوافق كل الأعضاء.
            awaitingCount(open.details ?? {}, open.created_at, fnd) > 0
              ? flash(t('shrCommitmentCannotUsedUntil'))
              : setExpenseFor(open)
          }
          onEditShared={() => setSharedEditing(open)}
          onChanged={(message) => {
            setParams({})
            flash(message)
          }}
        />
      )}
    </Sheet>
  )
  const renderSalaryRow = () =>
    page === 'personal' &&
    filter === 'financial' && (
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          data-testid="side-salary"
          aria-pressed={side === 'salary'}
          onClick={() => setSide(side === 'salary' ? '' : 'salary')}
          className={
            side === 'salary'
              ? 'flex h-10 items-center gap-1.5 rounded-inner border-[1.4px] border-brand bg-brand-soft px-4 text-[12.5px] font-extrabold text-brand'
              : 'flex h-10 items-center gap-1.5 rounded-inner border border-line bg-white px-4 text-[12.5px] font-extrabold text-title hover:bg-field'
          }
        >
          <BadgeCheck className="size-4" />
          {t('salaryKindSalary')}
        </button>
        {side === 'salary' && (
          <button
            type="button"
            data-testid="salary-table"
            onClick={() => salaryPdf.start((letterhead) => salaryTableDoc(list, letterhead))}
            className="flex h-10 items-center gap-1.5 rounded-inner px-3 text-[12.5px] font-extrabold text-brand hover:bg-brand-soft"
          >
            <Table2 className="size-4" />
            {t('persSalariesTablePdf')}
          </button>
        )}
        {salaryPdf.ui}
      </div>
    )
  const renderList = () =>
    query.isLoading ? (
      <Loading />
    ) : query.error ? (
      <ErrorBox error={query.error} />
    ) : list.length === 0 ? (
      <Empty icon={ClipboardList} text={search ? t('vocabNoMatchingResults') : t('commonNoDataNow')} />
    ) : (
      <div className="grid gap-2 lg:grid-cols-2">
        {list.map((e) => {
          const group = groups.find((g) => g.key === groupOf(e))
          return (
            <EntryCard
              key={e.id}
              icon={group?.icon ?? ClipboardList}
              color={color}
              title={e.title}
              type={t.stored(typeLabel(e))}
              amount={
                Number(e.amount) > 0
                  ? `${t('commonAmount')}: ${money(e.amount, t.stored(currencyOf(e.details, currency)))}`
                  : undefined
              }
              meta={e.due_date ? `${t('commonDate')}: ${date(e.due_date)}` : undefined}
              badge={badgeOf(e)}
              onClick={() => setParams({ open: e.id })}
            />
          )
        })}
      </div>
    )
  const renderCustodyFilters = () =>
    page === 'personal' &&
    (filter === 'custody' || filter === 'medical_accounts') && (
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(filter === 'custody'
          ? ([
              ['owner', 'فوّضت غيري بها'],
              ['holder', 'أنا مفوّض بها'],
            ] as const)
          : ([
              ['medicines', 'الأدوية'],
              ['passwords', 'كلمات السر'],
            ] as const)
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-testid={`side-${key}`}
            aria-pressed={side === key}
            onClick={() => setSide(side === key ? '' : key)}
            className={
              side === key
                ? 'flex h-10 items-center justify-center rounded-inner border-[1.4px] border-[#6A4C93] bg-[#6A4C93]/10 text-[12.5px] font-extrabold text-[#6A4C93]'
                : 'flex h-10 items-center justify-center rounded-inner border border-line bg-white text-[12.5px] font-extrabold text-title hover:bg-field'
            }
          >
            {t.stored(label)}
          </button>
        ))}
      </div>
    )
  const renderListHeader = () => (
    <div className="mb-3 mt-6 flex items-center gap-2">
      <span className="h-5 w-1 rounded-full bg-gold" />
      <h2 className="text-[17px] font-extrabold text-title">
        {filter === 'all'
          ? t('shrAllCommitments')
          : t.stored(visibleGroups.find((g) => g.key === filter)?.label ?? 'جميع الالتزامات')}
      </h2>
      <span className="grid min-w-7 place-items-center rounded-full bg-brand-soft px-2 text-[12px] font-bold text-brand">
        {list.length}
      </span>
      {!(page === 'personal' && filter === 'organization') && (
        <button
          type="button"
          data-testid="category-add"
          onClick={() => {
            setAddType(undefined)
            setAdding(true)
          }}
          className="ms-auto flex h-9 items-center gap-1 rounded-inner bg-brand px-3 text-[12.5px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Plus className="size-4" />
          {t('commonAdd')}
        </button>
      )}
    </div>
  )
  return (
    <div>
      <PageHeader icon={icon} color={color} title={title} subtitle={subtitle} />
      <ModuleLinks modules={page === 'shared' ? ['الالتزامات المشتركة'] : ['الالتزامات الشخصية']} />
      {notice && (
        <p className="mb-3 flex items-center gap-2 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          <CheckCircle2 className="size-4" />
          {t.message(notice)}
        </p>
      )}

      <SectionTitle>{t('pplCategories')}</SectionTitle>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip
          active={filter === 'all'}
          label={t('commonAll')}
          icon={LayoutGrid}
          count={shownAll.length}
          onClick={() => setFilter('all')}
        />
        {visibleGroups.map((g) => {
          const n = shownAll.filter((e) => groupOf(e) === g.key).length
          if (!n) return null
          return (
            <Chip
              key={g.key}
              active={filter === g.key}
              label={g.label}
              icon={g.icon}
              count={n}
              onClick={() => setFilter(g.key)}
            />
          )
        })}
      </div>
      {/* البحث تحت الفئات (كالتطبيق). */}
      <div className="mt-3">
        <SearchField value={search} onChange={setSearch} placeholder={t('commonSearch')} />
      </div>
      {/* العهدة: خياران في سطر واحد، والأدوية: «الأدوية / كلمات السر» (الضغط مرة أخرى يعيد الكل). */}
      {renderCustodyFilters()}
      {/* «مالية»: «راتب» يحصر كل ما دُفع راتبًا، ومعه «جدول الرواتب PDF» (ملف المالك). */}
      {renderSalaryRow()}
      {/* «المتابعة والتذكير»: إضافة مهمة أو تذكير من الصفحة نفسها. */}
      {page === 'personal' && filter === 'organization' && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(
            [
              ['مهمة', 'إضافة مهمة', ClipboardList],
              ['تذكير', 'إضافة تذكير', AlarmClock],
            ] as const
          ).map(([type, label, Icon]) => (
            <button
              key={type}
              type="button"
              data-testid={`followup-add-${type}`}
              onClick={() => {
                setAddType(type)
                setAdding(true)
              }}
              className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand-soft text-[13px] font-extrabold text-brand hover:bg-brand/15"
            >
              <Icon className="size-4" />
              {t.stored(label)}
            </button>
          ))}
        </div>
      )}
      {/* بلا «رنة المنبّه» هنا: المنبّه في الرئيسية وحده (ملف المالك). */}

      {/* عنوان القائمة و«+ إضافة» في سطر واحد (كالتطبيق). */}
      {renderListHeader()}
      {renderList()}

      {page === 'shared' && (
        <SharedListFooter history={history} onOpen={(id) => setParams({ open: id })} onChanged={flash} />
      )}

      {renderDetailsSheet()}
      {expenseFor && (
        <ExpenseForm
          open
          entry={expenseFor}
          currency={currencyOf(expenseFor.details, currency)}
          onClose={() => setExpenseFor(null)}
          onDone={(message) => {
            setExpenseFor(null)
            flash(message)
          }}
        />
      )}
      {page === 'shared' && (
        <SharedEditor
          open={adding || !!sharedEditing}
          entry={sharedEditing ?? undefined}
          initialType={addType}
          onClose={() => {
            setAdding(false)
            setAddType(undefined)
            setSharedEditing(null)
          }}
          onSaved={(message) => {
            setAdding(false)
            setAddType(undefined)
            setSharedEditing(null)
            setParams({})
            flash(message)
          }}
        />
      )}
      {page === 'personal' && (
        <PersonalEditor
          open={adding || !!editing}
          entry={editing ?? undefined}
          startType={adding ? addType : undefined}
          // «المنبّه» من الرئيسية: الغفوة «لا» والرنة الافتراضية مختارتان،
          // ويُحفظ تذكيرًا مفعّلًا (كالتطبيق).
          prefill={adding && addType === ALARM_FORM ? { الغفوة: 'لا', 'نوع التنبيه': 'الرنة الافتراضية' } : undefined}
          link={adding && addType === ALARM_FORM ? { 'تفعيل تذكير': 'نعم' } : undefined}
          newCourse={!!editing && newCourse}
          onClose={() => {
            setAdding(false)
            setAddType(undefined)
            setEditing(null)
          }}
          onSaved={(message) => {
            setAdding(false)
            setAddType(undefined)
            setEditing(null)
            if (newCourse) setParams({})
            flash(message)
          }}
        />
      )}
    </div>
  )
}

/** نموذج «منبّه» (زر المنبّه في الرئيسية) — يُحفظ «تذكيرًا». */
const ALARM_FORM = 'منبّه'

// قيم لا تُعرض في الموقع حتى لو حفظها التطبيق (كلمات السر والرموز).
const SENSITIVE = /(كلمة|كلمات|سر|رمز|pin|pass|password|secret|otp|cvv)/i

// سجلات محفوظة داخل الالتزام نفسه (قوائم JSON في details) — تُعرض جداول.
const LOGS = [
  'سجل دفعات الالتزام',
  'سجل صرفيات العهدة',
  'سجل المصروفات المشتركة',
  'سجل المساهمات',
  'سجل التسويات',
  'مستندات',
  'مرفقات إضافية',
  'سجل العهد السابقة',
  'سجل الكورسات',
]
// مفاتيح داخلية يحفظها التطبيق للمزامنة والمشاركة ولا يعرضها.
const INTERNAL =
  /^(_|معرف المنشئ|قبول الأعضاء|وقت دعوة الأعضاء|مؤرشف عند|محذوف عند|سجل تاريخي عند|تقسيم الأعضاء|تواريخ الأعضاء|عهدة_)/

// مفاتيح ملفات داخل السجلات: تُعرض زر فتح بدل النص.
const FILE_KEYS = new Set(['مرفق الفاتورة', 'receipt', 'path', 'المرفق'])

function parseRows(v: unknown): Record<string, unknown>[] {
  let list: unknown = v
  if (typeof v === 'string') {
    try {
      list = JSON.parse(v)
    } catch {
      return []
    }
  }
  return Array.isArray(list) ? (list.filter((r) => r && typeof r === 'object') as Record<string, unknown>[]) : []
}

/** ملف مستند الالتزام المشترك داخل حقل extra (المرفق). */
function extraFile(extra: unknown): string {
  let map: unknown = extra
  if (typeof extra === 'string') {
    try {
      map = JSON.parse(extra)
    } catch {
      return ''
    }
  }
  return map && typeof map === 'object' ? String((map as Record<string, unknown>)['المرفق'] ?? '').trim() : ''
}

/** ما تحتاجه أجزاء EntryDetails المرسومة خارجه من حالته وقيمه. */
type EntryRecordsCtx = {
  logs: (readonly [string, Record<string, unknown>[]])[]
  bucket: 'personal-entry-attachments' | 'shared-entry-attachments'
  t: Translate
  x: CommitmentExtras
  entry: Entry
  currency: string
  isDebt: boolean
}

function renderLogs(ctx: EntryRecordsCtx) {
  const { logs, bucket, t } = ctx
  return logs.map(([key, rows]) => (
    <DetailBlock key={key} title={key} count={rows.length}>
      {rows.slice(0, 50).map((row, i) => (
        <div key={i} className="card-inner px-3 py-2">
          {extraFile(row.extra) && <FileButton className="my-1" file={{ localPath: extraFile(row.extra) }} />}
          {Object.entries(row)
            .filter(
              ([k, v]) =>
                !k.startsWith('_') &&
                k !== 'extra' &&
                v !== null &&
                v !== '' &&
                typeof v !== 'object' &&
                !/^[[{]/.test(String(v).trim()),
            )
            .map(([k, v]) =>
              FILE_KEYS.has(k) ? (
                <FileButton
                  key={k}
                  className="my-1"
                  file={
                    key === 'مرفقات إضافية' || k === 'مرفق الفاتورة'
                      ? { bucket, path: String(v) }
                      : { localPath: String(v) }
                  }
                />
              ) : (
                <p key={k} className="text-[12px] leading-relaxed">
                  <span className="text-muted">{t.stored(k)}: </span>
                  <span dir="auto" className="font-semibold text-ink">
                    {SENSITIVE.test(k) ? t('webHiddenWebsite') : String(v)}
                  </span>
                </p>
              ),
            )}
        </div>
      ))}
    </DetailBlock>
  ))
}

function renderPayments(ctx: EntryRecordsCtx) {
  const { x, t, entry, currency } = ctx
  return (
    x &&
    x.payments.length > 0 && (
      <DetailBlock title={t('astPayments')} count={x.payments.length}>
        {x.payments.map((p) => (
          <div key={p.id} className="card-inner flex flex-wrap justify-between gap-2 px-3 py-2 text-[12px]">
            <span className="font-bold text-ink">{money(p.amount, t.stored(currencyOf(entry.details, currency)))}</span>
            <span className="text-muted">
              {date(p.payment_date)}
              {p.payment_method ? ` · ${t.stored(p.payment_method)}` : ''}
            </span>
            {p.notes && <span className="w-full text-sub">{p.notes}</span>}
          </div>
        ))}
      </DetailBlock>
    )
  )
}

function renderAppointments(ctx: EntryRecordsCtx) {
  const { x, t } = ctx
  return (
    x &&
    x.appointments.length > 0 && (
      <DetailBlock title={t('vocabAppointments2')} count={x.appointments.length}>
        {x.appointments.map((a) => (
          <div key={a.id} className="card-inner px-3 py-2 text-[12px]">
            <p className="font-bold text-ink">{a.title}</p>
            <p className="text-muted">
              {t.stored(a.appointment_type)} · {date(a.appointment_date)}
              {a.appointment_time ? ` · ${a.appointment_time.slice(0, 5)}` : ''} · {t.stored(a.status)}
            </p>
          </div>
        ))}
      </DetailBlock>
    )
  )
}

function renderPeople(ctx: EntryRecordsCtx) {
  const { x, t } = ctx
  return (
    x &&
    x.people.length > 0 && (
      <DetailBlock title={t('commonPeople')} count={x.people.length}>
        {x.people.map((p) => (
          <div key={p.id} className="card-inner px-3 py-2 text-[12px]">
            <p className="font-bold text-ink">{p.person_name}</p>
            <p className="text-muted">
              {p.role_or_relationship ? t.stored(p.role_or_relationship) : ''}
              {p.phone_number ? <span className="ltr ms-2 inline-block">{p.phone_number}</span> : null}
            </p>
          </div>
        ))}
      </DetailBlock>
    )
  )
}

function renderPendingNote(ctx: EntryRecordsCtx) {
  const { isDebt, entry, t } = ctx
  return (
    isDebt &&
    String(entry.details?.['عهدة_حالة_الإسناد'] ?? '').trim() === 'بانتظار القبول' &&
    totalPaid(entry.details ?? {}) > 0 && (
      <p
        data-testid="debt-paid-before-request"
        className="mt-2 rounded-inner bg-gold-soft px-3 py-2 text-[12px] font-bold leading-relaxed text-gold-dark"
      >
        {t('vocabPaid7')} {money(totalPaid(entry.details ?? {}))} {t('vocabBeforeRequestSentSo')}{' '}
        {money(Math.max(0, Number(entry.amount || 0) - totalPaid(entry.details ?? {})))}.{' '}
        {t('vocabNoPaymentIncreaseRecorded')}
      </p>
    )
  )
}

function EntryDetails({
  entry,
  color,
  typeLabel,
  currency,
  page,
  editable = false,
  onEdit,
  onNewCourse,
  onAddExpense,
  onEditShared,
  onChanged,
}: {
  entry: Entry
  color: string
  typeLabel: string
  currency: string
  page: string
  editable?: boolean
  onEdit?: () => void
  onNewCourse?: () => void
  onAddExpense?: () => void
  onEditShared?: () => void
  onChanged?: (message: string) => void
}) {
  const { t } = useI18n()
  const { profile, user } = useSession()
  const qc = useQueryClient()
  const store = useStore()
  const me = { fnd: profile?.fnd_id ?? '', name: publicName(store.data, profile?.display_name ?? '') }
  const money$ = page === 'personal' ? paymentActions(entry, me.fnd) : { pay: false, increase: false }
  const ownCurrency = currencyOf(entry.details, currency)
  // «مشاركة كمستند PDF» للالتزام المشترك (_shareCommitment).
  const pdf = useRecordShare()
  const shareSharedPdf = () =>
    pdf.start((letterhead) =>
      commitmentDoc(entry, {
        letterhead,
        t,
        currency: t.stored(ownCurrency),
        status: archivedForMe(entry, me.fnd) ? 'مؤرشف' : entry.status,
      }),
    )
  const [moneyForm, setMoneyForm] = useState<'pay' | 'increase' | null>(null)
  // العهدة والدين: «إلغاء» بتسوية، والحذف بعد التسوية (_handleMenuAction).
  const isCustody = page === 'personal' && entry.entry_type === 'عهدة مالية'
  const isDebt = page === 'personal' && entry.entry_type === 'دين / قرض / سلفة'
  const canCancel =
    editable && entry.status !== 'ملغاة' && ((isCustody && isOwnerView(entry.details ?? {}, me.fnd)) || isDebt)
  // العهدة غير الملغاة: «إلغاء» مكان «حذف».
  const canDelete = editable && !(isCustody && entry.status !== 'ملغاة' && isOwnerView(entry.details ?? {}, me.fnd))
  const [closing, setClosing] = useState<'custody-cancel' | 'debt-cancel' | 'settle-delete' | null>(null)
  // الأدوية: تسجيل التناول والتأجيل والتخطي.
  const isMedicine =
    page === 'personal' &&
    ['أدوية', 'أدوية وبياناتها'].includes(entry.entry_type) &&
    !['مؤرشف', 'محذوف'].includes(entry.status)
  const [dose, setDose] = useState<string | null>(null)
  const [debtReason, setDebtReason] = useState('')
  const [closeError, setCloseError] = useState('')
  async function runClose(fn: () => Promise<void>, message: string) {
    setBusy(true)
    setCloseError('')
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['personal'] })
      setClosing(null)
      onChanged?.(message)
    } catch (e) {
      setCloseError(e instanceof EntryError ? e.message : errorText(e) || 'تعذّر الحفظ. حاول مرة أخرى.')
    } finally {
      setBusy(false)
    }
  }
  const [action, setAction] = useState<'archive' | 'delete' | null>(null)
  // الأدوية: كورس جديد بنفس البيانات. العهدة: عهدة جديدة — لصاحبها فقط.
  const newCourseKind =
    editable && FORMS[entry.entry_type]
      ? entry.entry_type === 'أدوية'
        ? 'course'
        : isCustody && isOwnerView(entry.details ?? {}, me.fnd)
          ? 'custody'
          : null
      : null
  const [askNewCourse, setAskNewCourse] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  async function runAction() {
    if (!action) return
    setBusy(true)
    setActionError('')
    try {
      if (action === 'archive') await archiveEntry(entry)
      else await trashEntry(entry)
      await qc.invalidateQueries({ queryKey: ['personal'] })
      setAction(null)
      onChanged?.(action === 'archive' ? 'تمت أرشفة الالتزام بنجاح' : 'نُقل الالتزام إلى سلة المحذوفات')
    } catch (e) {
      setActionError(errorText(e) || 'تعذّر الحفظ. تحقّق من الإنترنت ثم حاول مجددًا.')
    } finally {
      setBusy(false)
    }
  }
  const extrasQ = useCommitmentExtras(page === 'personal' ? entry.id : undefined)
  const bucket = page === 'personal' ? 'personal-entry-attachments' : 'shared-entry-attachments'
  const fields = Object.entries(entry.details ?? {})
    .filter(
      ([key, value]) =>
        /[\u0600-\u06FF]/.test(key) &&
        !LOGS.includes(key) &&
        !INTERNAL.test(key) &&
        ['string', 'number'].includes(typeof value),
    )
    .filter(([, value]) => String(value).trim() !== '' && !/^[[{]/.test(String(value).trim()))
    .slice(0, 40)
  // دفتر المشتركة (المصروفات والمساهمات والتسويات) يُعرض في SharedDetails.
  const ledgerKeys = page === 'shared' ? ['سجل المصروفات المشتركة', 'سجل المساهمات', 'سجل التسويات', 'مستندات'] : []
  // كل سجل الأحدث أولًا؛ «سجل دفعات الالتزام» يُحفظ الأحدث أولًا وغيره يُلحق بآخره.
  const logs = LOGS.filter((key) => !ledgerKeys.includes(key))
    .map((key) => [key, newestFirst(parseRows(entry.details?.[key]), rowMoment, key !== 'سجل دفعات الالتزام')] as const)
    .filter(([, rows]) => rows.length > 0)
  const x = extrasQ.data
  // حقول نموذج هذا النوع التي لم تُسجَّل: «—» وقلم للإضافة (كالتطبيق).
  const missing =
    page === 'personal' && FORMS[entry.entry_type]
      ? FORMS[entry.entry_type].fields.filter(
          (f) =>
            !['header', 'toggle'].includes(f.kind) &&
            !f.hidden &&
            !f.isTitle &&
            !f.isAmount &&
            !String(entry.details?.[f.label] ?? '').trim(),
        )
      : []

  const renderSummary = () => (
    <div className="mt-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[14px] font-extrabold text-title">{t('repSummary')}</span>
        {editable && onEdit && (
          <button
            type="button"
            data-testid="summary-add"
            onClick={onEdit}
            className="flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-extrabold text-white"
            style={{ background: color }}
          >
            <Plus className="size-4" />
            {t('commonAdd')}
          </button>
        )}
      </div>
      {Number(entry.amount) > 0 && (
        <InfoRow label={t('commonAmount')} value={money(entry.amount, t.stored(currencyOf(entry.details, currency)))} />
      )}
      {(money$.pay || money$.increase) && (
        <InfoRow label={t('astRemaining')} value={money(remainingOf(entry), t.stored(ownCurrency))} />
      )}
      <InfoRow label={t('commonDate')} value={date(entry.due_date)} />
      {(() => {
        // المصروف والإيراد والغرامة والدين والقسط: الحالة من التاريخ، وبلا تاريخ بلا حالة.
        const pending = page === 'personal' ? assignmentPendingLabel(entry, me.fnd, t) : ''
        const dated =
          page === 'personal' && !pending
            ? datedTypeStatus(
                entry.entry_type,
                entry.status,
                entry.due_date,
                entry.details ?? {},
                Number(entry.amount) || 0,
              )
            : null
        if (dated === '') return null
        return <InfoRow label={t('commonStatus')} value={pending || t.stored(dated ?? entry.status)} />
      })()}
      {fields.map(([key, value]) => (
        <InfoRow
          key={key}
          label={key}
          value={
            SENSITIVE.test(key)
              ? t('webHiddenWebsite')
              : // سجل بأسطر («سجل الزيادات»، «سجل الجرعات»): الأحدث في أول سطر.
                key.startsWith('سجل') && String(value).includes('\n')
                ? String(value).split('\n').reverse().join('\n')
                : String(value)
          }
        />
      ))}
      {missing.map((f) => (
        <button
          key={`missing-${f.label}`}
          type="button"
          data-testid="summary-missing"
          disabled={!editable || !onEdit}
          onClick={onEdit}
          className="flex w-full items-center justify-between gap-4 border-b border-line py-3 text-start disabled:cursor-default"
        >
          <span className="shrink-0 text-[13px] text-muted">{t.stored(f.display || f.label)}</span>
          <span className="flex items-center gap-2 text-[14px] font-semibold text-muted">
            —{editable && onEdit && <Pencil className="size-4" style={{ color }} />}
          </span>
        </button>
      ))}
      <InfoRow label={t('webDateAdded')} value={date(entry.created_at)} />
      <InfoRow label={t('persLastUpdated')} value={date(entry.updated_at)} />
    </div>
  )
  const renderActions = () =>
    editable && (
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
        >
          <Pencil className="size-4" />
          {t('commonEdit')}
        </button>
        <button
          type="button"
          onClick={() => setAction('archive')}
          className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-surface text-[13px] font-extrabold text-body hover:bg-line"
        >
          <Archive className="size-4" />
          {t('noticeArchive')}
        </button>
        {canCancel && (
          <button
            type="button"
            onClick={() => {
              setCloseError('')
              setDebtReason('')
              setClosing(isCustody ? 'custody-cancel' : 'debt-cancel')
            }}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-danger-soft text-[13px] font-extrabold text-danger hover:bg-danger/15"
          >
            <Ban className="size-4" />
            {t('commonCancel')}
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={() => {
              setCloseError('')
              if (needsSettlement(entry)) setClosing('settle-delete')
              else setAction('delete')
            }}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-danger-soft text-[13px] font-extrabold text-danger hover:bg-danger/15"
          >
            <Trash2 className="size-4" />
            {t('commonDelete')}
          </button>
        )}
      </div>
    )
  const renderDebtCancel = () =>
    closing === 'debt-cancel' &&
    (needsSettlement(entry) ? (
      <SettleDialog
        title={t('persNeedsSettlementBeforeCancelling')}
        intro={`${t('vocabCannotCancel2')} «${entry.title}» ${t('vocabBeforeSettlementRemaining')}: ${money(remainingOf(entry), t.stored(ownCurrency))}`}
        noteLabel={t('persWhatDoneSettlementNotes')}
        options={[{ mode: 'ok', label: 'تمت التسوية' }]}
        busy={busy}
        error={closeError}
        onPick={(_, note) =>
          runClose(async () => {
            await settleBeforeDelete(entry, note)
            await cancelDebt(entry, '')
          }, 'أُلغي الدين')
        }
        onCancel={() => setClosing(null)}
      />
    ) : (
      <Confirm
        open
        title={t('persCancelDebt')}
        message={t('persDebtCancelledKeptReference')}
        confirmLabel={t('persCancelDebt')}
        danger
        busy={busy}
        error={closeError}
        onConfirm={() => runClose(() => cancelDebt(entry, debtReason), 'أُلغي الدين')}
        onCancel={() => setClosing(null)}
      />
    ))
  const renderMoneyDialogs = () =>
    (money$.pay || money$.increase) && (
      <div className="mt-2 grid grid-cols-2 gap-2">
        {money$.pay && (
          <button
            type="button"
            onClick={() => setMoneyForm('pay')}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand-mid text-[13px] font-extrabold text-white hover:bg-brand"
          >
            <HandCoins className="size-4" />
            {t('vocabRecordPaymentPartialPayment')}
          </button>
        )}
        {money$.increase && (
          <button
            type="button"
            onClick={() => setMoneyForm('increase')}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
          >
            <TrendingUp className="size-4" />
            {t('persAdditionPreviousDebt')}
          </button>
        )}
      </div>
    )
  const renderCustodyCancel = () =>
    closing === 'custody-cancel' && (
      <SettleDialog
        title={t('persSettleCustodyBeforeCancelling')}
        intro={t('vocabCustodyCannotCancelledWithout')}
        noteLabel={t('persSettlementReason')}
        options={[
          { mode: 'cancel', label: 'إلغاء العهدة', danger: true },
          { mode: 'archive', label: 'تسوية وأرشفة' },
        ]}
        busy={busy}
        error={closeError}
        onPick={(mode, note) =>
          runClose(
            () => settleCustody(entry, note, mode as SettleMode, true, me.fnd),
            mode === 'archive' ? 'تمت تسوية العهدة ونُقلت إلى الأرشيف' : 'أُلغيت العهدة بعد التسوية — يمكنك حذفها',
          )
        }
        onCancel={() => setClosing(null)}
      />
    )
  const renderConfirm = () => (
    <Confirm
      open={!!action}
      title={action === 'delete' ? t('shrDeleteCommitment') : t('vocabArchiveCommitment')}
      message={`«${entry.title}» — ${action === 'archive' ? t('webMoveArchiveRestoreLater') : t('webMoveTrashWhereRestore')}`}
      confirmLabel={action === 'delete' ? t('commonDelete') : t('noticeArchive')}
      danger={action === 'delete'}
      busy={busy}
      error={actionError}
      onConfirm={runAction}
      onCancel={() => {
        setAction(null)
        setActionError('')
      }}
    />
  )
  const renderMedicineActions = () =>
    isMedicine && (
      <div className="mt-2 grid grid-cols-3 gap-2">
        {MEDICATION_ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => {
              setCloseError('')
              setDose(a)
            }}
            className={`flex h-11 items-center justify-center rounded-inner text-[13px] font-extrabold ${a === 'تسجيل التناول' ? 'bg-brand-mid text-white hover:bg-brand' : 'border border-hairline bg-white text-body hover:bg-surface'}`}
          >
            {t.stored(a)}
          </button>
        ))}
      </div>
    )
  const renderSettleDelete = () =>
    closing === 'settle-delete' && (
      <SettleDialog
        title={t('persNeedsSettlementBeforeDeleting')}
        intro={`${t('vocabCannotDelete')} «${entry.title}» ${t('vocabBeforeSettlementRemaining')}: ${money(isCustody ? custodyRemaining(entry) : remainingOf(entry), t.stored(ownCurrency))}`}
        noteLabel={t('persWhatDoneSettlementNotes')}
        options={[{ mode: 'ok', label: 'تمت التسوية' }]}
        busy={busy}
        error={closeError}
        onPick={(_, note) =>
          runClose(async () => {
            await settleBeforeDelete(entry, note)
            await trashEntry(entry)
          }, 'نُقل الالتزام إلى سلة المحذوفات')
        }
        onCancel={() => setClosing(null)}
      />
    )
  const renderSharedEdit = () =>
    page === 'shared' &&
    SHARED_FORMS[entry.entry_type] &&
    !['مؤرشف', 'ملغاة', 'محذوف'].includes(entry.status) &&
    iAmManager(
      entry.details ?? {},
      me.fnd,
      [String(store.data?.['settings_profile_name'] ?? '').trim(), me.name].filter(Boolean),
    ) && (
      <button
        type="button"
        onClick={onEditShared}
        className="mt-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-inner bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
      >
        <Pencil className="size-4" />
        {t('astEditDetails')}
      </button>
    )
  const renderSharedActions = () =>
    page === 'shared' && (
      <div className="mt-2 grid grid-cols-3 gap-2">
        {LEDGER_TYPES.includes(entry.entry_type) && !['مؤرشف', 'ملغاة', 'محذوف'].includes(entry.status) ? (
          <button
            type="button"
            onClick={onAddExpense}
            className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-brand text-[13px] font-extrabold text-white hover:bg-brand-dark"
          >
            <Receipt className="size-4" />
            {t('shrNewExpense')}
          </button>
        ) : (
          <span />
        )}
        <SharedActions entry={entry} currency={currency} onChanged={(m) => onChanged?.(m)} />
      </div>
    )
  const renderNewCourseConfirm = () => (
    <Confirm
      open={askNewCourse}
      title={newCourseKind === 'custody' ? t('persStartNewCustody') : t('persStartNewCourse')}
      message={
        newCourseKind === 'custody'
          ? `${t('vocabDetailsOpen')} «${entry.title}» ${t('webOpenTodayDateChange')} ${custodyNumber(entry.details)} ${t('vocabAllInformationExpenses')}`
          : `${t('vocabDetailsOpen')} «${entry.title}» ${t('webOpenSoChangeDate')}`
      }
      onConfirm={() => {
        setAskNewCourse(false)
        onNewCourse?.()
      }}
      onCancel={() => setAskNewCourse(false)}
    />
  )
  const ctx: EntryRecordsCtx = { logs, bucket, t, x, entry, currency, isDebt }
  return (
    <div>
      {/* «أنا» فوق النوع: القسم ظاهر حتى لو فُتح البند من تنبيه أو إشعار. */}
      <p className="text-[12px] font-bold" style={{ color }}>
        {page === 'personal' ? `${t('commonMe')} · ${t.stored(typeLabel)}` : t.stored(typeLabel)}
      </p>
      <h2 dir="auto" className="mt-1 text-[20px] font-extrabold text-title">
        {entry.title}
      </h2>
      {isDebt && (
        <p dir="auto" data-testid="debt-party" className="mt-1 text-[12.5px] font-bold text-sub">
          {debtPartyLine(entry.details ?? {}, me.fnd, t)}
        </p>
      )}
      {/* بانتظار قبول الطرف الآخر وفيه سداد سابق: من أين جاء الفرق (كالتطبيق). */}
      {renderPendingNote(ctx)}
      {entry.attachment_url && (
        <FileButton className="mt-3" file={{ bucket, path: entry.attachment_url }} label={t('shrOpenAttachment')} />
      )}
      {renderActions()}
      {/* «تفويض آخرين» على هذا البند نفسه (قسمه والبند مختاران مسبقًا). */}
      {editable && personalTarget(entry) && (
        <Link
          data-testid="entry-delegate"
          to={`/delegations?target=${encodeURIComponent(encodeTarget(personalTarget(entry)!).slice(8))}`}
          className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-inner border border-hairline bg-white text-[13px] font-extrabold text-body hover:bg-surface"
        >
          <UsersRound className="size-4" />
          {t('persDelegateOthers')}
        </Link>
      )}
      {newCourseKind && (
        <button
          type="button"
          onClick={() => setAskNewCourse(true)}
          className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-inner border border-hairline bg-white text-[13px] font-extrabold text-body hover:bg-surface"
        >
          <RotateCcw className="size-4" />
          {newCourseKind === 'custody' ? t('persStartNewCustody') : t('persStartNewCourse')}
        </button>
      )}
      {renderNewCourseConfirm()}
      {renderMedicineActions()}
      <Confirm
        open={!!dose}
        title={dose ?? ''}
        message={`«${entry.title}» — ${t.stored(dose ?? '')}`}
        busy={busy}
        error={closeError}
        onConfirm={() => dose && runClose(() => logMedication(entry, dose), `${t('vocabSaved')}: ${t.stored(dose)}`)}
        onCancel={() => setDose(null)}
      />
      {renderCustodyCancel()}
      {renderSettleDelete()}
      {renderDebtCancel()}
      {renderMoneyDialogs()}
      {moneyForm === 'pay' && (
        <PaymentForm
          entry={entry}
          currency={ownCurrency}
          me={me}
          onClose={() => setMoneyForm(null)}
          onDone={(message) => {
            setMoneyForm(null)
            onChanged?.(message)
          }}
        />
      )}
      {moneyForm === 'increase' && (
        <IncreaseForm
          entry={entry}
          currency={ownCurrency}
          me={me.fnd}
          onClose={() => setMoneyForm(null)}
          onDone={(message) => {
            setMoneyForm(null)
            onChanged?.(message)
          }}
        />
      )}
      {renderSharedEdit()}
      {renderSharedActions()}
      {page === 'shared' && (
        <button
          type="button"
          onClick={shareSharedPdf}
          className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-inner border border-brand text-[13px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <FileText className="size-4" />
          {t('pdfShareTitle')}
        </button>
      )}
      {pdf.ui}
      {page === 'shared' && <SharedBanners entry={entry} onChanged={(m) => onChanged?.(m)} />}
      {renderConfirm()}
      {renderSummary()}

      {isCustody && <CustodyPanel entry={entry} currency={ownCurrency} me={me} onChanged={(m) => onChanged?.(m)} />}
      {page === 'personal' && entry.entry_type === 'دين / قرض / سلفة' && (
        <DebtRequests entry={entry} me={me} currency={ownCurrency} onChanged={(m) => onChanged?.(m)} />
      )}
      {page === 'personal' && (
        <FollowupPanel
          entry={entry}
          canWrite={editable && !['مؤرشف', 'محذوف'].includes(entry.status)}
          onChanged={(m) => onChanged?.(m)}
        />
      )}

      {page === 'shared' && (
        <SharedDetails
          details={entry.details ?? {}}
          entryType={entry.entry_type}
          currency={currency}
          entry={entry}
          onChanged={onChanged}
        />
      )}

      {renderLogs(ctx)}

      {renderPayments(ctx)}
      {renderAppointments(ctx)}
      {x && x.notes.length > 0 && (
        <DetailBlock title={t('astNotes')} count={x.notes.length}>
          {x.notes.map((n) => (
            <div key={n.id} className="card-inner px-3 py-2 text-[12px]">
              <p className="font-bold text-ink">{n.title}</p>
              <p className="whitespace-pre-line text-sub">{n.content}</p>
              <p className="mt-1 text-[11px] text-muted">{date(n.created_at)}</p>
            </div>
          ))}
        </DetailBlock>
      )}
      {renderPeople(ctx)}

      <p className="mt-5 rounded-inner bg-surface px-4 py-3 text-[12px] text-sub">
        {page === 'personal'
          ? editable
            ? t('webChangesSavedAccountAppear')
            : entry.user_id && user?.id && entry.user_id !== user.id
              ? t('webCommitmentDetailsEditedOwner')
              : t('webTypeEditedAppNow')
          : t('webChangesSavedSharedCommitment')}
      </p>
    </div>
  )
}

function DetailBlock({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <div className="mt-5">
      <p className="mb-2 flex items-center gap-2 text-[14px] font-extrabold text-title">
        <span className="h-4 w-1 rounded-full bg-gold" />
        {t.stored(title)}
        <span className="rounded-full bg-surface px-2 text-[11px] text-sub">{count}</span>
      </p>
      <div className="flex flex-col gap-2 rounded-inner bg-surface p-2">{children}</div>
    </div>
  )
}
