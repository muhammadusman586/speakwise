export function watchCallLoss(wasLive: { current: boolean }, live: boolean, onLost: () => void) {
  if (live) wasLive.current = true;
  if (live || !wasLive.current) return;
  const timer = setTimeout(onLost, 20_000);
  return () => clearTimeout(timer);
}
