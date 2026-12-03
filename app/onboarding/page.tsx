import { AppShell } from "@/components/app-shell";
import { OnboardingForm } from "@/components/onboarding-form";
import { requirePageSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  await requirePageSession({ adminOnly: true });
  return (
    <AppShell>
      <div className="page-head">
        <div>
          <h1>Client Onboarding</h1>
          <div className="muted">Set up your business, brand voice, and target keywords.</div>
        </div>
      </div>

      <OnboardingForm />
    </AppShell>
  );
}
