/*
  الحقل الناقص (validateAndReveal في التطبيق): بعد رسالة «يرجى إدخال X» أو
  «أكمل: X» يُمرَّر النموذج إلى خانة X ويوضع المؤشر فيها.
*/
export function revealField(message: string | null | undefined) {
  if (!message) return
  const name = message
    // علامات الاتجاه الخفية حول الاسم تمنع مطابقته.
    .replace(/[\u200e\u200f\u2066-\u2069\u202a-\u202e]/g, '')
    // «يرجى إدخال|الحقل»: الجزء بعد الفاصل هو اسم الحقل.
    .replace(/^[^|]*\|/, '')
    .replace(/^(يرجى\s+(إدخال|اختيار|كتابة)|أكمل:|أدخل|اختر|اكتب)\s*/u, '')
    .split(/[،,—(]/)[0]
    .trim()
  if (!name) return
  window.setTimeout(() => {
    const dialogs = document.querySelectorAll('[role=dialog]')
    const root: ParentNode = dialogs.length ? dialogs[dialogs.length - 1] : document
    const labels = [...root.querySelectorAll('label')]
    const label =
      labels.find((l) => (l.textContent ?? '').trim().startsWith(name)) ??
      labels.find((l) => (l.textContent ?? '').includes(name))
    if (!label) return
    label.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const input = label.querySelector<HTMLElement>('input:not([type=hidden]):not([type=file]), select, textarea')
    input?.focus({ preventScroll: true })
  }, 60)
}
