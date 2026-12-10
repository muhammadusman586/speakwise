import { PageHeader } from "@/components/app/page-header";
import { ApiError } from "../api-error";
import { loadDashboardData } from "../data";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  const { profile, error } = await loadDashboardData();
  return (
    <>
      <PageHeader title="Level & language" />
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Level &amp; language</h2>
          <p className="text-sm text-muted-foreground">The coach adapts how it speaks to your level, and explains mistakes in the language you choose.</p>
        </div>
        <ApiError message={error} />
        {profile && <SettingsForm profile={profile} />}
      </div>
    </>
  );
}
