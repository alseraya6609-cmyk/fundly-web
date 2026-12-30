import fs from 'node:fs'
import path from 'node:path'
import { parse } from '@babel/parser'
import { describe, expect, it } from 'vitest'
import en from '@/i18n/messages/en.json'
import { makeTranslate } from './i18n'

/*
  كل نص عربي في كود الواجهة يجب أن يُعرض بلغة المستخدم: قيمة في جدول القيم
  المخزّنة (جدول التطبيق وstored-keys.json)، أو جملة كل مقاطعها العربية معروفة
  («رقم العقد: ${n}»). النص الجديد بلا ترجمة يُفشل الاختبار؛ أضف له مفتاحًا
  (site/*.json وstored-keys.json، أو قالبًا في stored-patterns.json إن كانت
  فيه قيمة عربية متغيرة) بدل أن تضيفه هنا.
*/

// ليست نصوص عرض: حروف للتطبيع، وبادئة مقارنة، واسم الجهة الرسمي بالعربية.
const ALLOWED: Record<string, string[]> = {
  'client/lib/format.ts': ['ا', 'ي', 'ه'],
  'client/lib/reports.ts': ['ا', 'ه', 'ي', 'و'],
  'client/lib/metrics.ts': ['ساع'],
  'client/lib/personalWrite.ts': ['ساع'],
  'client/components/SharedSections.tsx': ['ساع'],
  'client/components/LeaseForm.tsx': [' و'],
  'client/lib/session.tsx': ['useSession خارج SessionProvider'],
  'client/pages/Support.tsx': ['تعذّر الاتصال'],
  'client/pages/Landing.tsx': ['فوندلي مجمع للتعامل الالكتروني'],
}

const root = path.join(__dirname, '..', '..')
const arabicLetter = /[\u0621-\u064A]/
const slot = /\{[^{}]*\}/g
const t = makeTranslate('en', en as Record<string, string>)

function files(dir: string, out: string[] = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) {
      if (name !== 'i18n') files(full, out)
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'i18n.tsx') out.push(full)
  }
  return out
}

type Node = { type: string; [key: string]: unknown }

function visit(node: Node, fn: (node: Node, parent?: Node) => void, parent?: Node) {
  fn(node, parent)
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'extra') continue
    for (const child of Array.isArray(value) ? value : [value])
      if (child && typeof (child as Node).type === 'string') visit(child as Node, fn, node)
  }
}

/** النص كما يُعرض بالإنجليزية لكل جزء (ثابت|قيمة|ثابت)، والقيم المتغيرة {x}. */
function untranslated(text: string) {
  return text.split('|').filter((part) => arabicLetter.test(t.stored(part).replace(slot, '')))
}

describe('نصوص عربية بلا ترجمة', () => {
  it('كل نص عربي في الكود له ترجمة', () => {
    const found: string[] = []
    for (const file of files(path.join(root, 'client'))) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      const allowed = ALLOWED[rel] ?? []
      const ast = parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['typescript', 'jsx'] })
      visit(ast as unknown as Node, (node, parent) => {
        let text: string
        if (node.type === 'StringLiteral' || node.type === 'JSXText') text = node.value as string
        else if (node.type === 'TemplateLiteral')
          text = (node.quasis as { value: { cooked: string } }[]).map((q) => q.value.cooked).join('{x}')
        else return
        if (!arabicLetter.test(text) || parent?.type === 'TemplateLiteral') return
        for (const part of untranslated(text))
          if (!allowed.includes(part))
            found.push(`${rel}:${(node.loc as { start: { line: number } }).start.line} ${part}`)
      })
    }
    expect(found).toEqual([])
  })
})
