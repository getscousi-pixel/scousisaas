import { NextResponse } from "next/server";
import { connectionStatus, isLiveMode } from "@/lib/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const integrations = connectionStatus();
  let db: {
    connected: boolean;
    organizationsCount?: number;
    productsCount?: number;
    opportunitiesCount?: number;
    error?: string;
  } = {
    connected: false,
  };

  if (isLiveMode()) {
    try {
      const supabase = createAdminClient();
      const [orgsRes, productsRes, oppsRes] = await Promise.all([
        supabase.from("organizations").select("id", { count: "exact", head: true }),
        supabase.from("products").select("id", { count: "exact", head: true }),
        supabase.from("opportunities").select("id", { count: "exact", head: true }),
      ]);
      if (orgsRes.error) throw orgsRes.error;
      if (productsRes.error) throw productsRes.error;
      if (oppsRes.error) throw oppsRes.error;
      db = {
        connected: true,
        organizationsCount: orgsRes.count ?? 0,
        productsCount: productsRes.count ?? 0,
        opportunitiesCount: oppsRes.count ?? 0,
      };
    } catch (err) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err && typeof (err as { message: unknown }).message === "string"
            ? (err as { message: string }).message
            : "";
      const msg = rawMsg.trim() || (typeof err === "object" && err !== null ? JSON.stringify(err) : "Database check failed");
      db = {
        connected: false,
        error: msg,
      };
    }
  }

  return NextResponse.json({
    ok: !isLiveMode() || db.connected,
    app: "scousi-monitoring-tool",
    integrations,
    db,
    timestamp: new Date().toISOString(),
  });
}
