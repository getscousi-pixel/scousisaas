"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BRAND_VOICE_PRESETS, getBrandVoicePreset } from "@/lib/brand-voices";
import type { Organization, OrganizationPlan } from "@/lib/types";
import { titleCase } from "@/lib/utils";

type OnboardingDraft = {
  brandName: string;
  website: string;
  plan: OrganizationPlan;
  brandVoicePreset: string;
  description: string;
  offer: string;
  keywords: string;
  competitors: string;
};

const emptyForm: OnboardingDraft = {
  brandName: "",
  website: "",
  plan: "growth",
  brandVoicePreset: "friendly_conversational",
  description: "",
  offer: "",
  keywords: "",
  competitors: "",
};

const sampleClient: OnboardingDraft = {
  brandName: "BrightSmile Dental AI",
  website: "https://brightsmiledental.com.au",
  plan: "growth",
  brandVoicePreset: "empathetic_supportive",
  description: "24/7 AI patient receptionist and recall booking assistant for multi-chair Australian dental practices.",
  offer: "Book a complimentary 7-day missed-call audit for your dental clinic.",
  keywords: "dental practice software Australia, missed dental calls, dental receptionist burnout, patient recall automation",
  competitors: "Dentally, Exact, Cliniko",
};

function parseTags(value: string) {
  return value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function OnboardingForm() {
  const router = useRouter();
  const [form, setForm] = useState<OnboardingDraft>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");
  const [createdOrg, setCreatedOrg] = useState<Organization | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState("");

  const keywordTags = parseTags(form.keywords);
  const competitorTags = parseTags(form.competitors);
  const selectedVoice = getBrandVoicePreset(form.brandVoicePreset);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.brandName.trim() || !form.website.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          brandName: form.brandName,
          website: form.website,
          plan: form.plan,
          brandVoicePreset: form.brandVoicePreset,
          description: form.description,
          offer: form.offer,
          keywords: keywordTags,
          competitors: competitorTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit onboarding request");
      setCreatedOrg(data.organization);
      setConfirmationMessage(
        data.confirmationMessage ||
          "Our team is researching and fine-tuning your custom listening filters. Your dashboard will be live within 24 hours.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function switchAndNavigate(path: string) {
    if (!createdOrg) return;
    setSwitching(true);
    try {
      await fetch("/api/workspaces/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: createdOrg.slug }),
      });
      router.push(path);
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  if (createdOrg) {
    const submittedKeywords = createdOrg.keywords ?? [];
    const submittedCompetitors = createdOrg.competitors ?? [];

    return (
      <div className="card panel" style={{ display: "grid", gap: "18px" }}>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <div className="actions">
            <span className="badge lime">Saved • {titleCase(createdOrg.status)}</span>
          </div>
          <span className="badge dark">{titleCase(createdOrg.plan)} plan</span>
        </div>

        <div className="success-note" style={{ background: "var(--accent-soft)", borderColor: "#bddb84", padding: "18px" }}>
          <strong style={{ fontSize: "16px", display: "block", marginBottom: "6px" }}>
            Thank you, {createdOrg.name}!
          </strong>
          {confirmationMessage}
        </div>

        <div className="form-grid-2">
          <div className="pilot-card">
            <span className="label">Account Details</span>
            <strong>{createdOrg.name}</strong>
            <span className="small muted">{createdOrg.website}</span>
            <p className="small" style={{ margin: "4px 0 0" }}>{createdOrg.description || "No short description entered."}</p>
          </div>
          <div className="pilot-card">
            <span className="label">Brand Voice &amp; Offer</span>
            <strong>{selectedVoice.label}</strong>
            <p className="small" style={{ margin: "2px 0 0" }}>{createdOrg.offer || "No offer entered."}</p>
          </div>
        </div>

        <div>
          <div className="label">Target Keywords &amp; Queries ({submittedKeywords.length})</div>
          <div className="keyword-chips">
            {submittedKeywords.length ? (
              submittedKeywords.map((kw) => <span className="keyword-chip" key={kw}>{kw}</span>)
            ) : (
              <span className="small muted">None specified</span>
            )}
          </div>
        </div>

        <div>
          <div className="label">Competitor Brands to Monitor ({submittedCompetitors.length})</div>
          <div className="keyword-chips">
            {submittedCompetitors.length ? (
              submittedCompetitors.map((comp) => <span className="keyword-chip" key={comp}>{comp}</span>)
            ) : (
              <span className="small muted">None specified</span>
            )}
          </div>
        </div>

        <div className="actions">
          <button type="button" className="btn primary" disabled={switching} onClick={() => switchAndNavigate("/brand")}>
            {switching ? "Opening..." : "Add More Products / Edit Keywords →"}
          </button>
          <button type="button" className="btn secondary" disabled={switching} onClick={() => switchAndNavigate("/dashboard")}>
            Open Dashboard
          </button>
          <Link href="/workspaces" className="btn secondary">View Client Accounts</Link>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setCreatedOrg(null);
              setConfirmationMessage("");
              setForm(emptyForm);
            }}
          >
            Add Another Client
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="card panel" onSubmit={handleSubmit} style={{ display: "grid", gap: "18px" }}>
      <div className="section-head" style={{ marginBottom: 0 }}>
        <h2>Configure your brand, voice, and keywords</h2>
        <button
          type="button"
          className="btn small secondary"
          onClick={() => setForm(sampleClient)}
        >
          Prefill sample
        </button>
      </div>

      {error ? <div className="notice">{error}</div> : null}

      <div className="form-grid-2">
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="brandName">Brand / Company Name *</label>
          <input
            id="brandName"
            className="input"
            required
            placeholder="e.g. BrightSmile Dental AI"
            value={form.brandName}
            onChange={(e) => setForm({ ...form, brandName: e.target.value })}
          />
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="website">Website URL *</label>
          <input
            id="website"
            className="input"
            required
            placeholder="https://example.com"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
          />
        </div>
      </div>

      <div className="form-grid-2">
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="onboardingVoice">Brand Voice (6 Options) *</label>
          <select
            id="onboardingVoice"
            value={form.brandVoicePreset}
            onChange={(e) => setForm({ ...form, brandVoicePreset: e.target.value })}
          >
            {BRAND_VOICE_PRESETS.map((preset) => (
              <option key={preset.key} value={preset.key}>
                {preset.label}
              </option>
            ))}
          </select>
          <div className="small muted">{selectedVoice.summary}</div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="offer">Primary Offer / Value Proposition *</label>
          <input
            id="offer"
            className="input"
            required
            placeholder="e.g. Free 14-day trial, complimentary audit, or interactive demo"
            value={form.offer}
            onChange={(e) => setForm({ ...form, offer: e.target.value })}
          />
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <span className="label">Subscription Tier</span>
        <div className="plan-grid">
          {([
            ["starter", "Starter", "1 account • Core keywords"],
            ["growth", "Growth", "Multi-channel • AI drafting"],
            ["pro", "Pro", "Priority scraping • Competitor tracking"],
          ] as const).map(([key, title, desc]) => (
            <button
              key={key}
              type="button"
              className={`plan-option ${form.plan === key ? "selected" : ""}`}
              onClick={() => setForm({ ...form, plan: key })}
            >
              <strong>{title}</strong>
              <span className="small muted">{desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="description">Short Description *</label>
        <textarea
          id="description"
          style={{ minHeight: "92px" }}
          required
          placeholder="What does your product, service, or company do, and who is your ideal customer?"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>

      <div className="form-grid-2">
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="keywords">Target Keywords (comma or line separated)</label>
          <textarea
            id="keywords"
            style={{ minHeight: "100px" }}
            placeholder="AI scribe, #clinicalnotes, practice management software"
            value={form.keywords}
            onChange={(e) => setForm({ ...form, keywords: e.target.value })}
          />
          {keywordTags.length ? (
            <div className="keyword-chips">
              {keywordTags.map((tag, i) => <span className="keyword-chip" key={`${tag}-${i}`}>{tag}</span>)}
            </div>
          ) : null}
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="competitors">Competitor Brands to Monitor</label>
          <textarea
            id="competitors"
            style={{ minHeight: "100px" }}
            placeholder="Competitor A, Competitor B"
            value={form.competitors}
            onChange={(e) => setForm({ ...form, competitors: e.target.value })}
          />
          {competitorTags.length ? (
            <div className="keyword-chips">
              {competitorTags.map((tag, i) => <span className="keyword-chip" key={`${tag}-${i}`}>{tag}</span>)}
            </div>
          ) : null}
        </div>
      </div>

      <div className="actions" style={{ justifyContent: "space-between", paddingTop: "6px" }}>
        <span className="small muted">You can add more products, services, links, and keywords right after setup.</span>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Provisioning Account..." : "Submit Onboarding Request →"}
        </button>
      </div>
    </form>
  );
}
