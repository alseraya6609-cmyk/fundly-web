// بلاغات الدعم (fundly_support_tickets) للحساب الحالي.
import { supabase } from './supabase'

/** آخر 50 بلاغًا بالأعمدة المطلوبة، الأحدث أولًا. */
export async function fetchSupportTickets<T>(userId: string, columns: string) {
  const { data, error } = await supabase
    .from('fundly_support_tickets')
    .select(columns)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []) as T[]
}

/** بلاغ جديد من الموقع، ويرجع معرّفه. */
export async function createSupportTicket(row: {
  user_id: string
  category: string
  subject: string
  body: string
  platform: string
  app_version: string
}) {
  const { data, error } = await supabase.from('fundly_support_tickets').insert(row).select('id').single()
  if (error) throw error
  return String((data as { id?: string } | null)?.id ?? '')
}
