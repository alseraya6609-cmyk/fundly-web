import { describe, expect, it } from 'vitest'
import { emptyLease, K, SCOPE_PAYMENTS_ONLY, SCOPE_WITH_FEES, totals } from './lease'

// الملخص المالي لعقد الإيجار (LeaseContractData.totals في التطبيق).

function lease(contract: Record<string, string>) {
  const l = emptyLease()
  l.contract = contract
  l.payments = [{ [K.paymentAmount]: '10,000' }, { [K.paymentAmount]: '5000.50' }]
  l.adminFees = [{ [K.adminFeeAmount]: '1000' }]
  l.deposits = [{ [K.depositAmount]: '2000' }]
  return l
}

describe('إجماليات عقد الإيجار', () => {
  it('الدفعات والرسوم بلا ضريبة', () => {
    expect(totals(lease({ [K.contractScope]: SCOPE_WITH_FEES }))).toEqual({
      paymentsTotal: 15000.5,
      depositsTotal: 2000,
      adminFeesTotal: 1000,
      paymentsTax: 0,
      adminFeesTax: 0,
      net: 16000.5,
      tax: 0,
      gross: 16000.5,
    })
  })

  it('ضريبة على الإيجار وحده', () => {
    const t = totals(lease({ [K.contractScope]: SCOPE_WITH_FEES, [K.taxRate]: '15', [K.rentTaxable]: 'نعم' }))
    expect(t.paymentsTax).toBeCloseTo(2250.075, 6)
    expect(t.adminFeesTax).toBe(0)
    expect(t.gross).toBeCloseTo(18250.575, 6)
  })

  it('الرسوم بنسبتها الخاصة، وإلا بنسبة العقد', () => {
    const own = totals(
      lease({
        [K.contractScope]: SCOPE_WITH_FEES,
        [K.taxRate]: '15',
        [K.adminFeesTaxable]: 'نعم',
        [K.adminFeesTaxRate]: '5',
      }),
    )
    expect(own.adminFeesTax).toBe(50)
    const inherited = totals(
      lease({ [K.contractScope]: SCOPE_WITH_FEES, [K.taxRate]: '15', [K.adminFeesTaxable]: 'نعم' }),
    )
    expect(inherited.adminFeesTax).toBe(150)
  })

  it('«الدفعات الإيجارية فقط» لا تدخل فيها الرسوم', () => {
    const t = totals(lease({ [K.contractScope]: SCOPE_PAYMENTS_ONLY, [K.taxRate]: '15', [K.adminFeesTaxable]: 'نعم' }))
    expect(t.net).toBe(15000.5)
    expect(t.tax).toBe(0)
    expect(t.adminFeesTotal).toBe(1000)
  })

  it('التأمين لا يدخل في الصافي', () => {
    expect(totals(lease({})).net).toBe(16000.5)
  })
})
