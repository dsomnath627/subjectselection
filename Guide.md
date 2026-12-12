# Deployment & Supabase Email Verification Guide

This guide walks you through setting up the **Teacher Subject Selection Portal** with **Supabase Auth Email OTP (double email verification)**, verifying the seeded subjects, running locally, and deploying to **Netlify**.

---

## 1. Subject Verification Status (`database/schema.sql` vs `needs.md` & `README.md`)

All **30 subjects** are already included in `database/schema.sql` with **no teacher names**:

| Semester | Theory | Practical | Total |
| --- | :---: | :---: | :---: |
| 2nd Semester | 5 | 1 | **6** |
| 4th Semester | 6 | 3 | **9** |
| 6th Semester | 10 | 5 | **15** |
| **Total** | **21** | **9** | **30** |

- **Matches `needs.md`:** All subjects listed in `needs.md` (with zero teacher names) are present in `database/schema.sql`.
- **Matches `README.md`:** Also includes the 7 additional subjects referenced in `README.md` from the supplied subject images (`Mathematics-IIA`, `Introduction to Data Science`, `Engineering Mechanics`, `Basic Electrical & Electronics Engineering`, `Mathematics-IV (Probability and Statistics)`, `Assembly Language Programming Lab`, and `Operations Research and Optimization Techniques`).
- **In Supabase:** The live database will only have these subjects once you run `database/schema.sql` in the **Supabase SQL Editor** (Step 2 below).

---

## 2. Set Up Supabase Database

1. Open your Supabase project: `https://qlclgujirwdxfxdgveph.supabase.co` (Supabase Dashboard → select project).
2. Go to **SQL Editor** → **New query**.
3. Copy the entire contents of `database/schema.sql` and click **Run**.
   - This creates all tables, seeds the 3 semesters and **30 subjects**, enables Row Level Security (RLS), and creates the `submit_my_selection(...)` and `replace_teacher_submission(...)` RPC functions.
4. Verify the subjects were inserted by running:
   ```sql
   select semester_id, subject_type, count(*)
   from public.subjects
   group by semester_id, subject_type
   order by semester_id, subject_type;
   ```
5. Add your authorized domain, at least one teacher, and at least one admin (use **lowercase** emails):
   ```sql
   insert into public.allowed_email_domains (domain)
   values ('your-university-domain.ac.in')
   on conflict do nothing;

   insert into public.allowed_teachers (email, teacher_name, is_active)
   values ('teacher@your-university-domain.ac.in', 'Teacher Name', true)
   on conflict (email) do update set is_active = true;

   insert into public.admins (email, admin_name, is_active)
   values ('admin@your-university-domain.ac.in', 'Admin Name', true)
   on conflict (email) do update set is_active = true;
   ```

---

## 3. Enable Double Verification by Email in Supabase Auth (6-Digit OTP)

The app uses Supabase Auth Email OTP (`signInWithOtp` → `verifyOtp`) so users must enter their email **and** prove ownership with a one-time code before accessing the portal or submitting subjects.

1. In Supabase Dashboard, go to **Authentication → Providers → Email**.
   - Turn **Enable Email provider** **ON**.
   - Turn **Confirm email** **ON** (enforces email verification).
   - Under **Email OTP Expiration**, set a short duration such as `300` seconds (5 minutes).
   - Click **Save**.
2. Go to **Authentication → Email Templates → Magic Link** (and **Confirm signup** if enabled).
   - Update the template body so it clearly displays the one-time code using `{{ .Token }}`:
     ```html
     <h2>Teacher Subject Selection Portal</h2>
     <p>Your one-time verification code is:</p>
     <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
     <p>This code expires in 5 minutes. Do not share it with anyone.</p>
     ```
   - Click **Save**.
3. Go to **Authentication → URL Configuration**.
   - Set **Site URL** to your deployed Netlify URL (e.g., `https://your-site.netlify.app`).
   - Under **Redirect URLs**, add:
     - `http://localhost:5173`
     - `http://localhost:8888`
     - `https://your-site.netlify.app`
4. **Recommended for production (SMTP):**
   - Supabase's built-in email sender is strictly rate-limited (intended for testing only).
   - For real teachers, go to **Project Settings → Authentication → SMTP Settings** and connect your SMTP provider (e.g. Resend SMTP, Brevo, or university SMTP) with a verified sender domain.

---

## 4. Run Locally

Because the frontend now talks directly to **Supabase Auth** and **RLS-protected Supabase tables/RPC**, plain Vite works with zero `/api/send-otp` 404 errors:

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

> **Optional domain filter in `.env`:**
> Add `VITE_ALLOWED_EMAIL_DOMAINS=your-university-domain.ac.in` to restrict which domains can request an OTP in the UI.
> Authorization is **always** enforced on the Supabase side by `public.allowed_teachers`, `public.admins`, RLS policies, and the `submit_my_selection` RPC.

---

## 5. Deploy to Netlify

1. Push this repository to GitHub (make sure `.env` is **not** committed — it is already listed in `.gitignore`).
2. In **Netlify**, click **Add new site → Import an existing project** and select your repository.
3. Configure build settings:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. Go to **Site configuration → Environment variables** and add:
   - `VITE_SUPABASE_URL` = `https://qlclgujirwdxfxdgveph.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_IGXhJsFHS3gDSMLkoGz6qQ_ExEJOCt_`
   - `VITE_ALLOWED_EMAIL_DOMAINS` = `your-university-domain.ac.in` *(optional)*
5. Click **Deploy site**.
6. After deploy, copy your live Netlify URL (`https://<site-name>.netlify.app`) and add it to Supabase **Authentication → URL Configuration → Site URL & Redirect URLs**.

> **Security reminder:** Never put `SUPABASE_SERVICE_ROLE_KEY` or `RESEND_API_KEY` into any `VITE_*` variable. Those are only for the optional server-side Netlify Functions in `netlify/functions/`.

---

## 6. Quick Troubleshooting

- **"Unable to load subjects from Supabase."** → Make sure you ran `database/schema.sql` in the Supabase SQL Editor.
- **No OTP email received** → Check spam folder, verify Email provider is enabled, and check Supabase **Authentication → Logs**. If you hit rate limits, configure custom SMTP.
- **"Your email is verified, but an administrator has not enabled your portal access yet."** → Add that exact lowercase email to `public.allowed_teachers` (or `public.admins`) with `is_active = true`.
- **OTP code is 8 digits instead of 6** → Supabase Auth supports 6- or 8-digit OTPs depending on project config; the portal accepts 6–8 digit codes automatically.

