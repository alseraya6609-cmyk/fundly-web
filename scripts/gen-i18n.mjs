// يولّد قواميس اللغات الأربع للموقع من ملفات ARB في التطبيق نفسه، فتبقى الترجمة
// مطابقة للتطبيق حرفًا بحرف.
//
// الاستعمال (من مجلد fundly-web)، ومستودع التطبيق fundlyapp2 منسوخ بجانبه:
//   node scripts/gen-i18n.mjs ../fundlyapp2
// أو بمتغير البيئة FUNDLY_APP_DIR بدل المسار. بلا مسار ولا متغير يُجرَّب
// ../fundlyapp2.
//
// يقرأ ملفات ARB في التطبيق (lib/core/l10n/arb)، ويجمع كل نص عربي مكتوب في
// ملفات client/، ثم يكتب client/i18n/{en,fr,ur,zh}.json بالنصوص المستعملة في
// الموقع فقط.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = process.argv[2] || process.env.FUNDLY_APP_DIR || '../fundlyapp2'
if (!fs.existsSync(path.join(appDir, 'lib'))) {
  console.error(`لم يُعثر على مستودع التطبيق في ${appDir}. مثال: node scripts/gen-i18n.mjs ../fundlyapp2`)
  process.exit(1)
}

const arbDir = path.join(appDir, 'lib', 'core', 'l10n', 'arb')
if (!fs.existsSync(path.join(arbDir, 'app_ar.arb'))) {
  console.error(`لم يُعثر على ملفات ARB في ${arbDir}. التطبيق قبل L1 غير مدعوم.`)
  process.exit(1)
}

/** النص كما يعرضه التطبيق: use-escaping يضاعف ' ويحيط { } بعلامتين. */
function unescapeArb(text) {
  return text.replaceAll("'{'", '{').replaceAll("'}'", '}').replaceAll("''", "'")
}

const readArb = (lang) => JSON.parse(fs.readFileSync(path.join(arbDir, `app_${lang}.arb`), 'utf8'))

/**
 * النص العربي ← ترجمته في اللغة، من ARB: كل مفتاح بلا متغيرات بنصه العربي،
 * والمفردة (description: "stored: ...") بقيمها المخزّنة كلها أيضًا.
 */
function arbMap(lang, template) {
  const arb = readArb(lang)
  const map = new Map()
  const ui = []
  for (const [key, value] of Object.entries(template)) {
    if (key.startsWith('@') || typeof value !== 'string' || typeof arb[key] !== 'string') continue
    const meta = template[`@${key}`]
    if (meta?.placeholders) continue
    const shown = unescapeArb(arb[key])
    const stored = typeof meta?.description === 'string' && meta.description.startsWith('stored: ')
      ? meta.description.slice('stored: '.length).split(' | ')
      : []
    // القيم المخزّنة أولًا: نص الشاشة الذي يطابقها حرفيًا قد يكون لسياق آخر.
    for (const arabic of stored) map.set(arabic, shown)
    if (!stored.length) ui.push([unescapeArb(value), shown])
  }
  for (const [arabic, shown] of ui) if (!map.has(arabic)) map.set(arabic, shown)
  return map
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    // مجلد القواميس نفسه لا يُمسح (فيه نصوص أردية بالحروف العربية).
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'i18n') walk(full, out)
    }
    // ملفات الاختبار لا تُعرض للمستخدم، فنصوصها لا تدخل القواميس.
    else if (/\.(tsx?|ts)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const arabic = /[\u0600-\u06FF]/
const used = new Set()
// القوالب `...` لا تُترجم كاملة؛ ما يُترجم داخلها مكتوب بـ t('...') فيُلتقط هنا.
const literal = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g
for (const file of walk(path.join(root, 'client'))) {
  const source = fs.readFileSync(file, 'utf8')
  let m
  while ((m = literal.exec(source)) !== null) {
    const raw = m[1] ?? m[2] ?? ''
    if (!arabic.test(raw)) continue
    used.add(raw.replace(/\\(.)/g, '$1'))
  }
}

const outDir = path.join(root, 'client', 'i18n')
fs.mkdirSync(outDir, { recursive: true })
const template = readArb('ar')
for (const lang of ['en', 'fr', 'ur', 'zh']) {
  const dict = arbMap(lang, template)
  const out = {}
  const missing = []
  for (const key of [...used].sort()) {
    if (dict.has(key)) out[key] = dict.get(key)
    else missing.push(key)
  }
  fs.writeFileSync(path.join(outDir, `${lang}.json`), JSON.stringify(out, null, 0) + '\n')
  console.log(`${lang}: ${Object.keys(out).length} نصًا، و${missing.length} بلا ترجمة في التطبيق`)
  if (lang === 'en' && missing.length) {
    fs.writeFileSync(path.join(outDir, 'missing.txt'), missing.join('\n') + '\n')
  }
}
