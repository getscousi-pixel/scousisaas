import { NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth";
import { WORKSPACE_COOKIE } from "@/lib/workspace";

export async function POST(request: Request) {
  const accept = request.headers.get("accept") || "";
  const res = accept.includes("application/json")
    ? NextResponse.json({ ok: true, redirectTo: "/login" })
    : NextResponse.redirect(new URL("/login", request.url), { status: 303 });

  res.cookies.set(ACCESS_TOKEN_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(REFRESH_TOKEN_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(WORKSPACE_COOKIE, "", { path: "/", maxAge: 0 });

  return res;
}
