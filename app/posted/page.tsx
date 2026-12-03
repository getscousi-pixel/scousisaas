import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ChannelIcon } from "@/components/channel-icons";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, listOpportunities } from "@/lib/repository";
import { statusClass, titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PostedPage() {
  await requirePageSession();
  const activeOrg = await getActiveOrganization();
  const opportunities = await listOpportunities({ organizationId: activeOrg.id });

  const logItems = opportunities
    .filter((o) => o.status === "posted" || o.status === "approved")
    .sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime());

  const postedCount = logItems.filter((o) => o.status === "posted").length;
  const approvedCount = logItems.filter((o) => o.status === "approved").length;

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Posted &amp; Approved Log</h1>
          <div className="muted">Track replies approved for posting and replies already published to social channels.</div>
        </div>
        <div className="actions">
          <span className="badge green">{postedCount} Posted</span>
          <span className="badge blue">{approvedCount} Approved</span>
          <Link href="/opportunities?status=awaiting_review" className="btn primary">Review queue</Link>
        </div>
      </div>

      <div className="list">
        {logItems.length ? (
          logItems.map((item) => (
            <article className="card opportunity" key={item.id}>
              <div className="opp-top">
                <div className="meta">
                  <ChannelIcon channel={item.platform} size={16} />
                  <strong>{titleCase(item.platform)}</strong>
                  <span>•</span>
                  <span>{item.community || "Public thread"}</span>
                  <span>•</span>
                  <span>{item.relativeTime}</span>
                </div>
                <span className={`badge ${statusClass(item.status)}`}>{titleCase(item.status)}</span>
              </div>

              <div className="opp-title">{item.title || "Conversation reply"}</div>
              {item.draft?.body ? (
                <p className="quote" style={{ margin: "8px 0" }}>{item.draft.body}</p>
              ) : null}

              <div className="opp-footer">
                <div className="meta">
                  {item.products?.length ? <span>Product: {item.products.map((p) => p.name).join(", ")}</span> : null}
                </div>
                <div className="card-links">
                  {item.original_url ? (
                    <a className="link" href={item.original_url} target="_blank" rel="noreferrer">View thread ↗</a>
                  ) : null}
                  <Link className="link" href={`/opportunities/${item.id}`}>Open details →</Link>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="card empty-state">
            No approved or posted replies yet. Review conversations in your queue to approve and post replies.
          </div>
        )}
      </div>
    </AppShell>
  );
}
