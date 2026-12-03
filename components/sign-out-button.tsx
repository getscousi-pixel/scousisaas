"use client";

import { useState } from "react";

export function SignOutButton() {
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Accept: "application/json" },
      });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={busy}
      style={{
        background: "transparent",
        border: "1px solid rgba(255,255,255,0.2)",
        color: "#ffffff",
        borderRadius: "6px",
        padding: "3px 9px",
        fontSize: "11.5px",
        fontWeight: 600,
        cursor: busy ? "wait" : "pointer",
      }}
    >
      {busy ? "..." : "Sign out"}
    </button>
  );
}
