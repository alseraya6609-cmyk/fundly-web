import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// ما يكتبه الموقع في personal_entries عند إضافة بند في «أنا». أسماء الحقول
// في details هي أسماء التطبيق نفسها، وتغييرها يكسر قراءة البيانات في
// التطبيق، لذلك يثبتها هذا الاختبار حرفيًا.

const inserted: Record<string, unknown>[] = []

vi.mock('./supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        inserted.push({ table, ...row })
        return { select: async () => ({ data: [{ id: 'new', ...row }], error: null }) }
      },
    }),
  },
}))

const { createEntry } = await import('./personalWrite')
const { FORMS } = await import('./personalForms.gen')

beforeEach(() => {
  inserted.length = 0
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2027, 0, 10, 9, 0))
})

afterEach(() => vi.useRealTimers())

describe('إضافة بند في «أنا»', () => {
  it('مصروف', async () => {
    await createEntry(
      FORMS['المصروفات الشخصية'],
      { المبلغ: '250', 'التصنيف الرئيسي': 'مواصلات', التاريخ: '09/01/2027', الملاحظات: '  تاكسي  ', العملة: 'ريال' },
      {},
      'ريال',
    )
    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({
      table: 'personal_entries',
      user_id: 'user-1',
      entry_type: 'المصروفات الشخصية',
      title: 'مواصلات',
      amount: 250,
      attachment_url: null,
      details: { المبلغ: '250', 'التصنيف الرئيسي': 'مواصلات', التاريخ: '09/01/2027', الملاحظات: 'تاكسي' },
    })
    // العملة الافتراضية لا تُحفظ، والسجل يتبع إعداد المستخدم.
    expect(inserted[0].details).not.toHaveProperty('العملة')
  })

  it('«مخصص» يُحفظ بما كتبه المستخدم', async () => {
    await createEntry(
      FORMS['المصروفات الشخصية'],
      { المبلغ: '40', 'التصنيف الرئيسي': '+ إضافة أخرى', التاريخ: '09/01/2027' },
      { 'التصنيف الرئيسي': 'هدايا' },
      'ريال',
    )
    expect((inserted[0].details as Record<string, string>)['التصنيف الرئيسي']).toBe('هدايا')
    expect(inserted[0].title).toBe('هدايا')
  })

  it('قسط: جدول الأقساط والاستحقاق أقرب قسط قادم', async () => {
    const form = FORMS['قسط']
    await createEntry(form, { المبلغ: '1000', 'التصنيف الرئيسي': 'قرض شخصي' }, {}, 'ريال', null, {
      me: { fnd: 'FND-AAAA-BBBB', name: 'صاحب الحساب' },
      installments: [
        { date: '01/01/2027', amount: '500' },
        { date: '01/02/2027', amount: '500' },
      ],
      equalSplit: true,
    })
    const details = inserted[0].details as Record<string, string>
    expect(details['القسط 1']).toBe('01/01/2027 — 500 ريال')
    expect(details['القسط 2']).toBe('01/02/2027 — 500 ريال')
    expect(details['تقسيم القسط بالتساوي']).toBe('نعم')
    expect(inserted[0].due_date).toBe('2027-02-01')
  })
})
