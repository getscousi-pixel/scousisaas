"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ChannelIcon } from "@/components/channel-icons";
import { BRAND_VOICE_PRESETS, getBrandVoicePreset } from "@/lib/brand-voices";
import type { Organization, PlatformKeywordsMap, Product } from "@/lib/types";
import { titleCase } from "@/lib/utils";

type ProductDraft = {
  id?: string;
  name: string;
  kind: "product" | "service" | "company";
  url: string;
  actionUrl: string;
  offer: string;
  description: string;
  keywordsText: string;
};

const emptyProduct: ProductDraft = {
  name: "",
  kind: "product",
  url: "",
  actionUrl: "",
  offer: "",
  description: "",
  keywordsText: "",
};

const PLATFORM_FIELDS = [
  { key: "reddit", label: "Reddit keywords" },
  { key: "x", label: "X keywords & hashtags" },
  { key: "linkedin", label: "LinkedIn keywords" },
  { key: "facebook", label: "Facebook groups & keywords" },
  { key: "instagram", label: "Instagram hashtags" },
  { key: "youtube", label: "YouTube topics" },
] as const;

function toPlatformTextMap(map: PlatformKeywordsMap): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of PLATFORM_FIELDS) {
    out[p.key] = Array.isArray(map[p.key]) ? map[p.key]!.join(", ") : "";
  }
  return out;
}

export function BrandConfigEditor({
  organization,
  initialProducts,
  initialBrandVoicePreset,
  initialBrandVoiceText,
  initialKeywords,
  initialPlatformKeywords,
  initialCompetitors,
}: {
  organization: Organization;
  initialProducts: Product[];
  initialBrandVoicePreset: string;
  initialBrandVoiceText: string;
  initialKeywords: string[];
  initialPlatformKeywords: PlatformKeywordsMap;
  initialCompetitors: string[];
}) {
  const router = useRouter();

  const [voicePreset, setVoicePreset] = useState(initialBrandVoicePreset || "friendly_conversational");
  const [voiceNotes, setVoiceNotes] = useState(initialBrandVoiceText || "");
  const [offer, setOffer] = useState(organization.offer || "");
  const [keywords, setKeywords] = useState<string[]>(initialKeywords);
  const [platformText, setPlatformText] = useState<Record<string, string>>(() =>
    toPlatformTextMap(initialPlatformKeywords),
  );
  const [competitors, setCompetitors] = useState<string[]>(initialCompetitors);
  const [newKeyword, setNewKeyword] = useState("");
  const [newCompetitor, setNewCompetitor] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState("");

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [editingProduct, setEditingProduct] = useState<ProductDraft | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState("");

  const activePreset = getBrandVoicePreset(voicePreset);

  function addKeyword() {
    const cleaned = newKeyword.trim();
    if (!cleaned) return;
    if (!keywords.some((k) => k.toLowerCase() === cleaned.toLowerCase())) {
      setKeywords([...keywords, cleaned]);
    }
    setNewKeyword("");
  }

  function addCompetitor() {
    const cleaned = newCompetitor.trim();
    if (!cleaned) return;
    if (!competitors.some((c) => c.toLowerCase() === cleaned.toLowerCase())) {
      setCompetitors([...competitors, cleaned]);
    }
    setNewCompetitor("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>, fn: () => void) {
    if (e.key === "Enter") {
      e.preventDefault();
      fn();
    }
  }

  async function saveBrandConfig(e: FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    setConfigMsg("");
    try {
      const pendingKw = newKeyword.trim();
      const pendingComp = newCompetitor.trim();
      const finalKeywords =
        pendingKw && !keywords.some((k) => k.toLowerCase() === pendingKw.toLowerCase())
          ? [...keywords, pendingKw]
          : keywords;
      const finalCompetitors =
        pendingComp && !competitors.some((c) => c.toLowerCase() === pendingComp.toLowerCase())
          ? [...competitors, pendingComp]
          : competitors;

      if (pendingKw) {
        setKeywords(finalKeywords);
        setNewKeyword("");
      }
      if (pendingComp) {
        setCompetitors(finalCompetitors);
        setNewCompetitor("");
      }

      const platformKeywords: PlatformKeywordsMap = {};
      for (const p of PLATFORM_FIELDS) {
        platformKeywords[p.key] = (platformText[p.key] || "")
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean);
      }

      const res = await fetch("/api/workspace/config", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          offer,
          keywords: finalKeywords,
          platformKeywords,
          competitors: finalCompetitors,
          brandVoicePreset: voicePreset,
          brandVoiceText: voiceNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save settings");
      setConfigMsg("Saved your brand voice and keywords.");
      router.refresh();
    } catch (err) {
      setConfigMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingConfig(false);
    }
  }

  async function saveProduct(e: FormEvent) {
    e.preventDefault();
    if (!editingProduct?.name.trim()) return;
    setSavingProduct(true);
    setProductMsg("");
    try {
      const res = await fetch("/api/workspace/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: editingProduct.id,
          name: editingProduct.name,
          kind: editingProduct.kind,
          url: editingProduct.url,
          actionUrl: editingProduct.actionUrl,
          offer: editingProduct.offer,
          description: editingProduct.description,
          intentKeys: editingProduct.keywordsText
            .split(/[\n,]+/)
            .map((k) => k.trim())
            .filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save item");

      const saved = data.product as Product;
      setProducts((prev) => {
        const idx = prev.findIndex((p) => p.id === saved.id || p.key === saved.key);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      setEditingProduct(null);
      setProductMsg(`Saved "${saved.name}".`);
      router.refresh();
    } catch (err) {
      setProductMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingProduct(false);
    }
  }

  async function toggleProduct(product: Product) {
    if (!product.id) return;
    const nextActive = product.active === false;
    const res = await fetch("/api/workspace/products", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: product.id, active: nextActive }),
    });
    if (res.ok) {
      setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, active: nextActive } : p)));
      router.refresh();
    }
  }

  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <form className="card panel" onSubmit={saveBrandConfig} style={{ display: "grid", gap: "18px" }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <h2>Brand Voice &amp; Keywords</h2>
          <button type="submit" className="btn primary" disabled={savingConfig}>
            {savingConfig ? "Saving..." : "Save changes"}
          </button>
        </div>

        {configMsg ? <div className="success-note">{configMsg}</div> : null}

        <div className="form-grid-2">
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="voicePreset">Company brand voice</label>
            <select
              id="voicePreset"
              value={voicePreset}
              onChange={(e) => setVoicePreset(e.target.value)}
            >
              {BRAND_VOICE_PRESETS.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.label}
                </option>
              ))}
            </select>
            <div className="small muted">{activePreset.summary}</div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="orgOffer">Overall offer or value proposition</label>
            <input
              id="orgOffer"
              className="input"
              placeholder="e.g. Free 14-day clinic trial"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
            />
          </div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="voiceNotes">Extra tone notes (optional)</label>
          <textarea
            id="voiceNotes"
            style={{ minHeight: "84px" }}
            placeholder="Specific phrasing or preferences for replies..."
            value={voiceNotes}
            onChange={(e) => setVoiceNotes(e.target.value)}
          />
        </div>

        <div className="form-grid-2">
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="addKeyword">General keywords ({keywords.length})</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                id="addKeyword"
                className="input"
                placeholder="Add a keyword or hashtag"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, addKeyword)}
              />
              <button type="button" className="btn secondary" onClick={addKeyword}>Add</button>
            </div>
            <div className="keyword-chips">
              {keywords.length ? (
                keywords.map((kw) => (
                  <span className="keyword-chip" key={kw} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <span>{kw}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${kw}`}
                      onClick={() => setKeywords(keywords.filter((x) => x !== kw))}
                      style={{ border: 0, background: "transparent", padding: 0, fontWeight: 800, color: "var(--muted)" }}
                    >
                      ×
                    </button>
                  </span>
                ))
              ) : (
                <span className="small muted">No keywords added yet.</span>
              )}
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="addCompetitor">Competitor brands ({competitors.length})</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                id="addCompetitor"
                className="input"
                placeholder="Add a competitor name"
                value={newCompetitor}
                onChange={(e) => setNewCompetitor(e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, addCompetitor)}
              />
              <button type="button" className="btn secondary" onClick={addCompetitor}>Add</button>
            </div>
            <div className="keyword-chips">
              {competitors.length ? (
                competitors.map((comp) => (
                  <span className="keyword-chip" key={comp} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <span>{comp}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${comp}`}
                      onClick={() => setCompetitors(competitors.filter((x) => x !== comp))}
                      style={{ border: 0, background: "transparent", padding: 0, fontWeight: 800, color: "var(--muted)" }}
                    >
                      ×
                    </button>
                  </span>
                ))
              ) : (
                <span className="small muted">No competitors added yet.</span>
              )}
            </div>
          </div>
        </div>

        <div style={{ borderTop: "1px solid var(--border)", paddingTop: "14px", display: "grid", gap: "12px" }}>
          <div className="label">Keywords &amp; hashtags by platform (Apify listening)</div>
          <div className="form-grid-2">
            {PLATFORM_FIELDS.map((pf) => (
              <div className="field" style={{ marginBottom: 0 }} key={pf.key}>
                <label className="label" htmlFor={`pf-${pf.key}`} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <ChannelIcon channel={pf.key} size={14} />
                  <span>{pf.label}</span>
                </label>
                <input
                  id={`pf-${pf.key}`}
                  className="input"
                  placeholder="Comma separated keywords or #hashtags"
                  value={platformText[pf.key] || ""}
                  onChange={(e) => setPlatformText((prev) => ({ ...prev, [pf.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        </div>
      </form>

      <section className="card panel" style={{ display: "grid", gap: "16px" }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <h2>Products &amp; Services ({products.length})</h2>
          <button
            type="button"
            className="btn primary"
            onClick={() => setEditingProduct(emptyProduct)}
          >
            + Add product or service
          </button>
        </div>

        {productMsg ? <div className="success-note">{productMsg}</div> : null}

        {editingProduct ? (
          <form className="manual-post-box" onSubmit={saveProduct} style={{ display: "grid", gap: "14px", marginTop: 0 }}>
            <div className="section-head" style={{ marginBottom: 0 }}>
              <h3>{editingProduct.id ? `Edit ${editingProduct.name}` : "Add product, service, or company"}</h3>
              <button type="button" className="btn small secondary" onClick={() => setEditingProduct(null)}>Cancel</button>
            </div>

            <div className="form-grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="prodName">Name *</label>
                <input
                  id="prodName"
                  className="input"
                  required
                  placeholder="e.g. Ambient Clinical Scribe"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                />
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="prodKind">Type</label>
                <select
                  id="prodKind"
                  value={editingProduct.kind}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      kind: e.target.value as "product" | "service" | "company",
                    })
                  }
                >
                  <option value="product">Product</option>
                  <option value="service">Service</option>
                  <option value="company">Company</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="prodUrl">Link to more information</label>
                <input
                  id="prodUrl"
                  className="input"
                  placeholder="https://..."
                  value={editingProduct.url}
                  onChange={(e) => setEditingProduct({ ...editingProduct, url: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="prodActionUrl">Link to buy or book a demo</label>
                <input
                  id="prodActionUrl"
                  className="input"
                  placeholder="https://.../book-demo"
                  value={editingProduct.actionUrl}
                  onChange={(e) => setEditingProduct({ ...editingProduct, actionUrl: e.target.value })}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="prodOffer">Offer or value proposition</label>
              <input
                id="prodOffer"
                className="input"
                placeholder="e.g. Free 14-day trial"
                value={editingProduct.offer}
                onChange={(e) => setEditingProduct({ ...editingProduct, offer: e.target.value })}
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="prodDesc">Description *</label>
              <textarea
                id="prodDesc"
                style={{ minHeight: "80px" }}
                required
                placeholder="Describe who this helps and what problem it solves..."
                value={editingProduct.description}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="prodKw">Target keywords (comma separated)</label>
              <input
                id="prodKw"
                className="input"
                placeholder="ai scribe, clinical notes, consultation notes"
                value={editingProduct.keywordsText}
                onChange={(e) => setEditingProduct({ ...editingProduct, keywordsText: e.target.value })}
              />
            </div>

            <div className="actions">
              <button type="submit" className="btn primary" disabled={savingProduct}>
                {savingProduct ? "Saving..." : "Save item"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="list">
          {products.map((product) => {
            const meta = (product.metadata ?? {}) as Record<string, unknown>;
            const kind = (meta.kind as "product" | "service" | "company") || "product";
            const itemOffer = typeof meta.offer === "string" ? meta.offer : "";
            const actionUrl = typeof meta.action_url === "string" ? meta.action_url : "";

            return (
              <div className="pilot-card" key={product.id || product.key} style={{ background: "#ffffff" }}>
                <div className="section-head" style={{ marginBottom: 0 }}>
                  <div className="meta">
                    <span className="badge dark">{titleCase(kind)}</span>
                    <span className={`badge ${product.active !== false ? "green" : "amber"}`}>
                      {product.active !== false ? "Active" : "Paused"}
                    </span>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="btn small secondary"
                      onClick={() =>
                        setEditingProduct({
                          id: product.id,
                          name: product.name,
                          kind,
                          url: product.url || "",
                          actionUrl,
                          offer: itemOffer,
                          description: product.description,
                          keywordsText: (product.intent_keys ?? []).join(", "),
                        })
                      }
                    >
                      Edit
                    </button>
                    {product.id ? (
                      <button
                        type="button"
                        className="btn small secondary"
                        onClick={() => toggleProduct(product)}
                      >
                        {product.active !== false ? "Pause" : "Activate"}
                      </button>
                    ) : null}
                  </div>
                </div>
                <strong style={{ fontSize: "15.5px" }}>{product.name}</strong>
                <div className="card-links">
                  {product.url ? (
                    <a href={product.url} target="_blank" rel="noreferrer" className="link">
                      More info ↗
                    </a>
                  ) : null}
                  {actionUrl ? (
                    <a href={actionUrl} target="_blank" rel="noreferrer" className="link">
                      Buy / Book demo ↗
                    </a>
                  ) : null}
                </div>
                <p className="small muted" style={{ margin: 0 }}>{product.description}</p>
                {itemOffer ? <div className="small"><strong>Offer:</strong> {itemOffer}</div> : null}
                {product.intent_keys?.length ? (
                  <div className="keyword-chips" style={{ marginTop: "4px" }}>
                    {product.intent_keys.map((k) => (
                      <span className="keyword-chip" key={k}>{k}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
