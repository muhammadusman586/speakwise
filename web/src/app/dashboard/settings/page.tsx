import { PageHeader } from "@/components/app/page-header";
import { ApiError } from "../api-error";
import { loadDashboardData } from "../data";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  const { profile, error } = await loadDashboardData();
  return (
    <>
      <PageHeader title="Level & language" />
      <div className="mx-auto flex w-full max-w-[1200px] md:max-w-[min(1200px,calc(100vw-var(--sidebar-width)-1rem))] flex-1 flex-col gap-6 p-4 md:p-8">
        <div>
          <p className="eyebrow">Settings</p>
          <h2 className="title mt-2 text-[30px]">Level &amp; language</h2>
          <p className="mt-1.5 text-[14px] text-[var(--text-3)]">The coach adapts how it speaks to your level, and explains mistakes in the language you choose.</p>
        </div>
        <ApiError message={error} />
        {profile && <SettingsForm profile={profile} />}
      </div>
    </>
  );
}
