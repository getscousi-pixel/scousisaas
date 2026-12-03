import type { Classification, Product } from "../types";
import { clamp } from "../utils";
import { extractResponseText, openAIResponse } from "./openai";

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    relevance_score: { type: "integer", minimum: 0, maximum: 5 },
    intent: { type: "string" },
    dialect: { type: "string", enum: ["western", "eastern", "unknown"] },
    commercial_intent: { type: "integer", minimum: 0, maximum: 5 },
    recommended_product_key: { anyOf: [{ type: "string" }, { type: "null" }] },
    recommended_product_keys: { type: "array", items: { type: "string" }, maxItems: 3 },
    response_mode: { type: "string", enum: ["answer_and_recommend", "recommend_only", "answer_only", "do_not_reply"] },
    answer_confidence: { type: "number", minimum: 0, maximum: 1 },
    should_reply: { type: "boolean" },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    reason: { type: "string" },
  },
  required: [
    "relevance_score",
    "intent",
    "dialect",
    "commercial_intent",
    "recommended_product_key",
    "recommended_product_keys",
    "response_mode",
    "answer_confidence",
    "should_reply",
    "confidence",
    "reason",
  ],
};

export type TenantClassifierContext = {
  organizationName: string;
  organizationDescription?: string | null;
  offer?: string | null;
  keywords?: string[];
  competitors?: string[];
};

export async function classifyConversation(input: {
  title?: string | null;
  content: string;
  community?: string | null;
  products: Product[];
  tenant?: TenantClassifierContext;
}): Promise<Classification> {
  if (!process.env.OPENAI_API_KEY) {
    return mockClassify(input.content, input.products, input.tenant);
  }

  const orgName = input.tenant?.organizationName || "this client brand";
  const orgDesc = input.tenant?.organizationDescription || "Commercial B2B/B2C solution";
  const productLines = input.products.length
    ? input.products
        .map((p) => `- ${p.key}: ${p.name} — ${p.description} (intents: ${p.intent_keys.join(", ") || "general"})`)
        .join("\n")
    : "- primary_offer: General brand/company inquiry";

  const keywordsLine = input.tenant?.keywords?.length ? input.tenant.keywords.join(", ") : "none supplied";
  const competitorsLine = input.tenant?.competitors?.length ? input.tenant.competitors.join(", ") : "none supplied";

  const instructions = `You classify public social media conversations for ${orgName} (${orgDesc}) across Reddit, X, LinkedIn, Facebook, Instagram, and YouTube.

Be conservative, helpful, and human. A high relevance_score (3-5) means ${orgName} can genuinely help the author with a problem related to their products, services, keywords, or competitor comparisons. Never force a commercial pitch onto unrelated, personal crisis, grief, or off-topic posts.

Response modes:
- answer_and_recommend: helpful practical answer first, plus a natural mention of the matching ${orgName} product/service.
- recommend_only: clear buying/comparison intent where recommending ${orgName} is directly useful.
- answer_only: relevant topic where helping without pitching builds goodwill.
- do_not_reply: irrelevant, spam, sensitive emergency/grievance, or forced-promotion scenario.

Set dialect to "unknown" unless the conversation specifically concerns Armenian dialect choice.

Client Context:
- Brand: ${orgName}
- Offer: ${input.tenant?.offer || "Standard product/service evaluation"}
- Target Keywords: ${keywordsLine}
- Tracked Competitors: ${competitorsLine}
- Active Products/Services:
${productLines}`;

  const data = await openAIResponse({
    model: process.env.OPENAI_CLASSIFIER_MODEL || "gpt-4o-mini",
    instructions,
    input: `Community: ${input.community ?? "unknown"}\nTitle: ${input.title ?? ""}\nConversation: ${input.content}`,
    text: { format: { type: "json_schema", name: "scousi_opportunity_classification", strict: true, schema } },
  });

  const parsed = JSON.parse(extractResponseText(data));
  const keys = Array.isArray(parsed.recommended_product_keys)
    ? parsed.recommended_product_keys.map(String).slice(0, 3)
    : [];

  return {
    relevance_score: clamp(Number(parsed.relevance_score), 0, 5),
    intent: String(parsed.intent || "unknown"),
    dialect: ["western", "eastern"].includes(parsed.dialect) ? parsed.dialect : "unknown",
    commercial_intent: clamp(Number(parsed.commercial_intent), 0, 5),
    recommended_product_key: parsed.recommended_product_key || keys[0] || null,
    recommended_product_keys: keys,
    response_mode: ["answer_and_recommend", "recommend_only", "answer_only", "do_not_reply"].includes(parsed.response_mode)
      ? parsed.response_mode
      : "recommend_only",
    answer_confidence: clamp(Number(parsed.answer_confidence), 0, 1),
    should_reply: Boolean(parsed.should_reply),
    confidence: clamp(Number(parsed.confidence), 0, 1),
    reason: String(parsed.reason || ""),
  };
}

function mockClassify(text: string, products: Product[], tenant?: TenantClassifierContext): Classification {
  const s = text.toLowerCase();
  const matchedProduct = products.find((p) => {
    const terms = [p.name, ...p.intent_keys].map((t) => t.toLowerCase().replaceAll("_", " "));
    return terms.some((t) => t.length > 2 && s.includes(t));
  });
  const matchedKeyword = (tenant?.keywords ?? []).some((k) => s.includes(k.toLowerCase()));

  if (!matchedProduct && !matchedKeyword) {
    return {
      relevance_score: 1,
      intent: "other",
      dialect: "unknown",
      commercial_intent: 0,
      recommended_product_key: null,
      recommended_product_keys: [],
      response_mode: "do_not_reply",
      answer_confidence: 0,
      should_reply: false,
      confidence: 0.75,
      reason: `No clear match for ${tenant?.organizationName || "workspace"} keywords or products.`,
    };
  }

  const chosen = matchedProduct ?? products[0] ?? null;
  return {
    relevance_score: 4,
    intent: chosen?.intent_keys?.[0] || "product_inquiry",
    dialect: "unknown",
    commercial_intent: 4,
    recommended_product_key: chosen?.key ?? null,
    recommended_product_keys: chosen ? [chosen.key] : [],
    response_mode: "answer_and_recommend",
    answer_confidence: 0.85,
    should_reply: true,
    confidence: 0.85,
    reason: `Matched ${tenant?.organizationName || "workspace"} listening criteria.`,
  };
}
