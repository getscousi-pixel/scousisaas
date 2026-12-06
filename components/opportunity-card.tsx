import Link from "next/link";
import { UserAvatar } from "@/components/user-avatar";
import type { OpportunityView } from "@/lib/types";
import { formatCount, sentenceCase, statusClass } from "@/lib/utils";

function ignoredReason(opportunity: OpportunityView) {
  if (opportunity.suppression_reason === "thread_context_only") return "Thread context only";
  if (opportunity.status === "ignored") {
    const reason = opportunity.classification?.reason?.toLowerCase() || "";
    if (reason.includes("sensitive") || reason.includes("emergency") || reason.includes("patient")) return "Sensitive clinical / patient topic";
    if (reason.includes("forced") || reason.includes("promotion")) return "Promotion would be forced";
    if (reason.includes("unrelated") || reason.includes("not relevant")) return "Low clinical / practice relevance";
    return opportunity.classification?.reason || "AI filtered out (low relevance)";
  }
  return null;
}

export function OpportunityCard({ opportunity }: { opportunity: OpportunityView }) {
  const reason = ignoredReason(opportunity);
  const isCompetitor = opportunity.status === "competitor";
  const platform = opportunity.platform ? opportunity.platform.charAt(0).toUpperCase() + opportunity.platform.slice(1) : "Source";
  const authorLabel = opportunity.author
    ? opportunity.platform === "reddit"
      ? `u/${opportunity.author.replace(/^u\//, "")}`
      : opportunity.platform === "instagram" || opportunity.platform === "x"
        ? `@${opportunity.author.replace(/^@/, "")}`
        : opportunity.author
    : "Unknown user";

  const sourceLinkText =
    opportunity.platform === "youtube" ? "View YouTube comment ↗" :
    opportunity.platform === "reddit" ? "View Reddit thread ↗" :
    opportunity.platform === "facebook" ? "View Facebook post ↗" :
    opportunity.platform === "instagram" ? "View Instagram post ↗" :
    opportunity.platform === "x" ? "View post on X ↗" :
    opportunity.platform === "linkedin" ? "View LinkedIn post ↗" :
    "View source ↗";

  const likes = opportunity.engagement?.likes ?? null;
  const comments = opportunity.engagement?.comments ?? null;
  const hasEngagement = likes !== null || comments !== null;

  return (
    <article className="card opportunity">
      <div className="opp-top">
        <div className="meta">
          <strong>{platform}</strong>
          <span>•</span>
          <span>{opportunity.community || "Public conversation"}</span>
          <span>•</span>
          <span>{opportunity.relativeTime}</span>
          {opportunity.thread_key ? <span className="thread-pill">Thread grouped</span> : null}
        </div>
        <span className={`badge ${statusClass(opportunity.status)}`}>{sentenceCase(opportunity.status)}</span>
      </div>

      <div className="opp-title">{opportunity.title || "Conversation opportunity"}</div>
      <p className="opp-content">{opportunity.content}</p>

      {reason ? <div className="ignored-reason"><strong>AI decision:</strong> {reason}. You can override this from the review screen.</div> : null}

      <div className="opp-footer">
        <div className="meta">
          <span className="author-chip"><UserAvatar author={opportunity.author} avatarUrl={opportunity.author_avatar_url} /><span>{authorLabel}</span></span>
          {hasEngagement ? (
            <span>
              {likes !== null ? `${formatCount(likes)} ${likes === 1 ? "like" : "likes"}` : ""}
              {likes !== null && comments !== null ? " · " : ""}
              {comments !== null ? `${formatCount(comments)} ${comments === 1 ? "comment" : "comments"}` : ""}
            </span>
          ) : null}
          {!isCompetitor ? (
            <>
              <span className="score">Score {opportunity.classification?.relevance_score ?? "-"}/5</span>
              {opportunity.classification?.intent ? <span>Intent: {sentenceCase(opportunity.classification.intent)}</span> : null}
              {opportunity.classification?.response_mode ? <span>Mode: {sentenceCase(opportunity.classification.response_mode)}</span> : null}
              {opportunity.products?.length ? <span>Route: {opportunity.products.map((p) => p.name).join(" + ")}</span> : null}
            </>
          ) : (
            <span className="muted">Comments disabled for competitor posts</span>
          )}
        </div>
        <div className="card-links">
          {opportunity.original_url ? <a className="link" href={opportunity.original_url} target="_blank" rel="noreferrer">{sourceLinkText}</a> : null}
          <Link className="link" href={`/opportunities/${opportunity.id}`}>{isCompetitor ? "View post →" : "Review →"}</Link>
        </div>
      </div>
    </article>
  );
}
