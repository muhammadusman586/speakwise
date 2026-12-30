"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Loader2 } from "lucide-react";
import { clearTimeZone } from "@/components/app/time-zone-sync";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { clearMentorStorage } from "@/lib/mentor-storage";

export function DeleteAccount() {
  const { getToken, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setFailed(false);
    setDeleting(true);
    try {
      await api<void>("/api/me", { method: "DELETE", token: await getToken() });
    } catch {
      setDeleting(false);
      setFailed(true);
      return;
    }
    clearMentorStorage();
    clearTimeZone();
    await signOut().catch(() => {});
    window.location.replace("/");
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        setOpen(next);
        setFailed(false);
      }}
    >
      <AlertDialog.Trigger render={<Button variant="ghost" size="sm" />} className="self-start text-[var(--text-3)] hover:text-danger-text">
        Delete account
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-1/2 rounded-2xl border bg-popover p-5 text-popover-foreground shadow-xl">
          <AlertDialog.Title className="text-base font-semibold">Delete your account?</AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-[var(--text-3)]">
            All your calls, recordings, reports and progress are removed. This can’t be undone.
          </AlertDialog.Description>
          {failed && <p role="alert" className="mt-3 text-sm text-danger-text">Couldn’t finish deleting your account. Try again.</p>}
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Close render={<Button variant="ghost" />} disabled={deleting}>Cancel</AlertDialog.Close>
            <Button variant="destructive" onClick={remove} disabled={deleting}>
              {deleting && <Loader2 className="animate-spin" aria-hidden />}
              {deleting ? "Deleting…" : "Delete account"}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
