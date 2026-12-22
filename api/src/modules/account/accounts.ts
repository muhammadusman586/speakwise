import { clerkClient } from "@clerk/express";

export interface Accounts {
  remove(userId: string): Promise<void>;
}

export const clerkAccounts = (): Accounts => ({
  async remove(userId) {
    try {
      await clerkClient.users.deleteUser(userId);
    } catch (err) {
      if (!((err as { status?: unknown } | null)?.status === 404)) throw err;
    }
  },
});
