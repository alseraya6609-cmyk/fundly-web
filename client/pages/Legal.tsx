import { useQuery } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { ErrorBox, Loading, PageHeader } from '@/components/ui'

/*
  «سياسة الخصوصية وشروط الاستخدام» في صفحة واحدة كما في التطبيق
  (PolicyAndTermsPage): النص المعتمد نفسه من الصفحتين العامتين
  privacy.html وterms.html — مصدر واحد للنص، بلغة الواجهة.
*/

async function articleOf(file: string, lang: string): Promise<string> {
  const res = await fetch(`/${file}`, { cache: 'no-cache' })
  if (!res.ok) throw new Error('تعذّر تحميل الصفحة')
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html')
  const article = doc.querySelector(`article[data-lang="${lang}"]`) ?? doc.querySelector('article[data-lang="ar"]')
  if (!article) throw new Error('تعذّر تحميل الصفحة')
  // نص ثابت من ملفات الموقع نفسه؛ بلا سكربتات احتياطًا.
  article.querySelectorAll('script').forEach((el) => el.remove())
  return article.outerHTML
}

export default function Legal() {
  const { lang } = useI18n()
  const q = useQuery({
    queryKey: ['legal', lang],
    staleTime: 600_000,
    queryFn: async () => Promise.all([articleOf('privacy.html', lang), articleOf('terms.html', lang)]),
  })
  return (
    <div>
      <PageHeader icon={ShieldCheck} color="#0A5A50" title="سياسة الخصوصية وشروط الاستخدام" />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <div className="legal flex flex-col gap-3">
          {q.data!.map((html, i) => (
            <div key={i} dangerouslySetInnerHTML={{ __html: html }} />
          ))}
        </div>
      )}
    </div>
  )
}
