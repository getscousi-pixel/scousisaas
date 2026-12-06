import type { OpportunityStatus } from "./types";

export function relativeTime(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function statusClass(status: OpportunityStatus) {
  if (["approved", "posted", "qualified"].includes(status)) return "green";
  if (["rejected", "failed", "ignored"].includes(status)) return "red";
  if (["awaiting_review", "drafted"].includes(status)) return "amber";
  if (status === "competitor") return "dark";
  return "blue";
}

export function sentenceCase(value: string | null | undefined) {
  if (!value) return "";
  const spaced = value.replaceAll("_", " ").trim();
  if (!spaced) return "";
  const formatted = spaced.charAt(0).toUpperCase() + spaced.slice(1);
  return formatted.replace(/\b(ai|racgp|mbs|tga)\b/gi, (m) => m.toUpperCase());
}

const PLATFORM_NAMES: Record<string, string> = {
  reddit: "Reddit",
  x: "X",
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
};

export function formatPlatformName(platform: string | null | undefined): string {
  const key = (platform || "").trim().toLowerCase();
  if (!key) return "Source";
  return PLATFORM_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "0";
  if (value >= 1000000) return `${(value / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(value));
}

export function titleCase(value: string | null | undefined) {
  if (!value) return "";
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function cleanSourceText(value: string | null | undefined) {
  if (!value) return "";
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
