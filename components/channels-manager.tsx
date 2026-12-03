"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChannelIcon, StatusCheckIcon } from "@/components/channel-icons";

type ChannelSpec = {
  id: string;
  name: string;
  loginUrl: string;
  mode: "extension" | "manual";
  note: string;
};

const CHANNELS: ChannelSpec[] = [
  {
    id: "linkedin",
    name: "LinkedIn",
    loginUrl: "https://www.linkedin.com/login",
    mode: "extension",
    note: "Monitors LinkedIn keywords and posts 1-click comments from your signed-in Chrome session.",
  },
  {
    id: "x",
    name: "X",
    loginUrl: "https://x.com/i/flow/login",
    mode: "extension",
    note: "Monitors X posts and sends 1-click replies using your active browser session.",
  },
  {
    id: "reddit",
    name: "Reddit",
    loginUrl: "https://www.reddit.com/login/",
    mode: "extension",
    note: "Monitors subreddits and posts 1-click replies using your logged-in Reddit account.",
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
  {
    id: "youtube",
    name: "YouTube",
    loginUrl: "https://accounts.google.com/",
    mode: "manual",
    note: "Monitors video comments. Copy approved replies and post directly on YouTube.",
  },
];

export function ChannelsManager({
  initialEnabledChannels,
}: {
  initialEnabledChannels: string[];
}) {
  const router = useRouter();
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [enabledChannels, setEnabledChannels] = useState<string[]>(initialEnabledChannels);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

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
      setNotice(`${label} ${isEnabled ? "paused" : "enabled"} for this account.`);
      router.refresh();
    } catch (err) {
      setEnabledChannels(enabledChannels);
      setNotice(err instanceof Error ? err.message : "Failed to save channel change");
    } finally {
      setSaving(false);
    }
  }

  function openChannelLogin(channel: ChannelSpec) {
    window.open(channel.loginUrl, "_blank", "noopener,noreferrer");
    setNotice(
      `Opened ${channel.name} sign-in in a new tab. Stay signed in on this Chrome browser so Scousi Auto-Poster can publish replies in one click.`,
    );
  }

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <section id="extension" className="card panel" style={{ display: "grid", gap: "16px" }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <div>
            <h2>Scousi Auto-Poster Chrome Extension</h2>
            <div className="small muted">
              Download and add the extension to Chrome once so approved replies post in one click from your own social logins.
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

      {notice ? <div className="success-note">{notice}</div> : null}

      <div className="pilot-grid">
        {CHANNELS.map((ch) => {
          const isEnabled = enabledChannels.includes(ch.id);

          return (
            <article className="card panel" key={ch.id} style={{ display: "grid", gap: "12px", alignContent: "space-between" }}>
              <div style={{ display: "grid", gap: "8px" }}>
                <div className="section-head" style={{ marginBottom: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <ChannelIcon channel={ch.id} size={20} />
                    <h3>{ch.name}</h3>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <StatusCheckIcon active={isEnabled} />
                    <span className="small muted">{isEnabled ? "Enabled" : "Paused"}</span>
                  </div>
                </div>
                <p className="small muted" style={{ margin: 0 }}>{ch.note}</p>
              </div>

              <div className="actions">
                <button
                  type="button"
                  className={`btn small ${isEnabled ? "secondary" : "primary"}`}
                  disabled={saving}
                  onClick={() => toggleChannel(ch.id)}
                >
                  {isEnabled ? "Pause channel" : "Enable channel"}
                </button>
                <button
                  type="button"
                  className="btn small secondary"
                  onClick={() => openChannelLogin(ch)}
                >
                  Sign in / Check login ↗
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <section className="card panel" style={{ display: "grid", gap: "10px" }}>
        <h2>How posting &amp; account safety work</h2>
        <ul className="small" style={{ margin: 0, paddingLeft: "18px", display: "grid", gap: "6px", color: "var(--body)" }}>
          <li>Listening runs automatically from your keywords and hashtags—no social passwords are stored by Scousi.</li>
          <li>When you click <strong>Auto-Post</strong>, the Chrome extension publishes using your active browser login rather than shared bot servers.</li>
          <li>If you change a password or get signed out, click <strong>Sign in / Check login</strong> above to log back in on Chrome.</li>
        </ul>
      </section>
    </div>
  );
}
