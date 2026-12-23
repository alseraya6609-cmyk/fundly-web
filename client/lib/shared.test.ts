import { describe, expect, it } from 'vitest'
import {
  budget,
  expenses,
  hasBudget,
  memberNets,
  parseMoney,
  POT,
  remaining,
  settleTransfers,
  shareOf,
  total,
  totalsByCategory,
} from './shared'

// حسابات الالتزامات المشتركة. القيم المتوقعة هي ما يعطيه SharedLedger في
// التطبيق للبيانات نفسها (shared_expenses.dart)، فأي اختلاف بين الموقع
// والتطبيق يُفشل هذا الملف.

const expense = (fields: Record<string, unknown>) => ({ status: 'معتمد', ...fields })

/** رحلة بثلاثة أعضاء بلا ميزانية مشتركة. */
const trip = {
  'سجل المصروفات المشتركة': JSON.stringify([
    expense({ id: 'e1', amount: 300, payer: 'أحمد', participants: ['أحمد', 'سارة', 'خالد'], category: 'فنادق' }),
    expense({
      id: 'e2',
      amount: 90,
      payer: 'سارة',
      participants: ['أحمد', 'سارة'],
      method: 'بالمبلغ المحدد',
      shares: { أحمد: 30, سارة: 60 },
      category: 'غذاء',
    }),
    expense({
      id: 'e3',
      amount: 100,
      payer: 'خالد',
      participants: ['أحمد', 'خالد'],
      method: 'بالنسبة',
      shares: { أحمد: 50, خالد: 50 },
    }),
    expense({ id: 'e4', amount: 999, payer: 'خالد', participants: ['أحمد'], status: 'بانتظار الموافقة' }),
  ]),
  'سجل التسويات': JSON.stringify([{ id: 's1', from: 'سارة', to: 'أحمد', amount: 20 }]),
}
const tripMembers = ['أحمد', 'سارة', 'خالد']

describe('نصيب كل مشارك في المصروف', () => {
  const [equal, exact, percent] = expenses(trip)

  it('بالتساوي', () => {
    expect(shareOf(equal)).toEqual({ أحمد: 100, سارة: 100, خالد: 100 })
  })

  it('بالمبلغ المحدد', () => {
    expect(shareOf(exact)).toEqual({ أحمد: 30, سارة: 60 })
  })

  it('بالنسبة', () => {
    expect(shareOf(percent)).toEqual({ أحمد: 50, خالد: 50 })
  })

  it('بالمبلغ المحدد بلا مبالغ يرجع إلى التساوي', () => {
    expect(shareOf({ ...exact, shares: {} })).toEqual({ أحمد: 45, سارة: 45 })
  })

  it('المبلغ بعملة أخرى يُحوَّل بسعر الصرف', () => {
    const foreign = { ...exact, currency: 'USD', originalAmount: 24, rate: 3.75 }
    expect(shareOf({ ...foreign, shares: { أحمد: 8, سارة: 16 } })).toEqual({ أحمد: 30, سارة: 60 })
  })
})

describe('رحلة بلا ميزانية مشتركة', () => {
  it('المصروف بانتظار الموافقة لا يُحسب', () => {
    expect(total(trip)).toBe(490)
    expect(hasBudget(trip)).toBe(false)
  })

  it('التصنيفات القديمة تُعرض باسمها الجديد', () => {
    expect(totalsByCategory(trip)).toEqual([
      ['فنادق وإقامة', 300],
      ['مصروفات أخرى', 100],
      ['طعام ومشروبات', 90],
    ])
  })

  it('صافي كل عضو بعد التسوية', () => {
    expect(memberNets(trip, tripMembers)).toEqual({ أحمد: 100, سارة: -50, خالد: -50 })
  })

  it('أقل عدد من التحويلات', () => {
    expect(settleTransfers(trip, tripMembers)).toEqual([
      { from: 'سارة', to: 'أحمد', amount: 50 },
      { from: 'خالد', to: 'أحمد', amount: 50 },
    ])
  })
})

describe('مشاركة بدفعة مقطوعة (ميزانية مشتركة)', () => {
  const pot = {
    'طريقة تحصيل المبلغ': 'دفعة مقطوعة',
    'تقسيم الأعضاء': JSON.stringify({ أحمد: '100', سارة: '١٠٠' }),
    'سجل المساهمات': JSON.stringify([
      { id: 'c1', member: 'سارة', amount: 50 },
      { id: 'c2', member: 'أحمد', amount: 70, status: 'بانتظار الموافقة' },
    ]),
    'سجل المصروفات المشتركة': JSON.stringify([
      expense({ id: 'e1', amount: 150, payer: 'أحمد', participants: ['أحمد', 'سارة'] }),
    ]),
  }

  it('الميزانية = الدفعات المقطوعة + المساهمات المعتمدة', () => {
    expect(budget(pot)).toBe(250)
    expect(remaining(pot)).toBe(100)
  })

  it('ما بقي في الميزانية يعود لأصحابه', () => {
    expect(settleTransfers(pot, ['أحمد', 'سارة'])).toEqual([
      { from: POT, to: 'أحمد', amount: 175 },
      { from: POT, to: 'سارة', amount: 75 },
    ])
  })
})

describe('قراءة المبالغ كما يكتبها المستخدم', () => {
  it.each([
    ['١٬٢٥٠٫٥', 1250.5],
    ['1,250', 1250],
    ['12,5', 12.5],
    ['۳۰۰', 300],
    ['', 0],
    ['abc', 0],
  ])('%s', (raw, value) => {
    expect(parseMoney(raw)).toBe(value)
  })
})
