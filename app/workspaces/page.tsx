import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, listOrganizations } from "@/lib/repository";
import { isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import { titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function WorkspacesPage() {
  await requirePageSession({ adminOnly: true });
  const [organizations, activeOrg] = await Promise.all([
    listOrganizations(),
    getActiveOrganization(),
  ]);

  const productCounts = new Map<string, number>();
  const oppCounts = new Map<string, number>();
  if (isLiveMode()) {
    const supabase = createAdminClient();
    const [{ data: prods }, { data: opps }] = await Promise.all([
      supabase.from("products").select("organization_id").eq("active", true),
      supabase.from("opportunities").select("organization_id"),
    ]);
    for (const p of prods ?? []) {
      productCounts.set(p.organization_id, (productCounts.get(p.organization_id) ?? 0) + 1);
    }
    for (const o of opps ?? []) {
      oppCounts.set(o.organization_id, (oppCounts.get(o.organization_id) ?? 0) + 1);
    }
  }

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Client Accounts</h1>
          <div className="muted">
            Admin view of customer licences. Paying customers only see their own account.
          </div>
        </div>
        <div className="actions">
          <Link href="/onboarding" className="btn primary">+ Add client account</Link>
        </div>
      </div>

      <div className="list">
        {organizations.map((org) => {
          const isCurrent = org.id === activeOrg.id || org.slug === activeOrg.slug;
          const prodCount = productCounts.get(org.id) ?? 0;
          const oppCount = oppCounts.get(org.id) ?? 0;

          return (
            <article className="card panel" key={org.id} style={{ display: "grid", gap: "16px" }}>
              <div className="section-head" style={{ marginBottom: 0 }}>
                <div>
                  <div className="meta" style={{ marginBottom: "4px" }}>
                    {isCurrent ? <span className="badge lime">Selected</span> : null}
                    <span className="badge dark">{titleCase(org.plan)}</span>
                    <span className={`badge ${org.status === "active" ? "green" : "amber"}`}>{titleCase(org.status)}</span>
                  </div>
                  <h2 style={{ fontSize: "20px" }}>{org.name}</h2>
                  {org.website ? (
                    <a href={org.website} target="_blank" rel="noreferrer" className="link">
                      {org.website} ↗
                    </a>
                  ) : null}
                </div>
                <div className="actions">
                  {org.status === "trial" ? (
                    <form action="/api/workspaces/status" method="POST">
                      <input type="hidden" name="id" value={org.id} />
                      <input type="hidden" name="status" value="active" />
                      <button type="submit" className="btn primary small">Activate licence</button>
                    </form>
                  ) : null}
                  {isCurrent ? (
                    <>
                      <Link href="/brand" className="btn primary small">Edit keywords &amp; products</Link>
                      <Link href="/dashboard" className="btn secondary small">View dashboard →</Link>
                    </>
                  ) : (
                    <form action="/api/workspaces/switch" method="POST">
                      <input type="hidden" name="slug" value={org.slug} />
                      <button type="submit" className="btn secondary small">Open account</button>
                    </form>
                  )}
                </div>
              </div>

              {org.description ? <p className="opp-content">{org.description}</p> : null}

              <div className="form-grid-2">
                <div className="pilot-card">
                  <span className="label">Offer or value proposition</span>
                  <span className="small">{org.offer || "Configured during onboarding"}</span>
                </div>
                <div className="pilot-card">
                  <span className="label">Account summary</span>
                  <span className="small">
                    {prodCount} active products • {oppCount} opportunities
                  </span>
                </div>
              </div>

              <div className="form-grid-2">
                <div>
                  <div className="label">Target keywords ({org.keywords?.length ?? 0})</div>
                  <div className="keyword-chips">
                    {org.keywords?.length ? (
                      org.keywords.map((kw) => <span className="keyword-chip" key={kw}>{kw}</span>)
                    ) : (
                      <span className="small muted">No keywords added</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="label">Competitors ({org.competitors?.length ?? 0})</div>
                  <div className="keyword-chips">
                    {org.competitors?.length ? (
                      org.competitors.map((comp) => <span className="keyword-chip" key={comp}>{comp}</span>)
                    ) : (
                      <span className="small muted">No competitors added</span>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
