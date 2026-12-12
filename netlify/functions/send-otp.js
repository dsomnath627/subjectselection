import { Resend } from "resend";
import {
  supabase,
  json,
  readBody,
  normalizeEmail,
  allowedEmail,
  otpDigest,
  newOtp,
} from "./_lib.js";

export const handler = async (event) => {
  if (event.httpMethod !== "POST")
    return json(405, { error: "Method not allowed" });
  const email = normalizeEmail(readBody(event).email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return json(400, { error: "Enter a valid organization email address." });
  if (
    !process.env.RESEND_API_KEY ||
    !process.env.OTP_FROM_EMAIL ||
    !process.env.SESSION_SECRET ||
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  )
    return json(500, {
      error: "Server email or database configuration is incomplete.",
    });
  if (!(await allowedEmail(email)))
    return json(403, {
      error: "This email address is not authorized for the portal.",
    });
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase
    .from("email_otps")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("created_at", since);
  if ((count || 0) >= 3)
    return json(429, {
      error: "Too many OTP requests. Please wait one minute.",
    });
  const otp = newOtp();
  const { error: insertError } = await supabase
    .from("email_otps")
    .insert({
      email,
      otp_hash: otpDigest(email, otp),
      expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
  if (insertError)
    return json(500, { error: "Could not create OTP. Please try again." });
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.OTP_FROM_EMAIL,
      to: [email],
      subject: "Your Teacher Portal verification code",
      html: `<div style="font-family:Arial,sans-serif"><h2>Teacher Subject Selection Portal</h2><p>Your verification code is:</p><p style="font-size:30px;font-weight:bold;letter-spacing:8px">${otp}</p><p>This code expires in 5 minutes. Do not share it with anyone.</p></div>`,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    await supabase
      .from("email_otps")
      .delete()
      .eq("email", email)
      .eq("otp_hash", otpDigest(email, otp));
    return json(502, {
      error:
        "Email delivery failed. Check the sender domain and Resend configuration.",
    });
  }
  return json(200, {
    message: "OTP sent. Please check your organization email.",
  });
};
