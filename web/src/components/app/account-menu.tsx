"use client";

import { UserButton } from "@clerk/nextjs";
import { Settings2 } from "lucide-react";

export function AccountMenu() {
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Link label="Level & language" labelIcon={<Settings2 className="size-4" />} href="/dashboard/settings" />
      </UserButton.MenuItems>
    </UserButton>
  );
}
