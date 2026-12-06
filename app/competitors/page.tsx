import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { OpportunityCard } from "@/components/opportunity-card";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, getFlaggedCompetitorAuthors, listOpportunities } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function CompetitorsPage() {
  await requirePageSession();
  const activeOrg = await getActiveOrganization();
  const [allOpportunities, flaggedAuthors] = await Promise.all([
    listOpportunities({ organizationId: activeOrg.id }),
    getFlaggedCompetitorAuthors(activeOrg.id),
  ]);

  const competitorPosts = allOpportunities.filter((o) => o.status === "competitor");

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Competitors</h1>
          <div className="muted">
            Posts from flagged competitors are kept here for visibility with reply drafting and commenting disabled.
          </div>
        </div>
        <div className="actions">
          <Link href="/opportunities" className="btn secondary">Back to opportunities</Link>
        </div>
      </div>

      {flaggedAuthors.length ? (
        <section className="card panel" style={{ marginBottom: "18px", display: "grid", gap: "10px" }}>
          <div className="section-head" style={{ marginBottom: 0 }}>
            <h2>Flagged competitor posters ({flaggedAuthors.length})</h2>
            <span className="small muted">New posts from these posters automatically move here without drafting replies</span>
          </div>
          <div className="actions">
            {flaggedAuthors.map((author) => (
              <form
                key={author}
                action="/api/workspace/competitors"
                method="POST"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <input type="hidden" name="author" value={author} />
                <span className="keyword-chip" style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <span>{author}</span>
                  <button
                    type="submit"
                    title={`Stop auto-flagging ${author}`}
                    style={{
                      background: "transparent",
                      border: 0,
                      color: "var(--muted)",
                      fontWeight: 700,
                      padding: 0,
                      cursor: "pointer",
                    }}
                  >
                    ✕
                  </button>
                </span>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      <div className="list">
        {competitorPosts.length ? (
          competitorPosts.map((o) => <OpportunityCard key={o.id} opportunity={o} />)
        ) : (
          <div className="card empty-state">
            No competitor posts flagged yet. Open any post in Opportunities and click Flag poster as competitor to move it here.
          </div>
        )}
      </div>
    </AppShell>
  );
}
