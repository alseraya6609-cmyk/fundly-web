import { supabase } from './supabase'
import { FILES_BUCKET, fileKey, fileNameOf } from './data'
import { mutateStore, StoreError } from './storeWrite'
import { changeReminders, isoOf, type Reminder } from './reminders'

/*
  نقل ونسخ عناصر «عام» في المستندات كما يفعل التطبيق (_moveItems و
  _copyItems في documents_hub_screen.dart):
  - المفتاح general_documents_v1 نص JSON لقائمة العناصر {id, type, name,
    path, parentId, createdAt, expiry?, remindDays?, data?}.
  - مجلد «ملاحظات» الثابت لا يُنقل ولا يُنسخ.
  - النقل يغيّر parentId فقط، ويجعل الاسم غير مكرر في الوجهة «الاسم (2)».
  - النسخ ينسخ المجلد بكل ما بداخله، والملف نفسه يُنسخ في المخزن باسم جديد
    «وقت_الاسم» (يجده التطبيق بالاسم بعد التنزيل)، والمكرر «الاسم (نسخة)».
*/

const KEY = 'general_documents_v1'
export const NOTES_FOLDER_ID = 'general-notes-folder'

type Raw = Record<string, unknown> & { id: string; type: string; name: string; parentId?: string | null; path?: string }

function parseList(value: unknown): Raw[] {
  let list: unknown = value
  if (typeof value === 'string') {
    try {
      list = value.trim() ? JSON.parse(value) : []
    } catch {
      throw new StoreError('تعذّرت قراءة «عام» — نفّذ ذلك من التطبيق')
    }
  }
  if (list == null) return []
  if (!Array.isArray(list)) throw new StoreError('تعذّرت قراءة «عام» — نفّذ ذلك من التطبيق')
  return list
    .filter((x): x is Raw => !!x && typeof x === 'object' && 'id' in x)
    .map((x) => ({ ...x, id: String(x.id) }))
}

const parentOf = (item: Raw) => (item.parentId == null || item.parentId === '' ? null : String(item.parentId))

/** كل ما داخل المجلد (أبناء وأحفاد) ومعه المجلد نفسه. */
export function descendantsOf(all: { id: string; parentId?: string | null }[], id: string): Set<string> {
  const out = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const item of all) {
      const parent = item.parentId == null ? null : String(item.parentId)
      if (parent && out.has(parent) && !out.has(item.id)) {
        out.add(item.id)
        grew = true
      }
    }
  }
  return out
}

/** اسم غير مكرر في المكان: الاسم، ثم «الاسم (2)»… */
function uniqueName(name: string, taken: Set<string>) {
  let candidate = name
  let n = 2
  while (taken.has(candidate.trim().toLowerCase())) candidate = `${name} (${n++})`
  return candidate
}

/** وقت محلي بلا منطقة زمنية كما يكتبه Dart (toIso8601String). */
function localIso(d = new Date()) {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}

export async function moveGeneralItems(ids: string[], targetId: string | null) {
  const movable = ids.filter((id) => id !== NOTES_FOLDER_ID)
  if (!movable.length) return
  await mutateStore(KEY, (current) => {
    const all = parseList(current?.v)
    const blocked = new Set<string>()
    for (const id of movable) {
      const item = all.find((x) => x.id === id)
      if (item?.type === 'folder') descendantsOf(all, id).forEach((x) => blocked.add(x))
    }
    if (targetId && blocked.has(targetId)) throw new StoreError('لا يمكن نقل المجلد إلى داخله')
    const moving = new Set(movable.filter((id) => all.some((x) => x.id === id)))
    if (!moving.size) throw new StoreError('العنصر لم يعد موجودًا — حدّث الصفحة')
    const taken = new Set(
      all.filter((x) => parentOf(x) === targetId && !moving.has(x.id)).map((x) => String(x.name).trim().toLowerCase()),
    )
    const next = all.map((x) => {
      if (!moving.has(x.id)) return x
      const name = uniqueName(String(x.name), taken)
      taken.add(name.trim().toLowerCase())
      return { ...x, name, parentId: targetId }
    })
    return { t: current?.t ?? 's', v: JSON.stringify(next) }
  })
}

/** نسخة من الملف في المخزن باسم جديد (الاسم بلا ختم الوقت القديم). */
async function copyStoredFile(path: string): Promise<string> {
  const old = fileNameOf(path)
  if (!old) return ''
  const { data, error } = await supabase.storage.from(FILES_BUCKET).download(fileKey(old))
  if (error || !data)
    throw new StoreError('تعذّر نسخ الملف «' + old.replace(/^\d{10,}_/, '') + '» — افتحه من التطبيق مرة ثم أعد المحاولة')
  await new Promise((r) => setTimeout(r, 2))
  const name = `${Date.now()}_${old.replace(/^\d+_/, '')}`
  const { error: upError } = await supabase.storage
    .from(FILES_BUCKET)
    .upload(fileKey(name), data, { upsert: false, contentType: data.type || undefined })
  if (upError) throw upError
  return name
}

export async function copyGeneralItems(ids: string[], targetId: string | null, copyWord: string) {
  const copyable = ids.filter((id) => id !== NOTES_FOLDER_ID)
  if (!copyable.length) return
  // الملفات تُنسخ في المخزن أولًا (من آخر نسخة محفوظة)، ثم تُكتب القائمة مرة واحدة.
  const { data: auth } = await supabase.auth.getUser()
  const uid = auth.user?.id
  if (!uid) throw new StoreError('سجّل الدخول أولًا')
  const { data: row, error } = await supabase
    .from('fundly_user_store')
    .select('value')
    .eq('user_id', uid)
    .eq('key', KEY)
    .maybeSingle()
  if (error) throw error
  let snapshot: Raw[] = []
  if (row) {
    try {
      snapshot = parseList(JSON.parse((row as { value: string }).value)?.v)
    } catch (e) {
      throw e instanceof StoreError ? e : new StoreError('تعذّرت قراءة «عام» — نفّذ ذلك من التطبيق')
    }
  }
  if (
    targetId &&
    copyable.some(
      (id) => snapshot.find((x) => x.id === id)?.type === 'folder' && descendantsOf(snapshot, id).has(targetId),
    )
  )
    throw new StoreError('لا يمكن نسخ المجلد إلى داخله')
  const copies: Raw[] = []
  let seq = Date.now() * 1000
  const now = localIso()
  const copyTree = async (source: Raw, parent: string | null, name: string) => {
    const path = source.path ? await copyStoredFile(String(source.path)) : ''
    const copy: Raw = { ...source, id: String(seq++), name, path, parentId: parent, createdAt: now }
    copies.push(copy)
    for (const child of snapshot.filter((x) => parentOf(x) === source.id))
      await copyTree(child, copy.id, String(child.name))
  }
  const taken = new Set(
    snapshot.filter((x) => parentOf(x) === targetId).map((x) => String(x.name).trim().toLowerCase()),
  )
  for (const id of copyable) {
    const item = snapshot.find((x) => x.id === id)
    if (!item) continue
    const base = taken.has(String(item.name).trim().toLowerCase()) ? `${item.name} (${copyWord})` : String(item.name)
    const name = uniqueName(base, taken)
    taken.add(name.trim().toLowerCase())
    await copyTree(item, targetId, name)
  }
  if (!copies.length) return
  await mutateStore(KEY, (current) => ({
    t: current?.t ?? 's',
    v: JSON.stringify([...parseList(current?.v), ...copies]),
  }))
  // تذكير الانتهاء لكل نسخة لها تاريخ وتذكير (_syncReminder).
  const reminders: Reminder[] = []
  for (const c of copies) {
    const days = Number(c.remindDays ?? -1)
    const iso = typeof c.expiry === 'string' ? isoOf(c.expiry) : null
    if (!iso || !(days >= 0)) continue
    reminders.push({
      id: `general_doc_${c.id}`,
      title: c.type === 'note' ? `ملاحظة: ${c.name}` : `انتهاء «${c.name}»`,
      module: 'المستندات',
      expiryDate: iso,
      remindBeforeDays: days,
    })
  }
  if (reminders.length) await changeReminders(reminders)
}

/**
 * «حفظ في مجلد»: نسخة من مستند قسم آخر (صورة أو ملف) في «عام» داخل المجلد
 * المختار، ويبقى الأصل في مكانه. الملف يُنسخ في مخزن fundly-files باسم جديد.
 */
export async function copyFileToGeneral(
  source: { bucket?: string; path?: string; localPath?: string },
  name: string,
  targetId: string | null,
) {
  let bucket = source.bucket
  let key = source.path
  let fileName = ''
  if (source.localPath) {
    fileName = fileNameOf(source.localPath)
    bucket = FILES_BUCKET
    key = fileKey(fileName)
  } else if (source.path) {
    fileName = fileNameOf(source.path)
  }
  if (!bucket || !key || !fileName) throw new StoreError('لا يوجد ملف مرفق لحفظه')
  const { data, error } = await supabase.storage.from(bucket).download(key)
  if (error || !data) throw new StoreError('تعذّر تنزيل الملف — افتحه من التطبيق مرة ثم أعد المحاولة')
  const stored = `${Date.now()}_${fileName.replace(/^\d+_/, '').replace(/[\\/:*?"<>|]/g, '_')}`
  const { error: upError } = await supabase.storage
    .from(FILES_BUCKET)
    .upload(fileKey(stored), data, { upsert: false, contentType: data.type || undefined })
  if (upError) throw upError
  const image = /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(stored)
  await mutateStore(KEY, (current) => {
    const all = parseList(current?.v)
    const taken = new Set(all.filter((x) => parentOf(x) === targetId).map((x) => String(x.name).trim().toLowerCase()))
    const item: Raw = {
      id: String(Date.now() * 1000),
      type: image ? 'image' : 'file',
      name: uniqueName(name.trim() || stored.replace(/^\d+_/, ''), taken),
      path: stored,
      parentId: targetId,
      createdAt: localIso(),
    }
    return { t: current?.t ?? 's', v: JSON.stringify([...all, item]) }
  })
}

/**
 * إضافة عنصر جديد في «عام» (_addItem / _editNote في التطبيق): مجلد، أو ملف
 * أو صورة مرفوعة (الاسم المخزَّن في path)، أو ملاحظة (data = JSON فيه text،
 * يقرؤه التطبيق كأول فقرة) — والملاحظة الجديدة تُحفظ في مجلد «ملاحظات».
 * الاسم غير مكرر في مكانه: «مجلد جديد»، «مجلد جديد (2)»…
 */
export async function addGeneralItem(item: {
  type: 'folder' | 'file' | 'image' | 'note'
  name: string
  path?: string
  text?: string
  parentId: string | null
}) {
  const parentId = item.type === 'note' ? NOTES_FOLDER_ID : item.parentId
  await mutateStore(KEY, (current) => {
    const all = parseList(current?.v)
    const taken = new Set(all.filter((x) => parentOf(x) === parentId).map((x) => String(x.name).trim().toLowerCase()))
    const base =
      item.name.trim() || (item.type === 'folder' ? 'مجلد جديد' : item.type === 'note' ? 'ملاحظة' : 'ملف جديد')
    const entry: Raw = {
      id: String(Date.now() * 1000),
      type: item.type,
      name: uniqueName(base, taken),
      path: item.path ?? '',
      parentId,
      createdAt: localIso(),
      ...(item.type === 'note' ? { data: JSON.stringify({ text: item.text ?? '' }) } : {}),
    }
    return { t: current?.t ?? 's', v: JSON.stringify([...all, entry]) }
  })
}
