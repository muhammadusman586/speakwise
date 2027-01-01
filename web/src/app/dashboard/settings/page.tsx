import { PageHeader, PageTitle } from "@/components/app/page-header";
import { LoadError } from "@/components/app/load-error";
import { loadDashboardData } from "../data";
import { PageBody } from "../panel";
import { DeleteAccount } from "./delete-account";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Level & language" };

export default async function SettingsPage() {
  const { profile, levels, error } = await loadDashboardData();
  return (
    <>
      <PageHeader title="Level & language" />
      <PageBody>
        <PageTitle
          title="Settings"
          description="The coach adapts how it speaks to your level, and explains mistakes in the language you choose."
        />
        {error ? <LoadError /> : profile && <SettingsForm profile={profile} levels={levels} />}
        <DeleteAccount />
      </PageBody>
    </>
  );
}
