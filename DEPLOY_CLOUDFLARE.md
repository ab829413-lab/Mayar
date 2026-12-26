# دليل نشر «معيار» على GitHub ثم Cloudflare Pages (بأبسط طريقة)

لا توجد أي «أسرار» أو مفاتيح مطلوبة لإدخالها — كل شيء مجهّز داخل المشروع مسبقاً، ورقم واتساب التواصل مضبوط تلقائياً (`00962780821419`).

## 1. الرفع إلى GitHub
اضغط زر **GitHub** واربط المشروع بمستودع (يفضَّل **Private**).

## 2. النشر على Cloudflare Pages
من لوحة Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** واختر مستودعك، ثم:
- **Framework preset:** `Vite`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variable (واحد فقط لضمان إصدار Node حديث):** `NODE_VERSION` = `22`

> لا تحتاج لإضافة أي متغيرات أو أسرار أخرى.

## 3. تفعيل تسجيل الدخول عبر Google على رابط الموقع الجديد
بعد أول نشر، افتح **Firebase Console** → مشروعك `gen-lang-client-0772012005` → **Authentication** → **Settings** → **Authorized domains** → **Add domain**، وأضف رابط الموقع الذي أعطتك إياه Cloudflare (مثال: `your-project.pages.dev`).

## 4. الدخول إلى صفحة الإدارة
افتح الرابط التالي بعد النشر مباشرة وسجّل دخولك بحسابك (`bilalahmadedeh85@gmail.com`):
```
https://your-project.pages.dev/admin
```
من هناك يمكنك توليد أكواد التفعيل وإضافة حساب CliQ وتعديل السعر أو رقم الواتساب في أي وقت.
