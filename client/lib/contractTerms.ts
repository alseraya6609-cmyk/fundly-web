import { mutateStore, StoreError, type Wrapped } from './storeWrite'
import { dartIso } from './reportsWrite'

/*
  «الشروط والأحكام» لكل نوع عقد بإصدارات — مثل ContractTermsStore في
  التطبيق: المفتاح contract_terms_v1 نصّ JSON
  {property|land|marine: [{version, date, text, file?}]}، آخر إصدار
  «معتمد حاليًا» وما قبله «سابق». النص بتنسيق بسيط: **غامق**، وسطر
  «# » عنوان، و«• » نقطة.
*/

export const TERMS_KEY = 'contract_terms_v1'

export type TermsVersion = { version: number; date: string; text: string; file?: string }
export type TermsKind = 'property' | 'land' | 'marine'

export const TERMS_KINDS: [TermsKind, string][] = [
  ['property', 'عقد العقار'],
  ['land', 'عقد المركبات البرية'],
  ['marine', 'عقد المركبات البحرية'],
]

export function decodeTerms(raw: unknown): Record<TermsKind, TermsVersion[]> {
  const out: Record<TermsKind, TermsVersion[]> = { property: [], land: [], marine: [] }
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return out
    }
  }
  if (!parsed || typeof parsed !== 'object') return out
  for (const [kind] of TERMS_KINDS) {
    const list = (parsed as Record<string, unknown>)[kind]
    if (!Array.isArray(list)) continue
    out[kind] = list
      .filter((v) => v && typeof v === 'object' && Number.isFinite(Number((v as TermsVersion).version)))
      .map((v) => ({
        version: Number((v as TermsVersion).version),
        date: String((v as TermsVersion).date ?? ''),
        text: String((v as TermsVersion).text ?? ''),
        ...((v as TermsVersion).file ? { file: String((v as TermsVersion).file) } : {}),
      }))
      .sort((a, b) => a.version - b.version)
  }
  return out
}

/** نوع العقد: المركبة البحرية/البرية، وغير ذلك العقار (kindForVehicle). */
export const termsKindFor = (vehicle: boolean, marine: boolean): TermsKind =>
  !vehicle ? 'property' : marine ? 'marine' : 'land'

export const currentTerms = (raw: unknown, kind: TermsKind): TermsVersion | null => {
  const list = decodeTerms(raw)[kind]
  return list.length ? list[list.length - 1] : null
}

/** addVersion: رقمه = آخر رقم + 1، ويصير «معتمد حاليًا». */
export async function addTermsVersion(kind: TermsKind, text: string, file = ''): Promise<TermsVersion> {
  let added: TermsVersion | null = null
  await mutateStore(TERMS_KEY, (current: Wrapped | null) => {
    if (current && current.t !== 's') throw new StoreError('تعذّرت قراءة الشروط — نفّذ ذلك من التطبيق')
    const all = decodeTerms(current?.v ?? '')
    const list = all[kind]
    added = {
      version: list.length ? list[list.length - 1].version + 1 : 1,
      date: dartIso(new Date()),
      text: text.trim(),
      ...(file.trim() ? { file: file.trim() } : {}),
    }
    list.push(added)
    return { t: 's', v: JSON.stringify(all) }
  })
  return added!
}

/** النص بلا رموز التنسيق (plain). */
export const plainTerms = (text: string) =>
  text
    .split('**')
    .join('')
    .split('\n')
    .map((l) => (l.startsWith('# ') ? l.slice(2) : l))
    .join('\n')

export function dmyOf(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}
