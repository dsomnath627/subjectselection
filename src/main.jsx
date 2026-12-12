import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { supabaseClient } from "./supabaseClient.js";
import "./style.css";

const allowedDomains = (import.meta.env.VITE_ALLOWED_EMAIL_DOMAINS || "")
  .split(",")
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const isDomainAllowed = (email) => {
  if (allowedDomains.length === 0) return true;
  const domain = email.split("@")[1] || "";
  return allowedDomains.includes(domain);
};

const semesterLabel = (id) =>
  String(id) === "2" ? "2nd" : String(id) === "4" ? "4th" : String(id) === "6" ? "6th" : String(id);

function App() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("email");
  const [role, setRole] = useState("");
  const [designation, setDesignation] = useState("Assistant Professor");
  const [subjects, setSubjects] = useState([]);
  const [selected, setSelected] = useState([]);
  const [semester, setSemester] = useState("all");
  const [type, setType] = useState("All");
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const notifyError = (e) => {
    setError(e?.message || "Something went wrong. Please try again.");
    setMessage("");
  };
  const loadSubjects = async () => {
    const { data, error: sbError } = await supabaseClient
      .from("subjects")
      .select(
        "id,semester_id,subject_code,category,subject_name,subject_type,credits",
      )
      .eq("is_active", true)
      .order("semester_id")
      .order("subject_type")
      .order("display_order");
    if (sbError) throw new Error("Unable to load subjects from Supabase.");
    return data || [];
  };
  const loadExistingSubmission = async (userEmail) => {
    const { data } = await supabaseClient
      .from("teacher_submissions")
      .select("designation,submission_subjects(subject_id)")
      .eq("teacher_email", userEmail)
      .eq("status", "submitted")
      .maybeSingle();
    if (!data) return;
    if (data.designation) setDesignation(data.designation);
    const ids = (data.submission_subjects || [])
      .map((row) => row.subject_id)
      .filter(Boolean);
    if (ids.length > 0) setSelected(ids);
  };
  const loadAdminSubmissions = async () => {
    const { data, error: sbError } = await supabaseClient
      .from("teacher_submissions")
      .select(
        "id,teacher_email,designation,submitted_at,updated_at,status,submission_subjects(subjects(id,semester_id,subject_code,subject_name,subject_type))",
      )
      .eq("status", "submitted")
      .order("submitted_at", { ascending: false });
    if (sbError) throw new Error("Unable to load administrator records.");
    return data || [];
  };
  const resolveRoleAndLoad = async (userEmail) => {
    const cleanEmail = normalizeEmail(userEmail);
    const [{ data: adminRow }, { data: teacherRow }] = await Promise.all([
      supabaseClient
        .from("admins")
        .select("email,is_active")
        .ilike("email", cleanEmail)
        .eq("is_active", true)
        .maybeSingle(),
      supabaseClient
        .from("allowed_teachers")
        .select("email,is_active")
        .ilike("email", cleanEmail)
        .eq("is_active", true)
        .maybeSingle(),
    ]);
    const nextRole = adminRow?.is_active
      ? "admin"
      : teacherRow?.is_active
        ? "teacher"
        : null;
    if (!nextRole) {
      await supabaseClient.auth.signOut();
      throw new Error(
        "Your email is verified, but an administrator has not enabled your portal access yet.",
      );
    }
    setEmail(cleanEmail);
    setRole(nextRole);
    if (nextRole === "admin") {
      const submissions = await loadAdminSubmissions();
      setRecords(submissions);
      setStep("admin");
    } else {
      const list = await loadSubjects();
      setSubjects(list);
      await loadExistingSubmission(cleanEmail);
      setStep("select");
    }
  };
  useEffect(() => {
    let active = true;
    supabaseClient.auth.getSession().then(async ({ data }) => {
      const sessionEmail = data?.session?.user?.email;
      if (!active || !sessionEmail) return;
      setBusy(true);
      try {
        await resolveRoleAndLoad(sessionEmail);
      } catch (e) {
        if (active) notifyError(e);
      } finally {
        if (active) setBusy(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const sendOtp = async (e) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notifyError(new Error("Enter a valid organization email address."));
      return;
    }
    if (!isDomainAllowed(cleanEmail)) {
      notifyError(
        new Error("This email domain is not authorized for the portal."),
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: otpError } = await supabaseClient.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: window.location.origin,
        },
      });
      if (otpError) throw otpError;
      setEmail(cleanEmail);
      setMessage(
        "Verification code sent via Supabase Auth. Check your email inbox (and spam folder).",
      );
      setStep("otp");
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const verify = async (e) => {
    e.preventDefault();
    const cleanEmail = normalizeEmail(email);
    const cleanOtp = otp.trim();
    if (!/^\d{6,8}$/.test(cleanOtp)) {
      notifyError(new Error("Enter the verification code sent to your email."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data, error: verifyError } =
        await supabaseClient.auth.verifyOtp({
          email: cleanEmail,
          token: cleanOtp,
          type: "email",
        });
      if (verifyError) throw verifyError;
      const verifiedEmail = data?.user?.email || cleanEmail;
      await resolveRoleAndLoad(verifiedEmail);
      setMessage("Email verified successfully.");
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    await supabaseClient.auth.signOut();
    setRole("");
    setOtp("");
    setSelected([]);
    setRecords([]);
    setMessage("");
    setError("");
    setStep("email");
  };
  const browseCatalog = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const list = await loadSubjects();
      setSubjects(list);
      setRole("preview");
      setStep("select");
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects.filter((s) => {
      if (semester !== "all" && String(s.semester_id) !== semester) return false;
      if (type !== "All" && s.subject_type !== type) return false;
      if (!q) return true;
      return [s.subject_name, s.subject_code, s.category, s.subject_type]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [subjects, semester, type, search]);
  const selectedSubjects = useMemo(
    () => subjects.filter((s) => selected.includes(s.id)),
    [subjects, selected],
  );
  const totalCredits = useMemo(
    () =>
      selectedSubjects.reduce(
        (sum, s) => sum + (s.credits != null ? Number(s.credits) : 0),
        0,
      ),
    [selectedSubjects],
  );
  const toggleSubject = (id, checked) =>
    setSelected((old) =>
      checked
        ? old.includes(id)
          ? old
          : [...old, id]
        : old.filter((x) => x !== id),
    );
  const selectVisible = () => {
    const visibleIds = visible.map((s) => s.id);
    setSelected((old) => [...new Set([...old, ...visibleIds])]);
  };
  const submit = async () => {
    if (role !== "teacher") {
      setError("Please verify your teacher email before submitting.");
      setStep("email");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: rpcError } = await supabaseClient.rpc(
        "submit_my_selection",
        {
          p_designation: designation,
          p_subject_ids: selected,
        },
      );
      if (rpcError) throw rpcError;
      setMessage("Your subject selection has been submitted successfully.");
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="shell">
      <header>
        <div className="brand">TU</div>
        <div>
          <h1>Teacher Subject Selection</h1>
          <p>Academic subject preference portal</p>
        </div>
      </header>
      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}
      {step === "email" && (
        <section className="panel narrow">
          <h2>Teacher verification</h2>
          <p>
            Enter your authorized organization email address to receive a
            one-time password.
          </p>
          <form onSubmit={sendOtp}>
            <label>Organization email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.edu"
            />
            <button disabled={busy}>{busy ? "Sending…" : "Send OTP"}</button>
          </form>
          <button className="link" disabled={busy} onClick={browseCatalog}>
            Preview available subjects
          </button>
        </section>
      )}
      {step === "otp" && (
        <section className="panel narrow">
          <h2>Verify your email</h2>
          <p>Enter the one-time verification code sent to {email}.</p>
          <form onSubmit={verify}>
            <label>One-time password</label>
            <input
              inputMode="numeric"
              maxLength="8"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
            />
            <button disabled={busy}>
              {busy ? "Verifying…" : "Verify OTP"}
            </button>
          </form>
          <button className="link" onClick={() => setStep("email")}>
            Change email
          </button>
        </section>
      )}
      {step === "select" && (
        <section className="panel">
          <div className="row between">
            <div>
              <h2>Subject selection</h2>
              <p>{email || "Preview mode — verify email to submit"}</p>
            </div>
            <span className="pill">
              {role === "teacher" ? "Teacher" : "Preview"}
            </span>
          </div>
          <label>Designation</label>
          <div className="choice">
            <label>
              <input
                type="radio"
                checked={designation === "Assistant Professor"}
                onChange={() => setDesignation("Assistant Professor")}
              />{" "}
              Assistant Professor
            </label>
            <label>
              <input
                type="radio"
                checked={designation === "Technical Assistant"}
                onChange={() => setDesignation("Technical Assistant")}
              />{" "}
              Technical Assistant
            </label>
          </div>
          <div className="filters filters-three">
            <div>
              <label>Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                <option value="all">All Semesters</option>
                <option value="2">2nd Semester</option>
                <option value="4">4th Semester</option>
                <option value="6">6th Semester</option>
              </select>
            </div>
            <div>
              <label>Subject type</label>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="All">All Types</option>
                <option value="Theory">Theory</option>
                <option value="Practical">Practical</option>
              </select>
            </div>
            <div>
              <label>Search</label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, code, or category"
              />
            </div>
          </div>
          <div className="row between section-head">
            <h3>
              {semester === "all"
                ? "All Semesters"
                : `${semesterLabel(semester)} Semester`}{" "}
              · {type === "All" ? "Theory & Practical" : type} ({visible.length}
              )
            </h3>
            {visible.length > 0 && (
              <button
                type="button"
                className="secondary small-btn"
                onClick={selectVisible}
              >
                Select visible
              </button>
            )}
          </div>
          <div className="subject-list">
            {visible.map((s) => (
              <label
                className={`subject${selected.includes(s.id) ? " selected" : ""}`}
                key={s.id}
              >
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) => toggleSubject(s.id, e.target.checked)}
                />
                <span>
                  <b>{s.subject_name}</b>
                  <small>
                    {[
                      `${semesterLabel(s.semester_id)} Sem`,
                      s.subject_type,
                      s.subject_code,
                      s.category,
                      s.credits != null ? `${s.credits} credits` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
              </label>
            ))}
            {visible.length === 0 && (
              <p>No subjects match the current filters.</p>
            )}
          </div>
          {selectedSubjects.length > 0 && (
            <div className="selected-summary">
              <div className="row between">
                <strong>
                  Selected ({selectedSubjects.length})
                  {totalCredits > 0 ? ` · ${totalCredits} credits` : ""}
                </strong>
                <button
                  type="button"
                  className="secondary small-btn"
                  onClick={() => setSelected([])}
                >
                  Clear all
                </button>
              </div>
              <div className="chip-list">
                {selectedSubjects.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="chip"
                    onClick={() => toggleSubject(s.id, false)}
                    title="Remove subject"
                  >
                    {s.subject_name} ({semesterLabel(s.semester_id)} Sem) ×
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="row between">
            <span className="muted">
              {selected.length} subject{selected.length === 1 ? "" : "s"}{" "}
              selected across semesters
            </span>
          </div>
          <div className="actions">
            <button
              className="secondary"
              onClick={signOut}
            >
              {role === "teacher" ? "Sign out" : "Back to sign in"}
            </button>
            <button disabled={busy || selected.length === 0} onClick={submit}>
              {busy
                ? "Submitting…"
                : role === "teacher"
                  ? "Submit selection"
                  : "Sign in to submit"}
            </button>
          </div>
        </section>
      )}
      {step === "admin" && (
        <section className="panel">
          <div className="row between">
            <div>
              <h2>Administrator dashboard</h2>
              <p>{records.length} teacher submission(s)</p>
            </div>
            <button className="secondary small-btn" onClick={signOut}>
              Sign out
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Teacher email</th>
                  <th>Designation</th>
                  <th>Selected subjects</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td>{r.teacher_email}</td>
                    <td>{r.designation}</td>
                    <td>
                      {(r.submission_subjects || [])
                        .map((x) => x.subjects?.subject_name)
                        .filter(Boolean)
                        .join(", ")}
                    </td>
                    <td>{new Date(r.submitted_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <footer>
        Teacher Subject Selection Portal · Secure academic workflow
        <br />
        <span className="footer-credit">
          Developed by <strong>Somnath</strong>
        </span>
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
