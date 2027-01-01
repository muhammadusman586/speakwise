import { auth } from "@clerk/nextjs/server";
import { PageHeader, PageTitle } from "@/components/app/page-header";
import { api, type NotebookItem } from "@/lib/api";
import { PageBody } from "../panel";
import { Notebook } from "./notebook";

export const metadata = { title: "Notebook" };

export default async function NotebookPage() {
  const { getToken } = await auth.protect();
  const token = await getToken();
  const data = await api<{ items: NotebookItem[] }>("/api/notebook", { token }).catch(() => null);

  return (
    <>
      <PageHeader title="Notebook" />
      <PageBody>
        <PageTitle title="Mistake notebook" />
        <Notebook items={data?.items ?? null} />
      </PageBody>
    </>
  );
}
