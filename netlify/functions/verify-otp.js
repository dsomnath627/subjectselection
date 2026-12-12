import { supabase, json, readBody, normalizeEmail, allowedEmail, otpDigest, safeEqual, createSession, sessionCookie } from './_lib.js';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const { email: rawEmail, otp } = readBody(event);
  const email = normalizeEmail(rawEmail);
  if (!/^\d{6}$/.test(String(otp || ''))) return json(400, { error: 'Enter the six-digit OTP.' });
  if (!(await allowedEmail(email))) return json(403, { error: 'This email address is not authorized.' });
  const { data: rows, error } = await supabase.from('email_otps').select('*').eq('email', email).is('consumed_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1);
  if (error || !rows?.length) return json(400, { error: 'OTP expired or not found. Request a new OTP.' });
  const row = rows[0];
  if (row.attempts >= 5) return json(429, { error: 'Maximum attempts reached. Request a new OTP.' });
  const matches = safeEqual(row.otp_hash, otpDigest(email, String(otp)));
  if (!matches) {
    await supabase.from('email_otps').update({ attempts: row.attempts + 1 }).eq('id', row.id);
    return json(400, { error: 'Incorrect OTP.' });
  }
  await supabase.from('email_otps').update({ consumed_at: new Date().toISOString() }).eq('id', row.id);
  const [{ data: teacher }, { data: admin }] = await Promise.all([
    supabase.from('allowed_teachers').select('email,teacher_name,is_active').eq('email', email).maybeSingle(),
    supabase.from('admins').select('email,admin_name,is_active').eq('email', email).maybeSingle()
  ]);
  const role = admin?.is_active ? 'admin' : teacher?.is_active ? 'teacher' : null;
  if (!role) return json(403, { error: 'Your email is verified, but an administrator has not enabled your portal access yet.' });
  const token = await createSession(email, role);
  return json(200, { message: 'Email verified.', role, teacherName: admin?.admin_name || teacher?.teacher_name || '' }, { 'set-cookie': sessionCookie(token) });
};
