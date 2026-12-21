"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { X } from "lucide-react";
import { api } from "@/lib/api";

export function DismissCall({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function dismiss() {
    if (!window.confirm(`Remove this ${title} call from History?`)) return;
    setBusy(true);
    setFailed(false);
    try {
      await api(`/api/sessions/${id}/dismiss`, { method: "POST", token: await getToken() });
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative z-10">
      <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-ink/10"
        title="Remove from History" aria-label={`Remove ${title} from History`} disabled={busy} onClick={dismiss}>
        <X className="size-4" />
      </button>
      {failed && <span role="alert" className="text-xs text-danger-text">Try again</span>}
    </div>
  );
}
