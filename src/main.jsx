import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

async function api(path, options = {}) {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    credentials: "include",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
}
function App() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("email");
  const [role, setRole] = useState("");
  const [designation, setDesignation] = useState("Assistant Professor");
  const [subjects, setSubjects] = useState([]);
  const [selected, setSelected] = useState([]);
  const [semester, setSemester] = useState("2");
  const [type, setType] = useState("Theory");
  const [records, setRecords] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const notifyError = (e) => {
    setError(e.message);
    setMessage("");
  };
  const sendOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("send-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setMessage(r.message);
      setStep("otp");
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      });
      setRole(r.role);
      setMessage(r.message);
      if (r.role === "admin") {
        const d = await api("admin-dashboard");
        setRecords(d.submissions);
        setStep("admin");
      } else {
        const d = await api("get-subjects");
        setSubjects(d.subjects);
        setStep("select");
      }
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const visible = useMemo(
    () =>
      subjects.filter(
        (s) => String(s.semester_id) === semester && s.subject_type === type,
      ),
    [subjects, semester, type],
  );
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api("submit-selection", {
        method: "POST",
        body: JSON.stringify({ designation, subjectIds: selected }),
      });
      setMessage(r.message);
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
        </section>
      )}
      {step === "otp" && (
        <section className="panel narrow">
          <h2>Verify your email</h2>
          <p>Enter the six-digit code sent to {email}.</p>
          <form onSubmit={verify}>
            <label>One-time password</label>
            <input
              inputMode="numeric"
              maxLength="6"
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
              <p>{email}</p>
            </div>
            <span className="pill">Teacher</span>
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
          <div className="filters">
            <div>
              <label>Semester</label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                <option value="2">2nd Semester</option>
                <option value="4">4th Semester</option>
                <option value="6">6th Semester</option>
              </select>
            </div>
            <div>
              <label>Subject type</label>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option>Theory</option>
                <option>Practical</option>
              </select>
            </div>
          </div>
          <h3>
            {semester === "2" ? "2nd" : semester === "4" ? "4th" : "6th"}{" "}
            Semester · {type}
          </h3>
          <div className="subject-list">
            {visible.map((s) => (
              <label className="subject" key={s.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    setSelected((old) =>
                      e.target.checked
                        ? [...old, s.id]
                        : old.filter((x) => x !== s.id),
                    )
                  }
                />
                <span>
                  <b>{s.subject_name}</b>
                  <small>
                    {[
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
              <p>No subjects available in this section.</p>
            )}
          </div>
          <div className="row between">
            <span className="muted">
              {selected.length} subjects selected across semesters
            </span>
            <button className="secondary" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
          <div className="actions">
            <button
              className="secondary"
              onClick={() => {
                setSemester("2");
                setType("Theory");
              }}
            >
              Back
            </button>
            <button disabled={busy || selected.length === 0} onClick={submit}>
              {busy ? "Submitting…" : "Submit selection"}
            </button>
          </div>
        </section>
      )}
      {step === "admin" && (
        <section className="panel">
          <h2>Administrator dashboard</h2>
          <p>{records.length} teacher submission(s)</p>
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
