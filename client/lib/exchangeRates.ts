/*
  سعر الصرف التلقائي (ExchangeRates في التطبيق): خدمة أسعار عامة مجانية بلا
  مفتاح (open.er-api.com)، محفوظة ست ساعات. السعر يبقى قابلًا للتعديل.
*/

/** لاحقة العملة في التطبيق ← رمزها الدولي. */
const CODES: Record<string, string> = {
  'جنيه سوداني': 'SDG',
  'جنيه مصري': 'EGP',
  درهم: 'AED',
  دولار: 'USD',
  'دينار أردني': 'JOD',
  'دينار بحريني': 'BHD',
  دينار: 'KWD',
  'روبية باكستانية': 'PKR',
  'روبية هندية': 'INR',
  ريال: 'SAR',
  'ريال عماني': 'OMR',
  'ريال قطري': 'QAR',
  'ليرة سورية': 'SYP',
  'ليرة لبنانية': 'LBP',
  'يوان صيني': 'CNY',
  يورو: 'EUR',
}

const cache = new Map<string, { at: number; rates: Record<string, number> }>()

/** كم يساوي واحد من [from] بعملة [to]؛ null إن تعذّر. */
export async function exchangeRate(from: string, to: string): Promise<number | null> {
  const f = CODES[from.trim()]
  const t = CODES[to.trim()]
  if (!f || !t) return null
  if (f === t) return 1
  let hit = cache.get(f)
  if (!hit || Date.now() - hit.at > 6 * 3600_000) {
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${f}`)
      if (!res.ok) return null
      const json = (await res.json()) as { result?: string; rates?: Record<string, number> }
      if (json.result !== 'success' || !json.rates) return null
      hit = { at: Date.now(), rates: json.rates }
      cache.set(f, hit)
    } catch {
      return null
    }
  }
  const r = hit.rates[t]
  return typeof r === 'number' && r > 0 ? r : null
}

/** السعر للكتابة في الخانة بلا أصفار زائدة. */
export const rateText = (r: number) =>
  r
    .toFixed(r >= 1 ? 4 : 6)
    .replace(/0+$/, '')
    .replace(/\.$/, '')
