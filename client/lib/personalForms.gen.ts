/* مولَّد من التطبيق (personal_commitments_screen.dart ← _financialEntryForms
   وجداول التصنيفات) بالسكربت scripts/gen-forms.py، لا يُعدَّل يدويًا. */

export type FieldKind = 'text' | 'number' | 'date' | 'time' | 'multiline' | 'secret' | 'select' | 'toggle' | 'header'
export type FormField = {
  label: string
  kind: FieldKind
  required?: boolean
  isPrimary?: boolean
  isTitle?: boolean
  isAmount?: boolean
  allowCustom?: boolean
  half?: boolean
  hidden?: boolean
  options?: string[]
  hint?: string
  display?: string
}
export type EntryForm = { label: string; subtitle: string; fields: FormField[] }

export const FORMS: Record<string, EntryForm> = {
  "المصروفات الشخصية": {
    "label": "المصروفات الشخصية",
    "subtitle": "تسجيل المصروف وتصنيفه وتفاصيل الدفع",
    "fields": [
      {
        "label": "المبلغ",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "التصنيف الرئيسي",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "طعام ومشروبات",
          "مواصلات",
          "إيجار",
          "دفع فواتير",
          "صحة",
          "تعليم",
          "تسوق",
          "مغسلة وكوي (مصبغة)",
          "ترفيه",
          "سفر",
          "سيارة",
          "غرامات (عام)",
          "رسوم بنكية",
          "سداد قروض",
          "سداد أقساط",
          "خدمات حكومية",
          "مصروفات أخرى"
        ]
      },
      {
        "label": "التصنيف الفرعي",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "العنوان",
        "kind": "text",
        "isPrimary": true,
        "isTitle": true,
        "hidden": true
      },
      {
        "label": "جهة الصرف",
        "kind": "text",
        "half": true
      },
      {
        "label": "طريقة الدفع",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نقداً",
          "بطاقة بنكية",
          "تحويل بنكي",
          "محفظة إلكترونية"
        ]
      },
      {
        "label": "الموقع الجغرافي",
        "kind": "text",
        "hidden": true
      },
      {
        "label": "تفعيل عملية متكررة",
        "kind": "toggle"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "half": true,
        "options": [
          "يومي",
          "أسبوعي",
          "شهري",
          "سنوي"
        ]
      },
      {
        "label": "اليوم",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نفس يوم العملية",
          "السبت",
          "الأحد",
          "الاثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة",
          "أول الشهر",
          "منتصف الشهر",
          "آخر الشهر"
        ]
      },
      {
        "label": "الملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "إيراد": {
    "label": "إيراد",
    "subtitle": "دخل مالي مع تصنيف رئيسي وفرعي",
    "fields": [
      {
        "label": "المبلغ",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "التصنيف الرئيسي",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "الراتب/معاش",
          "تعويض واسترجاع مصروف",
          "كاش باك"
        ]
      },
      {
        "label": "التصنيف الفرعي",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "العنوان",
        "kind": "text",
        "isPrimary": true,
        "isTitle": true,
        "hidden": true
      },
      {
        "label": "جهة الصرف",
        "kind": "text",
        "half": true
      },
      {
        "label": "طريقة الدفع",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نقداً",
          "بطاقة بنكية",
          "تحويل بنكي",
          "محفظة إلكترونية"
        ]
      },
      {
        "label": "الموقع الجغرافي",
        "kind": "text",
        "hidden": true
      },
      {
        "label": "تفعيل عملية متكررة",
        "kind": "toggle"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "half": true,
        "options": [
          "يومي",
          "أسبوعي",
          "شهري",
          "سنوي"
        ]
      },
      {
        "label": "اليوم",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نفس يوم العملية",
          "السبت",
          "الأحد",
          "الاثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة",
          "أول الشهر",
          "منتصف الشهر",
          "آخر الشهر"
        ]
      },
      {
        "label": "الملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "تحويل مالي": {
    "label": "تحويل مالي",
    "subtitle": "تحويل مبلغ من حساب أو جهة إلى أخرى",
    "fields": [
      {
        "label": "المبلغ",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "تحويل من",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "half": true,
        "hint": "مثال: حسابي البنكي"
      },
      {
        "label": "تحويل إلى",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "half": true,
        "hint": "مثال: حساب التوفير"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الملاحظات",
        "kind": "multiline",
        "isPrimary": true
      },
      {
        "label": "تفعيل عملية متكررة",
        "kind": "toggle"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "half": true,
        "options": [
          "يومي",
          "أسبوعي",
          "شهري",
          "سنوي"
        ]
      },
      {
        "label": "اليوم",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نفس يوم العملية",
          "السبت",
          "الأحد",
          "الاثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة",
          "أول الشهر",
          "منتصف الشهر",
          "آخر الشهر"
        ]
      },
      {
        "label": "رقم الإيصال",
        "kind": "text"
      },
      {
        "label": "اسم البنك",
        "kind": "text",
        "half": true
      },
      {
        "label": "طريقة الدفع",
        "kind": "select",
        "allowCustom": true,
        "half": true,
        "options": [
          "نقداً",
          "بطاقة بنكية",
          "تحويل بنكي",
          "محفظة إلكترونية"
        ]
      }
    ]
  },
  "دين / قرض / سلفة": {
    "label": "دين / قرض / سلفة",
    "subtitle": "تسجيل الدين وحالة السداد",
    "fields": [
      {
        "label": "نوع الدين",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "options": [
          "لي — يدين لي",
          "له — أدين له"
        ]
      },
      {
        "label": "مقدم الطلب",
        "kind": "text",
        "isPrimary": true,
        "hint": "الاسم الذي سيظهر للآخرين"
      },
      {
        "label": "اسم الجهة",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "hint": "الاسم الذي سيظهر للآخرين",
        "display": "الطرف الآخر"
      },
      {
        "label": "الرقم التعريفي للطرف الثاني",
        "kind": "text",
        "isPrimary": true,
        "hint": "اختياري — FND-XXXX-XXXX",
        "display": "الرقم التعريفي للطرف الآخر"
      },
      {
        "label": "المبلغ",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true,
        "half": true
      },
      {
        "label": "العملة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "جنيه سوداني",
          "جنيه مصري",
          "درهم",
          "دولار",
          "دينار أردني",
          "دينار بحريني",
          "دينار",
          "روبية باكستانية",
          "روبية هندية",
          "ريال",
          "ريال عماني",
          "ريال قطري",
          "ليرة سورية",
          "ليرة لبنانية",
          "يوان صيني",
          "يورو"
        ]
      },
      {
        "label": "رقم الهاتف",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "البريد الإلكتروني",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "يتطلب موافقة المالك",
        "kind": "select",
        "options": [
          "نعم",
          "لا"
        ],
        "display": "سداد الطرف الآخر يتطلب موافقة المالك"
      },
      {
        "label": "تاريخ الدين",
        "kind": "date"
      },
      {
        "label": "تاريخ الاستحقاق",
        "kind": "date",
        "half": true
      },
      {
        "label": "تذكير",
        "kind": "select",
        "half": true,
        "options": [
          "بدون تذكير",
          "قبل يوم",
          "قبل أسبوع",
          "قبل أسبوعين",
          "مخصص"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "قسط": {
    "label": "قسط",
    "subtitle": "جدولة الأقساط ومتابعة السداد",
    "fields": [
      {
        "label": "الجهة",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الفرد / الجهة"
      },
      {
        "label": "المبلغ الإجمالي",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true,
        "half": true
      },
      {
        "label": "العملة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "جنيه سوداني",
          "جنيه مصري",
          "درهم",
          "دولار",
          "دينار أردني",
          "دينار بحريني",
          "دينار",
          "روبية باكستانية",
          "روبية هندية",
          "ريال",
          "ريال عماني",
          "ريال قطري",
          "ليرة سورية",
          "ليرة لبنانية",
          "يوان صيني",
          "يورو"
        ]
      },
      {
        "label": "عدد الأقساط",
        "kind": "number",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "رقم الهاتف",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "البريد الإلكتروني",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "غرامة": {
    "label": "غرامة",
    "subtitle": "غرامة أو مخالفة مالية",
    "fields": [
      {
        "label": "مبلغ الغرامة",
        "kind": "number",
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "التصنيف الرئيسي",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "غرامات"
        ]
      },
      {
        "label": "التصنيف الفرعي",
        "kind": "select",
        "isPrimary": true,
        "isTitle": true,
        "allowCustom": true
      },
      {
        "label": "الجهة",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "تاريخ الغرامة",
        "kind": "date",
        "isPrimary": true
      },
      {
        "label": "الملاحظات",
        "kind": "multiline",
        "isPrimary": true
      },
      {
        "label": "رقم المخالفة",
        "kind": "text"
      }
    ]
  },
  "عهدة مالية": {
    "label": "عهدة مالية",
    "subtitle": "تسجيل مبلغ تحت مسؤولية شخص ومتابعة تسويته",
    "fields": [
      {
        "label": "اسم العهدة",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "قيمة العهدة",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true,
        "half": true
      },
      {
        "label": "تنبيه عند صرف نسبة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بلا تنبيه",
          "50%",
          "75%",
          "90%",
          "100%"
        ]
      },
      {
        "label": "اسم المستلم",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "الرقم التعريفي للمستلم",
        "kind": "text",
        "isPrimary": true,
        "hidden": true
      },
      {
        "label": "اعتماد المصروفات",
        "kind": "text",
        "isPrimary": true,
        "hidden": true
      },
      {
        "label": "تاريخ التسليم",
        "kind": "date",
        "isPrimary": true
      },
      {
        "label": "الغرض من العهدة",
        "kind": "text"
      },
      {
        "label": "حالة العهدة",
        "kind": "select",
        "hidden": true,
        "options": [
          "مستلمة",
          "قيد الاستخدام",
          "تمت التسوية",
          "معادة",
          "متأخرة"
        ]
      },
      {
        "label": "رقم المرجع أو المستند",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "أدوية": {
    "label": "أدوية",
    "subtitle": "بيانات الدواء والجرعات والتذكيرات",
    "fields": [
      {
        "label": "لمن هذا الدواء",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "أدوية لي",
          "أدوية لشخص آخر"
        ]
      },
      {
        "label": "اسم الدواء",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "من تاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "إلى تاريخ",
        "kind": "date",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "نمط الجرعات",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "options": [
          "مرة واحدة",
          "يومياً",
          "كل عدد من الساعات",
          "أيام أسبوع محددة",
          "كل عدد من الأيام",
          "تواريخ مخصصة"
        ]
      },
      {
        "label": "كل كم ساعة",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "كل 4 ساعات",
          "كل 6 ساعات",
          "كل 8 ساعات",
          "كل 12 ساعة"
        ]
      },
      {
        "label": "أيام الأسبوع",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "السبت",
          "الأحد",
          "الاثنين",
          "الثلاثاء",
          "الأربعاء",
          "الخميس",
          "الجمعة"
        ]
      },
      {
        "label": "كل كم يوم",
        "kind": "number",
        "isPrimary": true,
        "hint": "مثال: 3"
      },
      {
        "label": "تواريخ مخصصة",
        "kind": "text",
        "isPrimary": true,
        "hint": "مثال: 5/1 و 12/1 و 19/1"
      },
      {
        "label": "وقت الجرعة",
        "kind": "time",
        "half": true
      },
      {
        "label": "وقت إضافي",
        "kind": "time",
        "half": true
      },
      {
        "label": "تفعيل التذكيرات",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "التذكير قبل الموعد",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "قبل 5 دقائق",
          "قبل ربع ساعة",
          "قبل نصف ساعة",
          "قبل ساعة"
        ]
      },
      {
        "label": "شكل الدواء",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "قرص",
          "كبسولة",
          "شراب",
          "حقن",
          "قطرات",
          "بخاخ",
          "كريم",
          "أخرى"
        ]
      },
      {
        "label": "الجرعة",
        "kind": "text",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "وحدة الجرعة",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "half": true,
        "options": [
          "قرص",
          "كبسولة",
          "قطرات",
          "ml",
          "mg",
          "puffs",
          "units",
          "أخرى"
        ]
      },
      {
        "label": "تعليمات الطعام",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "قبل الطعام",
          "مع الطعام",
          "بعد الطعام",
          "دون تفصيل"
        ]
      },
      {
        "label": "الاسم العلمي",
        "kind": "text"
      },
      {
        "label": "التركيز",
        "kind": "text"
      },
      {
        "label": "تفاصيل الرعاية",
        "kind": "header"
      },
      {
        "label": "اسم الطبيب",
        "kind": "text"
      },
      {
        "label": "اسم الصيدلية",
        "kind": "text"
      },
      {
        "label": "رقم الوصفة",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "مستند": {
    "label": "مستند",
    "subtitle": "وثيقة أو عقد أو ملف مهم",
    "fields": [
      {
        "label": "اسم المستند",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "نوع المستند",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "هوية",
          "جواز سفر",
          "اقامة وتأشيرة",
          "رخصة قيادة",
          "ملكية سيارة",
          "تأمين سيارة",
          "تأمين صحي",
          "مستند دراسي",
          "مستند سفر",
          "مستند بنكي",
          "تقرير طبي",
          "تصاريح",
          "ضمانات",
          "فواتير",
          "ايصالات"
        ]
      },
      {
        "label": "رقم المستند",
        "kind": "text"
      },
      {
        "label": "الجهة المصدرة",
        "kind": "text"
      },
      {
        "label": "تاريخ الإصدار",
        "kind": "date"
      },
      {
        "label": "تاريخ الانتهاء",
        "kind": "date"
      },
      {
        "label": "تذكير",
        "kind": "select",
        "options": [
          "بدون تذكير",
          "قبل أسبوع",
          "قبل شهر",
          "قبل شهرين"
        ],
        "hint": "تذكير قبل تاريخ الانتهاء"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "مهمة": {
    "label": "مهمة",
    "subtitle": "متابعة وتخطيط مهمة شخصية",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "الوصف",
        "kind": "multiline",
        "isPrimary": true,
        "hidden": true,
        "hint": "#auto"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "تفعيل تذكير",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "قبل يوم",
          "قبل 12 ساعة",
          "قبل ساعة",
          "مخصص بالساعات",
          "مخصص بالأيام"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تكرار",
          "يومي",
          "أسبوعي",
          "شهري",
          "مخصص"
        ]
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      }
    ]
  },
  "موعد": {
    "label": "موعد",
    "subtitle": "موعد شخصي مع تكرار وتذكيرات",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "الوصف",
        "kind": "multiline",
        "isPrimary": true,
        "hidden": true,
        "hint": "#auto"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "تفعيل تذكير",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "قبل يوم",
          "قبل 12 ساعة",
          "قبل ساعة",
          "مخصص بالساعات",
          "مخصص بالأيام"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تكرار",
          "يومي",
          "أسبوعي",
          "شهري",
          "مخصص"
        ]
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      }
    ]
  },
  "عادة": {
    "label": "عادة",
    "subtitle": "عادة متكررة للمتابعة اليومية أو الأسبوعية",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "الوصف",
        "kind": "multiline",
        "isPrimary": true,
        "hidden": true,
        "hint": "#auto"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "تفعيل تذكير",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "قبل يوم",
          "قبل 12 ساعة",
          "قبل ساعة",
          "مخصص بالساعات",
          "مخصص بالأيام"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تكرار",
          "يومي",
          "أسبوعي",
          "شهري",
          "مخصص"
        ]
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      }
    ]
  },
  "تذكير": {
    "label": "تذكير",
    "subtitle": "تذكير بموعد أو التزام",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "الوصف",
        "kind": "multiline",
        "isPrimary": true,
        "hidden": true,
        "hint": "#auto"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "تفعيل تذكير",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "قبل يوم",
          "قبل 12 ساعة",
          "قبل ساعة",
          "مخصص بالساعات",
          "مخصص بالأيام"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تكرار",
          "يومي",
          "أسبوعي",
          "شهري",
          "مخصص"
        ]
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      }
    ]
  },
  "ملاحظات": {
    "label": "ملاحظات",
    "subtitle": "ملاحظة أو فكرة تحتاج متابعة",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "الوصف",
        "kind": "multiline",
        "isPrimary": true,
        "hidden": true,
        "hint": "#auto"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "تفعيل تذكير",
        "kind": "toggle",
        "isPrimary": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "قبل يوم",
          "قبل 12 ساعة",
          "قبل ساعة",
          "مخصص بالساعات",
          "مخصص بالأيام"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تكرار",
          "يومي",
          "أسبوعي",
          "شهري",
          "مخصص"
        ]
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "كلمات سر": {
    "label": "كلمات سر",
    "subtitle": "حفظ بيانات الحسابات وكلمات السر",
    "fields": [
      {
        "label": "اسم الحساب",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "نوع الحساب",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "إيميلات",
          "حسابات بنكية",
          "تطبيقات"
        ]
      },
      {
        "label": "اسم المستخدم",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "كلمة السر",
        "kind": "secret",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "الرابط",
        "kind": "text",
        "isPrimary": true,
        "hidden": true
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "مناسبة": {
    "label": "مناسبة",
    "subtitle": "تسجيل مناسبة وما يرتبط بها",
    "fields": [
      {
        "label": "النوع",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "عيد ميلاد",
          "ذكرى زواج / خطوبة",
          "تخرج",
          "وظيفة جديدة",
          "مناسبة عائلية",
          "مناسبة دينية"
        ]
      },
      {
        "label": "العنوان",
        "kind": "text",
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "تاريخ المناسبة",
        "kind": "date",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "تذكيرات",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تذكير",
          "قبل يوم",
          "قبل أسبوع",
          "قبل أسبوعين",
          "مخصص"
        ]
      },
      {
        "label": "رقم الهاتف",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "تكرار",
        "kind": "select",
        "allowCustom": true,
        "options": [
          "بدون تكرار",
          "سنوي",
          "شهري",
          "أسبوعي"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "اشتراك": {
    "label": "اشتراك",
    "subtitle": "اشتراك دوري أو خدمة متكررة",
    "fields": [
      {
        "label": "الاسم",
        "kind": "text",
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "النوع",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "قنوات تلفزيونية",
          "الهاتف والإنترنت",
          "التطبيقات",
          "خصومات"
        ]
      },
      {
        "label": "المبلغ",
        "kind": "number",
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "شهري",
          "ربع سنوي",
          "نصف سنوي",
          "سنوي",
          "شهر أختاره"
        ]
      },
      {
        "label": "تاريخ الاستحقاق",
        "kind": "date",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "تذكيرات",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تذكير",
          "قبل يوم",
          "قبل أسبوع",
          "قبل أسبوعين",
          "مخصص"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "هدية": {
    "label": "هدية",
    "subtitle": "هدية مرتبطة بمناسبة",
    "fields": [
      {
        "label": "النوع",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "عيد ميلاد",
          "ذكرى زواج / خطوبة",
          "تخرج",
          "وظيفة جديدة",
          "مناسبة عائلية",
          "مناسبة دينية"
        ]
      },
      {
        "label": "العنوان",
        "kind": "text",
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "أهمية المناسبة",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "عادية",
          "مهمة",
          "مهمة جداً"
        ]
      },
      {
        "label": "تاريخ المناسبة",
        "kind": "date",
        "isPrimary": true,
        "half": true
      },
      {
        "label": "تذكيرات",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "بدون تذكير",
          "قبل يوم",
          "قبل أسبوع",
          "قبل أسبوعين",
          "مخصص"
        ]
      },
      {
        "label": "رقم الهاتف",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "تكرار",
        "kind": "select",
        "allowCustom": true,
        "options": [
          "بدون تكرار",
          "سنوي",
          "شهري",
          "أسبوعي"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "مواقع وأماكن": {
    "label": "مواقع وأماكن",
    "subtitle": "حفظ مكان مهم وبيانات الوصول إليه",
    "fields": [
      {
        "label": "اسم المكان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "الموقع أو الرابط",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "العنوان",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "التصنيف",
        "kind": "select",
        "isPrimary": true,
        "allowCustom": true,
        "options": [
          "المنزل",
          "العمل",
          "مطعم",
          "صديق",
          "عميل",
          "مهم"
        ]
      },
      {
        "label": "الموقع الجغرافي",
        "kind": "text",
        "hidden": true
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "الحسابات والبيانات": {
    "label": "الحسابات والبيانات",
    "subtitle": "كلمات المرور والحسابات المسجلة",
    "fields": [
      {
        "label": "التصنيف / النوع",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "الاسم",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "اسم المستخدم",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "كلمة المرور",
        "kind": "secret",
        "isPrimary": true
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "جمعية": {
    "label": "جمعية",
    "subtitle": "تنظيم الأدوار والمدفوعات",
    "fields": [
      {
        "label": "اسم الجمعية",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "قيمة الاشتراك",
        "kind": "number",
        "required": true,
        "isPrimary": true,
        "isAmount": true
      },
      {
        "label": "تاريخ البداية",
        "kind": "date",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "عدد الأعضاء",
        "kind": "number",
        "isPrimary": true
      },
      {
        "label": "رقم الدور",
        "kind": "number"
      },
      {
        "label": "تاريخ الاستلام",
        "kind": "date"
      },
      {
        "label": "طريقة الدفع",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "متابعة": {
    "label": "متابعة",
    "subtitle": "مهمة أو موعد يحتاج متابعة",
    "fields": [
      {
        "label": "موضوع المتابعة",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "تاريخ المتابعة",
        "kind": "date",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "الحالة",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "الأولوية",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "المسؤول",
        "kind": "text"
      },
      {
        "label": "التذكير",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "تسجيل / تخطيط": {
    "label": "تسجيل / تخطيط",
    "subtitle": "فكرة أو ملاحظة أو خطة مستقبلية",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "النوع",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "isPrimary": true
      },
      {
        "label": "الهدف",
        "kind": "text"
      },
      {
        "label": "التفاصيل",
        "kind": "multiline"
      },
      {
        "label": "التذكير",
        "kind": "text"
      }
    ]
  },
  "كلمات السر": {
    "label": "كلمات السر",
    "subtitle": "بيانات دخول خاصة بالحساب",
    "fields": [
      {
        "label": "اسم الحساب أو الخدمة",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "اسم المستخدم",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "كلمة المرور",
        "kind": "secret",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "رابط الموقع",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "الإيميلات": {
    "label": "الإيميلات",
    "subtitle": "حساب بريد إلكتروني وبيانات الاسترداد",
    "fields": [
      {
        "label": "اسم الحساب",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "البريد الإلكتروني",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "كلمة المرور",
        "kind": "secret",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "بريد الاسترداد",
        "kind": "text"
      },
      {
        "label": "رقم الهاتف",
        "kind": "text"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "الحسابات البنكية": {
    "label": "الحسابات البنكية",
    "subtitle": "بيانات الحساب والآيبان",
    "fields": [
      {
        "label": "اسم البنك",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "صاحب الحساب",
        "kind": "text",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "رقم الحساب",
        "kind": "secret",
        "isPrimary": true
      },
      {
        "label": "رقم الآيبان",
        "kind": "secret",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "الفرع",
        "kind": "text"
      },
      {
        "label": "العملة",
        "kind": "select",
        "options": [
          "جنيه سوداني",
          "جنيه مصري",
          "درهم",
          "دولار",
          "دينار أردني",
          "دينار بحريني",
          "دينار",
          "روبية باكستانية",
          "روبية هندية",
          "ريال",
          "ريال عماني",
          "ريال قطري",
          "ليرة سورية",
          "ليرة لبنانية",
          "يوان صيني",
          "يورو"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "تجديد": {
    "label": "تجديد",
    "subtitle": "تذكير بتجديد إجراء أو وثيقة مرتبطة بهذا الالتزام",
    "fields": [
      {
        "label": "عنوان التجديد",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "تاريخ التجديد",
        "kind": "date",
        "required": true,
        "isPrimary": true
      },
      {
        "label": "التكرار",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "بدون تكرار",
          "شهري",
          "كل 3 شهور",
          "كل 6 شهور",
          "سنوي"
        ]
      },
      {
        "label": "التذكيرات",
        "kind": "select",
        "allowCustom": true,
        "options": [
          "بدون تذكير",
          "قبل يوم",
          "قبل 3 أيام",
          "قبل أسبوع",
          "قبل 10 أيام",
          "قبل أسبوعين",
          "قبل شهر"
        ]
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  },
  "منبّه": {
    "label": "تذكير",
    "subtitle": "منبّه بموعد",
    "fields": [
      {
        "label": "العنوان",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true,
        "display": "الموضوع"
      },
      {
        "label": "التاريخ",
        "kind": "date",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "الوقت",
        "kind": "time",
        "required": true,
        "isPrimary": true,
        "half": true
      },
      {
        "label": "وقت التذكير",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "مخصص بالأيام",
          "مخصص بالساعات"
        ],
        "display": "التذكير قبل الموعد"
      },
      {
        "label": "الغفوة",
        "kind": "select",
        "isPrimary": true,
        "half": true,
        "options": [
          "لا",
          "نعم"
        ],
        "display": "غفوة"
      },
      {
        "label": "كل كم",
        "kind": "number",
        "isPrimary": true,
        "half": true,
        "display": "كل (دقيقة)"
      },
      {
        "label": "نوع التنبيه",
        "kind": "select",
        "isPrimary": true,
        "options": [
          "الرنة الافتراضية",
          "جرس",
          "رنين هادئ",
          "منبّه رقمي",
          "نبض سريع",
          "لحن",
          "صوت الإشعار المعتاد"
        ]
      }
    ]
  },
  "تفويض": {
    "label": "تفويض",
    "subtitle": "صلاحية بلا مبلغ — للصرف افتح عهدة مالية",
    "fields": [
      {
        "label": "التفويض صلاحية بلا مبلغ — للصرف افتح عهدة مالية",
        "kind": "header"
      },
      {
        "label": "اسم المفوَّض",
        "kind": "text",
        "required": true,
        "isPrimary": true,
        "isTitle": true
      },
      {
        "label": "رقم الهاتف",
        "kind": "text",
        "isPrimary": true
      },
      {
        "label": "نطاق التفويض",
        "kind": "select",
        "required": true,
        "isPrimary": true,
        "options": [
          "كل المصروفات الشخصية",
          "فئة محددة",
          "التزام واحد فقط",
          "مخصص"
        ]
      },
      {
        "label": "تاريخ بداية التفويض",
        "kind": "date",
        "isPrimary": true
      },
      {
        "label": "تاريخ نهاية التفويض",
        "kind": "date"
      },
      {
        "label": "ملاحظات",
        "kind": "multiline"
      }
    ]
  }
}

export const EXPENSE_SUBCATEGORIES: Record<string, string[]> = {
  "طعام ومشروبات": [
    "بقالة وسوبرماركت",
    "مطاعم وكوفيهات",
    "توصيل وطلبات",
    "لحوم ودواجن",
    "خضروات وفواكه",
    "مخبوزات ومعجنات"
  ],
  "مواصلات": [
    "تطبيقات توصيل",
    "نقل عام وتاكسي"
  ],
  "إيجار": [],
  "دفع فواتير": [
    "إنترنت واتصالات",
    "تأمينات",
    "رسوم دراسية"
  ],
  "صحة": [
    "أدوية وصيدلية",
    "أطباء وأشعة",
    "تحاليل وفحوصات"
  ],
  "تعليم": [
    "مصروفات مدرسية",
    "دروس خصوصية",
    "دورات تدريبية",
    "كتب ومراجع"
  ],
  "تسوق": [
    "ملابس",
    "مستلزمات منزلية",
    "تسوق إلكتروني",
    "إلكترونيات",
    "عناية وجمال"
  ],
  "مغسلة وكوي (مصبغة)": [
    "عادي",
    "مستعجل"
  ],
  "ترفيه": [
    "رياضة وجيم",
    "ألعاب",
    "سينما"
  ],
  "سفر": [
    "فنادق وإقامة",
    "تذاكر ورسوم سفر"
  ],
  "سيارة": [
    "وقود",
    "مواقف ورسوم طرق",
    "صيانة وإصلاح",
    "قطع غيار",
    "إكسسوارات سيارات",
    "غسيل وتلميع",
    "مخالفات"
  ],
  "غرامات (عام)": [],
  "رسوم بنكية": [],
  "سداد قروض": [],
  "سداد أقساط": [],
  "خدمات حكومية": [],
  "مصروفات أخرى": []
}

export const INCOME_SUBCATEGORIES: Record<string, string[]> = {
  "الراتب/معاش": [
    "الراتب",
    "عمولات",
    "عمل إضافي"
  ],
  "تعويض واسترجاع مصروف": [],
  "كاش باك": []
}

export const FINE_SUBCATEGORIES: Record<string, string[]> = {
  "غرامات": [
    "مرور",
    "حكومية",
    "مالية",
    "تعاقدية",
    "خدمات"
  ]
}
