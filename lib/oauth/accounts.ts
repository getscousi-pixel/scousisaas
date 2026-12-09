import { isLiveMode } from "../runtime";
import { createAdminClient } from "../supabase/admin";
import type { ConnectedOAuthAccount, OAuthPlatform } from "../types";
import { decryptToken, encryptToken } from "./crypto";
import { refreshRedditToken } from "./reddit";
import { refreshYouTubeToken } from "./youtube";

export async function listConnectedOAuthAccounts(organizationId: string): Promise<ConnectedOAuthAccount[]> {
  if (!isLiveMode()) return [];
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("connected_accounts")
    .select("id,organization_id,platform,account_id,account_name,account_handle,token_expires_at,scopes,status,connected_at")
    .eq("organization_id", organizationId);
  if (error) return [];
  return (data ?? []).map((row: any) => ({
    id: String(row.id),
    organization_id: String(row.organization_id),
    platform: row.platform as OAuthPlatform,
    account_id: row.account_id ?? null,
    account_name: row.account_name ?? null,
    account_handle: row.account_handle ?? null,
    token_expires_at: row.token_expires_at ?? null,
    scopes: Array.isArray(row.scopes) ? row.scopes.map(String) : [],
    status: row.status,
    connected_at: String(row.connected_at),
  }));
}

export async function upsertConnectedOAuthAccount(params: {
  organizationId: string;
  platform: OAuthPlatform;
  accountId: string;
  accountName: string;
  accountHandle: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scopes: string[];
}) {
  const supabase = createAdminClient();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + Math.max(60, params.expiresIn) * 1000).toISOString();

  const row: Record<string, unknown> = {
    organization_id: params.organizationId,
    platform: params.platform,
    account_id: params.accountId,
    account_name: params.accountName,
    account_handle: params.accountHandle,
    encrypted_access_token: encryptToken(params.accessToken),
    token_expires_at: expiresAt,
    scopes: params.scopes,
    status: "connected",
    connected_at: now.toISOString(),
    updated_at: now.toISOString(),
  };

  if (params.refreshToken) {
    row.encrypted_refresh_token = encryptToken(params.refreshToken);
  }

  const { error } = await supabase
    .from("connected_accounts")
    .upsert(row, { onConflict: "organization_id,platform" });
  if (error) throw error;
}

export async function disconnectConnectedOAuthAccount(organizationId: string, platform: OAuthPlatform) {
  if (!isLiveMode()) return;
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("connected_accounts")
    .delete()
    .eq("organization_id", organizationId)
    .eq("platform", platform);
  if (error) throw error;
}

/** Return a fresh decrypted OAuth access token, refreshing automatically when needed. */
export async function getValidOAuthAccessToken(
  organizationId: string,
  platform: OAuthPlatform,
): Promise<{ accessToken: string; accountHandle: string | null }> {
  const supabase = createAdminClient();
  const { data: row, error } = await supabase
    .from("connected_accounts")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("platform", platform)
    .maybeSingle();

  if (error) throw error;
  if (!row || row.status !== "connected") {
    throw new Error(`Please connect your ${platform === "youtube" ? "YouTube" : "Reddit"} account under Connected Channels first.`);
  }

  const expiresMs = row.token_expires_at ? new Date(row.token_expires_at).getTime() : 0;
  const needsRefresh = expiresMs > 0 && Date.now() > expiresMs - 60_000;

  if (!needsRefresh) {
    return {
      accessToken: decryptToken(String(row.encrypted_access_token)),
      accountHandle: row.account_handle ?? row.account_name ?? null,
    };
  }

  if (!row.encrypted_refresh_token) {
    await supabase
      .from("connected_accounts")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", row.id);
    throw new Error(`Your ${platform === "youtube" ? "YouTube" : "Reddit"} connection expired. Please reconnect under Connected Channels.`);
  }

  try {
    const refreshToken = decryptToken(String(row.encrypted_refresh_token));
    const refreshed =
      platform === "youtube"
        ? await refreshYouTubeToken(refreshToken)
        : await refreshRedditToken(refreshToken);

    const nextExpiresAt = new Date(Date.now() + Math.max(60, refreshed.expiresIn) * 1000).toISOString();
    const updatePayload: Record<string, unknown> = {
      encrypted_access_token: encryptToken(refreshed.accessToken),
      token_expires_at: nextExpiresAt,
      status: "connected",
      updated_at: new Date().toISOString(),
    };
    if ("refreshToken" in refreshed && refreshed.refreshToken) {
      updatePayload.encrypted_refresh_token = encryptToken(refreshed.refreshToken);
    }

    await supabase.from("connected_accounts").update(updatePayload).eq("id", row.id);
    return {
      accessToken: refreshed.accessToken,
      accountHandle: row.account_handle ?? row.account_name ?? null,
    };
  } catch (err) {
    await supabase
      .from("connected_accounts")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", row.id);
    throw new Error(
      `Could not refresh ${platform === "youtube" ? "YouTube" : "Reddit"} session (${err instanceof Error ? err.message : "expired"}). Please reconnect under Connected Channels.`,
    );
  }
}
