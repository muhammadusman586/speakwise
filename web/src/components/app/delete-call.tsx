"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function DeleteCall({ sessionId, fromReport = false }: { sessionId: string; fromReport?: boolean }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), 5000);
    return () => clearTimeout(timer);
  }, [failed]);

  async function remove() {
    setFailed(false);
    setDeleting(true);
    try {
      await api<void>(`/api/sessions/${sessionId}`, { method: "DELETE", token: await getToken() });
      if (fromReport) router.replace("/dashboard/history");
      router.refresh();
    } catch {
      setDeleting(false);
      setFailed(true);
    }
  }

  // The enclosing row or report hides while deletion is in flight.
  if (deleting) {
    return <span data-deleting-call role="status" className="text-[13px] text-[var(--text-3)]">Deleting…</span>;
  }

  return (
    <>
      <AlertDialog.Root>
        <AlertDialog.Trigger
          render={<Button variant="ghost" size={fromReport ? "sm" : "icon"} />}
          aria-label="Delete call"
          title="Delete call"
          className="relative z-10 text-[var(--text-3)] hover:text-danger-text"
        >
          <Trash2 aria-hidden />
          {fromReport && <span className="hidden sm:inline">Delete call</span>}
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs" />
          <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-1/2 rounded-2xl border bg-popover p-5 text-popover-foreground shadow-xl">
            <AlertDialog.Title className="text-base font-semibold">Delete this call?</AlertDialog.Title>
            <AlertDialog.Description className="mt-1 text-sm text-[var(--text-3)]">
              Audio, transcript and report are removed.
            </AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Close render={<Button variant="ghost" />}>Cancel</AlertDialog.Close>
              <Button variant="destructive" onClick={remove}>Delete call</Button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      {failed && createPortal(
        <div role="alert" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border bg-popover px-4 py-3 text-sm whitespace-nowrap text-popover-foreground shadow-lg">
          Couldn’t delete this call. Try again.
        </div>,
        document.body,
      )}
    </>
  );
}
