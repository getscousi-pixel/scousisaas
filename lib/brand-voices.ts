export type BrandVoicePresetKey =
  | "friendly_conversational"
  | "professional_consultative"
  | "empathetic_supportive"
  | "direct_concise"
  | "witty_bold"
  | "educational_expert";

export type BrandVoicePreset = {
  key: BrandVoicePresetKey;
  label: string;
  summary: string;
  instructions: string;
};

export const BRAND_VOICE_PRESETS: BrandVoicePreset[] = [
  {
    key: "friendly_conversational",
    label: "Friendly and Conversational",
    summary: "Warm, approachable peer who writes like a real community member.",
    instructions:
      "Use a warm, friendly, conversational peer tone. Sound like a helpful real person in the community—never stiff, corporate, or salesy.",
  },
  {
    key: "professional_consultative",
    label: "Professional and Consultative",
    summary: "Credible B2B advisor grounded in practical workflow experience.",
    instructions:
      "Use a credible, calm, consultative B2B tone. Offer thoughtful operational insight like an experienced peer advisor without hard-selling.",
  },
  {
    key: "empathetic_supportive",
    label: "Empathetic and Supportive",
    summary: "Acknowledges frustration first and offers reassuring, practical help.",
    instructions:
      "Use an empathetic, reassuring, supportive tone. Validate the person's frustration or challenge first before sharing practical next steps.",
  },
  {
    key: "direct_concise",
    label: "Direct and Concise",
    summary: "Short, crisp, high-signal answers with zero fluff.",
    instructions:
      "Use a direct, concise, no-fluff tone. Keep sentences tight, actionable, and easy to skim in 2-4 crisp sentences.",
  },
  {
    key: "witty_bold",
    label: "Witty and Bold",
    summary: "Modern, engaging, personality-forward voice that avoids generic templates.",
    instructions:
      "Use a sharp, modern, lightly witty and confident tone. Stay respectful and helpful while avoiding bland corporate phrasing.",
  },
  {
    key: "educational_expert",
    label: "Educational and Expert",
    summary: "Clear, structured teacher explaining the why and how in plain language.",
    instructions:
      "Use a clear, educational expert tone. Break down the practical reasoning or steps clearly so the reader learns something useful right away.",
  },
];

export function getBrandVoicePreset(key?: string | null): BrandVoicePreset {
  return BRAND_VOICE_PRESETS.find((p) => p.key === key) ?? BRAND_VOICE_PRESETS[0];
}
