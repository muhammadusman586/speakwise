import { auth } from "@clerk/nextjs/server";
import { PageHeader } from "@/components/app/page-header";
import { api, type NotebookItem } from "@/lib/api";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { Notebook } from "./notebook";

export const metadata = { title: "Notebook" };

export default async function NotebookPage() {
  const { getToken } = await auth.protect();
  const token = await getToken();
  const [data, timeZone] = await Promise.all([api<{ items: NotebookItem[] }>("/api/notebook", { token }).catch(() => null), learnerTimeZone()]);
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone });
  const callTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone });
  const items = data?.items.map((item) => ({
    ...item,
    lastSeenDate: date.format(new Date(item.lastSeen)),
    sessions: item.sessions.map((s) => ({ ...s, time: callTime.format(new Date(s.completedAt)) })),
  }));

  return (
    <>
      <PageHeader title="Notebook" />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
        <h2 className="title text-[30px]">Mistake notebook</h2>
        <Notebook items={items ?? null} />
      </div>
    </>
  );
}
