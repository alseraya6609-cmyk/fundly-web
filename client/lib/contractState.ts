import type { UnitContract } from './data'
import { decodeLease, K } from './lease'

/* contract_state.dart: حالة العقد للبحث والتقارير، ورقمه الفريد. */

/** ساري، قارب على الانتهاء (30 يومًا)، منتهي، ملغي، مسودة. */
export function contractSearchState(c: UnitContract, now = new Date()): string {
  if (c.status === 'cancelled') return 'ملغي'
  if (c.status === 'pending') return 'مسودة'
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = c.end_date ? new Date(`${c.end_date.slice(0, 10)}T00:00:00`) : null
  if (c.status === 'expired' || (end && end < today)) return 'منتهي'
  if (end && (end.getTime() - today.getTime()) / 86400000 <= 30) return 'قارب على الانتهاء'
  return 'ساري'
}

/** «رقم العقد الجديد» كما كُتب في العقد. */
export const contractNumberOf = (c: UnitContract) => (decodeLease(c.notes).contract[K.newNo] ?? '').trim()

export const CONTRACT_STATES = ['الكل', 'ساري', 'قارب على الانتهاء', 'منتهي', 'ملغي'] as const
