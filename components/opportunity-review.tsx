"use client";

import { useState, useEffect, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ConnectedOAuthAccount, OpportunityView, OpportunityStatus } from "@/lib/types";
import { sentenceCase } from "@/lib/utils";

export function OpportunityReview({
  opportunity,
  nextOpportunityId,
  autoPostingEnabled = true,
  oauthAccount = null,
  oauthConfigured = false,
}: {
  opportunity: OpportunityView;
  nextOpportunityId: string | null;
  autoPostingEnabled?: boolean;
  oauthAccount?: ConnectedOAuthAccount | null;
  oauthConfigured?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(opportunity.draft?.body ?? "");
  const [status, setStatus] = useState<OpportunityStatus>(opportunity.status);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [extensionConnected, setExtensionConnected] = useState(false);

  const platform = opportunity.platform || "source";
  const platformLabel =
    platform === "facebook" ? "Facebook" :
    platform === "instagram" ? "Instagram" :
    platform === "youtube" ? "YouTube" :
    platform === "reddit" ? "Reddit" :
    platform === "x" ? "X" :
    platform === "linkedin" ? "LinkedIn" :
    "source";

  const isOAuthPlatform = platform === "youtube" || platform === "reddit";
  const oauthConnected = isOAuthPlatform && oauthAccount?.status === "connected";
  const isExtensionPlatform = ["facebook", "instagram", "linkedin"].includes(platform);
  const canDirectOAuthPost = autoPostingEnabled && oauthConnected && Boolean(opportunity.original_url);
  const canAutoPost = autoPostingEnabled && isExtensionPlatform && Boolean(opportunity.original_url);

  useEffect(() => {
    function checkExtension() {
      if (document.documentElement.dataset.scousiExtensionLoaded === "true") {
        setExtensionConnected(true);
      }
    }

    checkExtension();

    function handleExtensionReady() {
      setExtensionConnected(true);
    }

    function handleMessage(event: MessageEvent) {
      if (!event.data || typeof event.data !== "object") return;

      if (event.data.type === "SCOUSI_PONG_EXTENSION") {
        setExtensionConnected(true);
      }

      if (event.data.type === "SCOUSI_POST_RESULT" && event.data.opportunityId === opportunity.id) {
        setBusy(false);
        if (event.data.success) {
          update("posted", false);
          setMessage(`Posted to ${platformLabel} via Scousi Auto-Poster.`);
        } else {
          setMessage(`Extension posting notice: ${event.data.error || "Failed to post automatically"}`);
        }
      }
    }

    window.addEventListener("scousi-extension-ready", handleExtensionReady);
    window.addEventListener("message", handleMessage);

    window.postMessage({ type: "SCOUSI_PING_EXTENSION" }, "*");

    return () => {
      window.removeEventListener("scousi-extension-ready", handleExtensionReady);
      window.removeEventListener("message", handleMessage);
    };
  }, [opportunity.id, platformLabel]);

  async function update(nextStatus: OpportunityStatus, includeDraft = true) {
    setBusy(true); setMessage("");
    try {
      const body: Record<string, unknown> = { status: nextStatus };
      if (includeDraft) body.draft_body = draft;
      const res = await fetch(`/api/opportunities/${opportunity.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setStatus(nextStatus);
      setMessage(nextStatus === "posted" ? "Marked as posted." : "Saved successfully.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
    } finally { setBusy(false); }
  }

  async function autoPostToSocial() {
    if (!draft.trim() || !opportunity.original_url) return;
    setBusy(true);
    setMessage(`Sending comment to Chrome Extension to post on ${platformLabel}...`);

    if (status !== "approved") {
      try {
        const body: Record<string, unknown> = { status: "approved", draft_body: draft };
        const res = await fetch(`/api/opportunities/${opportunity.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (res.ok) setStatus("approved");
      } catch (e) {
        console.warn("Could not pre-approve draft before extension post:", e);
      }
    }

    window.postMessage({
      type: "SCOUSI_TRIGGER_POST",
      platform: opportunity.platform,
      opportunityId: opportunity.id,
      url: opportunity.original_url,
      text: draft,
    }, "*");

    setTimeout(() => {
      setBusy((current) => {
        if (current) {
          setMessage((prev) =>
            prev.startsWith("Sending")
              ? "If the extension did not open, download and load Scousi Auto-Poster from Connected Channels."
              : prev,
          );
        }
        return false;
      });
    }, 15000);
  }

  async function publishViaOAuth() {
    if (!draft.trim()) return;
    setBusy(true);
    setMessage(`Publishing reply to ${platformLabel} from your connected account...`);
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ opportunityId: opportunity.id, draftBody: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Could not publish to ${platformLabel}`);
      setStatus("posted");
      const asHandle = data.accountHandle ? ` as ${data.accountHandle}` : "";
      setMessage(`Posted live to ${platformLabel}${asHandle}.`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Could not publish to ${platformLabel}`);
    } finally {
      setBusy(false);
    }
  }

  async function promote() {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(`/api/opportunities/${opportunity.id}/promote`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create reply opportunity");
      setStatus("awaiting_review");
      setMessage("Marked as a reply opportunity. Write a manual reply below, then approve it.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
    } finally { setBusy(false); }
  }

  async function copyReply() {
    if (!draft.trim()) return;
    try {
      await navigator.clipboard.writeText(draft);
      setMessage("Reply copied to clipboard.");
    } catch {
      setMessage("Could not copy automatically. Please select and copy the reply manually.");
    }
  }

  async function copyAndOpenSource() {
    if (opportunity.original_url) window.open(opportunity.original_url, "_blank", "noopener,noreferrer");
    await copyReply();
  }

  function goToNextSuggestion() {
    router.push(nextOpportunityId ? `/opportunities/${nextOpportunityId}` : "/opportunities");
  }

  async function dismissAndNext() {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(`/api/opportunities/${opportunity.id}/dismiss`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not dismiss suggestion");
      goToNextSuggestion();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
      setBusy(false);
    }
  }

  async function toggleCompetitor(action: "flag" | "unflag") {
    setBusy(true); setMessage("");
    try {
      const res = await fetch(`/api/opportunities/${opportunity.id}/competitor`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update competitor status");
      if (action === "flag") {
        setStatus("competitor");
        setMessage("Flagged as competitor. Future posts from this poster will move to Competitors without drafting replies.");
      } else {
        setStatus("awaiting_review");
        setMessage("Removed competitor flag and moved back to review.");
      }
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (status === "competitor") {
    return (
      <div className="card panel">
        <div className="section-head">
          <h2>Commenting disabled</h2>
          <span className="badge dark">Competitor</span>
        </div>
        <p className="muted">
          Comments are disabled for competitor posts and Scousi will not draft responses for this poster. View all flagged competitor posts under Competitors.
        </p>
        <div className="actions">
          <button className="btn secondary" disabled={busy} onClick={() => toggleCompetitor("unflag")}>Remove competitor flag</button>
          <button className="btn secondary" disabled={busy} onClick={() => router.push("/competitors")}>Back to competitors</button>
          {opportunity.original_url ? <a className="btn secondary" href={opportunity.original_url} target="_blank" rel="noreferrer">View on {platformLabel} ↗</a> : null}
        </div>
        {message ? <p className="small muted">{message}</p> : null}
      </div>
    );
  }

  if (status === "ignored" && !draft.trim()) {
    return (
      <div className="card panel">
        <div className="section-head">
          <h2>No reply recommended</h2>
          <span className="badge red">Ignored</span>
        </div>
        <p className="muted">The AI did not queue this conversation, but you can override that decision. Overrides are saved in the activity history so we can use them to improve the rules later.</p>
        <div className="actions">
          <button className="btn primary" disabled={busy} onClick={promote}>Mark as reply opportunity</button>
          <button className="btn secondary" disabled={busy} onClick={() => toggleCompetitor("flag")}>Flag poster as competitor</button>
          <button className="btn danger" disabled={busy} onClick={dismissAndNext}>Dismiss and next</button>
          <button className="btn secondary" disabled={busy} onClick={goToNextSuggestion}>{nextOpportunityId ? "Next suggestion →" : "Back to queue"}</button>
          {opportunity.original_url ? <a className="btn secondary" href={opportunity.original_url} target="_blank" rel="noreferrer">View on {platformLabel} ↗</a> : null}
        </div>
        {message ? <p className="small muted">{message}</p> : null}
      </div>
    );
  }

  const approved = status === "approved";
  const posted = status === "posted";
  const manualBlank = status === "awaiting_review" && !opportunity.draft?.body;

  return (
    <div className="card panel">
      <div className="section-head">
        <div>
          <h2>
            {manualBlank ? "Write a manual reply" : "Suggested reply"}
            {isOAuthPlatform ? (
              oauthConnected ? (
                <span className="small" style={{ marginLeft: "10px", color: "var(--green)", fontWeight: 600 }}>
                  • Connected{oauthAccount?.account_handle ? ` (${oauthAccount.account_handle})` : ""}
                </span>
              ) : oauthConfigured ? (
                <Link href="/channels" className="small" style={{ marginLeft: "10px", fontWeight: 500 }}>
                  Connect {platformLabel} for 1-click posting →
                </Link>
              ) : null
            ) : extensionConnected ? (
              <span className="small" style={{ marginLeft: "10px", color: "var(--green)", fontWeight: 600 }}>• Extension connected</span>
            ) : null}
          </h2>
        </div>
        <span className={`badge ${approved || posted ? "green" : "blue"}`}>{sentenceCase(status)}</span>
      </div>
      <div className="field">
        <label className="label" htmlFor="draft">{approved || posted ? "Approved reply" : "Edit before approval"}</label>
        <textarea id="draft" value={draft} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setDraft(e.target.value)} />
      </div>

      {!approved && !posted ? (
        <div className="actions">
          {canDirectOAuthPost ? (
            <button
              className="btn primary"
              disabled={busy || !draft.trim()}
              onClick={publishViaOAuth}
              title={`Post reply directly to ${platformLabel} via connected account`}
            >
              Post to {platformLabel}
            </button>
          ) : canAutoPost ? (
            <button
              className="btn primary"
              disabled={busy || !draft.trim()}
              onClick={autoPostToSocial}
              title={`Post directly to ${platformLabel} via Chrome Extension`}
            >
              ⚡ Auto-Post to {platformLabel}
            </button>
          ) : null}
          <button className="btn success" disabled={busy || !draft.trim()} onClick={() => update("approved")}>Approve</button>
          <button className="btn secondary" disabled={busy || !draft.trim()} onClick={() => update("awaiting_review")}>Save edit</button>
          <button className="btn secondary" disabled={busy} onClick={() => toggleCompetitor("flag")}>Flag poster as competitor</button>
          <button className="btn danger" disabled={busy} onClick={() => update("rejected", false)}>Reject</button>
          <button className="btn danger" disabled={busy} onClick={dismissAndNext}>Dismiss and next</button>
          <button className="btn secondary" disabled={busy} onClick={goToNextSuggestion}>{nextOpportunityId ? "Next suggestion →" : "Back to queue"}</button>
          {opportunity.original_url ? <a className="btn secondary" href={opportunity.original_url} target="_blank" rel="noreferrer">View on {platformLabel} ↗</a> : null}
        </div>
      ) : null}

      {approved && !posted ? (
        <div className="manual-post-box">
          <div className="label">{platformLabel} posting</div>
          <p className="small muted">
            {canDirectOAuthPost
              ? `Publish directly to ${platformLabel} in one click from your connected account, or copy and paste manually.`
              : isOAuthPlatform && autoPostingEnabled && !oauthConnected
                ? oauthConfigured
                  ? `Connect your ${platformLabel} account on Connected Channels for 1-click posting, or copy and paste manually below.`
                  : `Copy the approved reply, open ${platformLabel}, post it, then mark it as posted.`
                : canAutoPost
                  ? `Post automatically with one click using the Chrome Extension, or copy and paste manually.`
                  : !autoPostingEnabled && (isOAuthPlatform || isExtensionPlatform)
                    ? `Review-first manual posting is active on your current plan. Copy the reply, open ${platformLabel}, post it, and mark as posted (or upgrade for 1-click Auto-Post).`
                    : `The final posting step is manual for ${platformLabel}. Copy the approved reply, open the conversation, post it, then mark it as posted.`}
          </p>
          <div className="actions">
            {canDirectOAuthPost ? (
              <button
                className="btn primary"
                disabled={busy || !draft.trim()}
                onClick={publishViaOAuth}
                title={`Post reply directly to ${platformLabel} via connected account`}
              >
                Post to {platformLabel}
              </button>
            ) : canAutoPost ? (
              <button
                className="btn primary"
                disabled={busy || !draft.trim()}
                onClick={autoPostToSocial}
                title={`Post directly to ${platformLabel} via Chrome Extension`}
              >
                ⚡ Auto-Post to {platformLabel}
              </button>
            ) : isOAuthPlatform && autoPostingEnabled && !oauthConnected && oauthConfigured ? (
              <Link href="/channels" className="btn primary">Connect {platformLabel} ↗</Link>
            ) : null}
            <button className="btn secondary" disabled={busy || !draft.trim()} onClick={copyReply}>Copy reply</button>
            {opportunity.original_url ? <button className="btn secondary" disabled={busy || !draft.trim()} onClick={copyAndOpenSource}>Copy + open {platformLabel}</button> : null}
            {opportunity.original_url ? <a className="btn secondary" href={opportunity.original_url} target="_blank" rel="noreferrer">Open {platformLabel} only ↗</a> : null}
            <button className="btn success" disabled={busy} onClick={() => update("posted", false)}>Mark as posted</button>
            <button className="btn secondary" disabled={busy} onClick={goToNextSuggestion}>{nextOpportunityId ? "Next suggestion →" : "Back to queue"}</button>
          </div>
        </div>
      ) : null}

      {posted ? (
        <div className="manual-post-box section-tight">
          <div className="label">Status: Posted to {platformLabel}</div>
          <p className="small muted">This opportunity has been posted.</p>
          <div className="actions" style={{ marginTop: "8px" }}>
            <button className="btn secondary" disabled={busy} onClick={() => update("awaiting_review", false)}>
              ↩ Move back to Review
            </button>
            {opportunity.original_url ? (
              <a className="btn secondary" href={opportunity.original_url} target="_blank" rel="noreferrer">
                View on {platformLabel} ↗
              </a>
            ) : null}
            <button className="btn secondary" disabled={busy} onClick={goToNextSuggestion}>
              {nextOpportunityId ? "Next suggestion →" : "Back to queue"}
            </button>
          </div>
        </div>
      ) : null}

      {message ? <p className="small muted">{message}</p> : null}
    </div>
  );
}
