import { getBrandVoicePreset } from "../brand-voices";
import type { Classification, Product } from "../types";
import { extractResponseText, openAIResponse } from "./openai";

function productContext(products: Product[]) {
  if (!products.length) return "No specific product link is required; focus on genuinely helping the person.";
  return products
    .map((p) => {
      const meta = p.metadata && typeof p.metadata === "object" ? (p.metadata as Record<string, unknown>) : {};
      const claims = Array.isArray(meta.claims) ? meta.claims.join(" | ") : "";
      const offer = typeof meta.offer === "string" ? meta.offer : "";
      const actionUrl = typeof meta.action_url === "string" ? meta.action_url : "";
      return `${p.name}\nMore info URL: ${p.url || "none supplied"}\nBuy or book demo URL: ${actionUrl || "none supplied"}\nDescription: ${p.description}\nKey highlights: ${claims || "none supplied"}\nOffer: ${offer || "none supplied"}`;
    })
    .join("\n\n");
}

export async function generateDraft(input: {
  content: string;
  title?: string | null;
  community?: string | null;
  classification: Classification;
  product?: Product | null;
  products?: Product[];
  communityRules?: string | null;
  brandVoice?: string | null;
  brandVoicePreset?: string | null;
  organizationName?: string | null;
  organizationOffer?: string | null;
}) {
  const products = input.products?.length ? input.products : input.product ? [input.product] : [];
  const brandName = input.organizationName || "our team";
  const preset = getBrandVoicePreset(input.brandVoicePreset);
  const voiceInstructions = input.brandVoice?.trim()
    ? `${preset.instructions}\nCustom guidance: ${input.brandVoice.trim()}`
    : preset.instructions;

  if (!process.env.OPENAI_API_KEY) {
    return `Sample reply for ${brandName}: Happy to help with this! ${products.length ? `We built ${products.map((p) => p.name).join(" + ")} specifically for this workflow.` : ""}`.trim();
  }

  const data = await openAIResponse({
    model: process.env.OPENAI_DRAFT_MODEL || "gpt-4o-mini",
    instructions: `Write one natural, authentic public reply representing ${brandName} on the source social platform.

Follow the response mode exactly:
- answer_and_recommend: give genuinely helpful, practical advice first, then naturally mention ${brandName}'s relevant product/service.
- recommend_only: concisely explain why ${brandName}'s solution fits their situation without sounding like spam.
- answer_only: answer helpfully with zero product promotion.
- do_not_reply: return an empty string.

Quality & anti-spam rules:
- Brand voice (${preset.label}): ${voiceInstructions}
- Answer the person's actual question before mentioning ${brandName}.
- Disclose affiliation naturally (e.g. "At ${brandName}, we built..." or "We run ${brandName}...").
- Keep it concise, human, and platform-appropriate so it never reads like a generic template or automated bot.
- Return ONLY the final reply text with no quotes or preamble.

Organization offer: ${input.organizationOffer || "None supplied"}
Community rules: ${input.communityRules || "Respect community norms and avoid aggressive self-promotion."}`,
    input: `Community: ${input.community ?? "unknown"}\nTitle: ${input.title ?? ""}\nConversation: ${input.content}\nIntent: ${input.classification.intent}\nResponse mode: ${input.classification.response_mode}\nAnswer confidence: ${input.classification.answer_confidence}\nApproved resources:\n${productContext(products)}`,
  });

  return extractResponseText(data).trim();
}
