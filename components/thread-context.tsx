"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserAvatar } from "@/components/user-avatar";
import type { ThreadItem } from "@/lib/types";

export function ThreadContext({ items, currentId, platform }: { items: ThreadItem[]; currentId: string; platform: string }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const platformLabel =
    platform === "facebook" ? "Facebook" :
    platform === "instagram" ? "Instagram" :
    platform === "youtube" ? "YouTube" :
    platform === "reddit" ? "Reddit" :
    platform === "x" ? "X" :
    platform === "linkedin" ? "LinkedIn" :
    "source";

  async function promote(id: string) {
    setBusyId(id);
    setMessage("");
    try {
      const res = await fetch(`/api/opportunities/${id}/promote`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create reply opportunity");
      setMessage("Marked as a reply opportunity. It is now available for a manual reply.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusyId(null);
    }
  }

  const threadTitle =
    platform === "youtube" ? "YouTube comment thread" :
    platform === "facebook" ? "Facebook post and comments" :
    platform === "instagram" ? "Instagram post and comments" :
    "Original post and relevant comments";

  const rootBadge =
    platform === "youtube" ? "Top-level comment" :
    platform === "facebook" ? "Main post" :
    platform === "instagram" ? "Caption" :
    "Original post";

  const childBadge =
    platform === "youtube" ? "Reply" :
    platform === "facebook" ? "Comment" :
    platform === "instagram" ? "Comment" :
    "Comment";

  return (
    <section className="card panel section">
      <div className="section-head">
        <h2>{threadTitle}</h2>
        <span className="badge blue">{items.length} item{items.length === 1 ? "" : "s"}</span>
      </div>
      <p className="small muted thread-guidance">Default approach: reply once to the main conversation. Promote a nested item only when it asks a distinct question that deserves its own response.</p>
      <div className="thread-list">
        {items.map((item) => {
          const isCurrent = item.id === currentId;
          const isContextOnly = item.suppression_reason === "thread_context_only";
          const canPromote = !isCurrent && isContextOnly;
          const authorFormatted = item.author
            ? platform === "reddit" ? `u/${item.author.replace(/^u\//, "")}`
            : platform === "instagram" || platform === "x" ? `@${item.author.replace(/^@/, "")}`
            : item.author
            : "Unknown user";

          return (
            <div className={`thread-item ${item.is_thread_root ? "root" : "comment"}`} key={item.id}>
              <div className="thread-avatar"><UserAvatar author={item.author} avatarUrl={item.author_avatar_url} size="md" /></div>
              <div className="thread-body">
                <div className="thread-meta-row">
                  <div><strong>{authorFormatted}</strong><span> • {item.relativeTime}</span></div>
                  <span className={`badge ${item.is_thread_root ? "blue" : ""}`}>{item.is_thread_root ? rootBadge : childBadge}</span>
                </div>
                <div className="thread-content">{item.content}</div>
                <div className="actions compact">
                  {item.original_url ? <a className="link" href={item.original_url} target="_blank" rel="noreferrer">Open on {platformLabel} ↗</a> : null}
                  {canPromote ? <button className="text-button" disabled={busyId === item.id} onClick={() => promote(item.id)}>{busyId === item.id ? "Adding..." : "Make reply opportunity"}</button> : null}
                  {!isCurrent && !isContextOnly ? <a className="link" href={`/opportunities/${item.id}`}>Review reply →</a> : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {message ? <p className="small muted section-tight">{message}</p> : null}
    </section>
  );
}
