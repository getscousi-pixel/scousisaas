import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLiveMode } from "./runtime";
import { createAdminClient } from "./supabase/admin";

export const ACCESS_TOKEN_COOKIE = "scousi_access_token";
export const REFRESH_TOKEN_COOKIE = "scousi_refresh_token";

export type SessionRole = "admin" | "customer";

export type SessionContext = {
  userId: string;
  email: string;
  role: SessionRole;
  organizationId: string | null;
  organizationSlug: string | null;
};

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionContext(request?: Request): Promise<SessionContext | null> {
  if (!isLiveMode()) {
    return {
      userId: "demo-admin",
      email: "admin@scousi.com",
      role: "admin",
      organizationId: null,
      organizationSlug: "mediqo-health",
    };
  }

  let token: string | null = null;
  if (request) {
    token = parseCookieHeader(request.headers.get("cookie"), ACCESS_TOKEN_COOKIE);
    const authHeader = request.headers.get("authorization");
    if (!token && authHeader?.startsWith("Bearer ")) {
      const bearer = authHeader.slice(7).trim();
      if (bearer && bearer !== process.env.CRON_SECRET) {
        token = bearer;
      }
    }
  } else {
    try {
      const store = await cookies();
      token = store.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
    } catch {
      return null;
    }
  }

  if (!token) return null;

  const supabase = createAdminClient();
  const { data: userRes, error } = await supabase.auth.getUser(token);
  if (error || !userRes?.user) return null;

  const user = userRes.user;
  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations(slug)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const adminMembership = (memberships ?? []).find((m: any) => m.role === "admin");
  const primary = adminMembership ?? memberships?.[0];

  const metaRole = user.app_metadata?.role === "admin" ? "admin" : undefined;
  const role: SessionRole =
    primary?.role === "admin" || metaRole === "admin" ? "admin" : "customer";

  const orgId = (primary?.organization_id as string | undefined) ?? (user.app_metadata?.organization_id as string | undefined) ?? null;
  const relOrg = primary ? (Array.isArray((primary as any).organizations) ? (primary as any).organizations[0] : (primary as any).organizations) : null;
  const orgSlug = (relOrg?.slug as string | undefined) ?? null;

  return {
    userId: user.id,
    email: user.email || "",
    role,
    organizationId: orgId,
    organizationSlug: orgSlug,
  };
}

export async function requirePageSession(options: { adminOnly?: boolean } = {}): Promise<SessionContext> {
  const session = await getSessionContext();
  if (!session) {
    redirect("/login");
  }
  if (options.adminOnly && session.role !== "admin") {
    redirect("/dashboard");
  }
  return session;
}

export function isCronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  if (request.headers.get("authorization") === `Bearer ${secret}`) return true;
  try {
    const url = new URL(request.url);
    return url.searchParams.get("secret") === secret;
  } catch {
    return false;
  }
}

export function isWebhookAuthorized(request: Request): boolean {
  const webhookSecret = process.env.WORDPRESS_WEBHOOK_SECRET || process.env.CRON_SECRET;
  if (!webhookSecret) return false;
  if (request.headers.get("authorization") === `Bearer ${webhookSecret}`) return true;
  if (request.headers.get("x-webhook-secret") === webhookSecret) return true;
  return false;
}
