import { APIFY_PLATFORM_ACTORS, getApifyUsageOverview, type ApifyUsageOverview } from "./apify/client";
import { getGlobalSetting, SUPPORTED_PLATFORMS, upsertGlobalSetting } from "./ingest/tenant-matcher";
import { listOrganizations } from "./repository";
import { connectionStatus, isLiveMode } from "./runtime";
import { createAdminClient } from "./supabase/admin";
import type { Organization, OrganizationPlan } from "./types";

export const PLAN_PRICE_AUD: Record<OrganizationPlan, number> = {
  starter: 99,
  growth: 299,
  pro: 799,
};

export type WebhookAuditEntry = {
  id: string;
  source: "wordpress_onboard" | "woocommerce";
  ok: boolean;
  email?: string;
  organizationSlug?: string;
  plan?: string;
  status?: string;
  error?: string;
  at: string;
};

export type AdminBusinessMetrics = {
  organizations: Organization[];
  totalAccounts: number;
  activePayingCount: number;
  wooLinkedActiveCount: number;
  planBreakdown: Record<OrganizationPlan, number>;
  trialCount: number;
  inactiveCount: number;
  trialConversionRate: number | null;
  activeMrrAud: number;
  pendingTrialMrrAud: number;
  newLast7Days: number;
  newLast30Days: number;
};

export type ChannelHealthRow = {
  platform: string;
  actorId: string;
  actorName: string;
  totalDetected: number;
  awaitingReview: number;
  posted: number;
  failed: number;
  lastDetectedAt: string | null;
  lastRunStatus: string | null;
  lastRunAt: string | null;
};

export type TechDiagnosticsMetrics = {
  servicesHealthy: number;
  servicesTotal: number;
  integrations: ReturnType<typeof connectionStatus>;
  webhookSecretConfigured: boolean;
  webhookSuccessRate: number | null;
  webhookRecent: WebhookAuditEntry[];
  newBacklog: number;
  awaitingReviewTotal: number;
  ignoredTotal: number;
  totalOpportunities: number;
  lastPipelineRun: {
    at: string;
    processed?: number;
    qualified?: number;
    drafted?: number;
    ignored?: number;
  } | null;
  lastApifyRun: {
    at: string;
    postsIngested?: number;
    commentsIngested?: number;
    totalItemsProcessed?: number;
  } | null;
  apifyUsage: ApifyUsageOverview | null;
  channels: ChannelHealthRow[];
  postedTotal: number;
  approvedQueuedTotal: number;
  failedPostTotal: number;
  extensionSuccessRate: number | null;
};

/** Record a WordPress onboarding or WooCommerce sync event in global settings for diagnostics. */
export async function recordWebhookEvent(entry: Omit<WebhookAuditEntry, "id" | "at">): Promise<void> {
  if (!isLiveMode()) return;
  try {
    const supabase = createAdminClient();
    const existing = await getGlobalSetting<{ events?: WebhookAuditEntry[] }>(supabase, "webhook_audit_log");
    const list = Array.isArray(existing?.events) ? existing.events : [];
    const next: WebhookAuditEntry = {
      ...entry,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      at: new Date().toISOString(),
    };
    await upsertGlobalSetting(supabase, "webhook_audit_log", {
      events: [next, ...list].slice(0, 25),
    });
  } catch {
    // Audit logging must never break customer webhooks
  }
}

/** Aggregate Business Admin KPIs (customers, trials, MRR, signups, cancellations). */
export async function getAdminBusinessMetrics(): Promise<AdminBusinessMetrics> {
  const organizations = await listOrganizations();
  const planBreakdown: Record<OrganizationPlan, number> = { starter: 0, growth: 0, pro: 0 };

  let activePayingCount = 0;
  let wooLinkedActiveCount = 0;
  let trialCount = 0;
  let inactiveCount = 0;
  let activeMrrAud = 0;
  let pendingTrialMrrAud = 0;
  let newLast7Days = 0;
  let newLast30Days = 0;

  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (const org of organizations) {
    const price = PLAN_PRICE_AUD[org.plan] ?? 0;
    const createdMs = new Date(org.created_at).getTime();
    if (!Number.isNaN(createdMs)) {
      if (now - createdMs <= sevenDaysMs) newLast7Days++;
      if (now - createdMs <= thirtyDaysMs) newLast30Days++;
    }

    if (org.status === "active") {
      activePayingCount++;
      planBreakdown[org.plan] = (planBreakdown[org.plan] ?? 0) + 1;
      activeMrrAud += price;
      if (org.woocommerce_order_id || org.woocommerce_subscription_id) {
        wooLinkedActiveCount++;
      }
    } else if (org.status === "trial") {
      trialCount++;
      pendingTrialMrrAud += price;
    } else {
      inactiveCount++;
    }
  }

  const resolvedDenominator = activePayingCount + inactiveCount;
  const trialConversionRate =
    resolvedDenominator > 0 ? Math.round((activePayingCount / resolvedDenominator) * 100) : null;

  return {
    organizations,
    totalAccounts: organizations.length,
    activePayingCount,
    wooLinkedActiveCount,
    planBreakdown,
    trialCount,
    inactiveCount,
    trialConversionRate,
    activeMrrAud,
    pendingTrialMrrAud,
    newLast7Days,
    newLast30Days,
  };
}

/** Aggregate Tech Lead operational KPIs across DB, webhooks, Apify, AI pipeline, and extension posting. */
export async function getTechDiagnosticsMetrics(): Promise<TechDiagnosticsMetrics> {
  const integrations = connectionStatus();
  const webhookSecretConfigured = Boolean(process.env.WORDPRESS_WEBHOOK_SECRET || process.env.CRON_SECRET);

  if (!isLiveMode()) {
    return {
      servicesHealthy: [integrations.supabase, integrations.openai, integrations.apify, webhookSecretConfigured].filter(Boolean).length,
      servicesTotal: 4,
      integrations,
      webhookSecretConfigured,
      webhookSuccessRate: null,
      webhookRecent: [],
      newBacklog: 0,
      awaitingReviewTotal: 3,
      ignoredTotal: 0,
      totalOpportunities: 3,
      lastPipelineRun: null,
      lastApifyRun: null,
      apifyUsage: null,
      channels: SUPPORTED_PLATFORMS.map((platform) => ({
        platform,
        actorId: APIFY_PLATFORM_ACTORS[platform].actorId,
        actorName: APIFY_PLATFORM_ACTORS[platform].name,
        totalDetected: 0,
        awaitingReview: 0,
        posted: 0,
        failed: 0,
        lastDetectedAt: null,
        lastRunStatus: null,
        lastRunAt: null,
      })),
      postedTotal: 0,
      approvedQueuedTotal: 0,
      failedPostTotal: 0,
      extensionSuccessRate: null,
    };
  }

  const supabase = createAdminClient();
  const [{ data: oppRows }, { data: settingRows }, apifyUsage] = await Promise.all([
    supabase.from("opportunities").select("platform,status,detected_at"),
    supabase
      .from("settings")
      .select("key,value")
      .is("organization_id", null)
      .in("key", ["apify_last_run", "pipeline_last_run", "webhook_audit_log"]),
    getApifyUsageOverview(),
  ]);

  const settingsMap = new Map((settingRows ?? []).map((r: any) => [r.key, r.value]));
  const lastPipelineRun = (settingsMap.get("pipeline_last_run") as TechDiagnosticsMetrics["lastPipelineRun"]) ?? null;
  const lastApifyRun = (settingsMap.get("apify_last_run") as TechDiagnosticsMetrics["lastApifyRun"]) ?? null;
  const rawAudit = settingsMap.get("webhook_audit_log") as { events?: WebhookAuditEntry[] } | null;
  const webhookRecent = Array.isArray(rawAudit?.events) ? rawAudit.events : [];

  const webhookSuccessRate =
    webhookRecent.length > 0
      ? Math.round((webhookRecent.filter((e) => e.ok).length / webhookRecent.length) * 100)
      : null;

  let newBacklog = 0;
  let awaitingReviewTotal = 0;
  let ignoredTotal = 0;
  let postedTotal = 0;
  let approvedQueuedTotal = 0;
  let failedPostTotal = 0;

  const byPlatform = new Map<
    string,
    { total: number; awaiting: number; posted: number; failed: number; lastDetectedAt: string | null }
  >();
  for (const p of SUPPORTED_PLATFORMS) {
    byPlatform.set(p, { total: 0, awaiting: 0, posted: 0, failed: 0, lastDetectedAt: null });
  }

  for (const row of oppRows ?? []) {
    const status = String(row.status || "");
    const platform = String(row.platform || "").toLowerCase();
    const detectedAt = typeof row.detected_at === "string" ? row.detected_at : null;

    if (status === "new" || status === "qualified") newBacklog++;
    else if (status === "awaiting_review" || status === "drafted") awaitingReviewTotal++;
    else if (status === "ignored" || status === "rejected") ignoredTotal++;
    else if (status === "posted") postedTotal++;
    else if (status === "approved") approvedQueuedTotal++;
    else if (status === "failed") failedPostTotal++;

    const entry = byPlatform.get(platform);
    if (entry) {
      entry.total++;
      if (status === "awaiting_review" || status === "drafted") entry.awaiting++;
      if (status === "posted") entry.posted++;
      if (status === "failed") entry.failed++;
      if (detectedAt && (!entry.lastDetectedAt || detectedAt > entry.lastDetectedAt)) {
        entry.lastDetectedAt = detectedAt;
      }
    }
  }

  const latestRunByActor = new Map<string, { status: string; at: string | null }>();
  for (const run of apifyUsage?.recentRuns ?? []) {
    if (!latestRunByActor.has(run.actId)) {
      latestRunByActor.set(run.actId, { status: run.status, at: run.finishedAt || run.startedAt });
    }
  }

  const channels: ChannelHealthRow[] = SUPPORTED_PLATFORMS.map((platform) => {
    const actor = APIFY_PLATFORM_ACTORS[platform];
    const stats = byPlatform.get(platform)!;
    const latestRun = latestRunByActor.get(actor.actorId);
    return {
      platform,
      actorId: actor.actorId,
      actorName: actor.name,
      totalDetected: stats.total,
      awaitingReview: stats.awaiting,
      posted: stats.posted,
      failed: stats.failed,
      lastDetectedAt: stats.lastDetectedAt,
      lastRunStatus: latestRun?.status ?? null,
      lastRunAt: latestRun?.at ?? null,
    };
  });

  const postAttemptCount = postedTotal + failedPostTotal;
  const extensionSuccessRate =
    postAttemptCount > 0 ? Math.round((postedTotal / postAttemptCount) * 100) : null;

  const servicesHealthy = [
    integrations.supabase,
    integrations.openai,
    integrations.apify && !apifyUsage?.error,
    webhookSecretConfigured,
  ].filter(Boolean).length;

  return {
    servicesHealthy,
    servicesTotal: 4,
    integrations,
    webhookSecretConfigured,
    webhookSuccessRate,
    webhookRecent,
    newBacklog,
    awaitingReviewTotal,
    ignoredTotal,
    totalOpportunities: (oppRows ?? []).length,
    lastPipelineRun,
    lastApifyRun,
    apifyUsage,
    channels,
    postedTotal,
    approvedQueuedTotal,
    failedPostTotal,
    extensionSuccessRate,
  };
}
