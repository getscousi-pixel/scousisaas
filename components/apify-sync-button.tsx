"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApifySyncButton({ platform }: { platform: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function handleSync() {
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/ingest/apify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "sync", platform, limit: 8 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setNote(`+${data.postsIngested ?? 0}`);
      router.refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <button type="button" className="btn secondary small" style={{ whiteSpace: "nowrap" }} disabled={busy} onClick={handleSync}>
        {busy ? "Syncing..." : "Sync now"}
      </button>
      {note ? <span className="small muted">{note}</span> : null}
    </div>
  );
}
