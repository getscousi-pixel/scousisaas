import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { StatCard } from "@/components/stat-card";
import { getAdminBusinessMetrics, PLAN_PRICE_AUD } from "@/lib/admin-kpis";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization } from "@/lib/repository";
import { titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

export default async function WorkspacesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePageSession({ adminOnly: true });
  const params = await searchParams;
  const filterStatus = ["active", "trial", "inactive"].includes(params.status || "") ? params.status! : "all";

  const [metrics, activeOrg] = await Promise.all([
    getAdminBusinessMetrics(),
    getActiveOrganization(),
  ]);

  const filteredOrgs =
    filterStatus === "all"
      ? metrics.organizations
      : metrics.organizations.filter((org) => org.status === filterStatus);

  const filterTabs = [
    { key: "all", label: `All (${metrics.totalAccounts})`, href: "/workspaces" },
    { key: "active", label: `Active (${metrics.activePayingCount})`, href: "/workspaces?status=active" },
    { key: "trial", label: `14-day trials (${metrics.trialCount})`, href: "/workspaces?status=trial" },
    { key: "inactive", label: `Cancelled (${metrics.inactiveCount})`, href: "/workspaces?status=inactive" },
  ];

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Client Accounts and Billing</h1>
          <div className="muted">
            Customer subscriptions, trials, and WooCommerce payment status across Scousi.
          </div>
        </div>
        <div className="actions">
          <Link href="/settings" className="btn secondary">Tech diagnostics</Link>
          <Link href="/onboarding" className="btn primary">+ Add client account</Link>
        </div>
      </div>

      <div className="grid-stats-5">
        <StatCard
          label="Active paying"
          value={metrics.activePayingCount}
          hint={`${metrics.planBreakdown.starter} Starter · ${metrics.planBreakdown.growth} Growth · ${metrics.planBreakdown.pro} Pro`}
          href="/workspaces?status=active"
        />
        <StatCard
          label="Monthly recurring (MRR)"
          value={`$${metrics.activeMrrAud.toLocaleString("en-AU")}`}
          hint={`${metrics.wooLinkedActiveCount} WooCommerce-billed (AUD)`}
        />
        <StatCard
          label="Active 14-day trials"
          value={metrics.trialCount}
          hint={
            metrics.trialConversionRate !== null
              ? `${metrics.trialConversionRate}% paid retention · $${metrics.pendingTrialMrrAud}/mo pipeline`
              : `$${metrics.pendingTrialMrrAud}/mo trial pipeline`
          }
          href="/workspaces?status=trial"
        />
        <StatCard
          label="New signups (7 days)"
          value={metrics.newLast7Days}
          hint={`${metrics.newLast30Days} joined in last 30 days`}
        />
        <StatCard
          label="Cancelled / inactive"
          value={metrics.inactiveCount}
          hint={`${metrics.totalAccounts} total accounts`}
          href="/workspaces?status=inactive"
        />
      </div>

      <div className="filter-tabs" style={{ marginBottom: "16px" }}>
        {filterTabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`filter-tab ${filterStatus === tab.key ? "active" : ""}`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="card panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Plan and Price</th>
              <th>Status</th>
              <th>Billing Email</th>
              <th>WooCommerce</th>
              <th>Joined</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrgs.length ? (
              filteredOrgs.map((org) => {
                const isCurrent = org.id === activeOrg.id || org.slug === activeOrg.slug;
                const price = PLAN_PRICE_AUD[org.plan] ?? 0;
                const statusBadge =
                  org.status === "active"
                    ? "green"
                    : org.status === "trial"
                      ? "amber"
                      : "red";

                return (
                  <tr key={org.id}>
                    <td>
                      <div style={{ display: "grid", gap: "3px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <strong>{org.name}</strong>
                          {isCurrent ? <span className="badge lime">Selected</span> : null}
                        </div>
                        {org.website ? (
                          <a href={org.website} target="_blank" rel="noreferrer" className="small link">
                            {org.website.replace(/^https?:\/\//i, "")} ↗
                          </a>
                        ) : (
                          <span className="small muted">{org.slug}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "grid", gap: "2px" }}>
                        <span className="badge dark" style={{ width: "fit-content" }}>
                          {titleCase(org.plan)} · ${price}/mo
                        </span>
                        <span className="small muted">
                          {org.auto_posting_enabled === false || org.plan === "starter"
                            ? "Review-first only"
                            : "Auto-post eligible"}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${statusBadge}`}>{titleCase(org.status)}</span>
                    </td>
                    <td>
                      <span className="small">{org.billing_email || "Complimentary / Pilot"}</span>
                    </td>
                    <td>
                      <div className="small" style={{ display: "grid", gap: "2px" }}>
                        <span>{org.woocommerce_order_id ? `Order #${org.woocommerce_order_id}` : "Direct setup"}</span>
                        {org.woocommerce_subscription_id ? (
                          <span className="muted">Sub #{org.woocommerce_subscription_id}</span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <span className="small muted">{formatShortDate(org.created_at)}</span>
                    </td>
                    <td>
                      <div className="actions">
                        {org.status !== "active" ? (
                          <form action="/api/workspaces/status" method="POST">
                            <input type="hidden" name="id" value={org.id} />
                            <input type="hidden" name="status" value="active" />
                            <button type="submit" className="btn primary small">Activate</button>
                          </form>
                        ) : (
                          <form action="/api/workspaces/status" method="POST">
                            <input type="hidden" name="id" value={org.id} />
                            <input type="hidden" name="status" value="inactive" />
                            <button type="submit" className="btn secondary small">Pause</button>
                          </form>
                        )}
                        {isCurrent ? (
                          <Link href="/dashboard" className="btn secondary small">Dashboard →</Link>
                        ) : (
                          <form action="/api/workspaces/switch" method="POST">
                            <input type="hidden" name="slug" value={org.slug} />
                            <button type="submit" className="btn secondary small">Inspect</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="muted">
                  No customer accounts match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
