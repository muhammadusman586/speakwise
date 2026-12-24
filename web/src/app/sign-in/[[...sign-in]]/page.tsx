import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/auth-shell";

export const metadata = { title: "Sign in" };

export default function Page() {
  return (
    <AuthShell>
      <Suspense>
        <SignIn />
      </Suspense>
    </AuthShell>
  );
}
