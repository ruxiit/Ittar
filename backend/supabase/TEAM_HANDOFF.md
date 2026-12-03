# Guide de configuration Supabase / دليل إعداد قاعدة البيانات والتخزين (Ittar)

> **Règle stricte / قاعدة مهمة:** Ce projet **n'utilise aucun fichier `.env`**. Toutes les clés Supabase sont centralisées dans `backend/config/index.ts`.
> لا يستخدم هذا المشروع ملفات `.env`. يتم وضع جميع مفاتيح Supabase مباشرة في `backend/config/index.ts`.

---

## Partie 1 — Français / English (Step-by-Step Setup)

### Step 1: Run `schema.sql` in Supabase SQL Editor
1. Open your Supabase project dashboard (`https://supabase.com/dashboard`).
2. Go to **SQL Editor** → **New query**.
3. Copy the entire contents of `backend/supabase/schema.sql`, paste it into the editor, and click **Run**.
4. Confirm execution succeeds (`Success. No rows returned`). This creates:
   - Extension `pgcrypto`
   - 8 PostgreSQL enum types
   - 16 core tables + 2 join tables (18 tables total)
   - 3 partial unique indexes on `seances` (`WHERE statut != 'ANNULEE'`) + performance indexes & `updated_at` triggers

### Step 2: Run `storage.sql` and Verify Private Buckets
1. In **SQL Editor** → **New query**, paste the contents of `backend/supabase/storage.sql` and click **Run**.
2. Go to **Storage** → **Buckets** in the left sidebar.
3. Verify both buckets exist and are **Private** (`Public: OFF` / `public = false`):
   - `course-resources`
   - `absence-justifications`
4. Verify under **Storage** → **Policies** (`storage.objects`) that the 4 restrictive policies (`ittar_block_*_private_buckets`) are active so `anon` and `authenticated` cannot read/write directly — downloads only work via backend-generated 60-second Signed URLs using `service_role`.

### Step 3: Configure `backend/config/index.ts` (No `.env`)
1. In Supabase dashboard, go to **Project Settings** → **API** (or **Data API** / **API Keys**).
2. Open `backend/config/index.ts` and replace the placeholders inside `supabase`:
   ```ts
   supabase: {
     url: 'https://YOUR_ACTUAL_PROJECT_ID.supabase.co',
     anonKey: 'YOUR_ACTUAL_ANON_KEY',
     serviceRoleKey: 'YOUR_ACTUAL_SERVICE_ROLE_KEY',
   },
   ```
3. Save the file. (Never commit real keys to a public repository.)

### Step 4: Run the Database Seed Script
From the `backend/` directory:
```bash
cd backend
npm run seed
```
The script is **idempotent** (safe to run multiple times) and populates:
- **1 Faculty:** `Faculté des Sciences de l'Ingénieur` (`FSI`)
- **2 Departments:** `Informatique`, `Mathématiques`
- **3 Student Groups (30 students each = 90 students):** `G1-INFO-L3`, `G2-INFO-L3`, `G1-MATH-L3`
- **8 Teachers (`A2_ENSEIGNANT`)**, **1 ATS (`A3_ATS`)**, **1 Chef Dépt (`N1_CHEF_DEPT`)**, **1 Doyen (`N2_DOYEN`)**, **1 Rectorat (`N3_RECTORAT`)**
- **6 Modules** (4 Informatique, 2 Mathématiques) with `seuil_absence_pct = 20` and `module_groupes` links
- **10 Rooms** (9 `DISPONIBLE`, 1 `MAINTENANCE`: `SALLE-M01`)
- **1 Emploi du temps** (`S1-2026`, Informatique) + **4 initial séances**

---

## القسم 2 — العربية (دليل الإعداد خطوة بخطوة)

### الخطوة 1: تنفيذ ملف `schema.sql` في Supabase SQL Editor
1. افتح لوحة تحكم مشروعك على Supabase (`https://supabase.com/dashboard`).
2. انتقل إلى **SQL Editor** ← **New query**.
3. انسخ كامل محتوى الملف `backend/supabase/schema.sql`، ألصقه في المحرر، ثم اضغط **Run**.
4. تأكد من نجاح التنفيذ (`Success`). سيؤدي هذا إلى إنشاء الإضافة `pgcrypto`، الأنواع الـ 8 (`ENUM`)، الجداول الـ 18 (16 جدولاً أساسياً + جدولان للربط)، والفهارس الجزئية الفريدة لمنع تعارض الحصص.

### الخطوة 2: تنفيذ ملف `storage.sql` والتحقق من خصوصية الحاويات (Buckets)
1. في **SQL Editor** ← **New query**، ألصق محتوى الملف `backend/supabase/storage.sql` واضغط **Run**.
2. انتقل إلى **Storage** ← **Buckets** من القائمة الجانبية.
3. تأكد من وجود الحاويتين التاليتين وأنهما **خاصتان (Private)** (أي أن خيار `Public` مُعطّل `false`):
   - `course-resources`
   - `absence-justifications`
4. تأكد من وجود سياسات الحماية الـ 4 (`ittar_block_*_private_buckets`) على جدول `storage.objects` لمنع أي وصول مباشر من `anon` أو `authenticated`، بحيث تتم التنزيلات فقط عبر روابط موقّتة (60 ثانية) يولّدها الخادم باستخدام `service_role`.

### الخطوة 3: ضبط الإعدادات في `backend/config/index.ts` (بدون ملف `.env`)
1. من إعدادات المشروع في Supabase: **Project Settings** ← **API**.
2. افتح الملف `backend/config/index.ts` واستبدل القيم الافتراضية داخل كائن `supabase` ببيانات مشروعك:
   - `url` (رابط المشروع)
   - `anonKey` (المفتاح العام)
   - `serviceRoleKey` (مفتاح الخدمة للخادم الخلفي)
3. احفظ الملف ولا تقم أبداً بإنشاء ملف `.env`.

### الخطوة 4: تشغيل سكريبت تعبئة البيانات الأولية (`seed.ts`)
افتح الطرفية داخل مجلد `backend/` ونفّذ الأمر التالي:
```bash
cd backend
npm run seed
```
السكريبت آمن لإعادة التشغيل (`idempotent`) ويقوم بإدراج كامل بيانات العرض التجريبية (الكلية، القسمين، 3 أفواج × 30 طالباً = 90 طالباً، 8 أساتذة، موظف ATS، رئيس القسم، العميد، رئاسة الجامعة، 6 مقاييس، 10 قاعات إحداها في حالة صيانة `SALLE-M01`، وجدول زمني `S1-2026` مع 4 حصص).

---

## Demo Accounts (Password for all / كلمة المرور للجميع: `Ittar2026!`)

| Role | Email | Notes |
| --- | --- | --- |
| `A1_ETUDIANT` | `etudiant.g1@ubma.dz` | Enrolled in `G1-INFO-L3` |
| `A1_ETUDIANT` | `etudiant.g2@ubma.dz` | Enrolled in `G2-INFO-L3` |
| `A2_ENSEIGNANT` | `prof.algo@ubma.dz` | Informatique (+ 7 other teachers) |
| `A3_ATS` | `ats@ubma.dz` | Scolarité / ATS |
| `N1_CHEF_DEPT` | `chef.dept@ubma.dz` | Chef de Département Informatique |
| `N2_DOYEN` | `doyen@ubma.dz` | Doyen FSI |
| `N3_RECTORAT` | `rectorat@ubma.dz` | Rectorat UBMA |
