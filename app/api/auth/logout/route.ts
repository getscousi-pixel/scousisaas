import { NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth";
import { WORKSPACE_COOKIE } from "@/lib/workspace";

export async function POST(request: Request) {
  const accept = request.headers.get("accept") || "";
  const res = accept.includes("application/json")
    ? NextResponse.json({ ok: true, redirectTo: "/login" })
    : NextResponse.redirect(new URL("/login", request.url));

  res.cookies.delete(ACCESS_TOKEN_COOKIE);
  res.cookies.delete(REFRESH_TOKEN_COOKIE);
  res.cookies.delete(WORKSPACE_COOKIE);

  return res;
}
