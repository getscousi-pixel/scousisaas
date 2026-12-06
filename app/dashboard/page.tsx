import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ChannelIcon, StatusCheckIcon } from "@/components/channel-icons";
import { OpportunityCard } from "@/components/opportunity-card";
import { StatCard } from "@/components/stat-card";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, getTenantSettings, listOpportunities } from "@/lib/repository";

export const dynamic = "force-dynamic";

const CHANNEL_LABELS = [
  { key: "reddit", label: "Reddit" },
  { key: "x", label: "X" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "youtube", label: "YouTube" },
];

export default async function DashboardPage() {
  await requirePageSession();
  const activeOrg = await getActiveOrganization();
  const [allOpportunities, tenantSettings] = await Promise.all([
    listOpportunities({ organizationId: activeOrg.id }),
    getTenantSettings(activeOrg.id),
  ]);
  const opportunities = allOpportunities.filter((x) => x.status !== "competitor");

  const enabledSet = new Set(tenantSettings.enabledChannels);
  const pending = opportunities.filter((x) => ["drafted", "awaiting_review"].includes(x.status)).length;
  const qualified = opportunities.filter((x) => (x.classification?.relevance_score ?? 0) >= 3 && !["ignored", "rejected"].includes(x.status)).length;
  const posted = opportunities.filter((x) => x.status === "posted").length;
  const priorityOrder: Record<string, number> = { awaiting_review: 0, drafted: 0, qualified: 1, new: 1, classified: 1, approved: 2, rejected: 3, ignored: 4, posted: 5 };
  const recent = [...opportunities].sort((a, b) => {
    const rank = (priorityOrder[a.status] ?? 9) - (priorityOrder[b.status] ?? 9);
    if (rank !== 0) return rank;
    return new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime();
  });

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
        </div>
        <div className="actions">
          <Link href="/channels#extension" className="btn secondary">Get Chrome Extension</Link>
          <Link href="/opportunities" className="btn primary">Review queue</Link>
        </div>
      </div>

      <section className="card channel-bar">
        <div className="channel-chips">
          <span className="small muted" style={{ fontWeight: 600, marginRight: "4px" }}>Connected accounts</span>
          {CHANNEL_LABELS.map((ch) => (
            <span className="channel-chip" key={ch.key}>
              <ChannelIcon channel={ch.key} size={16} />
              <span>{ch.label}</span>
              <StatusCheckIcon active={enabledSet.has(ch.key)} />
            </span>
          ))}
        </div>
        <Link href="/channels" className="link">Manage channels and extension →</Link>
      </section>

      <div className="grid-stats">
        <StatCard label="Detected" value={opportunities.length} href="/opportunities" />
        <StatCard label="Qualified" value={qualified} href="/opportunities?status=qualified" />
        <StatCard label="Needs review" value={pending} href="/opportunities?status=awaiting_review" />
        <StatCard label="Posted" value={posted} href="/posted" />
      </div>

      <section className="section">
        <div className="section-head">
          <h2>Recent opportunities</h2>
          <Link className="link" href="/opportunities">View all →</Link>
        </div>
        <div className="list">
          {recent.length ? recent.slice(0, 5).map((o) => <OpportunityCard key={o.id} opportunity={o} />) : <div className="card empty-state">No conversations detected yet.</div>}
        </div>
      </section>
    </AppShell>
  );
}
