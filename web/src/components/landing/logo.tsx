import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.01em]">
      <span className="orb orb-sm size-[22px]! shadow-[0_0_14px_-2px_#7170ffaa]!">
        <span className="grain" />
      </span>
      Speakwise
    </Link>
  );
}
