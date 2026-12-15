import { createClient } from "@supabase/supabase-js";
import { SignJWT, jwtVerify } from "jose";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
export const json = (statusCode, body, extra = {}) => ({
  statusCode,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extra,
  },
  body: JSON.stringify(body),
});
export const readBody = (event) => {
  try {
    return JSON.parse(event.body || "{}");
  } catch {
    return {};
  }
};
export const normalizeEmail = (email) =>
  String(email || "")
    .trim()
    .toLowerCase();
export const allowedEmail = async (email) => {
  const domains = (process.env.ALLOWED_EMAIL_DOMAINS || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  const explicit = (process.env.ALLOWED_EMAILS || "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (explicit.includes(email)) return true;
  const domain = email.split("@")[1];
  if (!domain) return false;
  if (domains.includes(domain)) return true;
  const { data } = await supabase
    .from("allowed_email_domains")
    .select("domain")
    .eq("domain", domain)
    .maybeSingle();
  return Boolean(data);
};
export const otpDigest = (email, otp) =>
  createHash("sha256")
    .update(`${email}:${otp}:${process.env.SESSION_SECRET}`)
    .digest("hex");
export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
export const newOtp = () => String(randomInt(0, 1000000)).padStart(6, "0");
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET || "");
export const createSession = async (email, role) =>
  new SignJWT({ email, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secret());
export const getSession = async (event) => {
  const cookie = event.headers.cookie || event.headers.Cookie || "";
  const token = cookie
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("portal_session="))
    ?.slice("portal_session=".length);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(decodeURIComponent(token), secret());
    return payload;
  } catch {
    return null;
  }
};
export const sessionCookie = (token) =>
  `portal_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800`;
export const clearSessionCookie =
  "portal_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
export const requireMethod = (event, method) => event.httpMethod === method;
