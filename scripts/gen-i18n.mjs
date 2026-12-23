// يولّد قواميس اللغات الأربع للموقع من قواميس التطبيق نفسها، فتبقى الترجمة
// مطابقة للتطبيق حرفًا بحرف.
//
// الاستعمال (من مجلد fundly-web)، ومستودع التطبيق fundlyapp2 منسوخ بجانبه:
//   node scripts/gen-i18n.mjs ../fundlyapp2
// أو بمتغير البيئة FUNDLY_APP_DIR بدل المسار. بلا مسار ولا متغير يُجرَّب
// ../fundlyapp2.
//
// يقرأ قواميس التطبيق من lib/core/l10n (وأجزاءها في translations/ بعد إعادة
// الهيكلة)، أو من lib/l10n في نسخ التطبيق السابقة، ويجمع كل نص عربي
// مكتوب في ملفات client/، ثم يكتب client/i18n/{en,fr,ur,zh}.json بالنصوص
// المستعملة في الموقع فقط (القواميس كاملة أكبر من 2 ميغا).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = process.argv[2] || process.env.FUNDLY_APP_DIR || '../fundlyapp2'
if (!fs.existsSync(path.join(appDir, 'lib'))) {
  console.error(`لم يُعثر على مستودع التطبيق في ${appDir}. مثال: node scripts/gen-i18n.mjs ../fundlyapp2`)
  process.exit(1)
}

const files = {
  en: 'app_translations.dart',
  fr: 'app_translations_fr.dart',
  ur: 'app_translations_ur.dart',
  zh: 'app_translations_zh.dart',
}

const l10nDir = fs.existsSync(path.join(appDir, 'lib', 'core', 'l10n'))
  ? path.join(appDir, 'lib', 'core', 'l10n')
  : path.join(appDir, 'lib', 'l10n')

/** ملف اللغة الرئيسي ثم أجزاؤه بترتيبها (app_translations_en_1.dart، ...). */
function langFiles(lang, file) {
  const parts = path.join(l10nDir, 'translations')
  const split = fs.existsSync(parts)
    ? fs
        .readdirSync(parts)
        .filter((name) => new RegExp(`^app_translations_${lang}_\\d+\\.dart$`).test(name))
        .sort((a, b) => Number(a.match(/(\d+)\.dart$/)[1]) - Number(b.match(/(\d+)\.dart$/)[1]))
        .map((name) => path.join(parts, name))
    : []
  return [path.join(l10nDir, file), ...split]
}

function unescapeDart(text) {
  return text.replace(/\\(.)/g, (_, ch) => {
    if (ch === 'n') return '\n'
    if (ch === 't') return '\t'
    return ch
  })
}

function readDartMap(paths) {
  const source = paths.map((file) => fs.readFileSync(file, 'utf8')).join('\n')
  const map = new Map()
  const entry = /'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g
  let m
  while ((m = entry.exec(source)) !== null) map.set(unescapeDart(m[1]), unescapeDart(m[2]))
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
for (const [lang, file] of Object.entries(files)) {
  const dict = readDartMap(langFiles(lang, file))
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
