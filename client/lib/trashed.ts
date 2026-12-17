// ما في سلة المحذوفات من «أنا» والأصول (نُقل من pages/Trash.tsx).

import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/lib/session'
import { supabase } from '@/lib/supabase'
import { ENTRY_COLUMNS, type Asset, type Entry } from '@/lib/data'
import { TRASH_STATUS } from '@/lib/archiveWrite'

export function useTrashed() {
  const { user } = useSession()
  return useQuery({
    queryKey: ['personal', 'trash', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [personal, assets] = await Promise.all([
        supabase
          .from('personal_entries')
          .select(ENTRY_COLUMNS)
          .eq('user_id', user!.id)
          .eq('status', TRASH_STATUS)
          .order('updated_at', { ascending: false }),
        supabase.from('project_assets').select('*').eq('user_id', user!.id).eq('status', TRASH_STATUS),
      ])
      if (personal.error) throw personal.error
      if (assets.error) throw assets.error
      return { personal: (personal.data ?? []) as Entry[], assets: (assets.data ?? []) as Asset[] }
    },
  })
}
