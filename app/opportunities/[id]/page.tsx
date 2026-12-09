import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { OpportunityReview } from "@/components/opportunity-review";
import { ThreadContext } from "@/components/thread-context";
import { UserAvatar } from "@/components/user-avatar";
import { requirePageSession } from "@/lib/auth";
import { listConnectedOAuthAccounts } from "@/lib/oauth/accounts";
import { getActiveOrganization, getNextOpportunityId, getOpportunity } from "@/lib/repository";
import { hasRedditOAuth, hasYouTubeOAuth } from "@/lib/runtime";
import { formatCount, formatPlatformName, relativeTime, sentenceCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

function ignoredLabel(reason?: string | null, aiReason?: string | null) {
  if (reason === "thread_context_only") return "Thread context only";
  if (reason === "manual_dismissed") return "Dismissed by reviewer";
  const text = (aiReason || "").toLowerCase();
  if (text.includes("culture") || text.includes("history")) return "Culture/history only";
  if (text.includes("sensitive") || text.includes("griev")) return "Sensitive topic";
  if (text.includes("promotion") || text.includes("forced")) return "Promotion would be forced";
  return "AI did not recommend a reply";
}

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageSession();
  const { id } = await params;
  const [o, nextOpportunityId, activeOrg] = await Promise.all([
    getOpportunity(id),
    getNextOpportunityId(id),
    getActiveOrganization(),
  ]);
  const oauthAccounts = await listConnectedOAuthAccounts(activeOrg.id);
  const autoPostingEnabled = activeOrg.auto_posting_enabled ?? activeOrg.plan !== "starter";
  const oauthAccount =
    o && (o.platform === "youtube" || o.platform === "reddit")
      ? oauthAccounts.find((a) => a.platform === o.platform) ?? null
      : null;
  const oauthConfigured =
    o?.platform === "youtube"
      ? hasYouTubeOAuth()
      : o?.platform === "reddit"
        ? hasRedditOAuth()
        : false;
  if (!o) notFound();
  const authorLabel = o.author
    ? o.platform === "reddit"
      ? `u/${o.author.replace(/^u\//, "")}`
      : o.platform === "instagram" || o.platform === "x"
        ? `@${o.author.replace(/^@/, "")}`
        : o.author
    : "Unknown user";

  const sourceLinkLabel =
    o.platform === "youtube" ? "View YouTube comment ↗" :
    o.platform === "reddit" ? "View full Reddit thread ↗" :
    o.platform === "facebook" ? "View Facebook post ↗" :
    o.platform === "instagram" ? "View Instagram post ↗" :
    o.platform === "x" ? "View post on X ↗" :
    o.platform === "linkedin" ? "View LinkedIn post ↗" :
    "View source ↗";

  const platformLabel = formatPlatformName(o.platform);
  const likes = o.engagement?.likes ?? null;
  const comments = o.engagement?.comments ?? null;
  const engagementSummary =
    likes !== null || comments !== null
      ? [
          likes !== null ? `${formatCount(likes)} ${likes === 1 ? "like" : "likes"}` : null,
          comments !== null ? `${formatCount(comments)} ${comments === 1 ? "comment" : "comments"}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>{o.status === "competitor" ? "Competitor post" : "Review opportunity"}</h1>
          <div className="review-author-row">
            <UserAvatar author={o.author} avatarUrl={o.author_avatar_url} size="md" />
            <div>
              <strong>{authorLabel}</strong>
              <div className="small muted">
                {platformLabel} • {o.community ?? "Public conversation"} • {o.relativeTime}
                {engagementSummary ? ` • ${engagementSummary}` : ""}
              </div>
            </div>
          </div>
        </div>
        <div className="actions">
          {o.original_url ? <a className="btn secondary" href={o.original_url} target="_blank" rel="noreferrer">{sourceLinkLabel}</a> : null}
          <Link className="btn primary" href={nextOpportunityId ? `/opportunities/${nextOpportunityId}` : "/opportunities"}>
            {nextOpportunityId ? "Next suggestion →" : "Back to queue"}
          </Link>
        </div>
      </div>

      {o.status === "competitor" ? (
        <div className="notice ignored-banner"><strong>Flagged competitor post:</strong> Commenting and reply drafting are disabled for this poster.</div>
      ) : null}

      {o.status === "ignored" ? (
        <div className="notice ignored-banner"><strong>AI did not queue a reply:</strong> {ignoredLabel(o.suppression_reason, o.classification?.reason)}. A reviewer can override this decision from the reply panel.</div>
      ) : null}

      <div className="review-layout section">
        <div className="review-main">
          <div className="card panel">
            <h2>{o.title || "Conversation"}</h2>
            <p className="quote">{o.content}</p>
          </div>

          <OpportunityReview
            opportunity={o}
            nextOpportunityId={nextOpportunityId}
            autoPostingEnabled={autoPostingEnabled}
            oauthAccount={oauthAccount}
            oauthConfigured={oauthConfigured}
          />
        </div>

        <aside className="review-details">
          <div className="card panel">
            <h2>Why this was selected</h2>
            <div className="divider" />
            <div className="field"><div className="label">Matched filter</div><div className="value">{o.matched_filter || "-"}</div></div>
            {engagementSummary ? <div className="field"><div className="label">Original post engagement</div><div className="value">{engagementSummary}</div></div> : null}
            <div className="field"><div className="label">AI reason</div><div>{o.classification?.reason || "Not classified yet"}</div></div>
            <div className="field"><div className="label">Intent</div><div className="value">{sentenceCase(o.classification?.intent) || "-"}</div></div>
            <div className="field"><div className="label">Response mode</div><div className="value">{sentenceCase(o.classification?.response_mode) || "-"}</div></div>
            <div className="field"><div className="label">Recommended resources</div><div className="value">{o.products?.length ? o.products.map((p) => p.name).join(" + ") : "None"}</div></div>
            <div className="field"><div className="label">Relevance / classifier confidence</div><div className="value">{o.classification ? `${o.classification.relevance_score}/5 • ${Math.round(o.classification.confidence * 100)}%` : "-"}</div></div>
            <div className="field"><div className="label">Direct-answer confidence</div><div className="value">{o.classification ? `${Math.round(o.classification.answer_confidence * 100)}%` : "-"}</div></div>
          </div>

          {o.thread_items?.length ? <ThreadContext items={o.thread_items} currentId={o.id} platform={o.platform} /> : null}

          <section className="card panel section">
            <div className="section-head"><h2>Activity</h2></div>
            <div className="timeline">
              {o.activity?.length ? o.activity.map((item) => (
                <div className="timeline-item" key={item.id}>
                  <div className="timeline-dot" />
                  <div>
                    <div className="timeline-head"><strong>{item.label}</strong><span>{relativeTime(item.created_at)}</span></div>
                    {item.detail ? <div className="small muted timeline-detail">{item.detail}</div> : null}
                  </div>
                </div>
              )) : <div className="muted">No activity recorded yet.</div>}
            </div>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
