import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { RunPipelineButton } from "@/components/run-pipeline-button";
import { requirePageSession } from "@/lib/auth";
import { getBrandVoicePreset } from "@/lib/brand-voices";
import { getActiveOrganization, getAutomationStatus, getTenantSettings } from "@/lib/repository";
import { connectionStatus } from "@/lib/runtime";
import { relativeTime, titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requirePageSession({ adminOnly: true });
  const activeOrg = await getActiveOrganization();
  const [s, automation, tenantSettings] = await Promise.all([
    Promise.resolve(connectionStatus()),
    getAutomationStatus(activeOrg.id),
    getTenantSettings(activeOrg.id),
  ]);

  const domain = activeOrg.website
    ? activeOrg.website.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")
    : activeOrg.slug;
  const preset = getBrandVoicePreset(tenantSettings.brandVoicePreset);

  const rows = [
    ["Database (Supabase)", s.supabase ? "Connected" : "Offline", s.supabase ? "on" : "", "Isolated client account data & Auth"],
    ["AI Engine (gpt-4o-mini)", automation.openAIConnected ? "Connected" : "Waiting", automation.openAIConnected ? "on" : "", `Last run: ${automation.lastPipelineRun ? relativeTime(automation.lastPipelineRun) : "Ready"}`],
    ["Apify Master Scraper", s.apify ? "Connected" : "Waiting", s.apify ? "on" : "", `All 6 platforms (Reddit, X, LinkedIn, Facebook, Instagram, YouTube) • Last check: ${automation.lastApifyCheck ? relativeTime(automation.lastApifyCheck) : "Scheduled"}`],
    ["WordPress / WooCommerce", "Ready", "on", "Webhook provisioning & subscription tier sync"],
    ["Selected Account", activeOrg.name, "on", `${domain} • ${titleCase(activeOrg.plan)} (${titleCase(activeOrg.status)})`],
    ["Brand Voice", preset.label, "on", "Active tone for AI-drafted replies"],
  ] as const;

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>System Diagnostics</h1>
          <div className="muted">Technical health and pipeline controls for {activeOrg.name}.</div>
        </div>
        <div className="actions">
          <RunPipelineButton />
          <Link href="/brand" className="btn secondary small">Edit products &amp; keywords</Link>
        </div>
      </div>

      <div className="card panel table-wrap">
        <table>
          <thead><tr><th>Service</th><th>Status</th><th>Details</th></tr></thead>
          <tbody>
            {rows.map(([name, status, state, note]) => (
              <tr key={name}>
                <td><strong>{name}</strong></td>
                <td><span className={`status-dot ${state === "on" ? "on" : ""}`} />{status}</td>
                <td>{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
