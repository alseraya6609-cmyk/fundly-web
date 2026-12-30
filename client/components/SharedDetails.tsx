import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, FileText, Handshake, PlusCircle, Trash2, X } from 'lucide-react'
import { useStore, type Entry } from '@/lib/data'
import { errorText } from '@/lib/supabase'
import { publicName as publicNameOf } from '@/lib/requestsWrite'
import {
  LEDGER_TYPES,
  SharedError,
  addContribution,
  canDeleteExpense,
  deleteSharedExpense,
  decideLedgerItem,
  isLumpSum,
  joinOf,
  leaveOf,
  recordSettlements,
} from '@/lib/sharedWrite'
import { FileError, uploadDeviceFile } from '@/lib/files'
import { Confirm } from './Confirm'
import { Sheet } from './ui'
import { MemberDatesActions } from './SharedLifecycle'
import { RoscaMemberActions, SharedSimpleSections } from './SharedSections'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { money } from '@/lib/format'
import {
  POT,
  PENDING,
  acceptances,
  budget,
  contributions,
  expenses,
  fndIn,
  hasBudget,
  iAmManager,
  memberNets,
  parseMoney,
  memberNames,
  members,
  remaining,
  settleTransfers,
  settlements,
  total,
  totalsByCategory,
  withoutFnd,
  awaitingCount,
  managerEntry,
} from '@/lib/shared'

import { FileButton } from './FileButton'
import { useRecordShare } from './RecordShare'
import { settlementDoc } from '@/lib/sharedPdf'

import { CircleView } from '@/components/RoscaView'
import { Block, Stat, ReceiptPicker } from '@/components/SharedParts'

/**
 * تفاصيل الالتزام المشترك كما يعرضها التطبيق: الأعضاء ودعواتهم، والميزانية
 * والمصروفات والأرصدة والتسوية، أو دورات الجمعية. للعرض فقط.
 */
/** الكتابة في الدفتر من الموقع: المسؤول يوافق، وكل عضو يضيف ميزانية ويسجّل التسوية. */
type LedgerActions = {
  manager: boolean
  addBudget?: () => void
  settle?: () => void
  /** حذف مصروف: للمسؤول، وللعضو ما أرسله ولم يُعتمد. */
  canDelete?: (e: { status: string; submittedBy: string }) => boolean
  deleteExpense?: (id: string, label: string) => void
}

export function SharedDetails({
  details,
  entryType,
  currency,
  entry,
  onChanged,
}: {
  details: Record<string, unknown>
  entryType: string
  currency: string
  entry?: Entry
  onChanged?: (message: string) => void
}) {
  const { t } = useI18n()
  const { profile } = useSession()
  const fnd = profile?.fnd_id ?? ''
  const cur = t.stored(String(details['العملة'] ?? '').trim() || currency)
  const list = members(details)
  const names = memberNames(details)
  const replies = acceptances(details)
  const isCircle = entryType === 'جمعية مالية' || entryType === 'جمعية'
  const shown = (name: string) => (name === POT ? t.stored(POT) : withoutFnd(name) || name)

  // الكتابة: الموافقة على الطلبات والميزانية الإضافية (للمسؤول).
  const store = useStore()
  const qc = useQueryClient()
  const fullName = String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name || ''
  const shownName = publicNameOf(store.data, profile?.display_name ?? '')
  const myNames = [fullName, shownName].filter(Boolean)
  // بانتظار موافقة الأعضاء: لا يُستعمل الالتزام (لا مصروفات ولا مساهمات) حتى يوافق الجميع.
  const waiting = entry ? awaitingCount(details, entry.created_at, fnd) : 0
  const writable = !!entry && !['مؤرشف', 'ملغاة', 'محذوف'].includes(entry.status) && waiting === 0
  const manager = writable && iAmManager(details, fnd, myNames)
  const [deciding, setDeciding] = useState<{
    kind: 'expense' | 'contribution'
    id: string
    label: string
    approve: boolean
  } | null>(null)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [settleOpen, setSettleOpen] = useState(false)
  const [removingExpense, setRemovingExpense] = useState<{ id: string; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function runDecision() {
    if (!entry || !deciding) return
    setBusy(true)
    setError('')
    try {
      await decideLedgerItem(entry, deciding.kind, deciding.id, deciding.approve, fnd, myNames)
      await qc.invalidateQueries({ queryKey: ['shared'] })
      onChanged?.(
        deciding.kind === 'expense'
          ? deciding.approve
            ? 'تمت الموافقة على المصروف'
            : 'تم رفض المصروف'
          : deciding.approve
            ? 'تمت الموافقة على الميزانية الإضافية'
            : 'تم رفض الميزانية الإضافية',
      )
      setDeciding(null)
    } catch (e) {
      setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
    } finally {
      setBusy(false)
    }
  }

  const actions: LedgerActions | undefined = writable
    ? {
        manager,
        addBudget: isLumpSum(details) ? () => setBudgetOpen(true) : undefined,
        // «تسوية الحساب» للمسؤول وحده (العضو لا يراها إطلاقًا)، وبعد موافقة الجميع.
        settle: manager ? () => setSettleOpen(true) : undefined,
        canDelete: (e) => canDeleteExpense(e, manager, myNames),
        deleteExpense: (id, label) => {
          setError('')
          setRemovingExpense({ id, label })
        },
      }
    : undefined

  const renderMembers = () =>
    list.length > 0 && (
      <Block
        title={t('shrMembers')}
        count={list.length}
        action={
          entry && isCircle ? (
            <RoscaMemberActions entry={entry} onChanged={(m) => onChanged?.(m)} />
          ) : entry && LEDGER_TYPES.includes(entryType) ? (
            <MemberDatesActions entry={entry} currency={currency} onChanged={(m) => onChanged?.(m)} />
          ) : undefined
        }
      >
        {list.map((m, i) => {
          const id = fndIn(m.name)
          const reply = id ? replies[id]?.state : ''
          const state =
            reply === 'accepted' ? 'قبِل' : reply === 'rejected' ? 'رفض' : reply === 'cancelled' ? 'أُلغيت الدعوة' : ''
          return (
            <div key={i} className="card-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span dir="auto" className="text-[13px] font-bold text-ink">
                {withoutFnd(m.name) || m.name}
                {id && id === fnd ? <span className="ms-1 text-[11px] text-brand">({t('commonMe')})</span> : null}
              </span>
              <span className="text-[11px] text-muted">
                {t.stored(m.role)}
                {state ? ` · ${t.stored(state)}` : ''}
                {joinOf(details, m.name.trim()) ? ` · ${t('webJoined')} ${joinOf(details, m.name.trim())}` : ''}
                {leaveOf(details, m.name.trim()) ? ` · ${t('webLeft')} ${leaveOf(details, m.name.trim())}` : ''}
              </span>
            </div>
          )
        })}
      </Block>
    )
  return (
    <div>
      {waiting > 0 && (
        <p
          data-testid="shared-waiting"
          className="mb-3 rounded-inner bg-gold-soft px-4 py-3 text-[12.5px] font-bold text-gold-dark"
        >
          {t('vocabAwaitingApproval4')} ({waiting}) — {t('shrCommitmentCannotUsedUntil')}
        </p>
      )}
      {renderMembers()}
      {isCircle ? (
        <CircleView
          details={details}
          names={names}
          cur={cur}
          shown={shown}
          rosca={
            writable && entry
              ? {
                  entry,
                  manager,
                  fnd,
                  myNames,
                  currency: String(details['العملة'] ?? '').trim() || currency,
                  onChanged: (m) => onChanged?.(m),
                }
              : undefined
          }
        />
      ) : (
        <LedgerView
          details={details}
          names={names}
          cur={cur}
          shown={shown}
          actions={actions}
          onDecide={(kind, id, label, approve) => {
            setError('')
            setDeciding({ kind, id, label, approve })
          }}
        />
      )}
      <Confirm
        open={!!deciding}
        title={deciding?.approve ? t('shrApproval') : t('delInReject')}
        message={`«${deciding?.label ?? ''}» — ${deciding?.kind === 'expense' ? (deciding?.approve ? t('vocabApproveExpense') : t('vocabRejectExpense')) : deciding?.approve ? t('vocabApproveExtraBudget') : t('vocabRejectExtraBudget')}`}
        confirmLabel={deciding?.approve ? t('shrApproval') : t('delInReject')}
        danger={deciding?.approve === false}
        busy={busy}
        error={error}
        onConfirm={runDecision}
        onCancel={() => setDeciding(null)}
      />
      <Confirm
        open={!!removingExpense}
        title={t('shrDeleteExpense')}
        message={`«${removingExpense?.label ?? ''}» — ${t('webDeletedBalancesChangeAccordingly')}`}
        confirmLabel={t('commonDelete')}
        danger
        busy={busy}
        error={error}
        onConfirm={async () => {
          if (!entry || !removingExpense) return
          setBusy(true)
          setError('')
          try {
            await deleteSharedExpense(entry, removingExpense.id, fnd, myNames)
            await qc.invalidateQueries({ queryKey: ['shared'] })
            setRemovingExpense(null)
            onChanged?.('تم حذف المصروف')
          } catch (e) {
            setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
          } finally {
            setBusy(false)
          }
        }}
        onCancel={() => setRemovingExpense(null)}
      />
      {entry && <SharedSimpleSections entry={entry} onChanged={(m) => onChanged?.(m)} />}
      {entry && budgetOpen && (
        <BudgetForm
          entry={entry}
          members={names}
          cur={cur}
          shown={shown}
          fnd={fnd}
          myNames={myNames}
          publicName={shownName}
          manager={manager}
          onClose={() => setBudgetOpen(false)}
          onDone={(message) => {
            setBudgetOpen(false)
            onChanged?.(message)
          }}
        />
      )}
      {entry && settleOpen && (
        <SettleForm
          entry={entry}
          details={details}
          names={names}
          cur={cur}
          shown={shown}
          onClose={() => setSettleOpen(false)}
          onDone={(message) => {
            setSettleOpen(false)
            onChanged?.(message)
          }}
        />
      )}
    </div>
  )
}

/** «تسوية الحساب» (_openSettleUpSheet): التحويلات المقترحة، وتسجيل تحويلات الأعضاء المختارين. */
export function SettleForm({
  entry,
  details,
  names,
  cur,
  shown,
  onClose,
  onDone,
}: {
  entry: Entry
  details: Record<string, unknown>
  names: string[]
  cur: string
  shown: (n: string) => string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const transfers = settleTransfers(details, names)
  const involves = (tr: { from: string; to: string }, n: string) => tr.from === n || tr.to === n
  const involved = names.filter((n) => transfers.some((tr) => involves(tr, n)))
  const [picked, setPicked] = useState<Set<string>>(() => new Set(involved))
  const [file, setFile] = useState<File | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = transfers.filter((tr) => [...picked].some((n) => involves(tr, n)))

  async function save() {
    setBusy(true)
    setError('')
    try {
      const receipt = file ? await uploadDeviceFile(file) : ''
      const fully = await recordSettlements(entry, [...picked], transfers, receipt)
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setConfirming(false)
      onDone(fully ? 'تمت تسوية الحساب بالكامل — الحالة: مكتملة' : 'تم تسجيل التسوية')
    } catch (e) {
      setError(
        e instanceof SharedError || e instanceof FileError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'),
      )
    } finally {
      setBusy(false)
    }
  }

  // مستند التسوية PDF رسميًا (_shareSettlementPdf) للتحويلات المختارة بتاريخ اليوم.
  const pdf = useRecordShare()
  const today = new Date()
  const sharePdf = () =>
    pdf.start(
      () =>
        settlementDoc(entry, selected, `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`, {
          t,
          currency: cur,
          memberList: names,
        }),
      false,
    )

  return (
    <Sheet open onClose={onClose}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[18px] font-extrabold text-title">{t('shrSettleAccount')}</p>
        <button
          type="button"
          onClick={sharePdf}
          title={t('pdfShareTitle')}
          aria-label={t('pdfShareTitle')}
          className="grid size-9 place-items-center rounded-full bg-surface text-brand hover:bg-line"
        >
          <FileText className="size-4" />
        </button>
      </div>
      {pdf.ui}
      {transfers.length === 0 ? (
        <p className="mt-4 rounded-inner bg-brand-soft px-4 py-3 text-[13px] font-bold text-brand">
          {t('shrAccountSettledNoPending')}
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-2 rounded-inner bg-surface p-2">
            {transfers.map((tr, i) => (
              <div
                key={i}
                className={`card-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px] ${selected.includes(tr) ? '' : 'opacity-50'}`}
              >
                <span dir="auto" className="text-ink">
                  <b>{shown(tr.from)}</b> {t('webPays')} <b>{shown(tr.to)}</b>
                </span>
                <span className="font-bold text-gold-dark">{money(tr.amount, cur)}</span>
              </div>
            ))}
          </div>
          <p className="mb-1.5 mt-4 text-[12px] font-extrabold text-title">{t('shrMembers')}</p>
          <div className="flex flex-wrap gap-2">
            {involved.map((n) => {
              const on = picked.has(n)
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const next = new Set(picked)
                    if (on) next.delete(n)
                    else next.add(n)
                    setPicked(next)
                  }}
                  className={`h-9 rounded-full px-3 text-[12px] font-bold ${on ? 'bg-brand-soft text-brand' : 'bg-field text-sub'}`}
                >
                  {on ? '✓ ' : ''}
                  {shown(n)}
                </button>
              )
            })}
          </div>
          <div className="mt-4">
            <ReceiptPicker file={file} onChange={setFile} label={t('shrSettlementBillsIfAny')} />
          </div>
          {error && !confirming && (
            <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
              {t.message(error)}
            </p>
          )}
          <button
            type="button"
            disabled={!selected.length}
            onClick={() => {
              setError('')
              setConfirming(true)
            }}
            className="mt-5 flex h-13 w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {t('vocabRecordSettlement')} ({selected.length})
          </button>
        </>
      )}
      <Confirm
        open={confirming}
        title={t('commonConfirm')}
        message={t('vocabRecordSettlement2')}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </Sheet>
  )
}

/** «ميزانية إضافية» (_openContributionForm): من المسؤول معتمدة، ومن العضو بصورة الإيصال وبانتظار الموافقة. */
function BudgetForm({
  entry,
  members,
  cur,
  shown,
  fnd,
  myNames,
  publicName,
  manager,
  onClose,
  onDone,
}: {
  entry: Entry
  members: string[]
  cur: string
  shown: (n: string) => string
  fnd: string
  myNames: string[]
  publicName: string
  manager: boolean
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const now = new Date()
  const [file, setFile] = useState<File | null>(null)
  const [member, setMember] = useState(members[0] ?? '')
  const [amountText, setAmountText] = useState('')
  const [dateValue, setDateValue] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
  )
  const [note, setNote] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const amount = parseMoney(amountText)
  const [y, m, d] = dateValue.split('-').map((x) => parseInt(x, 10))
  const dmy = dateValue ? `${d}/${m}/${y}` : ''
  const fieldClass =
    'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none focus:border-gold'

  async function save() {
    setBusy(true)
    setError('')
    try {
      const receipt = file ? await uploadDeviceFile(file) : ''
      const status = await addContribution(entry, member, amount, dmy, note, fnd, myNames, publicName, receipt)
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setConfirming(false)
      const added = `${shown(member)} ${t('vocabAdded')} ${money(amount, cur)} ${t('vocabExtraBudget')}`
      onDone(status === 'معتمد' ? added : `${added} — ${t('vocabSentManagerApproval')}`)
    } catch (e) {
      setError(
        e instanceof SharedError || e instanceof FileError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose}>
      <p className="text-[18px] font-extrabold text-title">{t('shrAdditionalBudget')}</p>
      <p className="mt-0.5 text-[12px] text-muted">{t('shrPaymentTopBaseContribution')}</p>
      <p className="mb-1.5 mt-4 text-[12px] font-extrabold text-title">{t('shrWhoPaidContribution')}</p>
      <div className="flex flex-wrap gap-2">
        {members.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setMember(n)}
            className={`h-9 rounded-full px-3 text-[12px] font-bold ${member === n ? 'bg-brand-soft text-brand' : 'bg-field text-sub'}`}
          >
            {shown(n)}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">
            {t('commonAmount')} * ({t.stored(cur)})
          </span>
          <input
            dir="ltr"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('commonDate')}</span>
          <input type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} className={fieldClass} />
        </label>
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">{t('astNote')}</span>
          <textarea
            rows={2}
            dir="auto"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${fieldClass} h-auto py-3`}
          />
        </label>
        <div className="col-span-2">
          <ReceiptPicker
            file={file}
            onChange={setFile}
            label={manager ? t('shrAttachReceiptPhoto') : t('shrAttachReceiptPhoto2')}
          />
        </div>
      </div>
      {error && !confirming && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          if (amount <= 0) {
            setError(t('shrEnterContributionAmount'))
            return
          }
          if (!manager && !file) {
            setError(t('shrAttachPhotoReceiptInvoice'))
            return
          }
          setError('')
          setConfirming(true)
        }}
        className="mt-5 flex h-13 w-full items-center justify-center rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark"
      >
        {t('shrSaveContribution')}
      </button>
      <Confirm
        open={confirming}
        title={t('commonConfirm')}
        message={`${t('vocabRecord2')}: ${shown(member)} ${t('vocabAdded')} ${money(amount, cur)} ${t('vocabExtraBudget')}؟`}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </Sheet>
  )
}

function DecideButtons({ onApprove, onReject }: { onApprove: () => void; onReject: () => void }) {
  const { t } = useI18n()
  return (
    <span className="mt-1.5 flex gap-2">
      <button
        type="button"
        onClick={onApprove}
        className="flex h-8 items-center gap-1 rounded-inner bg-brand px-3 text-[12px] font-extrabold text-white hover:bg-brand-dark"
      >
        <Check className="size-3.5" />
        {t('shrApproval')}
      </button>
      <button
        type="button"
        onClick={onReject}
        className="flex h-8 items-center gap-1 rounded-inner bg-danger-soft px-3 text-[12px] font-extrabold text-danger hover:bg-danger/15"
      >
        <X className="size-3.5" />
        {t('delInReject')}
      </button>
    </span>
  )
}

function LedgerView({
  details,
  names,
  cur,
  shown,
  actions,
  onDecide,
}: {
  details: Record<string, unknown>
  names: string[]
  cur: string
  shown: (n: string) => string
  actions?: LedgerActions
  onDecide: (kind: 'expense' | 'contribution', id: string, label: string, approve: boolean) => void
}) {
  const { t } = useI18n()
  // القوائم تُعرض الأحدث أولًا (تُحفظ ملحقة بآخرها).
  const all = expenses(details)
  const contribs = contributions(details)
  const settles = settlements(details)
  if (!all.length && !contribs.length && !settles.length && !hasBudget(details)) return null
  const addBudget = actions?.addBudget
  const settle = actions?.settle
  const spent = total(details)
  const nets = memberNets(details, names)
  const transfers = settleTransfers(details, names)
  const pending = transfers.length > 0
  const byCategory = totalsByCategory(details)

  const renderExpenses = () =>
    all.length > 0 && (
      <Block title={t('astExpenses')} count={all.length}>
        {[...all].reverse().map((e) => (
          <div key={e.id} className="card-inner px-3 py-2 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span dir="auto" className="font-bold text-ink">
                {e.description || t('shrExpense')}
              </span>
              <span className="font-bold text-ink">{money(e.amount, cur)}</span>
            </div>
            <p className="text-[11px] text-muted">
              {t('vocabPaid4')}: {shown(e.payer)}
              {/* المسؤول: «(المسؤول)» بجانب اسمه. */}
              {e.payer !== POT && !!managerEntry(details) && shown(e.payer) === shown(managerEntry(details))
                ? ` (${t('shrResponsiblePerson')})`
                : ''}{' '}
              · {e.date} · {t.stored(e.category)} · {t.stored(e.method)}
              {e.status !== 'معتمد' && (
                <span className={e.status === PENDING ? 'font-bold text-gold-dark' : 'font-bold text-danger'}>
                  {' '}
                  · {t.stored(e.status)}
                </span>
              )}
            </p>
            {e.receipt && <FileButton className="mt-1" file={{ localPath: e.receipt }} label={t('vocabInvoice')} />}
            {actions?.manager && e.status === PENDING && (
              <DecideButtons
                onApprove={() => onDecide('expense', e.id, e.description || t('shrExpense'), true)}
                onReject={() => onDecide('expense', e.id, e.description || t('shrExpense'), false)}
              />
            )}
            {actions?.deleteExpense && actions.canDelete?.(e) && (
              <button
                type="button"
                onClick={() => actions.deleteExpense?.(e.id, e.description || t('shrExpense'))}
                className="mt-1 flex items-center gap-1 text-[11.5px] font-extrabold text-danger"
              >
                <Trash2 className="size-3.5" />
                {t('shrDeleteExpense')}
              </button>
            )}
          </div>
        ))}
      </Block>
    )
  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label={t('vocabTotalExpenses2')} value={money(spent, cur)} />
        {hasBudget(details) && <Stat label={t('shrBudget')} value={money(budget(details), cur)} />}
        {hasBudget(details) && (
          <Stat
            label={t('astRemaining')}
            value={money(remaining(details), cur)}
            color={remaining(details) < -0.01 ? '#C4392E' : '#0A5A50'}
          />
        )}
      </div>
      {(addBudget || (settle && pending)) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {settle && pending && (
            <button
              type="button"
              onClick={settle}
              className="flex h-10 items-center gap-1.5 rounded-inner bg-brand px-3 text-[12px] font-extrabold text-white hover:bg-brand-dark"
            >
              <Handshake className="size-4" />
              {t('shrSettleAccount')}
            </button>
          )}
          {addBudget && (
            <button
              type="button"
              onClick={addBudget}
              className="flex h-10 items-center gap-1.5 rounded-inner border border-line bg-white px-3 text-[12px] font-extrabold text-brand hover:bg-brand-soft"
            >
              <PlusCircle className="size-4" />
              {t('shrAdditionalBudget')}
            </button>
          )}
        </div>
      )}

      {byCategory.length > 0 && (
        <Block title={t('webExpensesCategory')}>
          {byCategory.map(([cat, v]) => (
            <div key={cat} className="card-inner flex items-center justify-between px-3 py-2 text-[12px]">
              <span className="font-bold text-ink">{t.stored(cat)}</span>
              <span className="text-sub">{money(v, cur)}</span>
            </div>
          ))}
        </Block>
      )}

      {Object.keys(nets).length > 0 && (
        <Block title={t('shrBalances')}>
          {Object.entries(nets).map(([name, v]) => (
            <div key={name} className="card-inner flex items-center justify-between px-3 py-2 text-[12px]">
              <span dir="auto" className="font-bold text-ink">
                {shown(name)}
              </span>
              <span className="font-bold" style={{ color: v > 0.01 ? '#0A5A50' : v < -0.01 ? '#C4392E' : '#8C9A97' }}>
                {v > 0.01
                  ? `${t('vocabThem')} ${money(v, cur)}`
                  : v < -0.01
                    ? `${t('vocabTheyOwe')} ${money(-v, cur)}`
                    : t('webSettled')}
              </span>
            </div>
          ))}
        </Block>
      )}

      {transfers.length > 0 && (
        <Block title={t('webSuggestedSettlement')} count={transfers.length}>
          {transfers.map((tr, i) => (
            <div key={i} className="card-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]">
              <span dir="auto" className="text-ink">
                <b>{shown(tr.from)}</b> {t('webPays')} <b>{shown(tr.to)}</b>
              </span>
              <span className="font-bold text-gold-dark">{money(tr.amount, cur)}</span>
            </div>
          ))}
        </Block>
      )}

      {renderExpenses()}

      {contribs.length > 0 && (
        <Block title={t('vocabContributions')} count={contribs.length}>
          {[...contribs].reverse().map((c) => (
            <div
              key={c.id}
              className="card-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]"
            >
              <span className="font-bold text-ink">{shown(c.member)}</span>
              <span className="text-muted">{c.date}</span>
              <span className="font-bold text-brand">
                {money(c.amount, cur)}
                {c.status !== 'معتمد' ? ` · ${t.stored(c.status)}` : ''}
              </span>
              {c.receipt && <FileButton file={{ localPath: c.receipt }} label={t('shrReceipt')} />}
              {actions?.manager && c.status === PENDING && (
                <span className="w-full">
                  <DecideButtons
                    onApprove={() =>
                      onDecide('contribution', c.id, `${shown(c.member)} — ${money(c.amount, cur)}`, true)
                    }
                    onReject={() =>
                      onDecide('contribution', c.id, `${shown(c.member)} — ${money(c.amount, cur)}`, false)
                    }
                  />
                </span>
              )}
            </div>
          ))}
        </Block>
      )}

      {settles.length > 0 && (
        <Block title={t('vocabSettlements')} count={settles.length}>
          {[...settles].reverse().map((s) => (
            <div
              key={s.id}
              className="card-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]"
            >
              <span dir="auto" className="text-ink">
                <b>{shown(s.from)}</b> {t('webPaid')} <b>{shown(s.to)}</b>
              </span>
              <span className="text-muted">{s.date}</span>
              <span className="font-bold text-brand">{money(s.amount, cur)}</span>
              {s.receipt && <FileButton file={{ localPath: s.receipt }} label={t('shrReceipt')} />}
            </div>
          ))}
        </Block>
      )}
    </>
  )
}
