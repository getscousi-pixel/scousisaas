import { AppShell } from "@/components/app-shell";
import { BrandConfigEditor } from "@/components/brand-config-editor";
import { requirePageSession } from "@/lib/auth";
import { getActiveOrganization, getTenantSettings, listProducts } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function BrandConfigPage() {
  await requirePageSession();
  const activeOrg = await getActiveOrganization();
  const [products, tenantSettings] = await Promise.all([
    listProducts(activeOrg.id),
    getTenantSettings(activeOrg.id),
  ]);

  const keywords = tenantSettings.keywords.length ? tenantSettings.keywords : (activeOrg.keywords ?? []);
  const competitors = tenantSettings.competitors.length ? tenantSettings.competitors : (activeOrg.competitors ?? []);

  return (
    <AppShell>
      <div className="page-head">
        <h1>Products &amp; Brand Voice</h1>
      </div>

      <BrandConfigEditor
        organization={activeOrg}
        initialProducts={products}
        initialBrandVoicePreset={tenantSettings.brandVoicePreset || "friendly_conversational"}
        initialBrandVoiceText={tenantSettings.brandVoice || ""}
        initialKeywords={keywords}
        initialPlatformKeywords={tenantSettings.platformKeywords ?? {}}
        initialCompetitors={competitors}
      />
    </AppShell>
  );
}
