"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChannelIcon, StatusCheckIcon } from "@/components/channel-icons";
import type { ConnectedOAuthAccount, OAuthPlatform } from "@/lib/types";

type ChannelSpec = {
  id: string;
  name: string;
  loginUrl: string;
  mode: "oauth" | "extension";
  note: string;
};

const CHANNELS: ChannelSpec[] = [
  {
    id: "youtube",
    name: "YouTube",
    loginUrl: "https://accounts.google.com/",
    mode: "oauth",
    note: "Connect your YouTube channel once to publish replies in one click directly via official Google API.",
  },
  {
    id: "reddit",
    name: "Reddit",
    loginUrl: "https://www.reddit.com/login/",
    mode: "oauth",
    note: "Connect your Reddit account once to post 1-click replies directly to threads via official Reddit API.",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    loginUrl: "https://www.linkedin.com/login",
    mode: "extension",
    note: "Monitors LinkedIn keywords and posts 1-click comments from your signed-in Chrome session.",
  },
  {
    id: "facebook",
    name: "Facebook",
    loginUrl: "https://www.facebook.com/login/",
    mode: "extension",
    note: "Monitors Facebook posts and groups, and replies via your browser session.",
  },
  {
    id: "instagram",
    name: "Instagram",
    loginUrl: "https://www.instagram.com/accounts/login/",
    mode: "extension",
    note: "Monitors Instagram posts and reels, and posts comments from your Chrome login.",
  },
];

export function ChannelsManager({
  initialEnabledChannels,
  initialOAuthAccounts = [],
  oauthConfigured = { youtube: false, reddit: false },
  oauthBanner = null,
}: {
  initialEnabledChannels: string[];
  initialOAuthAccounts?: ConnectedOAuthAccount[];
  oauthConfigured?: { youtube: boolean; reddit: boolean };
  oauthBanner?: { kind: "success" | "error"; text: string } | null;
}) {
  const router = useRouter();
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [enabledChannels, setEnabledChannels] = useState<string[]>(initialEnabledChannels);
  const [oauthAccounts, setOAuthAccounts] = useState<ConnectedOAuthAccount[]>(initialOAuthAccounts);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [notice, setNotice] = useState(oauthBanner?.text ?? "");
  const [noticeKind, setNoticeKind] = useState<"success" | "error">(oauthBanner?.kind ?? "success");

  useEffect(() => {
    if (document.documentElement.dataset.scousiExtensionLoaded === "true") {
      setExtensionConnected(true);
    }

    function onReady() {
      setExtensionConnected(true);
    }

    function onMessage(event: MessageEvent) {
      if (event.data && event.data.type === "SCOUSI_PONG_EXTENSION") {
        setExtensionConnected(true);
      }
    }

    window.addEventListener("scousi-extension-ready", onReady);
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "SCOUSI_PING_EXTENSION" }, "*");

    return () => {
      window.removeEventListener("scousi-extension-ready", onReady);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  async function toggleChannel(channelId: string) {
    const isEnabled = enabledChannels.includes(channelId);
    const next = isEnabled
      ? enabledChannels.filter((c) => c !== channelId)
      : [...enabledChannels, channelId];
    setEnabledChannels(next);
    setSaving(true);
    setNotice("");
    try {
      const res = await fetch("/api/workspace/config", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabledChannels: next }),
      });
      if (!res.ok) throw new Error("Could not update channel settings");
      const label = CHANNELS.find((c) => c.id === channelId)?.name || channelId;
      setNoticeKind("success");
      setNotice(`${label} ${isEnabled ? "paused" : "enabled"} for this account.`);
      router.refresh();
    } catch (err) {
      setEnabledChannels(enabledChannels);
      setNoticeKind("error");
      setNotice(err instanceof Error ? err.message : "Failed to save channel change");
    } finally {
      setSaving(false);
    }
  }

  function openChannelLogin(channel: ChannelSpec) {
    window.open(channel.loginUrl, "_blank", "noopener,noreferrer");
    setNoticeKind("success");
    setNotice(
      `Opened ${channel.name} sign-in in a new tab. Stay signed in on this Chrome browser so Scousi Auto-Poster can publish replies in one click.`,
    );
  }

  async function disconnectOAuth(platform: OAuthPlatform) {
    setDisconnecting(platform);
    setNotice("");
    try {
      const res = await fetch(`/api/oauth/${platform}/disconnect`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not disconnect account");
      setOAuthAccounts((prev) => prev.filter((a) => a.platform !== platform));
      const label = CHANNELS.find((c) => c.id === platform)?.name || platform;
      setNoticeKind("success");
      setNotice(`${label} account disconnected.`);
      router.refresh();
    } catch (err) {
      setNoticeKind("error");
      setNotice(err instanceof Error ? err.message : "Could not disconnect account");
    } finally {
      setDisconnecting(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <section id="extension" className="card panel" style={{ display: "grid", gap: "16px" }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <div>
            <h2>Scousi Auto-Poster Chrome Extension</h2>
            <div className="small muted">
              Download and add the extension to Chrome once to enable 1-click posting on LinkedIn, Facebook, and Instagram. YouTube and Reddit connect directly below without the extension.
            </div>
          </div>
          <div className="actions">
            <span className={`badge ${extensionConnected ? "green" : "amber"}`}>
              {extensionConnected ? "Connected in Chrome" : "Not installed yet"}
            </span>
            <a href="/downloads/scousi-auto-poster.zip" download="scousi-auto-poster.zip" className="btn primary">
              Download Extension (.zip)
            </a>
          </div>
        </div>

        <div className="manual-post-box" style={{ marginTop: 0 }}>
          <strong style={{ display: "block", marginBottom: "8px", fontSize: "13.5px" }}>
            How to install in Google Chrome (30 seconds)
          </strong>
          <ol className="small" style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "5px", color: "var(--body)" }}>
            <li>Click <strong>Download Extension (.zip)</strong> above and unzip the folder on your computer.</li>
            <li>Open a new Chrome tab and go to <span className="code">chrome://extensions/</span>.</li>
            <li>Turn on <strong>Developer mode</strong> (toggle in the top-right corner).</li>
            <li>Click <strong>Load unpacked</strong> (top-left) and select the unzipped <span className="code">scousi-auto-poster</span> folder, then refresh this page.</li>
          </ol>
        </div>
      </section>

      {notice ? (
        <div className={noticeKind === "error" ? "notice ignored-banner" : "success-note"}>
          {notice}
        </div>
      ) : null}

      <div className="pilot-grid">
        {CHANNELS.map((ch) => {
          const isEnabled = enabledChannels.includes(ch.id);
          const isOAuth = ch.mode === "oauth";
          const connected = isOAuth
            ? oauthAccounts.find((a) => a.platform === ch.id)
            : undefined;
          const isConfigured = isOAuth
            ? Boolean(oauthConfigured[ch.id as OAuthPlatform])
            : true;

          return (
            <article className="card panel" key={ch.id} style={{ display: "grid", gap: "12px", alignContent: "space-between" }}>
              <div style={{ display: "grid", gap: "8px" }}>
                <div className="section-head" style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <ChannelIcon channel={ch.id} size={20} />
                    <h3>{ch.name}</h3>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {isOAuth && connected?.status === "connected" ? (
                      <>
                        <StatusCheckIcon active />
                        <span className="badge green">Connected</span>
                      </>
                    ) : isOAuth && connected?.status === "expired" ? (
                      <span className="badge amber">Reconnect needed</span>
                    ) : (
                      <>
                        <StatusCheckIcon active={isEnabled} />
                        <span className="small muted">{isEnabled ? "Enabled" : "Paused"}</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="small muted" style={{ margin: 0 }}>{ch.note}</p>
                {isOAuth && connected ? (
                  <div className="small" style={{ color: "var(--green)", fontWeight: 600 }}>
                    Account: {connected.account_handle || connected.account_name || ch.name}
                  </div>
                ) : isOAuth && !isConfigured ? (
                  <div className="small muted">
                    Official OAuth app keys pending in Netlify settings.
                  </div>
                ) : null}
              </div>

              <div className="actions">
                <button
                  type="button"
                  className={`btn small ${isEnabled ? "secondary" : "primary"}`}
                  disabled={saving}
                  onClick={() => toggleChannel(ch.id)}
                >
                  {isEnabled ? "Pause listening" : "Enable listening"}
                </button>
                {isOAuth ? (
                  isConfigured ? (
                    connected ? (
                      <>
                        <a href={`/api/oauth/${ch.id}/connect`} className="btn small secondary">
                          Reconnect {ch.name}
                        </a>
                        <button
                          type="button"
                          className="btn small secondary"
                          disabled={disconnecting === ch.id}
                          onClick={() => disconnectOAuth(ch.id as OAuthPlatform)}
                        >
                          {disconnecting === ch.id ? "Disconnecting..." : "Disconnect"}
                        </button>
                      </>
                    ) : (
                      <a href={`/api/oauth/${ch.id}/connect`} className="btn small primary">
                        Connect {ch.name}
                      </a>
                    )
                  ) : (
                    <span className="badge amber">OAuth keys pending</span>
                  )
                ) : (
                  <button
                    type="button"
                    className="btn small secondary"
                    onClick={() => openChannelLogin(ch)}
                  >
                    Sign in / Check login ↗
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <section className="card panel" style={{ display: "grid", gap: "10px" }}>
        <h2>How posting and account safety work</h2>
        <ul className="small" style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "6px", color: "var(--body)" }}>
          <li><strong>YouTube and Reddit:</strong> Connect your own account via official OAuth above so approved replies post directly in one click without needing the Chrome extension.</li>
          <li><strong>LinkedIn, Facebook, and Instagram:</strong> These platforms restrict third-party thread commenting via public APIs, so the Scousi Chrome Extension posts in one click using your active browser session rather than shared bot servers.</li>
          <li>Listening runs automatically from your keywords and hashtags—no social passwords are ever stored by Scousi.</li>
          <li>If you change a password or revoke access, click <strong>Reconnect</strong> or <strong>Sign in / Check login</strong> above to refresh your session.</li>
        </ul>
      </section>
    </div>
  );
}
