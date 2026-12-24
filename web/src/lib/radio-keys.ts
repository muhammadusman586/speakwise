import type { KeyboardEvent } from "react";

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function moveRadio(event: KeyboardEvent<HTMLElement>) {
  const step = steps[event.key];
  if (!step) return null;
  const radios = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const at = radios.findIndex((radio) => radio === document.activeElement);
  if (at < 0) return null;
  event.preventDefault();
  const next = radios[(at + step + radios.length) % radios.length];
  next.focus();
  return next;
}
