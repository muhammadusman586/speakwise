export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="flex min-h-dvh items-center justify-center gap-5 px-4">
      <p className="border-r border-ink/20 py-2 pr-6 text-2xl font-medium">404</p>
      <h1 className="text-sm">This page could not be found.</h1>
    </main>
  );
}
