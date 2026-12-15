// فحص حدود الحجم وفصل الطبقات في كود الموقع، بالحدود نفسها المعتمدة في التطبيق:
// - لا ملف في client أطول من 2,000 سطر، ولا ملف في pages/ أو components/ أطول من 1,500
//   (القواميس في i18n والملفات المولَّدة *.gen.ts مستثناة).
// - لا مكوّن (دالة في أعلى الملف) أطول من 600 سطر.
// - لا دالة ترجع JSX أطول من 150 سطرًا فيما ترجعه.
// - الصفحات والمكوّنات لا تستعمل عميل Supabase مباشرة؛ الاستعلامات في client/lib.
//
// الاستعمال: npm run check:structure

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@babel/parser'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const client = path.join(root, 'client')

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

const problems = []
const rel = (f) => path.relative(root, f).split(path.sep).join('/')
const isFn = (n) =>
  n && ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression', 'ObjectMethod', 'ClassMethod'].includes(n.type)
const lines = (n) => n.loc.end.line - n.loc.start.line + 1

function hasJsx(node) {
  let found = false
  const visit = (n) => {
    if (found || !n || typeof n.type !== 'string') return
    if (n.type === 'JSXElement' || n.type === 'JSXFragment') return void (found = true)
    for (const key of Object.keys(n)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue
      const v = n[key]
      if (Array.isArray(v)) v.forEach(visit)
      else if (v && typeof v.type === 'string') visit(v)
    }
  }
  visit(node)
  return found
}

/** أطول ما ترجعه الدالة نفسها (لا الدوال داخلها) إن كان فيه JSX. */
function returnedJsx(fn) {
  if (fn.body.type !== 'BlockStatement') return hasJsx(fn.body) ? lines(fn.body) : 0
  let max = 0
  const visit = (n) => {
    if (!n || typeof n.type !== 'string') return
    if (n !== fn && isFn(n)) return
    if (n.type === 'ReturnStatement' && n.argument && hasJsx(n.argument)) max = Math.max(max, lines(n.argument))
    for (const key of Object.keys(n)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue
      const v = n[key]
      if (Array.isArray(v)) v.forEach(visit)
      else if (v && typeof v.type === 'string') visit(v)
    }
  }
  visit(fn.body)
  return max
}

const nameOf = (fn, parent) =>
  fn.id?.name ?? (parent?.type === 'VariableDeclarator' && parent.id.name) ?? fn.key?.name ?? '(بلا اسم)'

for (const file of walk(client)) {
  const r = rel(file)
  const source = fs.readFileSync(file, 'utf8')
  const count = source.split('\n').length
  const exempt = r.startsWith('client/i18n/') || r.endsWith('.gen.ts')
  if (!exempt && count > 2000) problems.push(`${r}: ${count} سطرًا (الحد 2,000)`)
  if (/^client\/(pages|components)\//.test(r) && count > 1500) problems.push(`${r}: ${count} سطرًا (حد الصفحة والمكوّن 1,500)`)
  if (exempt) continue

  const ast = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] })
  const visit = (n, parent, top) => {
    if (!n || typeof n.type !== 'string') return
    if (isFn(n)) {
      const name = nameOf(n, parent)
      if (top && r.endsWith('.tsx') && lines(n) > 600) problems.push(`${r}:${n.loc.start.line} ${name}: ${lines(n)} سطرًا (حد المكوّن 600)`)
      const jsx = returnedJsx(n)
      if (jsx > 150) problems.push(`${r}:${n.loc.start.line} ${name}: يرجع ${jsx} سطرًا من JSX (الحد 150)`)
      top = false
    }
    for (const key of Object.keys(n)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue
      const v = n[key]
      if (Array.isArray(v)) v.forEach((c) => visit(c, n, top))
      else if (v && typeof v.type === 'string') visit(v, n, top)
    }
  }
  visit(ast.program, null, true)

  if (/^client\/(pages|components)\//.test(r)) {
    for (const node of ast.program.body) {
      if (node.type !== 'ImportDeclaration') continue
      for (const s of node.specifiers) {
        if (s.imported?.name === 'supabase' || s.local?.name === 'supabase')
          problems.push(`${r}: يستورد عميل supabase — الاستعلامات مكانها client/lib`)
      }
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log('حدود الحجم وفصل الطبقات: سليمة')
