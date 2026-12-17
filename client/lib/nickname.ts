import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useSession } from './session'

/**
  الاسم المختصر (Nickname) — مثل التطبيق (FundlyAccount):
  من 3 إلى 20 حرفًا إنجليزيًا صغيرًا أو رقمًا أو _ أو . ويبدأ بحرف،
  ولا يبدأ بـ fnd، وفريد لكل حساب (fundly_set_nickname / fundly_find_by_nickname).
*/
const PATTERN = /^[a-z][a-z0-9_.]{2,19}$/
const RESERVED = new Set([
  'admin',
  'administrator',
  'fundly',
  'support',
  'help',
  'system',
  'root',
  'test',
  'owner',
  'null',
  'undefined',
  'noreply',
  'no_reply',
])
export const NICK_RULE = 'اسم المستخدم: ثلاثة أحرف أو أكثر بالإنجليزية ويمكن معها أرقام، ويبدأ بحرف'
/** شروط «اسم المستخدم» كما يقرؤها المستخدم (kNicknameRules في التطبيق). */
export const NICK_RULES =
  'ثلاثة أحرف أو أكثر بالإنجليزية، ويمكن معها أرقام. لا يحتاج رموزًا ولا حروفًا كبيرة. إذا حذفته أو غيّرته يصبح متاحًا لأي مستخدم آخر.'
/** الكتابة كما تُحفظ: حروف إنجليزية صغيرة وأرقام و _ . فقط. */
export const filterNickInput = (raw: string) =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9_.@]/g, '')
    .slice(0, 21)

/** «@Zain_99 » ← «zain_99». */
export const cleanNickname = (raw: string) => raw.trim().replace(/^@+/, '').toLowerCase()

/** يبدو كاسم مختصر (لا رقمًا تعريفيًا). */
export function looksLikeNickname(raw: string): boolean {
  const v = cleanNickname(raw)
  return PATTERN.test(v) && !v.startsWith('fnd')
}

/** سبب رفض الاسم المختصر، أو '' إن كان صالحًا (الفارغ صالح = حذف). */
export function nicknameProblem(raw: string): string {
  const v = cleanNickname(raw)
  if (!v) return ''
  if (v.startsWith('fnd')) return 'لا يبدأ اسم المستخدم بـ fnd'
  if (RESERVED.has(v)) return 'هذا الاسم محجوز — اختر اسمًا آخر'
  if (v.length < 3) return 'اسم المستخدم: ثلاثة أحرف أو أكثر'
  if (!PATTERN.test(v) || /[._]{2}/.test(v) || /[._]$/.test(v)) return NICK_RULE
  return ''
}

/** اسمي المختصر ('' إن لم يُختر أو تعذّر). */
export async function myNickname(): Promise<string> {
  try {
    const { data, error } = await supabase.rpc('fundly_my_nickname')
    if (error) return ''
    const v = String(data ?? '').trim()
    return v === 'null' ? '' : v
  } catch {
    return ''
  }
}

/** يحفظ اسمي المختصر (فارغ = حذفه). يرمي رسالة واضحة عند الرفض. */
export async function setNickname(raw: string): Promise<string> {
  const problem = nicknameProblem(raw)
  if (problem) throw new Error(problem)
  const { data, error } = await supabase.rpc('fundly_set_nickname', { p_nick: cleanNickname(raw) })
  if (error) {
    if (error.message.includes('nickname_taken')) throw new Error('اسم المستخدم هذا مأخوذ — اختر اسمًا آخر')
    if (error.message.includes('nickname_invalid')) throw new Error(NICK_RULE)
    throw new Error('تعذّر حفظ اسم المستخدم — حاول مرة أخرى')
  }
  const v = String(data ?? '').trim()
  return v === 'null' ? '' : v
}

/** صاحب الاسم المختصر: الرقم التعريفي والاسم الظاهر، أو null. */
export async function findByNickname(raw: string): Promise<{ fnd: string; name: string } | null> {
  if (!looksLikeNickname(raw)) return null
  try {
    const { data, error } = await supabase.rpc('fundly_find_by_nickname', { p_nick: cleanNickname(raw) })
    if (error || !Array.isArray(data) || !data.length) return null
    const row = data[0] as { fnd?: string | null; name?: string | null }
    const fnd = String(row.fnd ?? '').trim()
    if (!fnd || fnd === 'null') return null
    const name = String(row.name ?? '').trim()
    return { fnd, name: name && name !== 'null' ? name : fnd }
  } catch {
    return null
  }
}

/** اسمي المختصر للعرض (رأس الإعدادات و«المزيد») — يُحفظ في ذاكرة React Query. */
export function useMyNickname(): string {
  const { user } = useSession()
  const q = useQuery({ queryKey: ['my-nickname', user?.id], enabled: !!user, queryFn: myNickname, staleTime: 60_000 })
  return q.data ?? ''
}
