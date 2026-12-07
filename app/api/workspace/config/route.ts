import { NextResponse } from "next/server";
import { getSessionContext, isCronAuthorized } from "@/lib/auth";
import { BRAND_VOICE_PRESETS } from "@/lib/brand-voices";
import { getActiveOrganization, TenantNotFoundError, updateWorkspaceConfig } from "@/lib/repository";
import type { PlatformKeywordsMap } from "@/lib/types";
import { getRequestWorkspaceSlug } from "@/lib/workspace";

const validPresets = new Set<string>(BRAND_VOICE_PRESETS.map((p) => p.key));
const PLATFORMS = ["reddit", "linkedin", "facebook", "instagram", "youtube"] as const;

function parseList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return undefined;
}

function parsePlatformKeywords(raw: unknown): PlatformKeywordsMap | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const result: PlatformKeywordsMap = {};
  for (const platform of PLATFORMS) {
    const list = parseList((raw as Record<string, unknown>)[platform]);
    if (list) result[platform] = list;
  }
  return result;
}

export async function PATCH(request: Request) {
  try {
    const session = await getSessionContext(request);
    if (!session && !isCronAuthorized(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const slug = await getRequestWorkspaceSlug(request);
    const org = await getActiveOrganization(slug);

    const brandVoicePreset =
      typeof body.brandVoicePreset === "string" && validPresets.has(body.brandVoicePreset)
        ? body.brandVoicePreset
        : undefined;

    const platformKeywords = parsePlatformKeywords(body.platformKeywords);
    const explicitKeywords = parseList(body.keywords);
    const mergedKeywords = explicitKeywords
      ? explicitKeywords
      : platformKeywords
        ? Array.from(new Set(Object.values(platformKeywords).flatMap((v) => v ?? [])))
        : undefined;

    const updated = await updateWorkspaceConfig(org.id, {
      description: typeof body.description === "string" ? body.description : undefined,
      offer: typeof body.offer === "string" ? body.offer : undefined,
      keywords: mergedKeywords,
      platformKeywords,
      competitors: parseList(body.competitors),
      brandVoicePreset,
      brandVoiceText: typeof body.brandVoiceText === "string" ? body.brandVoiceText : undefined,
      enabledChannels: parseList(body.enabledChannels)?.filter((ch) => ch.toLowerCase() !== "x"),
    });

    return NextResponse.json({ ok: true, organization: updated });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update workspace config" },
      { status: 500 },
    );
  }
}
