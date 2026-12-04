import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlatformKeywordsMap } from "../types";

export const SUPPORTED_PLATFORMS = ["reddit", "x", "linkedin", "facebook", "instagram", "youtube"] as const;

export type ActiveTenantProfile = {
  id: string;
  name: string;
  slug: string;
  status: string;
  keywords: string[];
  platformKeywords: PlatformKeywordsMap;
  competitors: string[];
  searchTerms: string[];
};

function normalizeTerm(term: string): string {
  return term.replace(/^#/, "").trim().toLowerCase();
}

export async function loadActiveTenantProfiles(
  supabase: SupabaseClient,
  options: { includeTrial?: boolean; excludeTrial?: boolean; onlySlug?: string } = {},
): Promise<ActiveTenantProfile[]> {
  let query = supabase
    .from("organizations")
    .select("id,name,slug,status,keywords,platform_keywords,competitors")
    .order("created_at", { ascending: true });

  if (options.onlySlug) {
    query = query.eq("slug", options.onlySlug);
  } else if (options.excludeTrial) {
    query = query.eq("status", "active");
  } else {
    query = query.in("status", ["active", "trial"]);
  }

  const { data: orgs, error: orgError } = await query;
  if (orgError) throw orgError;
  if (!orgs?.length) return [];

  const orgIds = orgs.map((o: any) => o.id);
  const { data: settingsRows } = await supabase
    .from("settings")
    .select("organization_id,key,value")
    .in("organization_id", orgIds)
    .in("key", ["keywords", "platform_keywords", "competitors"]);

  const settingsByOrg = new Map<string, { keywords: string[]; platformKeywords: PlatformKeywordsMap; competitors: string[] }>();
  for (const row of settingsRows ?? []) {
    const entry = settingsByOrg.get(row.organization_id) ?? { keywords: [], platformKeywords: {}, competitors: [] };
    if (row.key === "keywords" && Array.isArray(row.value)) {
      entry.keywords = row.value.map(String);
    }
    if (row.key === "platform_keywords" && row.value && typeof row.value === "object") {
      entry.platformKeywords = row.value as PlatformKeywordsMap;
    }
    if (row.key === "competitors" && Array.isArray(row.value)) {
      entry.competitors = row.value.map(String);
    }
    settingsByOrg.set(row.organization_id, entry);
  }

  return orgs.map((org: any) => {
    const extra = settingsByOrg.get(org.id);
    const platformKeywords: PlatformKeywordsMap = {};
    const orgPlatformMap = (org.platform_keywords && typeof org.platform_keywords === "object" ? org.platform_keywords : {}) as PlatformKeywordsMap;
    for (const platform of SUPPORTED_PLATFORMS) {
      const merged = Array.from(
        new Set(
          [
            ...(Array.isArray(orgPlatformMap[platform]) ? orgPlatformMap[platform]! : []),
            ...(Array.isArray(extra?.platformKeywords?.[platform]) ? extra!.platformKeywords[platform]! : []),
          ]
            .map((k) => String(k).trim())
            .filter(Boolean),
        ),
      );
      if (merged.length) platformKeywords[platform] = merged;
    }

    const keywords = Array.from(
      new Set(
        [
          ...(Array.isArray(org.keywords) ? org.keywords : []),
          ...(extra?.keywords ?? []),
        ]
          .map((k) => String(k).trim())
          .filter(Boolean),
      ),
    );
    const competitors = Array.from(
      new Set(
        [...(Array.isArray(org.competitors) ? org.competitors : []), ...(extra?.competitors ?? [])]
          .map((c) => String(c).trim())
          .filter(Boolean),
      ),
    );
    const allPlatformTerms = Object.values(platformKeywords).flatMap((list) => list ?? []);
    const searchTerms = Array.from(new Set([...keywords, ...allPlatformTerms, ...competitors]));
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      status: org.status,
      keywords,
      platformKeywords,
      competitors,
      searchTerms,
    };
  });
}

export function collectMasterKeywords(profiles: ActiveTenantProfile[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const profile of profiles) {
    for (const term of profile.searchTerms) {
      const key = term.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(term);
      }
    }
  }
  return result;
}

export function collectMasterKeywordsByPlatform(profiles: ActiveTenantProfile[]): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const platform of SUPPORTED_PLATFORMS) {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const profile of profiles) {
      const terms = [
        ...(profile.platformKeywords[platform] ?? []),
        ...profile.keywords,
        ...profile.competitors,
      ];
      for (const term of terms) {
        const key = term.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(term);
        }
      }
    }
    map[platform] = list;
  }
  return map;
}

export function matchOrganizationsForItem(
  itemTextParts: Array<string | null | undefined>,
  profiles: ActiveTenantProfile[],
  explicitOrg?: ActiveTenantProfile | null,
  platform?: string,
): Array<{ profile: ActiveTenantProfile; matchedTerms: string[] }> {
  if (explicitOrg) {
    return [{ profile: explicitOrg, matchedTerms: ["direct_workspace_target"] }];
  }

  const haystack = itemTextParts
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" \n ")
    .toLowerCase();

  if (!haystack) return [];

  const matches: Array<{ profile: ActiveTenantProfile; matchedTerms: string[] }> = [];
  for (const profile of profiles) {
    const termsToCheck = platform
      ? Array.from(
          new Set([
            ...(profile.platformKeywords[platform] ?? []),
            ...profile.keywords,
            ...profile.competitors,
          ]),
        )
      : profile.searchTerms;

    const matchedTerms: string[] = [];
    for (const term of termsToCheck) {
      const needle = normalizeTerm(term);
      if (needle.length < 2) continue;
      if (haystack.includes(needle)) {
        matchedTerms.push(term);
      }
    }
    if (matchedTerms.length > 0) {
      matches.push({ profile, matchedTerms });
    }
  }

  return matches;
}

export async function upsertGlobalSetting(
  supabase: SupabaseClient,
  key: string,
  value: unknown,
): Promise<void> {
  const { data: existing, error: findError } = await supabase
    .from("settings")
    .select("id")
    .is("organization_id", null)
    .eq("key", key)
    .maybeSingle();

  if (findError) throw findError;

  const now = new Date().toISOString();
  if (existing?.id) {
    const { error } = await supabase
      .from("settings")
      .update({ value, updated_at: now })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("settings")
      .insert({ organization_id: null, key, value, updated_at: now });
    if (error) throw error;
  }
}

export async function getGlobalSetting<T = any>(
  supabase: SupabaseClient,
  key: string,
): Promise<T | null> {
  const { data, error } = await supabase
    .from("settings")
    .select("value")
    .is("organization_id", null)
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return (data?.value as T) ?? null;
}
