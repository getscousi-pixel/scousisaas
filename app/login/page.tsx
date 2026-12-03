import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSessionContext();
  if (session) {
    redirect("/dashboard");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isLocal = supabaseUrl.includes("127.0.0.1") || supabaseUrl.includes("localhost");

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", background: "var(--bg)" }}>
      <div className="card panel" style={{ width: "100%", maxWidth: "430px", display: "grid", gap: "18px", padding: "28px" }}>
        <div style={{ display: "grid", gap: "10px", justifyItems: "start" }}>
          <img src="/assets/scousi-logo-v2-dark.png" alt="Scousi" style={{ width: "136px", height: "auto" }} />
          <div>
            <h1 style={{ fontSize: "24px", margin: "4px 0 4px" }}>Sign in to Scousi</h1>
            <div className="small muted">Use the email and password you created at checkout.</div>
          </div>
        </div>

        <LoginForm showLocalHelpers={isLocal} />

        <div className="small muted" style={{ borderTop: "1px solid var(--border)", paddingTop: "12px", display: "flex", justifyContent: "space-between" }}>
          <span>Need a licence?</span>
          <a href="https://scousi.com" target="_blank" rel="noreferrer" className="link">Visit scousi.com ↗</a>
        </div>
      </div>
    </main>
  );
}
