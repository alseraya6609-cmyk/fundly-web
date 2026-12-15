// البيانات الشخصية في الإعدادات (نُقلت من pages/Settings.tsx).

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AtSign, Camera, KeyRound, Loader2, UserRound } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { useSession } from '@/lib/session'
import { useStore } from '@/lib/data'
import { cn } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { NICK_RULES, cleanNickname, filterNickInput, myNickname, nicknameProblem, setNickname } from '@/lib/nickname'

import {
  changePassword,
  imageSrc,
  imageToBase64,
  profileFrom,
  saveProfile,
  type ProfileInput,
} from '@/lib/settingsWrite'
import { Loading, PageHeader, Sheet } from '@/components/ui'
import { inputClass, messageOf, useRefresh, Notice, Field } from '@/components/SettingsParts'

// ======================= البيانات الشخصية =======================

export function ProfileSettings() {
  const { t } = useI18n()
  const { profile } = useSession()
  const store = useStore()
  const refresh = useRefresh()
  const qc = useQueryClient()
  const [form, setForm] = useState<ProfileInput | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const [password, setPassword] = useState(false)
  // تغيير رقم الهاتف: رمز إلى بريد الحساب أولًا (كالتطبيق).
  const [codeAsk, setCodeAsk] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  // الاسم المختصر (Nickname): فريد، يضيفك به الآخرون (fundly_set_nickname).
  const [nick, setNick] = useState('')
  const [savedNick, setSavedNick] = useState('')
  useEffect(() => {
    let alive = true
    myNickname().then((v) => {
      if (!alive) return
      setSavedNick(v)
      setNick((cur) => cur || v)
    })
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    if (store.data && !form) setForm(profileFrom(store.data, profile?.display_name ?? ''))
  }, [store.data, form, profile])
  if (store.isLoading || !form) return <Loading />
  const set = (patch: Partial<ProfileInput>) => setForm((f) => (f ? { ...f, ...patch } : f))
  const savedPhone = String(store.data?.['settings_profile_phone'] ?? '').replace(/\s/g, '')
  const phoneChanged = !!savedPhone && savedPhone !== (form.phone ?? '').replace(/\s/g, '')
  const nickChanged = cleanNickname(nick) !== savedNick
  async function save(verified = false) {
    if (!form) return
    const nickProblem = nickChanged ? nicknameProblem(nick) : ''
    if (nickProblem) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return setNotice({ text: nickProblem, tone: 'error' })
    }
    const email = (await supabase.auth.getUser()).data.user?.email ?? ''
    if (phoneChanged && !verified && email) {
      setNotice(null)
      setBusy(true)
      const { error } = await supabase.auth.resetPasswordForEmail(email)
      setBusy(false)
      if (error) return setNotice({ text: 'تعذّر إرسال رمز التحقق — حاول مرة أخرى', tone: 'error' })
      setCode('')
      setCodeError('')
      setCodeAsk(true)
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      // الاسم المختصر أولًا: إن كان مستخدمًا لا يُحفظ شيء ويُطلب غيره.
      if (nickChanged) {
        const saved = await setNickname(nick)
        setSavedNick(saved)
        setNick(saved)
        void qc.invalidateQueries({ queryKey: ['my-nickname'] })
      }
      await saveProfile(store.data, form)
      await refresh()
      setNotice({ text: 'تم حفظ البيانات الشخصية', tone: 'ok' })
    } catch (e) {
      setNotice({ text: messageOf(e), tone: 'error' })
    } finally {
      setBusy(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  const renderNameFields = () => (
    <div className="flex flex-col gap-3">
      <Field label="اسمك الثلاثي *">
        <input
          dir="auto"
          value={form.given}
          placeholder={t('مثل: عبدالعزيز حمود سالم')}
          onChange={(e) => set({ given: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="القبيلة / العائلة (اختياري)">
        <input
          dir="auto"
          value={form.family}
          placeholder={t('اسم القبيلة أو العائلة')}
          onChange={(e) => set({ family: e.target.value })}
          className={inputClass}
        />
      </Field>
      {/* الاسم المختصر (Nickname) — مثل سناب شات: يضيفك به الآخرون بدل الرقم التعريفي. */}
      <Field label="اسم المستخدم (اختياري)">
        <div className="relative">
          <AtSign className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted" />
          <input
            dir="ltr"
            data-testid="profile-nickname"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={nick}
            placeholder="zain99"
            onChange={(e) => setNick(filterNickInput(e.target.value))}
            className={cn(inputClass, 'pe-9')}
          />
        </div>
        <span className="text-[11px] leading-relaxed text-muted">
          {t(`يضيفك به الآخرون بدل الرقم التعريفي. ${NICK_RULES}`)}
        </span>
      </Field>
      {/* «اسمي الظاهر للآخرين» حُذف كما في التطبيق: مرسل الطلب يحدد الاسم. */}
      <Field label="البريد الإلكتروني">
        <input
          dir="ltr"
          type="email"
          value={form.email}
          placeholder="username@example.com"
          onChange={(e) => set({ email: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="تاريخ الميلاد *">
        <div className="flex gap-2">
          <input
            dir="ltr"
            value={form.birthday}
            placeholder={t('يوم/شهر/سنة — مثل 17/9/1984')}
            onChange={(e) => set({ birthday: e.target.value })}
            className={inputClass}
          />
          <input
            type="date"
            aria-label={t('اختيار من التقويم')}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => {
              const [y, m, d] = e.target.value.split('-').map((x) => parseInt(x, 10))
              if (y) set({ birthday: `${d}/${m}/${y}` })
            }}
            className="h-12 w-12 shrink-0 cursor-pointer rounded-field border border-line bg-field px-1 text-transparent"
          />
        </div>
      </Field>
      <Field label="رقم الهاتف *">
        <input
          dir="ltr"
          type="tel"
          value={form.phone}
          placeholder={t('أدخل رقم الهاتف')}
          onChange={(e) => set({ phone: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="المدينة *">
        <input
          dir="auto"
          value={form.city}
          placeholder={t('أدخل المدينة')}
          onChange={(e) => set({ city: e.target.value })}
          className={inputClass}
        />
      </Field>
      <Field label="حسابات السوشيال ميديا">
        <input
          dir="auto"
          value={form.social}
          placeholder={t('أضف اسم المستخدم أو رابط الحساب')}
          onChange={(e) => set({ social: e.target.value })}
          className={inputClass}
        />
      </Field>
    </div>
  )
  return (
    <div>
      <PageHeader icon={UserRound} color="#0A5A50" title="تعديل الملف الشخصي" />
      {codeAsk && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-brand-deep/40 p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-card bg-white p-5 shadow-2xl">
            <p className="text-[16px] font-extrabold text-title">{t('تأكيد رقم الهاتف')}</p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-body">
              {t('أرسلنا رمز تحقق إلى بريدك')} — {t('أدخله لتأكيد تغيير الرقم (ابحث في Spam إن لم يصل).')}
            </p>
            <input
              dir="ltr"
              inputMode="numeric"
              data-testid="phone-change-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('رمز التحقق')}
              className={cn(inputClass, 'mt-3')}
            />
            {codeError && <p className="mt-2 text-[12px] font-bold text-danger">{t(codeError)}</p>}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setCodeAsk(false)}
                className="h-11 flex-1 rounded-field bg-surface text-[13px] font-extrabold text-body"
              >
                {t('إلغاء')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const token = code.replace(/\s/g, '')
                  if (token.length < 6) return setCodeError('أدخل الرمز المرسل إلى بريدك')
                  setBusy(true)
                  const email = (await supabase.auth.getUser()).data.user?.email ?? ''
                  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' })
                  setBusy(false)
                  if (error) return setCodeError('الرمز غير صحيح أو انتهت صلاحيته')
                  setCodeAsk(false)
                  await save(true)
                }}
                className="h-11 flex-[2] rounded-field bg-brand text-[13px] font-extrabold text-white disabled:opacity-60"
              >
                {t('تأكيد')}
              </button>
            </div>
          </div>
        </div>
      )}
      {notice && <Notice text={notice.text} tone={notice.tone} />}
      <div className="card p-5">
        <div className="mb-5 flex flex-col items-center gap-2">
          <div className="relative">
            {form.photo ? (
              <img
                src={imageSrc(form.photo)}
                alt=""
                className="size-32 rounded-full border-4 border-surface object-cover"
              />
            ) : (
              <span className="grid size-32 place-items-center rounded-full border-4 border-surface bg-field text-muted">
                <UserRound className="size-16" />
              </span>
            )}
            <button
              type="button"
              aria-label={t('تغيير الصورة الشخصية')}
              onClick={() => fileRef.current?.click()}
              className="absolute bottom-1 end-0 grid size-10 place-items-center rounded-full bg-brand text-white hover:bg-brand-dark"
            >
              <Camera className="size-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  set({ photo: await imageToBase64(file, 900, 0.82) })
                } catch (err) {
                  setNotice({ text: messageOf(err), tone: 'error' })
                }
              }}
            />
          </div>
          {form.photo && (
            <button type="button" onClick={() => set({ photo: '' })} className="text-[12px] font-bold text-danger">
              {t('حذف الصورة')}
            </button>
          )}
        </div>
        {renderNameFields()}
        <button
          type="button"
          disabled={busy}
          onClick={() => save()}
          className="mt-5 flex h-13 w-full items-center justify-center gap-2 rounded-field bg-brand py-3.5 text-[15px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {t(busy ? 'جارٍ الحفظ...' : 'حفظ التعديلات')}
        </button>
        <button
          type="button"
          onClick={() => setPassword(true)}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-field border border-line text-[14px] font-extrabold text-brand hover:bg-brand-soft"
        >
          <KeyRound className="size-4" />
          {t('تغيير كلمة المرور')}
        </button>
      </div>
      {password && (
        <ChangePassword
          onClose={() => setPassword(false)}
          onDone={() => (setPassword(false), setNotice({ text: 'تم تغيير كلمة المرور', tone: 'ok' }))}
        />
      )}
      <p className="mt-3 text-[11.5px] text-muted">{t('الاسم الكامل يبقى عندك، والآخرون يرون الاسم الظاهر فقط.')}</p>
    </div>
  )
}

export function ChangePassword({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useI18n()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Sheet open onClose={onClose}>
      <p className="text-[17px] font-extrabold text-title">{t('تغيير كلمة المرور')}</p>
      <div className="mt-3 flex flex-col gap-3">
        <Field label="كلمة المرور الحالية">
          <input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="كلمة المرور الجديدة">
          <input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="تأكيد كلمة المرور الجديدة">
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      {error && (
        <p className="mt-3 rounded-inner bg-danger-soft px-3 py-2 text-[12px] font-bold text-danger">{t(error)}</p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setError('')
          if (!current || !next) return setError('أكمل الحقول')
          if (next !== again) return setError('كلمتا المرور غير متطابقتين')
          setBusy(true)
          try {
            await changePassword(current, next)
            onDone()
          } catch (e) {
            setError(messageOf(e))
          } finally {
            setBusy(false)
          }
        }}
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-field bg-brand text-[14px] font-extrabold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {busy && <Loader2 className="size-4 animate-spin" />}
        {t('حفظ')}
      </button>
    </Sheet>
  )
}
