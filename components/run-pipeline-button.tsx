"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RunPipelineButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function handleRun() {
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ limit: 15 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Pipeline run failed");
      setStatus(
        data.processed > 0
          ? `Processed ${data.processed} • Drafted ${data.drafted} • Ignored ${data.ignored}`
          : "Queue up to date (0 new items waiting)",
      );
      router.refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Pipeline error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
      <button type="button" className="btn small primary" disabled={busy} onClick={handleRun}>
        {busy ? "Running AI..." : "⚡ Run AI Pipeline"}
      </button>
      {status ? <span className="small muted">{status}</span> : null}
    </div>
  );
}
