"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RunPipelineButton({ scope }: { scope?: "all" } = {}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function handleRun() {
    setBusy(true);
    setStatus("");
    try {
      let processed = 0;
      let drafted = 0;
      let ignored = 0;
      for (let i = 0; i < 6; i++) {
        const res = await fetch("/api/pipeline", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(scope ? { limit: 4, scope } : { limit: 4 }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Pipeline run failed");
        processed += Number(data.processed || 0);
        drafted += Number(data.drafted || 0);
        ignored += Number(data.ignored || 0);
        if (!data.processed) break;
      }
      setStatus(
        processed > 0
          ? `Processed ${processed} • Drafted ${drafted} • Ignored ${ignored}`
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
