import { AppShell } from "@/components/app-shell";
import { ChannelsManager } from "@/components/channels-manager";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, getTenantSettings } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  await requirePageSession();
  const activeOrg = await getActiveOrganization();
  const tenantSettings = await getTenantSettings(activeOrg.id);

  return (
    <AppShell>
      <div className="page-head">
        <h1>Connected Channels</h1>
      </div>

      <ChannelsManager initialEnabledChannels={tenantSettings.enabledChannels} />
    </AppShell>
  );
}
