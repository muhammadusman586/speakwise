import { auth } from "@clerk/nextjs/server";
import { LoadError } from "@/components/app/load-error";
import { PageHeader } from "@/components/app/page-header";
import { api, type NotebookItem } from "@/lib/api";
import { Notebook } from "./notebook";

export default async function NotebookPage() {
  const { getToken } = await auth.protect();
  const token = await getToken();
  const data = await api<{ items: NotebookItem[] }>("/api/notebook", { token }).catch(() => null);

  return (
    <>
      <PageHeader title="Notebook" />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-8">
        <h2 className="title text-[30px]">Mistake notebook</h2>
        {data ? <Notebook items={data.items} /> : <LoadError />}
      </main>
    </>
  );
}
