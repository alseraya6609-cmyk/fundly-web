import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// ملفات الترجمة المولَّدة بـ scripts/gen-i18n.mjs ومفاتيح الموقع الخاصة.

const LANGS = ['ar', 'en', 'fr', 'ur', 'zh'] as const
const dir = path.join(__dirname, '..', 'i18n')
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as Record<string, string>
const messages = Object.fromEntries(LANGS.map((l) => [l, read(`messages/${l}.json`)]))
const site = Object.fromEntries(LANGS.map((l) => [l, read(`site/${l}.json`)]))
const arabicLetter = /[\u0621-\u064A]/
const arabicPunctuation = /[\u061F\u060C\u061B]/
// قوالب المستندات تُملأ بأسماء خاناتها العربية: «{سبب الدين}» يبقى.
const slot = /\{[^{}]*\}/g

describe('ملفات الترجمة', () => {
  it('كل مفتاح في اللغات الخمس', () => {
    const keys = Object.keys(messages.ar).sort()
    for (const l of LANGS) expect(Object.keys(messages[l]).sort(), l).toEqual(keys)
    const siteKeys = Object.keys(site.ar).sort()
    for (const l of LANGS) expect(Object.keys(site[l]).sort(), `site/${l}`).toEqual(siteKeys)
  })

  it('المتغيرات نفسها في كل لغة', () => {
    const names = (text: string) => [...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map((m) => m[1]).sort()
    for (const [key, text] of Object.entries(messages.ar)) {
      for (const l of LANGS) expect(names(messages[l][key]), `${key} (${l})`).toEqual(names(text))
    }
  })

  it('لا نص عربي في الإنجليزية والفرنسية والصينية', () => {
    for (const l of ['en', 'fr', 'zh'] as const) {
      const untranslated = Object.entries(messages[l])
        .filter(([, text]) => {
          const rest = text.replace(slot, '')
          return arabicLetter.test(rest) || arabicPunctuation.test(rest)
        })
        .map(([key, text]) => `${key}: ${text}`)
      expect(untranslated, l).toEqual([])
    }
  })

  it('مفاتيح الموقع الخاصة تبدأ بـ web', () => {
    expect(Object.keys(site.ar).filter((k) => !k.startsWith('web'))).toEqual([])
  })

  it('كل مفتاح في جدول القيم المخزّنة موجود', () => {
    const stored = read('stored.gen.json')
    expect(Object.values(stored).filter((k) => !(k in messages.ar))).toEqual([])
  })

  it('قوالب الجمل: مفتاحها موجود وبالمتغيرات نفسها', () => {
    const names = (text: string) => [...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map((m) => m[1]).sort()
    for (const [text, key] of Object.entries(read('stored-patterns.json'))) {
      expect(key in messages.ar, key).toBe(true)
      expect(names(messages.ar[key] ?? ''), key).toEqual(names(text))
    }
  })
})
