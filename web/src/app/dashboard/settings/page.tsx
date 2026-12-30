import { PageHeader } from "@/components/app/page-header";
import { LoadError } from "@/components/app/load-error";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { loadDashboardData } from "../data";
import { DeleteAccount } from "./delete-account";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Level & language" };

export default async function SettingsPage() {
  const [{ profile, levels, error }, timeZone] = await Promise.all([loadDashboardData(), learnerTimeZone()]);
  const dated = levels.map((p) => ({ ...p, date: new Date(p.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone }) }));
  return (
    <>
      <PageHeader title="Level & language" />
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-6 p-4 md:p-8">
        <div>
          <p className="eyebrow">Settings</p>
          <h2 className="title mt-2 text-[30px]">Level &amp; language</h2>
          <p className="mt-1.5 text-[14px] text-[var(--text-3)]">The coach adapts how it speaks to your level, and explains mistakes in the language you choose.</p>
        </div>
        {error ? <LoadError /> : profile && <SettingsForm profile={profile} levels={dated} />}
        <DeleteAccount />
      </div>
    </>
  );
}
