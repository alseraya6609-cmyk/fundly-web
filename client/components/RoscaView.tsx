// عرض الجمعية: الدورات والمساهمات والتسليم (نُقل من components/SharedDetails.tsx).

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Gift, PlusCircle, Repeat, Trash2, Undo2 } from 'lucide-react'
import { type Entry } from '@/lib/data'
import { errorText } from '@/lib/supabase'
import {
  SharedError,
  addRoscaPayment,
  deleteRoscaPayment,
  decideRoscaPayment,
  payoutUnpaid,
  roscaChangeReceiver,
  roscaCycleTotal,
  roscaMarkAllPaid,
  roscaTogglePayout,
} from '@/lib/sharedWrite'
import { FileError, uploadDeviceFile } from '@/lib/files'
import { Confirm } from './Confirm'
import { Sheet } from './ui'
import { useI18n } from '@/lib/i18n'
import { date, money } from '@/lib/format'
import {
  cycleCollected,
  cycleComplete,
  cycleShareOf,
  cycleStatus,
  cycleTarget,
  memberPaid,
  paidBy,
  parseMoney,
  memberNames,
  roscaPlan,
  type RoscaCycle,
} from '@/lib/shared'
import { startOfToday } from '@/lib/metrics'
import { FileButton } from './FileButton'

import { Block, Stat, ReceiptPicker } from '@/components/SharedParts'

export const STATUS_COLOR: Record<string, string> = {
  مكتملة: '#0A5A50',
  متأخرة: '#C4392E',
  جارية: '#CE8422',
  مستحقة: '#A6691A',
  قادمة: '#8C9A97',
}

export type RoscaActions = {
  entry: Entry
  manager: boolean
  fnd: string
  myNames: string[]
  currency: string
  onChanged: (message: string) => void
}

export type RoscaTask =
  | { kind: 'markAll'; index: number; count: number }
  | { kind: 'delete'; index: number; id: string; label: string }
  | { kind: 'cancelPayout'; index: number }
  | { kind: 'receiver'; index: number; picked: string; other: number | null; old: string }

export function CircleView({
  details,
  names,
  cur,
  shown,
  rosca,
}: {
  details: Record<string, unknown>
  names: string[]
  cur: string
  shown: (n: string) => string
  rosca?: RoscaActions
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [form, setForm] = useState<{ index: number; member?: string; pickCycle: boolean } | null>(null)
  const [task, setTask] = useState<RoscaTask | null>(null)
  const [payout, setPayout] = useState<number | null>(null)
  const [receiverFor, setReceiverFor] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const plan = roscaPlan(details, names)
  if (!plan.cycles.length) return null
  const today = startOfToday()

  async function runTask() {
    if (!rosca || !task) return
    setBusy(true)
    setError('')
    try {
      if (task.kind === 'markAll') await roscaMarkAllPaid(rosca.entry, task.index)
      else if (task.kind === 'delete')
        await deleteRoscaPayment(rosca.entry, task.index, task.id, rosca.fnd, rosca.myNames)
      else if (task.kind === 'receiver')
        await roscaChangeReceiver(rosca.entry, task.index, task.picked, {
          me: rosca.fnd,
          myNames: rosca.myNames,
          tr: t,
        })
      else
        await roscaTogglePayout(rosca.entry, task.index, {
          cancel: true,
          recordUnpaid: false,
          me: rosca.fnd,
          myNames: rosca.myNames,
          currency: rosca.currency,
          tr: t,
        })
      await qc.invalidateQueries({ queryKey: ['shared'] })
      rosca.onChanged(
        task.kind === 'markAll'
          ? 'تم تسجيل سداد الجميع بنجاح'
          : task.kind === 'delete'
            ? 'تم حذف المساهمة بنجاح'
            : task.kind === 'receiver'
              ? 'تم تغيير الدور بنجاح'
              : 'تم تحديث تسليم الدورة بنجاح',
      )
      setTask(null)
    } catch (e) {
      setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
    } finally {
      setBusy(false)
    }
  }

  const smallButton =
    'flex h-10 flex-1 items-center justify-center gap-1.5 rounded-field text-[12.5px] font-extrabold disabled:opacity-50'
  const wideButton = 'flex h-10 w-full items-center justify-center gap-1.5 rounded-field text-[12.5px] font-extrabold'
  const renderCycle = (c: RoscaCycle, status: string) => (
    <details key={c.index} className="card-inner px-3 py-2" open={plan.current?.index === c.index}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-extrabold text-title">
          {t('vocabRoundNo')} {c.index}
          {c.receiver ? <span className="font-bold text-sub"> — {shown(c.receiver)}</span> : null}
        </span>
        <span className="flex items-center gap-2 text-[11px]">
          <span className="text-muted">{c.dueDate ? date(c.dueDate) : '—'}</span>
          <span className="rounded-full px-2 py-0.5 font-bold text-white" style={{ background: STATUS_COLOR[status] }}>
            {t.stored(status)}
          </span>
        </span>
      </summary>
      <p className="mt-1 text-[11px] text-sub">
        {t('vocabCollected')}: {money(cycleCollected(c), cur)} / {money(cycleTarget(c), cur)}
        {c.payoutDate ? ` · ${t('webAmountHandedOver')}: ${c.payoutDate}` : ''}
      </p>
      {c.payments.length > 0 && (
        <div className="mt-1 flex flex-col gap-0.5 border-t border-line pt-1">
          {c.payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-ink">{shown(p.member)}</span>
              <span className="text-muted">{p.date}</span>
              <span className="font-bold text-brand">{money(p.amount, cur)}</span>
              {p.receipt && <FileButton file={{ localPath: p.receipt }} label={t('shrReceipt')} />}
              {rosca?.manager && (
                <button
                  type="button"
                  aria-label={t('shrDeleteContribution')}
                  onClick={() => {
                    setError('')
                    setTask({
                      kind: 'delete',
                      index: c.index,
                      id: p.id,
                      label: `${shown(p.member)} · ${money(p.amount, cur)}`,
                    })
                  }}
                  className="grid size-7 place-items-center rounded-inner text-danger hover:bg-danger-soft"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {rosca && (
        <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
          {names.map((n) => (
            <div key={n} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="flex items-center gap-1.5 font-bold text-ink">
                {shown(n)}
                {c.receiver === n && (
                  <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-extrabold text-gold-dark">
                    {t('vocabTurnHolder')}
                  </span>
                )}
              </span>
              {memberPaid(c, n) ? (
                <span className="font-extrabold text-brand-mid">{money(paidBy(c, n), cur)}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setForm({ index: c.index, member: n, pickCycle: false })}
                  className="h-7 rounded-inner px-2 text-[12px] font-extrabold text-brand hover:bg-brand-soft"
                >
                  {t('vocabRecordPayment3')}
                </button>
              )}
            </div>
          ))}
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => setForm({ index: c.index, pickCycle: false })}
              className={`${smallButton} bg-brand text-white hover:bg-brand-dark`}
            >
              <PlusCircle className="size-4" />
              {t('shrRecordContribution')}
            </button>
            <button
              type="button"
              disabled={names.every((n) => memberPaid(c, n))}
              onClick={() => {
                setError('')
                setTask({
                  kind: 'markAll',
                  index: c.index,
                  count: names.filter((n) => !memberPaid(c, n)).length,
                })
              }}
              className={`${smallButton} border border-hairline bg-white text-title hover:bg-surface`}
            >
              <CheckCheck className="size-4" />
              {t('shrEveryonePaid')}
            </button>
          </div>
          {rosca.manager &&
            (c.payoutDate ? (
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setTask({ kind: 'cancelPayout', index: c.index })
                }}
                className={`${wideButton} mt-1 border border-hairline bg-white text-danger hover:bg-danger-soft`}
              >
                <Undo2 className="size-4" />
                {t('shrCancelHandover')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPayout(c.index)}
                  className={`${wideButton} mt-1 bg-brand-mid text-white hover:bg-brand`}
                >
                  <Gift className="size-4" />
                  {t('vocabHandAmountTurnHolder')}
                </button>
                <button
                  type="button"
                  onClick={() => setReceiverFor(c.index)}
                  className={`${wideButton} border border-hairline bg-white text-title hover:bg-surface`}
                >
                  <Repeat className="size-4" />
                  {t('shrChangeTurn')}
                </button>
              </>
            ))}
        </div>
      )}
    </details>
  )
  const renderPendingContributions = () =>
    rosca &&
    (() => {
      const rows = plan.cycles.flatMap((c) =>
        c.pending
          .filter(
            (p) =>
              rosca.manager ||
              rosca.myNames.some((n) => n && p.member.includes(n)) ||
              (!!rosca.fnd && p.member.includes(rosca.fnd)),
          )
          .map((p) => ({ c, p })),
      )
      if (!rows.length) return null
      return (
        <div data-testid="rosca-pending" className="mt-3 rounded-field border border-gold/40 bg-gold-soft p-3">
          <p className="text-[13px] font-extrabold text-gold-dark">
            {rosca.manager
              ? `${t('vocabContributionsAwaitingApproval')} (${rows.length})`
              : t('shrContributionsAwaitingManagerApproval')}
          </p>
          {rows.map(({ c, p }) => (
            <div key={`${c.index}-${p.id}`} className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="min-w-0 flex-1 font-bold text-title">
                {shown(p.member)} — {money(p.amount, cur)} — {t('vocabRound')} {c.index}
                {p.date ? ` · ${p.date}` : ''}
              </span>
              {p.receipt && <FileButton file={{ localPath: p.receipt }} label={t('shrAttachment')} />}
              {rosca.manager && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      setError('')
                      try {
                        await decideRoscaPayment(rosca.entry, c.index, p.id, true, rosca.fnd, rosca.myNames)
                        await qc.invalidateQueries({ queryKey: ['shared'] })
                        rosca.onChanged('تم اعتماد المساهمة')
                      } catch (e) {
                        setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="h-8 rounded-inner bg-brand px-3 text-[12px] font-extrabold text-white"
                  >
                    {t('shrApproval')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      setError('')
                      try {
                        await decideRoscaPayment(rosca.entry, c.index, p.id, false, rosca.fnd, rosca.myNames)
                        await qc.invalidateQueries({ queryKey: ['shared'] })
                        rosca.onChanged('تم رفض المساهمة')
                      } catch (e) {
                        setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="h-8 rounded-inner border border-danger px-3 text-[12px] font-extrabold text-danger"
                  >
                    {t('delInReject')}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )
    })()
  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Stat label={t('vocabContributionPerPerson')} value={money(plan.share, cur)} />
        <Stat label={t('vocabContributionFrequency')} value={t.stored(plan.frequency)} />
        <Stat
          label={t('vocabCurrentRound')}
          value={plan.current ? `${plan.current.index} / ${plan.cycles.length}` : t('shrCompleted')}
        />
        <Stat label={t('webCurrentReceiver')} value={plan.current ? shown(plan.current.receiver) || '—' : '—'} />
      </div>
      {rosca && (
        <button
          type="button"
          onClick={() => setForm({ index: plan.current?.index ?? 1, pickCycle: true })}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-field bg-brand text-[13.5px] font-extrabold text-white hover:bg-brand-dark"
        >
          <PlusCircle className="size-4" />
          {t('shrRecordContribution')}
        </button>
      )}
      {/* مساهمات الأعضاء بانتظار موافقة المسؤول (ملف المالك). */}
      {renderPendingContributions()}
      <Block title={t('vocabCycles')} count={plan.cycles.length}>
        {plan.cycles.map((c) => {
          const status = cycleStatus(plan, c, today)
          return renderCycle(c, status)
        })}
      </Block>
      {rosca && form && (
        <RoscaPaymentForm
          entry={rosca.entry}
          details={details}
          names={names}
          cur={cur}
          shown={shown}
          startIndex={form.index}
          member={form.member}
          pickCycle={form.pickCycle}
          pendingApproval={!rosca.manager}
          onClose={() => setForm(null)}
          onDone={(message) => {
            setForm(null)
            rosca.onChanged(message)
          }}
        />
      )}
      {rosca && payout !== null && (
        <PayoutDialog
          rosca={rosca}
          details={details}
          index={payout}
          cur={cur}
          shown={shown}
          onClose={() => setPayout(null)}
          onDone={(message) => {
            setPayout(null)
            rosca.onChanged(message)
          }}
        />
      )}
      <Sheet open={receiverFor !== null} onClose={() => setReceiverFor(null)}>
        {receiverFor !== null && (
          <div>
            <p className="text-[17px] font-extrabold text-title">{t('shrChangeTurnChooseNew')}</p>
            <div className="mt-3 flex flex-col gap-2">
              {names.map((n) => {
                const turn = plan.cycles.find((c) => c.receiver === n)
                const current = plan.cycles.find((c) => c.index === receiverFor)
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={current?.receiver === n}
                    onClick={() => {
                      setError('')
                      setReceiverFor(null)
                      setTask({
                        kind: 'receiver',
                        index: receiverFor,
                        picked: n,
                        other: turn && turn.index !== receiverFor ? turn.index : null,
                        old: current?.receiver ?? '',
                      })
                    }}
                    className="card-inner flex items-center justify-between px-3 py-2.5 text-start text-[13px] font-bold text-ink hover:bg-line/60 disabled:opacity-50"
                  >
                    <span>{shown(n)}</span>
                    <span className="text-[11px] text-muted">
                      {t('vocabRoundNo')}: {turn?.index ?? '—'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </Sheet>
      <Confirm
        open={!!task}
        title={
          task?.kind === 'markAll'
            ? t('shrRecordPaymentEveryone')
            : task?.kind === 'delete'
              ? t('shrDeleteContribution')
              : task?.kind === 'receiver'
                ? t('shrChangeTurn')
                : t('shrCancelHandover')
        }
        message={
          task?.kind === 'markAll'
            ? `${t('vocabRecorded')} ${task.count} ${t('vocabMembersHavingPaidTheir')} ${task.index}.`
            : task?.kind === 'delete'
              ? `${t('vocabPaymentDeleted')} ${task.label} ${t('vocabRound2')} ${task.index}.`
              : task?.kind === 'receiver'
                ? task.other !== null && task.old
                  ? `${shown(task.picked)} ← ${t('vocabReceiverCycle')} ${task.index}، ${shown(task.old)} ← ${t('vocabReceiverCycle')} ${task.other}`
                  : `${shown(task.picked)} ← ${t('vocabReceiverCycle')} ${task.index}`
                : `${t('vocabRoundAmountHandoverRecord')} ${task?.index ?? ''}.`
        }
        confirmLabel={
          task?.kind === 'markAll'
            ? t('moreRegister')
            : task?.kind === 'delete'
              ? t('commonDelete')
              : task?.kind === 'receiver'
                ? t('commonConfirm')
                : t('shrCancelHandover')
        }
        danger={task?.kind === 'delete' || task?.kind === 'cancelPayout'}
        busy={busy}
        error={error}
        onConfirm={runTask}
        onCancel={() => setTask(null)}
      />
    </>
  )
}

export const restText = (v: number) => (v > 0 ? v.toFixed(v % 1 === 0 ? 0 : 2) : '')

/** _openRoscaPaymentForm: مساهمة عضو في دورة (يختارها عند الإضافة العامة). */
export function RoscaPaymentForm({
  entry,
  details,
  names,
  cur,
  shown,
  startIndex,
  member,
  pickCycle,
  pendingApproval = false,
  onClose,
  onDone,
}: {
  entry: Entry
  details: Record<string, unknown>
  names: string[]
  cur: string
  shown: (n: string) => string
  startIndex: number
  member?: string
  pickCycle: boolean
  /** عضو غير المسؤول: المساهمة «بانتظار الموافقة» حتى يعتمدها المسؤول. */
  pendingApproval?: boolean
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const plan = roscaPlan(details, names)
  const cycleAt = (i: number) => plan.cycles.find((c) => c.index === i)
  const restOf = (i: number, n: string) => {
    const c = cycleAt(i)
    return c ? cycleShareOf(c, n) - paidBy(c, n) : plan.share
  }
  const first = cycleAt(startIndex)
  const unpaid = first ? names.filter((n) => !memberPaid(first, n)) : names
  const now = new Date()
  const [index, setIndex] = useState(startIndex)
  const [payer, setPayer] = useState(member ?? unpaid[0] ?? names[0] ?? '')
  const [amountText, setAmountText] = useState(() =>
    restText(restOf(startIndex, member ?? unpaid[0] ?? names[0] ?? '')),
  )
  const [dateValue, setDateValue] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
  )
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const amount = parseMoney(amountText)
  const [y, m, d] = dateValue.split('-').map((x) => parseInt(x, 10))
  const dmy = dateValue ? `${d}/${m}/${y}` : `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`
  const fieldClass =
    'h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none focus:border-gold'
  const chip = (on: boolean) =>
    `h-9 rounded-full px-3 text-[12px] font-bold ${on ? 'bg-brand-soft text-brand' : 'bg-field text-sub'}`
  const current = cycleAt(index)

  async function save() {
    setBusy(true)
    setError('')
    try {
      const receipt = file ? await uploadDeviceFile(file) : ''
      await addRoscaPayment(entry, index, payer, amount, dmy, note, receipt, pendingApproval)
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setConfirming(false)
      onDone(pendingApproval ? 'أُرسلت المساهمة إلى المسؤول — تُحسب بعد موافقته' : 'تم تسجيل المساهمة بنجاح')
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
      <p className="text-[18px] font-extrabold text-title">
        {t('shrRecordContribution')} — {t('vocabRound')} {index}
      </p>
      {pickCycle && (
        <>
          <p className="mb-1.5 mt-4 text-[12px] font-extrabold text-title">{t('shrWhichRoundPayment')}</p>
          <div className="flex flex-wrap gap-2">
            {plan.cycles.map((c) => (
              <button
                key={c.index}
                type="button"
                onClick={() => {
                  setIndex(c.index)
                  setAmountText(restText(restOf(c.index, payer)))
                }}
                className={chip(index === c.index)}
              >
                {t('vocabRound')} {c.index}
                {c.receiver.trim() ? ` — ${shown(c.receiver)}` : ''}
                {c.payoutDate || cycleComplete(c) ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mb-1.5 mt-4 text-[12px] font-extrabold text-title">{t('shrWhichMember')}</p>
      <div className="flex flex-wrap gap-2">
        {names.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => {
              setPayer(n)
              setAmountText(restText(restOf(index, n)))
            }}
            className={chip(payer === n)}
          >
            {shown(n)}
            {current && memberPaid(current, n) ? ' ✓' : ''}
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
          <ReceiptPicker file={file} onChange={setFile} label={t('shrAttachDocument')} />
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
        message={`${shown(payer)} · ${money(amount, cur)} · ${t('vocabRound')} ${index} — ${t('vocabRecordContribution2')}`}
        busy={busy}
        error={error}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </Sheet>
  )
}

/**
  _roscaTogglePayout و _roscaPayoutUnpaidChoice: تسليم مبلغ الدورة لصاحب
  الدور. إن بقي من لم يسدّد: تسجيل مساهماتهم مع التسليم، أو التسليم مع
  بقاء ما عليهم.
*/
export function PayoutDialog({
  rosca,
  details,
  index,
  cur,
  shown,
  onClose,
  onDone,
}: {
  rosca: RoscaActions
  details: Record<string, unknown>
  index: number
  cur: string
  shown: (n: string) => string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const plan = roscaPlan(details, memberNames(details))
  const cycle = plan.cycles.find((c) => c.index === index)
  let unpaid: { member: string; rest: number }[] = []
  let totalAmount = 0
  try {
    unpaid = payoutUnpaid(details, index)
    totalAmount = roscaCycleTotal(details, index)
  } catch {
    // الدورة لم تعد موجودة: يظهر الخطأ عند الحفظ.
  }
  const now = new Date()
  const noReceiver = !cycle?.receiver.trim()

  async function go(recordUnpaid: boolean) {
    setBusy(true)
    setError('')
    try {
      await roscaTogglePayout(rosca.entry, index, {
        cancel: false,
        recordUnpaid,
        me: rosca.fnd,
        myNames: rosca.myNames,
        currency: rosca.currency,
        tr: t,
      })
      await qc.invalidateQueries({ queryKey: ['shared'] })
      onDone('تم تحديث تسليم الدورة بنجاح')
    } catch (e) {
      setError(e instanceof SharedError ? e.message : errorText(e) || t('shrCouldntSaveTryAgain'))
    } finally {
      setBusy(false)
    }
  }

  const button =
    'flex h-11 w-full items-center justify-center rounded-field text-[13.5px] font-extrabold disabled:opacity-60'
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-brand-deep/40 p-4"
      onClick={busy ? undefined : onClose}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-card bg-white p-5 shadow-2xl"
      >
        <p className="text-[17px] font-extrabold text-title">{t('shrHandOverAmount')}</p>
        {noReceiver ? (
          <p className="mt-2 text-[13px] text-sub">{t('shrSetTurnHolderFirst')}</p>
        ) : (
          <div dir="auto" className="mt-2 text-[13px] leading-relaxed text-sub">
            <p>
              {t('vocabRecordReceipt')} {money(totalAmount, cur)} {t('reqTo')} {shown(cycle?.receiver ?? '')}
            </p>
            <p>
              {t('vocabRoundNo')}: {index}
            </p>
            <p>
              {t('vocabAmountReceiptDate')}: {`${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`}
            </p>
            {unpaid.length > 0 && (
              <>
                <p className="mt-3 font-extrabold text-title">{t('shrTheseMembersContributionsCycle')}</p>
                {unpaid.map((u) => (
                  <p key={u.member}>
                    • {shown(u.member)}: {money(u.rest, cur)}
                  </p>
                ))}
              </>
            )}
          </div>
        )}
        {error && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <div className="mt-5 flex flex-col gap-2">
          {!noReceiver &&
            (unpaid.length === 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => go(false)}
                className={`${button} bg-brand text-white hover:bg-brand-dark`}
              >
                {t('shrConfirmHandover')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => go(true)}
                  className={`${button} bg-brand text-white hover:bg-brand-dark`}
                >
                  {t('shrRecordTheirContributionsHand')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => go(false)}
                  className={`${button} border border-brand text-brand hover:bg-brand-soft`}
                >
                  {t('shrHandOverKeepWhat')}
                </button>
              </>
            ))}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={`${button} bg-surface font-bold text-body hover:bg-line`}
          >
            {t('commonCancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
