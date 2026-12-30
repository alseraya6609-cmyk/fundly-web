import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, History, Loader2, LogOut, PlaneTakeoff, Trash2, Undo2, UserPlus } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { useStore, type Entry } from '@/lib/data'
import { errorText } from '@/lib/supabase'
import { publicName as publicNameOf } from '@/lib/requestsWrite'
import { iAmManager, memberNames, withoutFnd } from '@/lib/shared'
import { money } from '@/lib/format'
import {
  fetchSharedEntries,
  CANCEL_REASON_KEY,
  HISTORY_KEY,
  SharedError,
  archivedForMe,
  cancelSharedForAll,
  hasUnsettled,
  isCancelledShared,
  isLumpSum,
  leaveBlocking,
  leaveCandidates,
  managerNameOf,
  markMine,
  myAccountOpen,
  myMemberName,
  purgeIfRemovedByAll,
  rawBalanceOf,
  recordMemberJoin,
  recordMemberLeave,
  removedForMe,
  roscaRemoveBlocked,
  roscaRemoveMember,
  setSharedArchived,
  sharedWithOthers,
} from '@/lib/sharedWrite'
import { Confirm } from './Confirm'
import { SettleForm } from './SharedDetails'
import { MemberPicker } from './SharedEditor'
import { Sheet } from './ui'

/*
  دورة حياة الالتزام المشترك كما في التطبيق (shared_commitments_screen.dart):
  _deleteFlow و_leaveCommitment و_approveCancelledDelete و_moveToHistoryInstead
  و_blockUnsettled و_archiveCommitment، وشريطا «الإلغاء» و«السجل التاريخي»،
  و«سجل تاريخي» و«المحذوفة عندي» أسفل القائمة، وانضمام عضو ومغادرته بتاريخ.
*/

const REMOVED_KEY = 'محذوف عند'
const CLOSED = ['مؤرشف', 'ملغاة', 'ملغية', 'محذوف']

/** هويتي في الالتزام: رقمي، وأسمائي، والاسم الظاهر للآخرين. */
function useMe() {
  const { profile } = useSession()
  const store = useStore()
  const fnd = profile?.fnd_id ?? ''
  const full = String(store.data?.['settings_profile_name'] ?? '').trim() || profile?.display_name || ''
  const shown = publicNameOf(store.data, profile?.display_name ?? '')
  return { fnd, myNames: [full, shown].filter(Boolean), shown }
}

const fail = (e: unknown, fallback = 'تعذّر الحفظ. حاول مرة أخرى.') =>
  e instanceof SharedError ? e.message : errorText(e) || fallback

type Step = 'history' | 'reason' | 'leave' | 'roscaLeave' | 'roscaBlocked' | 'approve' | 'block' | 'archive' | null

/** أزرار «أرشفة» و«حذف / مغادرة المشاركة» مع نوافذها. */
export function SharedActions({
  entry,
  currency,
  onChanged,
}: {
  entry: Entry
  currency: string
  onChanged: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const me = useMe()
  const details = entry.details ?? {}
  const manager = iAmManager(details, me.fnd, me.myNames)
  const cancelled = isCancelledShared(entry)
  const circle = entry.entry_type === 'جمعية مالية' || entry.entry_type === 'جمعية'
  const mineArchived = archivedForMe(entry, me.fnd)
  const shared = sharedWithOthers(details, me.fnd)
  const [step, setStep] = useState<Step>(null)
  const [reason, setReason] = useState('')
  const [settling, setSettling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<void>, message: string) {
    setBusy(true)
    setError('')
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setStep(null)
      onChanged(message)
    } catch (e) {
      setError(fail(e))
    } finally {
      setBusy(false)
    }
  }

  /** _deleteFlow */
  function startDelete() {
    setError('')
    if (cancelled && !manager) return setStep(hasUnsettled(entry) ? 'history' : 'approve')
    // تحديد الأدوار: العضو يغادر ما لم يدفع ولم يستلم، فيُحذف من الأعضاء (ملف المالك).
    if (!manager && circle) {
      const mine = myMemberName(details, me.fnd, me.myNames)
      if (mine) return setStep(roscaRemoveBlocked(details, mine) ? 'roscaBlocked' : 'roscaLeave')
    }
    if (!manager) return setStep(myAccountOpen(entry, myMemberName(details, me.fnd, me.myNames)) ? 'history' : 'leave')
    if (hasUnsettled(entry)) return setStep('history')
    setReason('')
    setStep('reason')
  }

  /** المسؤول لا يؤرشف قبل التسوية (_blockUnsettled). */
  function startArchive() {
    setError('')
    if (!mineArchived && manager && hasUnsettled(entry)) return setStep('block')
    setStep('archive')
  }

  const title = entry.title
  const archiveMessage = mineArchived
    ? `${t('vocabReturn')} «${title}» ${t('webActiveListContinue')}`
    : shared
      ? `«${title}» — ${t('webArchivedOnlyStayOther')}`
      : `«${title}» — ${t('webLeaveSharedCommitmentsFind')}`

  const renderDeleteSheet = () => (
    <Sheet open={step === 'reason'} onClose={() => !busy && setStep(null)}>
      <p className="text-[18px] font-extrabold text-title">{t('shrDeleteCommitment')}</p>
      <p className="mt-3 rounded-inner bg-gold-soft px-3 py-2.5 text-center text-[12px] font-extrabold text-gold-dark">
        ⚠️ {t('vocabArchiveKeepReportsDeleting')}
      </p>
      <p dir="auto" className="mt-3 text-center text-[13px] leading-relaxed text-sub">
        «{title}» — {shared ? t('webCancelledOtherMembersWho') : t('webMovesDeletedMeWhere')}
      </p>
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[12px] font-bold text-sub">{t('shrReasonDeletion')}</span>
        <textarea
          dir="auto"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-field border border-line bg-field px-3 py-2.5 text-[13.5px] font-bold text-title outline-none focus:border-gold"
        />
      </label>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => setSharedArchived(entry, me.fnd, true), 'تمت أرشفة الالتزام بنجاح')}
          className="flex h-12 items-center justify-center gap-1.5 rounded-field border border-line text-[14px] font-extrabold text-ink"
        >
          <Archive className="size-4" />
          {t('noticeArchive')}
        </button>
        <button
          type="button"
          disabled={busy || !reason.trim()}
          onClick={() =>
            run(
              async () => {
                if (shared)
                  await cancelSharedForAll(
                    entry,
                    me.fnd,
                    myMemberName(details, me.fnd, me.myNames) ?? me.shown,
                    reason,
                    t,
                  )
                else await markMine(entry, REMOVED_KEY, me.fnd, true)
              },
              shared ? 'أُلغي الالتزام عند الأعضاء، ويُحذف نهائيًا بعد موافقتهم' : 'نُقل الالتزام إلى «المحذوفة عندي»',
            )
          }
          className="flex h-12 items-center justify-center gap-1.5 rounded-field bg-danger text-[14px] font-extrabold text-white disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('commonDelete')}
        </button>
      </div>
    </Sheet>
  )
  const renderHistorySheet = () => (
    <Sheet open={step === 'history'} onClose={() => !busy && setStep(null)}>
      <p className="flex items-center gap-2 text-[18px] font-extrabold text-title">
        <History className="size-5 text-gold-dark" />
        {t('shrAccountIsntSettled')}
      </p>
      <p dir="auto" className="mt-3 text-[13px] leading-relaxed text-sub">
        ⚠️ {t('vocabWhatIsntSettledNever')}. {t('vocabMove2')} «{title}» {t('vocabHistoricalRecordLaterFollow')}.
      </p>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
          {t.message(error)}
        </p>
      )}
      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              async () => void (await markMine(entry, HISTORY_KEY, me.fnd, true)),
              'نُقل الالتزام إلى «السجل التاريخي» — تجده أسفل قائمة الالتزامات المشتركة',
            )
          }
          className="flex h-12 items-center justify-center gap-2 rounded-field bg-gold-dark text-[14px] font-extrabold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t('shrMoveHistoricalRecord')}
        </button>
        {/* «تسوية الحساب» للمسؤول وحده. */}
        {!circle && manager && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setStep(null)
              setSettling(true)
            }}
            className="h-12 rounded-field border border-brand text-[14px] font-extrabold text-brand"
          >
            {t('shrSettleAccount')}
          </button>
        )}
      </div>
    </Sheet>
  )
  return (
    <>
      <button
        type="button"
        onClick={startArchive}
        className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-surface text-[13px] font-extrabold text-body hover:bg-line"
      >
        <Archive className="size-4" />
        {mineArchived ? t('repUnarchive') : t('noticeArchive')}
      </button>
      <button
        type="button"
        onClick={startDelete}
        className="flex h-11 items-center justify-center gap-1.5 rounded-inner bg-danger-soft text-[13px] font-extrabold text-danger hover:bg-danger/15"
      >
        {manager || cancelled ? <Trash2 className="size-4" /> : <LogOut className="size-4" />}
        {manager || cancelled ? t('commonDelete') : t('shrLeave')}
      </button>

      {/* لم تتم التسوية: لا يُمسح — ينتقل للسجل التاريخي أو يُسوّى الآن. */}
      {renderHistorySheet()}

      {/* المسؤول: الحذف بسبب، ونصيحة الأرشفة. */}
      {renderDeleteSheet()}

      <Confirm
        open={step === 'leave'}
        title={t('shrLeave')}
        message={`${t('vocabLeave')} «${title}»؟ ${t('webManagerOtherMembersNotified')}`}
        confirmLabel={t('shrDeparture')}
        danger
        busy={busy}
        error={error}
        onConfirm={() => run(async () => void (await markMine(entry, REMOVED_KEY, me.fnd, true)), 'غادرت الالتزام')}
        onCancel={() => setStep(null)}
      />
      <Confirm
        open={step === 'roscaLeave'}
        title={t('shrLeave')}
        message={`${t('vocabLeave')} «${title}»؟ ${t('vocabLlRemovedMembersCycles')}`}
        confirmLabel={t('shrDeparture')}
        danger
        busy={busy}
        error={error}
        onConfirm={() =>
          run(async () => {
            const mine = myMemberName(details, me.fnd, me.myNames)
            if (mine) await roscaRemoveMember(entry, mine, me.fnd, me.myNames, true)
            await markMine(entry, REMOVED_KEY, me.fnd, true)
          }, 'غادرت الالتزام')
        }
        onCancel={() => setStep(null)}
      />
      <Confirm
        open={step === 'roscaBlocked'}
        title={t('shrLeave')}
        message={`${t('vocabRecordedPaymentsReceivedTurn')} «${title}»، ${t('vocabSoCantLeaveBefore')}.`}
        confirmLabel={t('commonOk')}
        busy={false}
        error=""
        onConfirm={() => setStep(null)}
        onCancel={() => setStep(null)}
      />
      <Confirm
        open={step === 'approve'}
        title={t('noticeAgreeDelete')}
        message={`«${title}» — ${t('webDeletedArchivingKeepsReports')}`}
        confirmLabel={t('shrOk')}
        danger
        busy={busy}
        error={error}
        onConfirm={() =>
          run(async () => void (await markMine(entry, REMOVED_KEY, me.fnd, true)), 'تم حذف الالتزام من عندك')
        }
        onCancel={() => setStep(null)}
      />
      <Confirm
        open={step === 'archive'}
        title={mineArchived ? t('repUnarchive') : t('vocabArchiveCommitment')}
        message={archiveMessage}
        confirmLabel={t('commonConfirm')}
        busy={busy}
        error={error}
        onConfirm={() =>
          run(
            () => setSharedArchived(entry, me.fnd, !mineArchived),
            mineArchived ? 'تم إخراج الالتزام من الأرشيف' : 'تمت أرشفة الالتزام بنجاح',
          )
        }
        onCancel={() => setStep(null)}
      />

      {/* لا أرشفة قبل التسوية للمسؤول. */}
      <Sheet open={step === 'block'} onClose={() => setStep(null)}>
        <p className="text-[18px] font-extrabold text-title">
          {t('vocabCannot')} {t('vocabArchive2')} {t('vocabBeforeSettlingAccount')}
        </p>
        <p className="mt-3 text-[13px] leading-relaxed text-sub">
          {circle
            ? t('shrTurnCyclesStartedHavent')
            : manager
              ? t('shrPendingAmountsBetweenMembers')
              : t('shrPendingAmountsBetweenMembers2')}
        </p>
        {!circle && manager && (
          <button
            type="button"
            onClick={() => {
              setStep(null)
              setSettling(true)
            }}
            className="mt-5 h-12 w-full rounded-field bg-brand text-[14px] font-extrabold text-white"
          >
            {t('shrSettleAccount')}
          </button>
        )}
      </Sheet>

      {settling && (
        <SettleForm
          entry={entry}
          details={details}
          names={memberNames(details)}
          cur={t.stored(String(details['العملة'] ?? '').trim() || currency)}
          shown={(n) => (n === 'الميزانية المشتركة' ? t.stored(n) : withoutFnd(n) || n)}
          onClose={() => setSettling(false)}
          onDone={(m) => {
            setSettling(false)
            onChanged(m)
          }}
        />
      )}
    </>
  )
}

/** شريط الملغى (سببه وقرار العضو) وشريط «في السجل التاريخي». */
export function SharedBanners({ entry, onChanged }: { entry: Entry; onChanged: (message: string) => void }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const me = useMe()
  const details = entry.details ?? {}
  const manager = iAmManager(details, me.fnd, me.myNames)
  const [step, setStep] = useState<'approve' | 'history' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reason = String(details[CANCEL_REASON_KEY] ?? '').trim()
  const inHistory = !!me.fnd && String(details[HISTORY_KEY] ?? '').includes(me.fnd)

  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true)
    setError('')
    try {
      await fn()
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setStep(null)
      onChanged(message)
    } catch (e) {
      setError(fail(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {isCancelledShared(entry) && (
        <div className="mt-3 rounded-inner border border-danger/35 bg-danger-soft px-3 py-2.5">
          <p className="text-[13px] font-extrabold text-danger">{t('noticeCancelledByAdmin')}</p>
          {reason && (
            <p dir="auto" className="mt-1 text-[12px] font-bold text-title">
              {t('vocabReason')}: {reason}
            </p>
          )}
          {!manager && (
            <>
              <p className="mt-1 text-[11px] text-muted">{t('shrAgreeDeleteArchiveKeep')}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError('')
                    setStep(hasUnsettled(entry) ? 'history' : 'approve')
                  }}
                  className="h-10 rounded-inner bg-danger text-[12.5px] font-extrabold text-white"
                >
                  {t('noticeAgreeDelete')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => setSharedArchived(entry, me.fnd, true), 'تمت أرشفة الالتزام بنجاح')}
                  className="flex h-10 items-center justify-center gap-1 rounded-inner border border-line bg-white text-[12.5px] font-extrabold text-ink"
                >
                  <Archive className="size-4" />
                  {t('noticeArchiveMine')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {inHistory && (
        <div className="mt-3 flex items-center gap-2 rounded-inner bg-gold-soft px-3 py-2">
          <History className="size-4 shrink-0 text-gold-dark" />
          <p className="flex-1 text-[12px] font-extrabold text-gold-dark">{t('shrHistoricalRecordNotSettled')}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => markMine(entry, HISTORY_KEY, me.fnd, false), 'أُعيد الالتزام إلى القائمة')}
            className="text-[11.5px] font-extrabold text-gold-dark underline"
          >
            {t('shrBackList')}
          </button>
        </div>
      )}
      <Confirm
        open={step === 'approve'}
        title={t('noticeAgreeDelete')}
        message={`«${entry.title}» — ${t('webDeletedArchivingKeepsReports')}`}
        confirmLabel={t('shrOk')}
        danger
        busy={busy}
        error={error}
        onConfirm={() => run(() => markMine(entry, REMOVED_KEY, me.fnd, true), 'تم حذف الالتزام من عندك')}
        onCancel={() => setStep(null)}
      />
      <Confirm
        open={step === 'history'}
        title={t('shrAccountIsntSettled')}
        message={`⚠️ ${t('vocabWhatIsntSettledNever')}. ${t('vocabMove2')} «${entry.title}» ${t('vocabHistoricalRecordLaterFollow')}.`}
        confirmLabel={t('shrMoveHistoricalRecord')}
        busy={busy}
        error={error}
        onConfirm={() =>
          run(
            () => markMine(entry, HISTORY_KEY, me.fnd, true),
            'نُقل الالتزام إلى «السجل التاريخي» — تجده أسفل قائمة الالتزامات المشتركة',
          )
        }
        onCancel={() => setStep(null)}
      />
    </>
  )
}

/** المحذوفة عندي ولا تزال عند بقية الأعضاء (fetchRemovedByMe)، وما حذفه الجميع يُحذف من الخادم. */
export function useRemovedByMe() {
  const { user, profile } = useSession()
  const fnd = profile?.fnd_id ?? ''
  return useQuery({
    queryKey: ['shared', 'removed', user?.id, fnd],
    enabled: !!user && !!fnd,
    staleTime: 60_000,
    queryFn: async () => {
      const mine = (await fetchSharedEntries()).filter((e) => e.status !== 'محذوف' && removedForMe(e, fnd))
      const kept: Entry[] = []
      for (const e of mine) if (!(await purgeIfRemovedByAll(e).catch(() => false))) kept.push(e)
      return kept
    },
  })
}

/** «سجل تاريخي» و«المحذوفة عندي» أسفل قائمة المشتركة. */
export function SharedListFooter({
  history,
  onOpen,
  onChanged,
}: {
  history: Entry[]
  onOpen: (id: string) => void
  onChanged: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const me = useMe()
  const removed = useRemovedByMe()
  const [sheet, setSheet] = useState<'history' | 'removed' | null>(null)
  const [restoring, setRestoring] = useState<Entry | null>(null)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const removedList = removed.data ?? []

  async function setHistory(e: Entry) {
    setBusyId(e.id)
    setError('')
    try {
      await markMine(e, HISTORY_KEY, me.fnd, false)
      await qc.invalidateQueries({ queryKey: ['shared'] })
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  if (!history.length && !removedList.length) return null
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {history.length > 0 && (
        <button
          type="button"
          onClick={() => setSheet('history')}
          className="flex h-9 items-center gap-1.5 rounded-full bg-gold-soft px-3 text-[12.5px] font-extrabold text-gold-dark"
        >
          <History className="size-4" />
          {t('shrHistoricalRecord')} ({history.length})
        </button>
      )}
      {removedList.length > 0 && (
        <button
          type="button"
          onClick={() => setSheet('removed')}
          className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-[12.5px] font-extrabold text-sub"
        >
          <Trash2 className="size-4" />
          {t('shrDeletedMe')} ({removedList.length})
        </button>
      )}
      <Sheet open={sheet === 'history'} onClose={() => setSheet(null)}>
        <p className="text-[18px] font-extrabold text-title">{t('shrHistoricalRecord')}</p>
        <p className="mt-0.5 text-[12px] text-muted">{t('webDeletedButNotSettled')}</p>
        {error && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          {history.length === 0 && <p className="py-3 text-center text-[12px] text-muted">{t('shrNoItems')}</p>}
          {history.map((e) => (
            <div key={e.id} className="rounded-inner bg-surface p-3">
              <p dir="auto" className="text-[13.5px] font-extrabold text-title">
                {e.title} · {t.stored(e.entry_type)}
              </p>
              <p className="text-[11px] font-bold text-gold-dark">{t('shrNotSettled')}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSheet(null)
                    onOpen(e.id)
                  }}
                  className="h-10 rounded-inner bg-brand text-[12.5px] font-extrabold text-white"
                >
                  {t('commonOpen')}
                </button>
                <button
                  type="button"
                  disabled={busyId === e.id}
                  onClick={() => setHistory(e)}
                  className="flex h-10 items-center justify-center gap-1 rounded-inner border border-line bg-white text-[12.5px] font-extrabold text-ink"
                >
                  {busyId === e.id ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
                  {t('shrBackList')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Sheet>
      <Sheet open={sheet === 'removed'} onClose={() => setSheet(null)}>
        <p className="text-[18px] font-extrabold text-title">{t('shrDeletedMe')}</p>
        <p className="mt-0.5 text-[12px] text-muted">{t('webWhatDeletedOtherMembers')}</p>
        <div className="mt-4 flex flex-col gap-2">
          {removedList.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 rounded-inner bg-surface p-3">
              <p dir="auto" className="min-w-0 text-[13.5px] font-extrabold text-title">
                {e.title} <span className="text-[11.5px] font-bold text-muted">· {t.stored(e.entry_type)}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setRestoring(e)
                }}
                className="flex h-9 shrink-0 items-center gap-1 rounded-inner bg-brand px-3 text-[12px] font-extrabold text-white"
              >
                <Undo2 className="size-4" />
                {t('setRestore')}
              </button>
            </div>
          ))}
        </div>
      </Sheet>
      <Confirm
        open={!!restoring}
        title={t('setRestore')}
        message={`«${restoring?.title ?? ''}» — ${t('webReturnListContinue')}`}
        confirmLabel={t('setRestore')}
        busy={!!busyId}
        error={error}
        onConfirm={async () => {
          if (!restoring) return
          setBusyId(restoring.id)
          setError('')
          try {
            const ok = await markMine(restoring, REMOVED_KEY, me.fnd, false)
            await qc.invalidateQueries({ queryKey: ['shared'] })
            setRestoring(null)
            setSheet(null)
            onChanged(ok ? 'تمت استعادة الالتزام بنجاح' : 'لم يعد هذا الالتزام موجودًا')
          } catch (err) {
            setError(fail(err, 'تعذّر الحفظ. تحقّق من الاتصال وحاول مرة أخرى.'))
          } finally {
            setBusyId('')
          }
        }}
        onCancel={() => setRestoring(null)}
      />
    </div>
  )
}

/** + في الأعضاء (الرحلة والمشاركة، للمسؤول): انضمام عضو جديد أو مغادرة عضو بتاريخ. */
export function MemberDatesActions({
  entry,
  currency,
  onChanged,
}: {
  entry: Entry
  currency: string
  onChanged: (message: string) => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const me = useMe()
  const details = entry.details ?? {}
  const [menu, setMenu] = useState(false)
  const [mode, setMode] = useState<'join' | 'leave' | null>(null)
  const [picking, setPicking] = useState(false)
  const [name, setName] = useState('')
  const [day, setDay] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const [settle, setSettle] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!iAmManager(details, me.fnd, me.myNames) || CLOSED.includes(entry.status)) return null
  const cur = t.stored(String(details['العملة'] ?? '').trim() || currency)
  const manager = managerNameOf(details)
  const candidates = leaveCandidates(details)
  const pickedDay = () => {
    const [y, m, d] = day.split('-').map((x) => parseInt(x, 10))
    return new Date(y, m - 1, d)
  }
  const net = mode === 'leave' && name ? rawBalanceOf(details, name) : 0
  const due = Math.abs(net) > 0.01
  const owes = net < -0.01
  const lump = isLumpSum(details)
  const blocking = mode === 'leave' && name && day ? leaveBlocking(details, name, pickedDay()) : 0
  const shown = (n: string) => withoutFnd(n) || n

  function open(next: 'join' | 'leave') {
    setMenu(false)
    setError('')
    setName('')
    setSettle(true)
    setMode(next)
    if (next === 'join') setPicking(true)
  }

  async function save() {
    if (!mode || !name || !day) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'join') await recordMemberJoin(entry, name, pickedDay())
      else await recordMemberLeave(entry, name, pickedDay(), due && settle, t)
      await qc.invalidateQueries({ queryKey: ['shared'] })
      setMode(null)
      onChanged(
        mode === 'join' ? 'سُجّل انضمام العضو' : due && settle ? 'سُجّلت مغادرة العضو وتسويته' : 'سُجّلت مغادرة العضو',
      )
    } catch (e) {
      setError(fail(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setMenu(true)}
        className="flex h-8 items-center gap-1 rounded-inner bg-brand px-2.5 text-[12px] font-extrabold text-white hover:bg-brand-dark"
      >
        <UserPlus className="size-4" />
        {t('shrMembers')}
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <p className="text-[17px] font-extrabold text-title">{t('shrMembers')}</p>
        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => open('join')}
            className="rounded-inner border border-line bg-white px-3 py-2.5 text-start hover:border-brand"
          >
            <p className="flex items-center gap-2 text-[13.5px] font-extrabold text-title">
              <UserPlus className="size-4 text-brand" />
              {t('shrNewMemberJoining')}
            </p>
            <p className="text-[11px] text-sub">{t('shrAddedDateTheyJoin')}</p>
          </button>
          <button
            type="button"
            disabled={!candidates.length}
            onClick={() => open('leave')}
            className="rounded-inner border border-line bg-white px-3 py-2.5 text-start hover:border-brand disabled:opacity-50"
          >
            <p className="flex items-center gap-2 text-[13.5px] font-extrabold text-title">
              <PlaneTakeoff className="size-4 text-brand" />
              {t('shrMemberLeaving')}
            </p>
            <p className="text-[11px] text-sub">
              {candidates.length ? t('shrChooseWhoLeavingCurrent') : t('shrNoMemberMarkedLeft')}
            </p>
          </button>
        </div>
      </Sheet>
      <MemberPicker
        open={picking}
        me={me.fnd}
        exclude={[]}
        onClose={() => {
          setPicking(false)
          if (!name) setMode(null)
        }}
        onPick={(n) => {
          setName(n.trim())
          setPicking(false)
        }}
      />
      <Sheet open={!!mode && !picking} onClose={() => !busy && setMode(null)}>
        <p className="text-[17px] font-extrabold text-title">
          {mode === 'join' ? t('shrNewMemberJoining') : t('shrMemberLeaving')}
        </p>
        {mode === 'leave' && (
          <div className="mt-3 flex flex-col gap-1.5">
            <p className="text-[12px] font-bold text-sub">{t('shrWhoLeft')}</p>
            {candidates.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setName(c)}
                className={`h-11 rounded-inner border px-3 text-start text-[13px] font-bold ${name === c ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-ink'}`}
              >
                {shown(c)}
              </button>
            ))}
          </div>
        )}
        {mode === 'join' && name && (
          <p dir="auto" className="mt-3 rounded-inner bg-surface px-3 py-2 text-[13px] font-bold text-ink">
            {shown(name)}
          </p>
        )}
        <label className="mt-3 flex flex-col gap-1">
          <span className="text-[12px] font-bold text-sub">
            {mode === 'join' ? t('vocabJoiningDate') : t('vocabDepartureDate')}
          </span>
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="h-12 w-full rounded-field border border-line bg-field px-3 text-[13.5px] font-bold text-title outline-none focus:border-gold"
          />
        </label>
        {mode === 'leave' && name && blocking > 0 && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t('vocabExpensesIncludingHimAfter')}: {blocking} — {t('vocabEditThemFirst')}
          </p>
        )}
        {mode === 'leave' && name && due && blocking === 0 && (
          <div className="mt-3 rounded-inner bg-gold-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-ink">
            <p dir="auto">
              {owes ? t('vocabTheyOwe') : t('vocabThem')} {money(Math.abs(net), cur)} —{' '}
              {lump
                ? owes
                  ? t('vocabPaysIntoSharedBudget2')
                  : t('vocabRefundedHimSharedBudget')
                : `${owes ? t('vocabPaysManager') : t('vocabManagerPaysHim')} (${shown(manager)})`}{' '}
              {t('vocabHisTripAccountClosed')}.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettle(false)}
                className={`h-10 rounded-inner border text-[12.5px] font-extrabold ${!settle ? 'border-brand bg-white text-brand' : 'border-line bg-white text-sub'}`}
              >
                {t('shrDepartureOnly')}
              </button>
              <button
                type="button"
                onClick={() => setSettle(true)}
                className={`h-10 rounded-inner border text-[12.5px] font-extrabold ${settle ? 'border-brand bg-white text-brand' : 'border-line bg-white text-sub'}`}
              >
                {t('shrDepartureSettlement')}
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">
            {t.message(error)}
          </p>
        )}
        <button
          type="button"
          disabled={busy || !name || !day || blocking > 0}
          onClick={save}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {mode === 'join' ? t('webRecordJoining') : t('webRecordDeparture')}
        </button>
      </Sheet>
    </>
  )
}
