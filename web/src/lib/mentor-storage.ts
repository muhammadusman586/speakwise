const PREFIX = "speakwise.mentor.v1";

export const mentorStorageKey = (userId: string) => `${PREFIX}:${userId}`;

export function clearMentorStorage() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
}

export const dropLegacyMentorStorage = () => localStorage.removeItem(PREFIX);
