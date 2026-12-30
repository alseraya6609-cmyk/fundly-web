// يولّد ملفات ترجمة الموقع للغات الخمس من ملفات ARB في التطبيق ومفاتيح الموقع
// الخاصة، فتبقى الترجمة مطابقة للتطبيق حرفًا بحرف.
//
// الاستعمال (من مجلد fundly-web)، ومستودع التطبيق fundlyapp2 منسوخ بجانبه:
//   node scripts/gen-i18n.mjs ../fundlyapp2
// أو بمتغير البيئة FUNDLY_APP_DIR بدل المسار. بلا مسار ولا متغير يُجرَّب
// ../fundlyapp2.
//
// المدخلات:
// - ملفات ARB في التطبيق (lib/core/l10n/arb/app_{ar,en,fr,ur,zh}.arb).
// - مفاتيح الموقع الخاصة: client/i18n/site/{ar,en,fr,ur,zh}.json (بلا تكرار
//   لمفتاح موجود في التطبيق).
// - جدول القيم المخزّنة: القيم في وصف مفاتيح ARB العربية («stored: ...»، وهو
//   جدول التطبيق نفسه)، وفوقها client/i18n/stored-keys.json (النص العربي
//   المخزّن ← مفتاحه) لما يخص الموقع. وقوالب الجمل ذات القيمة المتغيرة:
//   client/i18n/stored-patterns.json («ينتهي تفويض {name}» ← مفتاحها).
// المخرجات (تُرفع مع الكود، فالموقع يُبنى دون مستودع التطبيق):
// - client/i18n/messages/{ar,en,fr,ur,zh}.json: كل مفتاح يستعمله الموقع فقط.
// - client/i18n/keys.gen.ts: نوع MessageKey بكل المفاتيح، فمفتاح غير موجود
//   خطأ في tsc.
// - client/i18n/stored.gen.json: جدول القيم المخزّنة كاملًا، يقرؤه t.stored().

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = process.argv[2] || process.env.FUNDLY_APP_DIR || '../fundlyapp2'
const arbDir = path.join(appDir, 'lib', 'core', 'l10n', 'arb')
if (!fs.existsSync(path.join(arbDir, 'app_ar.arb'))) {
  console.error(`لم يُعثر على ملفات ARB في ${arbDir}. مثال: node scripts/gen-i18n.mjs ../fundlyapp2`)
  process.exit(1)
}

const LANGS = ['ar', 'en', 'fr', 'ur', 'zh']
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const i18nDir = path.join(root, 'client', 'i18n')
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** النص كما يعرضه التطبيق: use-escaping يضاعف ' ويحيط { } بعلامتين. */
const unescapeArb = (text) => text.replace(/'([{}]+)'/g, '$1').replaceAll("''", "'")

const arb = Object.fromEntries(LANGS.map((l) => [l, readJson(path.join(arbDir, `app_${l}.arb`))]))
const site = Object.fromEntries(LANGS.map((l) => [l, readJson(path.join(i18nDir, 'site', `${l}.json`))]))
// جدول التطبيق أولًا ثم ما يخص الموقع (يغلب عند الاختلاف).
const storedKeys = {}
for (const [meta, info] of Object.entries(arb.ar)) {
  const description = meta.startsWith('@') && !meta.startsWith('@@') ? info?.description : undefined
  if (typeof description !== 'string' || !description.startsWith('stored: ')) continue
  for (const value of description.slice('stored: '.length).split(' | ')) storedKeys[value] ??= meta.slice(1)
}
Object.assign(storedKeys, readJson(path.join(i18nDir, 'stored-keys.json')))
const storedPatterns = readJson(path.join(i18nDir, 'stored-patterns.json'))

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'i18n') walk(full, out)
    } else if (/\.(tsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

// المفاتيح المستعملة: t('key') في الكود، ومفاتيح جدول القيم المخزّنة.
const used = new Set([...Object.values(storedKeys), ...Object.values(storedPatterns)])
const call = /\bt\(\s*'([A-Za-z][A-Za-z0-9]*)'/g
for (const file of walk(path.join(root, 'client'))) {
  const source = fs.readFileSync(file, 'utf8')
  for (const m of source.matchAll(call)) used.add(m[1])
}

const problems = []
for (const key of Object.keys(site.ar)) {
  if (key in arb.ar) problems.push(`${key}: موجود في التطبيق، يُستعمل مفتاح التطبيق نفسه`)
  for (const l of LANGS) if (typeof site[l][key] !== 'string') problems.push(`${key}: ناقص في site/${l}.json`)
}
for (const l of LANGS) {
  for (const key of Object.keys(site[l])) if (!(key in site.ar)) problems.push(`${key}: في site/${l}.json وليس في site/ar.json`)
}

const messages = Object.fromEntries(LANGS.map((l) => [l, {}]))
for (const key of [...used].sort()) {
  for (const l of LANGS) {
    if (key in site.ar) messages[l][key] = site[l][key]
    else if (typeof arb[l][key] === 'string') messages[l][key] = unescapeArb(arb[l][key])
    else {
      problems.push(`${key}: لا يوجد في ARB ولا في مفاتيح الموقع`)
      break
    }
  }
}
if (problems.length) {
  console.error([...new Set(problems)].join('\n'))
  process.exit(1)
}

fs.mkdirSync(path.join(i18nDir, 'messages'), { recursive: true })
for (const l of LANGS) {
  fs.writeFileSync(path.join(i18nDir, 'messages', `${l}.json`), JSON.stringify(messages[l], null, 0) + '\n')
}
const stored = Object.fromEntries(Object.entries(storedKeys).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
fs.writeFileSync(path.join(i18nDir, 'stored.gen.json'), JSON.stringify(stored, null, 0) + '\n')
const keys = Object.keys(messages.ar)
fs.writeFileSync(
  path.join(i18nDir, 'keys.gen.ts'),
  '// مولَّد بـ scripts/gen-i18n.mjs. لا يُعدَّل يدويًا.\n' +
    'export type MessageKey =\n' +
    keys.map((k) => `  | '${k}'`).join('\n') +
    '\n',
)
console.log(`${keys.length} مفتاحًا في ${LANGS.length} لغات (${Object.keys(site.ar).length} خاصة بالموقع)`)
