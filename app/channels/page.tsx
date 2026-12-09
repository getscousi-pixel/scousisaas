import { AppShell } from "@/components/app-shell";
import { ChannelsManager } from "@/components/channels-manager";
import { requirePageSession } from "@/lib/auth";
import { listConnectedOAuthAccounts } from "@/lib/oauth/accounts";
import { getActiveOrganization, getTenantSettings } from "@/lib/repository";
import { hasRedditOAuth, hasYouTubeOAuth } from "@/lib/runtime";

export const dynamic = "force-dynamic";

function formatPlatformTitle(platform?: string) {
  if (platform === "youtube") return "YouTube";
  if (platform === "reddit") return "Reddit";
  return "Channel";
}

export default async function ChannelsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageSession();
  const params = searchParams ? await searchParams : {};
  const activeOrg = await getActiveOrganization();
  const [tenantSettings, oauthAccounts] = await Promise.all([
    getTenantSettings(activeOrg.id),
    listConnectedOAuthAccounts(activeOrg.id),
  ]);

  const connectedParam = typeof params.oauth_connected === "string" ? params.oauth_connected : "";
  const errorParam = typeof params.oauth_error === "string" ? params.oauth_error : "";
  const errorPlatform = typeof params.platform === "string" ? params.platform : "";
  const detailParam = typeof params.detail === "string" ? params.detail : "";

  let oauthBanner: { kind: "success" | "error"; text: string } | null = null;
  if (connectedParam) {
    const label = formatPlatformTitle(connectedParam);
    oauthBanner = {
      kind: "success",
      text: `${label} account connected. You can now publish replies in one click directly from Scousi.`,
    };
  } else if (errorParam) {
    const label = formatPlatformTitle(errorPlatform);
    if (errorParam === "missing_config") {
      oauthBanner = {
        kind: "error",
        text: `${label} OAuth credentials are not configured yet. Add the app keys in Netlify environment variables to turn on 1-click OAuth connection.`,
      };
    } else if (errorParam === "access_denied") {
      oauthBanner = {
        kind: "error",
        text: `${label} sign-in was cancelled. No changes were made.`,
      };
    } else {
      oauthBanner = {
        kind: "error",
        text: `Could not connect ${label}${detailParam ? `: ${detailParam}` : `. Please try again.`}`,
      };
    }
  }

  return (
    <AppShell>
      <div className="page-head">
        <h1>Connected Channels</h1>
      </div>

      <ChannelsManager
        initialEnabledChannels={tenantSettings.enabledChannels}
        initialOAuthAccounts={oauthAccounts}
        oauthConfigured={{
          youtube: hasYouTubeOAuth(),
          reddit: hasRedditOAuth(),
        }}
        oauthBanner={oauthBanner}
      />
    </AppShell>
  );
}
