import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { ok: false, error: "Syften is not used in Scousi. All platforms are ingested via /api/ingest/apify." },
    { status: 410 },
  );
}

export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Syften is not used in Scousi. All platforms are ingested via /api/ingest/apify." },
    { status: 410 },
  );
}
