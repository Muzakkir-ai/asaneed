import type {Locale} from '../../lib/i18n';

const labels:Record<string,[string,string]>={
 'نماذج المقدمات والخواتيم':['Introduction and conclusion templates','مقدمات اور اختتامی عبارتوں کے نمونے'],
 'بحث في النماذج':['Search templates','نمونوں میں تلاش'], 'نوع النموذج':['Template type','نمونے کی قسم'], 'كل الأنواع':['All types','تمام اقسام'],
 'مقدمة':['Introduction','مقدمہ'],'خاتمة':['Conclusion','اختتامی عبارت'],'كلمات الإجازة':['Ijāzah wording','عبارتِ اجازت'],
 'إضافة نموذج':['Add template','نمونہ شامل کریں'],'تعديل النموذج':['Edit template','نمونے میں ترمیم'],'معاينة واستخدام':['Preview and usage','پیش منظر اور استعمال'],
 'نسخ إلى مكتبتي':['Copy to my library','میری لائبریری میں نقل کریں'],'تعديل':['Edit','ترمیم'],'اسم النموذج':['Template name','نمونے کا نام'],
 'متاح للمجيزين':['Reusable','قابلِ استعمال'],'شخصي':['Personal','ذاتی'],'مشترك إداري':['Shared by administrator','انتظامیہ کا مشترکہ نمونہ'],
 'معتمد':['Published','شائع شدہ'],'مسودة':['Draft','مسودہ'],'مؤرشف':['Archived','محفوظ شدہ'],'متاح للاستخدام':['Available for use','استعمال کے لیے دستیاب'],
 'الحالة':['Status','حالت'],'النوع':['Type','قسم'],'حفظ النموذج':['Save template','نمونہ محفوظ کریں'],'العودة إلى النماذج':['Back to templates','نمونوں پر واپس'],
 'معاينة بأسماء تجريبية':['Preview with sample names','فرضی ناموں کے ساتھ پیش منظر'],'نص النموذج':['Template text','نمونے کی عبارت'],
 'إتاحة النموذج للمجيزين':['Share with eligible issuers','مجاز اساتذہ کے لیے دستیاب کریں'],'لا توجد نماذج مطابقة.':['No matching templates.','کوئی نمونہ نہیں ملا۔'],
 'جارٍ التحميل…':['Loading…','لوڈ ہو رہا ہے…'],'إعادة المحاولة':['Retry','دوبارہ کوشش کریں'],
 'أسانيدي':['My holdings','میری اسناد'],'أسانيد الشيوخ الإضافيين':['Additional shaykh holdings','اضافی شیوخ کی اسناد'],'الفهرس':['Catalog','فہرست'],
 'المسودات':['Draft certificates','اسناد کے مسودے'],'الشهادات النهائية':['Finalized certificates','حتمی اسناد'],
 'إضافة إلى أسانيدي':['Add to my asānīd','میری اسناد میں شامل کریں'],'مضافة إلى أسانيدي':['Added to my asānīd','میری اسناد میں شامل ہے'],
 'مراجعة السند المنقول إلى أسانيدي':['Review received sanad','موصولہ سند کا جائزہ'],'الشهادة الأصلية':['Original certificate','اصل سند'],
 'السند المحفوظ':['Original transmitted sanad','اصل منقول سند'],'تسمية السند الشخصي':['Personal holding label','ذاتی سند کا عنوان'],
 'المجيز':['Issuing teacher','اجازت دینے والے شیخ'],'السند المنقول':['Proposed personal sanad','مجوزہ ذاتی سند'],
 'تأكيد وحفظ في أسانيدي':['Confirm and save to my asānīd','تصدیق کرکے میری اسناد میں محفوظ کریں'],
 'راجع السند الشخصي المقترح وعدّل نصه قبل تأكيد الاستيراد. تبقى الشهادة الأصلية محفوظة.':['Review and edit your personal sanad before confirming. The issued certificate is preserved.','تصدیق سے پہلے مجوزہ ذاتی سند کا جائزہ لیں اور عبارت میں ترمیم کریں۔ اصل سند محفوظ رہے گی۔']
};
export function mutunLabel(locale:Locale,label:string){return locale==='ar'?label:labels[label]?.[locale==='ur'?1:0]??label;}
