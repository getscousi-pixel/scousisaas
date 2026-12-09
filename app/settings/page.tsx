import Link from "next/link";
import { ApifySyncButton } from "@/components/apify-sync-button";
import { AppShell } from "@/components/app-shell";
import { ChannelIcon } from "@/components/channel-icons";
import { RunPipelineButton } from "@/components/run-pipeline-button";
import { StatCard } from "@/components/stat-card";
import { getTechDiagnosticsMetrics } from "@/lib/admin-kpis";
import { requirePageSession } from "@/lib/auth";
import { getBrandVoicePreset } from "@/lib/brand-voices";
import { getActiveOrganization, getTenantSettings } from "@/lib/repository";
import { relativeTime, titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PLATFORM_LABELS: Record<string, string> = {
  reddit: "Reddit",
  x: "X",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
};

export default async function SettingsPage() {
  await requirePageSession({ adminOnly: true });
  const activeOrg = await getActiveOrganization();
  const [diag, tenantSettings] = await Promise.all([
    getTechDiagnosticsMetrics(),
    getTenantSettings(activeOrg.id),
  ]);

  const domain = activeOrg.website
    ? activeOrg.website.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")
    : activeOrg.slug;
  const preset = getBrandVoicePreset(tenantSettings.brandVoicePreset);

  const serviceRows = [
    [
      "Database (Supabase)",
      diag.integrations.supabase ? "Connected" : "Offline",
      diag.integrations.supabase ? "on" : "",
      "Isolated client accounts, products, opportunities and Auth",
    ],
    [
      "AI Engine (gpt-4o-mini)",
      diag.integrations.openai ? "Connected" : "Waiting",
      diag.integrations.openai ? "on" : "",
      diag.lastPipelineRun?.at
        ? `Last run ${relativeTime(diag.lastPipelineRun.at)} (${diag.lastPipelineRun.processed ?? 0} processed, ${diag.lastPipelineRun.drafted ?? 0} drafted)`
        : "Ready for classification and reply drafting",
    ],
    [
      "Apify Master Scraper",
      diag.integrations.apify && !diag.apifyUsage?.error ? "Connected" : "Check token",
      diag.integrations.apify && !diag.apifyUsage?.error ? "on" : "",
      diag.apifyUsage?.error
        ? diag.apifyUsage.error
        : diag.lastApifyRun?.at
          ? `Last ingest ${relativeTime(diag.lastApifyRun.at)} (+${diag.lastApifyRun.postsIngested ?? 0} posts)`
          : "All 6 platforms configured via Apify Store actors",
    ],
    [
      "WordPress and WooCommerce Webhooks",
      diag.webhookSecretConfigured ? "Configured" : "Missing secret",
      diag.webhookSecretConfigured ? "on" : "",
      "POST /api/webhooks/wordpress-onboard and /api/webhooks/woocommerce",
    ],
    [
      "YouTube OAuth Publishing",
      diag.integrations.youtubeOAuth ? "Configured" : "Pending keys",
      diag.integrations.youtubeOAuth ? "on" : "",
      diag.integrations.youtubeOAuth
        ? "Official Google OAuth ready for 1-click YouTube replies"
        : "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Netlify to enable Connect YouTube",
    ],
    [
      "Reddit OAuth Publishing",
      diag.integrations.redditOAuth ? "Configured" : "Pending keys",
      diag.integrations.redditOAuth ? "on" : "",
      diag.integrations.redditOAuth
        ? "Official Reddit OAuth ready for 1-click Reddit replies"
        : "Add REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET in Netlify to enable Connect Reddit",
    ],
    [
      "Selected Account",
      activeOrg.name,
      "on",
      `${domain} • ${titleCase(activeOrg.plan)} (${titleCase(activeOrg.status)}) • Voice: ${preset.label}`,
    ],
  ] as const;

  const apifyCostValue = diag.apifyUsage
    ? `$${diag.apifyUsage.monthlyUsedUsd.toFixed(2)} / $${diag.apifyUsage.monthlyLimitUsd.toFixed(2)}`
    : "—";
  const apifyCostHint = diag.apifyUsage
    ? `${diag.apifyUsage.username} (${diag.apifyUsage.planTier}) · $${diag.apifyUsage.remainingUsd.toFixed(2)} left`
    : "APIFY_API_TOKEN not connected";

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>System Diagnostics</h1>
          <div className="muted">
            Operational health, scraper runs, webhook reliability, and AI pipeline monitoring across all accounts.
          </div>
        </div>
        <div className="actions">
          <Link href="/workspaces" className="btn secondary small">Client accounts and billing</Link>
          <RunPipelineButton scope="all" />
        </div>
      </div>

      <div className="grid-stats-3">
        <StatCard
          label="System health"
          value={`${diag.servicesHealthy} / ${diag.servicesTotal}`}
          hint={diag.servicesHealthy === diag.servicesTotal ? "All core services online" : "Check offline service below"}
        />
        <StatCard
          label="WordPress webhooks"
          value={diag.webhookSuccessRate !== null ? `${diag.webhookSuccessRate}%` : "Ready"}
          hint={
            diag.webhookRecent.length
              ? `${diag.webhookRecent.filter((w) => w.ok).length} of ${diag.webhookRecent.length} recent events succeeded`
              : "No recent webhook deliveries logged yet"
          }
        />
        <StatCard
          label="AI pipeline backlog"
          value={diag.newBacklog}
          hint={`${diag.awaitingReviewTotal} awaiting review · ${diag.ignoredTotal} filtered out`}
        />
        <StatCard
          label="Apify monthly spend"
          value={apifyCostValue}
          hint={apifyCostHint}
        />
        <StatCard
          label="1-click post success"
          value={diag.extensionSuccessRate !== null ? `${diag.extensionSuccessRate}%` : "No posts yet"}
          hint={`${diag.postedTotal} posted · ${diag.approvedQueuedTotal} queued · ${diag.failedPostTotal} failed`}
        />
        <StatCard
          label="Total opportunities"
          value={diag.totalOpportunities}
          hint={`Across all active and trial customer workspaces`}
        />
      </div>

      <section className="section">
        <div className="section-head">
          <h2>Channel scrapers and queue health</h2>
          <span className="small muted">Run a live on-demand Apify scrape or inspect each channel&apos;s latest dataset</span>
        </div>
        <div className="card panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Channel</th>
                <th>Apify Actor</th>
                <th>Last Scrape</th>
                <th>Detected</th>
                <th>Needs Review</th>
                <th>Posted / Failed</th>
                <th>Sync</th>
              </tr>
            </thead>
            <tbody>
              {diag.channels.map((ch) => {
                const runBadge =
                  ch.lastRunStatus === "SUCCEEDED"
                    ? "green"
                    : ch.lastRunStatus === "FAILED" || ch.lastRunStatus === "ABORTED"
                      ? "red"
                      : "blue";
                return (
                  <tr key={ch.platform}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <ChannelIcon channel={ch.platform} size={18} />
                        <strong>{PLATFORM_LABELS[ch.platform] ?? ch.platform}</strong>
                      </div>
                    </td>
                    <td>
                      <span className="small muted">{ch.actorName}</span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                        {ch.lastRunStatus ? (
                          <span className={`badge ${runBadge}`}>{ch.lastRunStatus}</span>
                        ) : null}
                        <span className="small muted">
                          {ch.lastRunAt
                            ? relativeTime(ch.lastRunAt)
                            : ch.lastDetectedAt
                              ? relativeTime(ch.lastDetectedAt)
                              : "Ready"}
                        </span>
                      </div>
                    </td>
                    <td><strong>{ch.totalDetected}</strong></td>
                    <td>{ch.awaitingReview}</td>
                    <td>
                      <span className="small">
                        {ch.posted} posted{ch.failed ? ` · ${ch.failed} failed` : ""}
                      </span>
                    </td>
                    <td>
                      <ApifySyncButton platform={ch.platform} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Core service status</h2>
        </div>
        <div className="card panel table-wrap">
          <table>
            <thead>
              <tr><th>Service</th><th>Status</th><th>Details</th></tr>
            </thead>
            <tbody>
              {serviceRows.map(([name, status, state, note]) => (
                <tr key={name}>
                  <td><strong>{name}</strong></td>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", whiteSpace: "nowrap" }}>
                      <span className={`status-dot ${state === "on" ? "on" : ""}`} />
                      {status}
                    </span>
                  </td>
                  <td>{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="form-grid-2 section">
        <section className="card panel">
          <div className="section-head">
            <h2>Recent Apify actor runs</h2>
            <span className="small muted">Latest {Math.min(6, diag.apifyUsage?.recentRuns.length ?? 0)}</span>
          </div>
          {diag.apifyUsage?.recentRuns.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Actor</th><th>Status</th><th>Started</th></tr>
                </thead>
                <tbody>
                  {diag.apifyUsage.recentRuns.slice(0, 6).map((run) => (
                    <tr key={run.id}>
                      <td><span className="small">{run.actorName}</span></td>
                      <td>
                        <span className={`badge ${run.status === "SUCCEEDED" ? "green" : run.status === "RUNNING" ? "blue" : "red"}`}>
                          {run.status}
                        </span>
                      </td>
                      <td><span className="small muted">{run.startedAt ? relativeTime(run.startedAt) : "—"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="small muted">No recent Apify actor runs found.</div>
          )}
        </section>

        <section className="card panel">
          <div className="section-head">
            <h2>WordPress and WooCommerce webhook log</h2>
            <span className="small muted">{diag.webhookRecent.length} logged</span>
          </div>
          {diag.webhookRecent.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Event</th><th>Account</th><th>Outcome</th><th>Time</th></tr>
                </thead>
                <tbody>
                  {diag.webhookRecent.slice(0, 8).map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <span className="small">
                          {ev.source === "wordpress_onboard" ? "Onboard" : "WooCommerce"}
                        </span>
                      </td>
                      <td>
                        <span className="small">{ev.organizationSlug || ev.email || "—"}</span>
                      </td>
                      <td>
                        <span className={`badge ${ev.ok ? "green" : "red"}`}>
                          {ev.ok ? (ev.status ? titleCase(ev.status) : "OK") : "Failed"}
                        </span>
                      </td>
                      <td><span className="small muted">{relativeTime(ev.at)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="small muted">Webhook deliveries will appear here as new customers check out or change plans.</div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
