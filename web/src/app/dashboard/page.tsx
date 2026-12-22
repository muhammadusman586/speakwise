import { PageHeader } from "@/components/app/page-header";
import { LoadError } from "@/components/app/load-error";
import { needsGoalPicker } from "@/lib/goals";
import { dashboardStats } from "@/lib/stats";
import { loadDashboardData } from "./data";
import { GoalPicker } from "./goal-picker";
import { PracticeOptions } from "./practice-options";

export default async function PracticePage() {
  const { scenarios, allScenarios, sessions, profile, error } = await loadDashboardData();
  if (error || !scenarios.length) {
    return (
      <>
        <PageHeader title="Practice" />
        <main className="mx-auto w-full max-w-3xl p-6"><LoadError /></main>
      </>
    );
  }
  if (needsGoalPicker(profile)) {
    return (
      <>
        <PageHeader title="Practice" onboarding />
        <main className="flex flex-1"><GoalPicker saved={profile.goal} /></main>
      </>
    );
  }

  const { focus, streak } = dashboardStats(sessions);
  const next = scenarios.find((scenario) => scenario.id === profile?.goal)
    ?? scenarios.find((scenario) => focus && scenario.focusSkills.includes(focus.key))
    ?? scenarios[0];

  return (
    <>
      <PageHeader title="Practice" streak={streak} />
      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6 md:py-12">
        <PracticeOptions next={next} focus={focus} others={allScenarios.filter((s) => s.id !== next.id)} />
      </main>
    </>
  );
}
