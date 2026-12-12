# Teacher Subject Selection Portal

Starter implementation for React + Vite, Netlify Functions, Supabase PostgreSQL and Resend.

## Included

- Supabase schema and seed data for 2nd, 4th and 6th semester subjects transcribed from the supplied subject images.
- Server-side OTP generation and Resend email delivery.
- OTP expiry, hashed OTP storage, attempt limit, and signed HttpOnly session cookie.
- Teacher subject selection and submission endpoint.
- Admin dashboard endpoint and starter UI.

## Important before deployment

1. Create a Supabase project and run `database/schema.sql` in the SQL Editor.
2. Add at least one authorized teacher in `public.allowed_teachers` and at least one admin in `public.admins` (use lowercase emails).
3. Add your organization email domain to `public.allowed_email_domains`, e.g. `university.edu` (domain only, without `@`).
4. Verify your sending domain in Resend and set `OTP_FROM_EMAIL` to an address on that verified domain.
5. Set the environment variables in Netlify: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `OTP_FROM_EMAIL`, `SESSION_SECRET`, and `ALLOWED_EMAIL_DOMAINS`.
6. Set `SESSION_SECRET` to a cryptographically random value of at least 32 bytes.
7. Deploy the repository to Netlify. Build command: `npm run build`; publish directory: `dist`.

## Local development

```bash
npm install
cp .env.example .env
npm run netlify:dev
```

Use Netlify CLI local environment support or `netlify env:import .env` as appropriate. Do not commit `.env`.

## Security and production hardening still required

- Add an admin UI for managing authorized teachers, domains, and subject master data.
- Add transactional RPC for atomic replacement of an existing submission and its subject rows. The starter endpoint writes in separate operations and should be upgraded before production use.
- Add CSRF/origin checks and stronger per-IP/email rate limiting (prefer a shared rate-limit store such as Upstash).
- Add logout, session refresh, audit log, CSV export, and admin filtering.
- Review Supabase RLS and grants. Browser clients must not receive the service-role key; all privileged database operations must stay in Netlify Functions.
- Confirm the organization email domain and confirm the extracted subject codes/categories/credits before final production seed.
