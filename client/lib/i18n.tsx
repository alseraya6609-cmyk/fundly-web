import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { MessageKey } from '@/i18n/keys.gen'
import arMessages from '@/i18n/messages/ar.json'
import storedKeys from '@/i18n/stored.gen.json'
import storedPatterns from '@/i18n/stored-patterns.json'

/*
  الترجمة بمفاتيح دلالية كما في التطبيق: t('commonSave'). النصوص في
  i18n/messages/{lang}.json، مولَّدة بـ scripts/gen-i18n.mjs من ملفات ARB في
  التطبيق ومن مفاتيح الموقع الخاصة في i18n/site/.

  القيم العربية المخزّنة في قاعدة البيانات (حالة، نوع، اسم حقل) لا تتغير:
  تُعرض بـ t.stored(value) من جدول i18n/stored.gen.json، وما ليس فيه (نص
  كتبه المستخدم) يُعرض كما هو. والجملة التي فيها قيمة عربية متغيرة (سطر
  سجل، رسالة خطأ) تُطابَق بقوالب i18n/stored-patterns.json: «ينتهي تفويض
  {name}» ← مفتاحها، والقيمة نفسها تُعرض بـ t.stored.
*/

export type { MessageKey }
export type Params = Record<string, string | number>
export type Translate = ((key: MessageKey, params?: Params) => string) & {
  /** اسم قيمة عربية مخزّنة بلغة الواجهة. */
  stored: (value: string) => string
  /** رسالة مقسّمة بـ | (ثابت|قيمة|ثابت): كل جزء بـ stored ثم تُضم. */
  message: (text: string) => string
}

const ar = arMessages as Record<string, string>
const stored = storedKeys as Record<string, string>

export type Lang = 'ar' | 'en' | 'fr' | 'ur' | 'zh'

export const LANGS: { code: Lang; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
  { code: 'ur', label: 'اردو' },
  { code: 'zh', label: '中文' },
]

const RTL: Lang[] = ['ar', 'ur']
const STORAGE_KEY = 'fundly-web-lang'

const loaders: Record<Exclude<Lang, 'ar'>, () => Promise<{ default: Record<string, string> }>> = {
  en: () => import('@/i18n/messages/en.json'),
  fr: () => import('@/i18n/messages/fr.json'),
  ur: () => import('@/i18n/messages/ur.json'),
  zh: () => import('@/i18n/messages/zh.json'),
}

type Ctx = {
  lang: Lang
  dir: 'rtl' | 'ltr'
  setLang: (lang: Lang) => void
  t: Translate
}

const I18nContext = createContext<Ctx>({
  lang: 'ar',
  dir: 'rtl',
  setLang: () => {},
  t: makeTranslate('ar', ar),
})

/** يستبدل {name} في النص بقيمته. */
function fill(text: string, params?: Params) {
  if (!params) return text
  return text.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (all, name) => (name in params ? String(params[name]) : all))
}

/** الترجمة بلغة [lang] من [dict]؛ ما لم يُحمَّل بعد يُعرض بالعربية. */
export function makeTranslate(lang: Lang, dict: Record<string, string>): Translate {
  const t = ((key: MessageKey, params?: Params) => fill(dict[key] ?? ar[key] ?? key, params)) as Translate
  const shown = (value: string) => {
    const key = stored[value]
    return key === undefined ? undefined : t(key as MessageKey)
  }
  const one = (value: string): string => {
    const whole = shown(value)
    if (whole !== undefined) return whole
    const trimmed = value.trim()
    if (!trimmed) return value
    const inner = shown(trimmed) ?? matched(trimmed)
    if (inner !== undefined) return value.replace(trimmed, inner)
    return value.replace(ARABIC_RUN, (run, offset: number) => {
      if (lang === 'ar' && WHOLE_ONLY_AR.has(run)) return run
      // اسم خانة في قالب مستند («{سبب الدين}») يُملأ بعد الترجمة فلا يُمس.
      if (value[offset - 1] === '{' && value[offset + run.length] === '}') return run
      return shown(run) ?? composed(run, shown, RTL.includes(lang)) ?? run
    })
  }
  t.stored = (value: string) => {
    if (!value || typeof value !== 'string') return value
    if (!value.includes('\n') || shown(value) !== undefined) return one(value)
    return value.split('\n').map(one).join('\n')
  }
  t.message = (text: string) => {
    if (!text || typeof text !== 'string') return text
    return text.split('|').map(t.stored).join('')
  }
  const matched = (value: string) => {
    for (const p of PATTERNS) {
      if (!value.startsWith(p.head)) continue
      const m = p.re.exec(value)
      if (!m) continue
      const params: Params = {}
      p.names.forEach((name, i) => (params[name] = t.stored(m[i + 1])))
      return t(p.key as MessageKey, params)
    }
    return undefined
  }
  return t
}

/** قوالب الجمل، الأطول نصًا ثابتًا أولًا حتى لا يسبق القصيرُ الأطولَ منه. */
const PATTERNS = Object.entries(storedPatterns as Record<string, string>)
  .map(([text, key]) => {
    const parts = text.split(/\{([A-Za-z][A-Za-z0-9_]*)\}/)
    const fixed = parts.filter((_, i) => i % 2 === 0)
    const source = fixed.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)')
    return {
      key,
      names: parts.filter((_, i) => i % 2 === 1),
      re: new RegExp(`^${source}$`),
      head: fixed[0],
      size: fixed.join('').length,
    }
  })
  .sort((a, b) => b.size - a.size)

/*
  t.stored كما في التطبيق (l10n.stored): القيمة كاملةً، ثم كل مقطع عربي فيها
  وحده («المالك: سالم»)، ثم المقطع المركّب من قيم معروفة كلها («إضافة الرحلة /
  السفر»). وغير ذلك نص كتبه المستخدم يُعرض كما هو.
*/
const ARABIC_RUN =
  /[\u0600-\u06FF\u0750-\u077F][\u0600-\u06FF\u0750-\u077F\s\u060C\u061B\u0640/\u064B-\u0652]*[\u0600-\u06FF\u0750-\u077F]|[\u0600-\u06FF\u0750-\u077F]/g

/** العملة القصيرة («درهم») تُعرض وحدها في العربية باسم دولتها، وداخل المبلغ كما هي. */
const WHOLE_ONLY_AR = new Set(['درهم', 'ريال', 'دينار', 'دولار'])
const ARABIC_LETTER = /[\u0621-\u064A]/

const MAX_COMPOSED = 12

/** مقطع يُقسَّم إلى قيم معروفة متتالية؛ يُترجم فقط إن غطّته كله. */
function composed(run: string, shown: (value: string) => string | undefined, rtl: boolean): string | undefined {
  const words: string[] = []
  const gaps: string[] = []
  for (const m of run.matchAll(/([^\s\u060C\u061B]+)([\s\u060C\u061B]*)/g)) {
    words.push(m[1])
    gaps.push(m[2])
  }
  // جملة طويلة كتبها المستخدم لا تُركَّب كلمةً كلمة.
  if (words.length < 2 || words.length > MAX_COMPOSED) return undefined
  const span = (i: number, j: number) => {
    let out = words[i]
    for (let k = i + 1; k < j; k++) out += gaps[k - 1] + words[k]
    return out
  }
  const n = words.length
  const best: (number | undefined)[] = Array(n + 1).fill(undefined)
  const next: number[] = Array(n).fill(0)
  best[n] = 0
  for (let i = n - 1; i >= 0; i--) {
    if (!ARABIC_LETTER.test(words[i]) && best[i + 1] !== undefined) {
      best[i] = best[i + 1]
      next[i] = i + 1
      continue
    }
    for (let j = Math.min(n, i + MAX_COMPOSED); j > i; j--) {
      const rest = best[j]
      if (rest === undefined || shown(span(i, j)) === undefined) continue
      if (best[i] === undefined || rest + 1 < best[i]!) {
        best[i] = rest + 1
        next[i] = j
      }
    }
  }
  if (best[0] === undefined || best[0] === 0) return undefined
  let out = ''
  for (let i = 0; i < n; i = next[i]) {
    const value = span(i, next[i])
    const gap = gaps[next[i] - 1]
    // الفاصلة العربية بين قيمتين مترجمتين تصير «,» في اللغات اللاتينية والصينية.
    out += (shown(value) ?? value) + (rtl ? gap : gap.replace('\u060C', ',').replace('\u061B', ';'))
  }
  return out
}

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Lang | null
    if (saved && LANGS.some((l) => l.code === saved)) return saved
  } catch {
    // التخزين غير متاح (وضع خاص في بعض المتصفحات): العربية.
  }
  return 'ar'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const [dict, setDict] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    if (lang === 'ar') {
      setDict(ar)
    } else {
      loaders[lang]()
        .then((mod) => alive && setDict(mod.default))
        .catch(() => alive && setDict({}))
    }
    const dir = RTL.includes(lang) ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    return () => {
      alive = false
    }
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // لا شيء: تبقى اللغة لهذه الجلسة فقط.
    }
  }, [])

  const t = useMemo(() => makeTranslate(lang, lang === 'ar' ? ar : dict), [lang, dict])

  const value = useMemo<Ctx>(() => ({ lang, dir: RTL.includes(lang) ? 'rtl' : 'ltr', setLang, t }), [lang, setLang, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)
