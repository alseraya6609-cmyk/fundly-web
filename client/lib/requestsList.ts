import { useMemo } from 'react'
import { useSession } from './session'
import { useInbox, usePersonalAll, useShared } from './data'
import { contributions, entryShown, expenses, managerEntry, pendingInvitees, PENDING } from './shared'
import { useSalaryReceipts, titleOf, PENDING as SALARY_PENDING } from './salary'
import { DEBT_PENDING, debtRequestsOf, iAmDebtCreditor, debtOtherParty, totalPaid } from './personalWrite'
import { answerOf, fndOf, isEnded, isIncoming, isReceived, ownerNameOf, useDelegations } from './delegations'

/*
  ما ينتظر الرد في «الطلبات» من مصادره (RequestsData.load في التطبيق):
  - approvals «بانتظار اعتمادك»: مصروفات العهدة، طلبات المشتركة، سداد الدين.
  - sent «أرسلتها بانتظار الرد»: إسناد عهدة/دين لم يُقبل، سداد دين بانتظار
    موافقة الدائن، وسند قبض بانتظار اعتماد الموظف.
  وما وصلني للرد عليه (دعوة، إسناد، تفويض، سند) في صندوق الطلبات نفسه.
*/

/** [label] يُترجم، و[value] كما هو: «بانتظار الموافقة من» + «زين». */
/** بطاقة الطلب الموحّدة: الفئة، من، إلى، المبلغ — كل واحد في سطر. */
export type RequestCardItem = {
  key: string
  title: string
  label: string
  value: string
  to: string
  at: string
  kind?: string
  from?: string
  toName?: string
  amount?: string
  paid?: string
  remaining?: string
}

const str = (v: unknown) => String(v ?? '').trim()

function rowsOf(raw: unknown): Record<string, unknown>[] {
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw || '[]') : (raw ?? [])
    return Array.isArray(list) ? list.filter((x) => x && typeof x === 'object') : []
  } catch {
    return []
  }
}

/** المبلغ بعملة السجل (أو بلا عملة إن لم تُحفظ). */
function moneyOf(e: { amount?: number | null; details?: Record<string, unknown> | null }) {
  const n = Number(e.amount ?? 0)
  if (!n) return ''
  const currency = str((e.details ?? {})['العملة'])
  return currency ? `${n} ${currency}` : String(n)
}

/** الدين وقد سُدِّد منه شيء: المسدَّد والمتبقي بسطرين تحت «المبلغ». */
function debtMoneyOf(e: { entry_type: string; amount?: number | null; details?: Record<string, unknown> | null }) {
  if (e.entry_type !== 'دين / قرض / سلفة') return {}
  const paid = totalPaid(e.details ?? {})
  if (paid <= 0) return {}
  const currency = str((e.details ?? {})['العملة'])
  const m = (n: number) => (currency ? `${n} ${currency}` : String(n))
  return { paid: m(paid), remaining: m(Math.max(0, Number(e.amount ?? 0) - paid)) }
}

export function useRequestLists() {
  const { profile } = useSession()
  const me = profile?.fnd_id ?? ''
  const personal = usePersonalAll()
  const shared = useShared()
  const salary = useSalaryReceipts()
  const delegations = useDelegations()
  const inbox = useInbox()
  const { user } = useSession()
  const uid = user?.id ?? ''
  return useMemo(() => {
    const approvals: RequestCardItem[] = []
    const sent: RequestCardItem[] = []
    for (const e of personal.data ?? []) {
      const d = e.details ?? {}
      const owner = str(d['عهدة_مالك_المعرّف'])
      const holder = str(d['عهدة_مسندة_إلى'])
      const state = str(d['عهدة_حالة_الإسناد'])
      const at = e.created_at ?? ''
      if (state === 'بانتظار القبول' && owner === me && holder) {
        sent.push({
          key: `p-${e.id}`,
          title: e.title || e.entry_type,
          label: 'بانتظار الموافقة من',
          value: str(d['عهدة_المسند_إليه_الاسم']) || holder,
          to: `/me?open=${e.id}`,
          at,
          kind: e.entry_type,
          from: 'أنت',
          toName: str(d['عهدة_المسند_إليه_الاسم']) || holder,
          amount: moneyOf(e),
          ...debtMoneyOf(e),
        })
      }
      if (e.entry_type === 'عهدة مالية' && owner === me) {
        const n = rowsOf(d['سجل صرفيات العهدة']).filter((r) => str(r['حالة الاعتماد']) === 'بانتظار الاعتماد').length
        if (n)
          approvals.push({
            key: `c-${e.id}`,
            title: e.title,
            label: 'مصروفات بانتظار اعتمادك:',
            value: String(n),
            to: `/me?open=${e.id}`,
            at,
            kind: e.entry_type,
            from: str(d['عهدة_المسند_إليه_الاسم']) || holder,
            toName: 'أنت',
            amount: moneyOf(e),
          })
      }
      if (e.entry_type === 'دين / قرض / سلفة' && state === 'مقبولة' && (owner === me || holder === me)) {
        const n = debtRequestsOf(d).filter((r) => r['الحالة'] === DEBT_PENDING).length
        if (n) {
          if (iAmDebtCreditor(d, me))
            approvals.push({
              key: `d-${e.id}`,
              title: e.title,
              label: 'سداد بانتظار موافقتك:',
              value: String(n),
              to: `/me?open=${e.id}`,
              at,
              kind: e.entry_type,
              from: debtOtherParty(d, me),
              toName: 'أنت',
              amount: moneyOf(e),
            })
          else
            sent.push({
              key: `d-${e.id}`,
              title: e.title,
              label: 'سداد بانتظار موافقة',
              value: `${debtOtherParty(d, me)}: ${n}`,
              to: `/me?open=${e.id}`,
              at,
              kind: e.entry_type,
              from: 'أنت',
              toName: debtOtherParty(d, me),
              amount: moneyOf(e),
            })
        }
      }
    }
    for (const e of shared.data ?? []) {
      const d = e.details ?? {}
      if (str(d['معرف المنشئ']) !== me) continue
      const n =
        expenses(d).filter((x) => x.status === PENDING).length +
        contributions(d).filter((x) => x.status === PENDING).length
      if (n)
        approvals.push({
          key: `s-${e.id}`,
          title: e.title,
          label: 'طلبات بانتظار موافقتك:',
          value: String(n),
          to: `/shared?open=${e.id}`,
          at: e.created_at ?? '',
          kind: e.entry_type,
          toName: 'أنت',
        })
      // دعوات أرسلتها ولم يُرد عليها: طلب لكل عضو باسمه ورقمه.
      const manager = managerEntry(d)
      for (const name of pendingInvitees(d, e.created_at, me)) {
        sent.push({
          key: `si-${e.id}-${name}`,
          title: e.title,
          label: 'بانتظار موافقة',
          value: entryShown(name),
          to: `/shared?open=${e.id}`,
          at: e.created_at ?? '',
          kind: e.entry_type,
          from: manager ? entryShown(manager) : 'أنت',
          toName: entryShown(name),
        })
      }
    }
    for (const r of salary.data?.mine ?? []) {
      if (r.status !== SALARY_PENDING) continue
      sent.push({
        key: `r-${r.id}`,
        title: titleOf(r),
        label: r.sign_mode === 'remote' ? 'بانتظار توقيع الطرف الآخر' : 'بانتظار اعتماد',
        value: r.employee_name,
        to: `/salary?open=${r.id}`,
        at: r.created_at ?? '',
        kind: 'سند قبض',
        from: 'أنت',
        toName: r.employee_name,
      })
    }
    // تفويض أرسلتُه بالرقم التعريفي ولم يرد عليه المفوَّض بعد.
    for (const d of delegations.data ?? []) {
      // تفويض وصلني بالرقم التعريفي ولم أرد عليه بعد (مثل التطبيق: بانتظار قبولي).
      if (uid && isIncoming(d, uid) && !isEnded(d)) {
        // له طلب في الوارد يُرد عليه من هناك: لا يتكرر.
        if ((inbox.data ?? []).some((i) => i.source === 'delegations' && i.record_id === d.id)) continue
        const answer = answerOf(d.permissions)
        if (answer === 'accepted' || answer === 'rejected' || answer === 'withdrawn') continue
        const owner = ownerNameOf(d.permissions)
        approvals.push({
          key: `gi-${d.id}`,
          title: d.scope,
          label: owner ? 'فوّضك' : 'تفويض وصلك',
          value: owner,
          to: `/delegations?incoming=${d.id}`,
          at: d.start_date ?? '',
          kind: 'تفويض',
          from: owner,
          toName: 'أنت',
        })
        continue
      }
      if (!uid || isReceived(d, uid) || isEnded(d)) continue
      const fnd = fndOf(d.permissions)
      const answer = answerOf(d.permissions)
      if (!fnd || (answer && answer !== 'pending')) continue
      const name = d.delegate_name.trim() || fnd
      sent.push({
        key: `g-${d.id}`,
        title: d.scope,
        label: 'بانتظار قبول',
        value: name,
        to: '/delegations',
        at: d.start_date ?? '',
        kind: 'تفويض',
        from: 'أنت',
        toName: name,
      })
    }
    const newest = (a: RequestCardItem, b: RequestCardItem) => (b.at || '').localeCompare(a.at || '')
    return { approvals: approvals.sort(newest), sent: sent.sort(newest) }
  }, [personal.data, shared.data, salary.data, delegations.data, inbox.data, me, uid])
}
