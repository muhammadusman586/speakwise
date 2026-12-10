export function ApiError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
      Could not load your data: {message}. Is the API running on port 4000?
    </div>
  );
}
