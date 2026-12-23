import { describe, expect, it } from 'vitest'
import { addMonthsClamped, installmentCount, parseDmy, savedInstallments, splitEqually } from './personalWrite'

// جدول الأقساط في «أنا» كما يحفظه التطبيق: «القسط N» = «التاريخ — المبلغ العملة».

const rows = (n: number) => Array.from({ length: n }, () => ({ date: '', amount: '' }))

describe('تقسيم المبلغ على الأقساط', () => {
  it('بالتساوي، والفرق على آخر قسط', () => {
    expect(splitEqually('1000', rows(3)).map((r) => r.amount)).toEqual(['333.33', '333.33', '333.34'])
  })

  it('مبلغ يقبل القسمة', () => {
    expect(splitEqually('1200', rows(4)).map((r) => r.amount)).toEqual(['300', '300', '300', '300'])
  })

  it('أرقام عربية', () => {
    expect(splitEqually('٦٠٠', rows(2)).map((r) => r.amount)).toEqual(['300', '300'])
  })

  it('بلا مبلغ لا يتغير شيء', () => {
    expect(splitEqually('', rows(2))).toEqual(rows(2))
  })
})

describe('عدد الأقساط', () => {
  it.each([
    ['12', 12],
    ['١٢', 12],
    ['500', 120],
    ['-3', 0],
    ['', 0],
  ])('%s', (raw, count) => {
    expect(installmentCount(raw)).toBe(count)
  })
})

describe('تواريخ الأقساط الشهرية', () => {
  it('31 يناير + شهر = آخر فبراير', () => {
    const next = addMonthsClamped(new Date(2027, 0, 31), 1)
    expect([next.getFullYear(), next.getMonth() + 1, next.getDate()]).toEqual([2027, 2, 28])
  })

  it('سنة كبيسة', () => {
    const next = addMonthsClamped(new Date(2028, 0, 31), 1)
    expect(next.getDate()).toBe(29)
  })

  it('عبور السنة', () => {
    const next = addMonthsClamped(new Date(2026, 10, 15), 3)
    expect([next.getFullYear(), next.getMonth() + 1, next.getDate()]).toEqual([2027, 2, 15])
  })

  it('قراءة يوم/شهر/سنة', () => {
    const d = parseDmy('05/03/2027')!
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2027, 3, 5])
    expect(parseDmy('2027-03-05')).toBeNull()
  })

  it('قراءة جدول محفوظ', () => {
    const entry = { details: { 'القسط 1': '05/03/2027 — 500 ريال', 'القسط 2': '05/04/2027 — 499.5 ريال' } }
    expect(savedInstallments(entry as never, 3)).toEqual([
      { date: '05/03/2027', amount: '500' },
      { date: '05/04/2027', amount: '499.5' },
      { date: '', amount: '' },
    ])
  })
})
