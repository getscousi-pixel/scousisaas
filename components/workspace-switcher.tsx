"use client";

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import type { Organization } from "@/lib/types";
import { titleCase } from "@/lib/utils";

export function WorkspaceSwitcher({
  organizations,
  activeSlug,
}: {
  organizations: Organization[];
  activeSlug: string;
}) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  const active = organizations.find((o) => o.slug === activeSlug) ?? organizations[0];
  const domain = active?.website
    ? active.website.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")
    : active?.slug || "mediqo.health";

  async function handleChange(e: ChangeEvent<HTMLSelectElement>) {
    const slug = e.target.value;
    if (!slug || slug === activeSlug) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/workspaces/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="workspace-pill">
      <div className="workspace-pill-row">
        <span className="workspace-pill-label">Account</span>
        <span className="workspace-dot" title="Active licence" />
      </div>

      {organizations.length > 1 ? (
        <select
          aria-label="Select client account"
          className="workspace-select"
          value={active?.slug || activeSlug}
          disabled={switching}
          onChange={handleChange}
        >
          {organizations.map((org) => (
            <option key={org.id} value={org.slug}>
              {org.name}
            </option>
          ))}
        </select>
      ) : (
        <div className="workspace-pill-name">{active?.name || "MediQo Health"}</div>
      )}

      <div className="workspace-pill-domain">
        {domain} • {titleCase(active?.plan || "pro")} ({titleCase(active?.status || "active")})
      </div>
    </div>
  );
}
