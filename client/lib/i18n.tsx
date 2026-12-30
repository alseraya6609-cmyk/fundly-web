import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { MessageKey } from '@/i18n/keys.gen'
import arMessages from '@/i18n/messages/ar.json'
import storedKeys from '@/i18n/stored-keys.json'

/*
  الترجمة بمفاتيح دلالية كما في التطبيق: t('commonSave'). النصوص في
  i18n/messages/{lang}.json، مولَّدة بـ scripts/gen-i18n.mjs من ملفات ARB في
  التطبيق ومن مفاتيح الموقع الخاصة في i18n/site/.

  القيم العربية المخزّنة في قاعدة البيانات (حالة، نوع، اسم حقل) لا تتغير:
  تُعرض بـ t.stored(value) من جدول i18n/stored-keys.json، وما ليس فيه (نص
  كتبه المستخدم) يُعرض كما هو.
*/

export type { MessageKey }
export type Params = Record<string, string | number>
export type Translate = ((key: MessageKey, params?: Params) => string) & {
  /** اسم قيمة عربية مخزّنة بلغة الواجهة. */
  stored: (value: string) => string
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
function makeTranslate(lang: Lang, dict: Record<string, string>): Translate {
  const t = ((key: MessageKey, params?: Params) => fill(dict[key] ?? ar[key] ?? key, params)) as Translate
  t.stored = (value: string) => {
    if (!value || typeof value !== 'string') return value
    const key = stored[value]
    return key ? t(key as MessageKey) : renamed(value, lang)
  }
  return t
}

/*
  أسماء الأقسام الجديدة كما في التطبيق (AppTr._renamed) — العرض وحده؛ القيم
  المخزّنة والمقارنات كما هي: «الأفراد والجهات» ← «الأشخاص»،
  «المركبات ووسائل النقل» ← «المركبات»، «الرحلة / السفر» ← «الرحلة»، وترجماتها.
  لا تُمس فقرات السياسة الطويلة ولا عناوينها المرقّمة.
*/
const RENAMES: Record<Lang, [string, string][]> = {
  ar: [
    ['الأفراد والجهات', 'الأشخاص'],
    ['المركبات ووسائل النقل', 'المركبات'],
    ['الرحلة / السفر', 'رحلة'],
    ['الرحلة والسفر', 'رحلة'],
    ['المتابعة والتخطيط', 'المتابعة والتذكير'],
    ['المتابعة\nوالتخطيط', 'المتابعة\nوالتذكير'],
    ['متابعة وتخطيط', 'متابعة وتذكير'],
    ['دين / قرض / سلفة', 'دين'],
  ],
  en: [
    ['People & Entities', 'People'],
    ['People & entities', 'People'],
    ['people & entities', 'people'],
    ['people and entities', 'people'],
    ['Vehicles & Transport', 'Vehicles'],
    ['Vehicles & transport', 'Vehicles'],
    ['vehicles & transport', 'vehicles'],
    ['Trip / Travel', 'Trip'],
    ['Follow-up & Planning', 'Follow-up & Reminders'],
    ['Follow-up\n& Planning', 'Follow-up\n& Reminders'],
    ['Debt / Loan / Advance', 'Debt'],
  ],
  fr: [
    ['Personnes et entités', 'Personnes'],
    ['personnes et entités', 'personnes'],
    ['Véhicules et moyens de transport', 'Véhicules'],
    ['véhicules et moyens de transport', 'véhicules'],
    ['Véhicules et transport', 'Véhicules'],
    ['Voyage / Déplacement', 'Voyage'],
    ['Suivi et planification', 'Suivi et rappels'],
    ['Suivi\net planification', 'Suivi\net rappels'],
    ['Dette / Prêt / Avance', 'Dette'],
  ],
  ur: [
    ['افراد و ادارے', 'افراد'],
    ['افراد و اداروں', 'افراد'],
    ['افراد اور اداروں', 'افراد'],
    ['گاڑیاں اور نقل و حمل', 'گاڑیاں'],
    ['گاڑیوں اور نقل و حمل', 'گاڑیوں'],
    ['پیروی اور منصوبہ بندی', 'پیروی اور یاد دہانی'],
    ['پیروی\nاور منصوبہ بندی', 'پیروی\nاور یاد دہانی'],
    ['فالو اپ اور منصوبہ بندی', 'فالو اپ اور یاد دہانی'],
    ['قرض / ادھار / پیشگی', 'قرض'],
  ],
  zh: [
    ['人员与机构', '人员'],
    ['车辆与交通工具', '车辆'],
    ['行程 / 旅行', '行程'],
    ['跟进与计划', '跟进与提醒'],
    ['跟进\n与计划', '跟进\n与提醒'],
    ['债务 / 贷款 / 预支', '债务'],
  ],
}
const NUMBERED_HEADING = /^\s*\d+(\.\d+)*\.?\s/

export function renamed(text: string, lang: Lang): string {
  if (text.length > 150 || NUMBERED_HEADING.test(text)) return text
  let out = text
  for (const [from, to] of RENAMES[lang]) if (out.includes(from)) out = out.split(from).join(to)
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
