"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function LoginForm({ showLocalHelpers }: { showLocalHelpers: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign-in failed");
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submitCredentials(email, password);
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "grid", gap: "15px" }}>
      {error ? <div className="notice">{error}</div> : null}

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="loginEmail">Email</label>
        <input
          id="loginEmail"
          type="email"
          className="input"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="loginPassword">Password</label>
        <input
          id="loginPassword"
          type="password"
          className="input"
          required
          autoComplete="current-password"
          placeholder="Your Scousi password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <button type="submit" className="btn primary" disabled={busy} style={{ width: "100%", padding: "11px 16px" }}>
        {busy ? "Signing in..." : "Sign in"}
      </button>

      {showLocalHelpers ? (
        <div className="manual-post-box" style={{ marginTop: "4px", display: "grid", gap: "8px" }}>
          <div className="label">Local preview shortcuts</div>
          <div className="actions">
            <button
              type="button"
              className="btn small secondary"
              disabled={busy}
              onClick={() => submitCredentials("pilot@mediqo.health", "MediQoPilot123!")}
            >
              Sign in as MediQo Customer
            </button>
            <button
              type="button"
              className="btn small secondary"
              disabled={busy}
              onClick={() => submitCredentials("admin@scousi.com", "ScousiAdmin123!")}
            >
              Sign in as Scousi Admin
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
