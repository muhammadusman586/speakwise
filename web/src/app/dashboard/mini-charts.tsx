const GAP = 7;

export function DotChart({ values, from, label }: { values: number[]; from: number; label: string }) {
  const rows = 5;
  const height = rows * GAP;
  const max = Math.max(...values, 1);

  return (
    <svg
      viewBox={`0 0 ${values.length * GAP} ${height}`}
      preserveAspectRatio="xMinYMax meet"
      role="img"
      aria-label={label}
      className="h-[38px] w-full"
    >
      {values.flatMap((value, column) => {
        const filled = value > 0 ? Math.max(1, Math.round((value / max) * Math.min(rows, max))) : 0;
        const active = column >= from ? "var(--tone-orange)" : "var(--dot)";

        return Array.from({ length: rows }, (_, row) => (
          <circle
            key={`${column}-${row}`}
            cx={column * GAP + GAP / 2}
            cy={height - row * GAP - GAP / 2}
            r={2}
            fill={row < filled ? active : "var(--dot-soft)"}
          />
        ));
      })}
    </svg>
  );
}

export function TickChart({ values, label }: { values: number[]; label: string }) {
  const height = 38;
  const max = Math.max(...values, 1);

  return (
    <svg
      viewBox={`0 0 ${Math.max(values.length, 1) * GAP} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className="h-[38px] w-full"
    >
      {values.map((value, i) => (
        <line
          key={i}
          x1={i * GAP + GAP / 2}
          x2={i * GAP + GAP / 2}
          y1={height}
          y2={height - Math.max(2, (value / max) * height)}
          stroke={i === values.length - 1 ? "var(--tone-purple)" : "var(--dot)"}
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

const PACE = { min: 80, max: 200, from: 120, to: 160 };
const place = (n: number) => ((Math.min(PACE.max, Math.max(PACE.min, n)) - PACE.min) / (PACE.max - PACE.min)) * 100;

export function PaceRange({ value }: { value: number | null }) {
  return (
    <div
      role="img"
      aria-label={
        value ? `${value} words per minute, the target is 120 to 160` : "The target is 120 to 160 words per minute"
      }
      className="relative h-[15px] rounded-[3px] bg-[var(--track)]"
    >
      <span
        className="absolute inset-y-0 bg-[var(--zone)]"
        style={{ left: `${place(PACE.from)}%`, width: `${place(PACE.to) - place(PACE.from)}%` }}
      />
      {value !== null && (
        <span
          className="absolute -inset-y-[3px] w-[3px] -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${place(value)}%` }}
        />
      )}
    </div>
  );
}

export function Meter({
  value,
  label,
  tone,
  size,
}: {
  value: number | null;
  label: string;
  tone?: "focus";
  size?: "lg";
}) {
  return (
    <div className="meter" data-tone={tone} data-size={size} role="img" aria-label={label}>
      {value !== null && <span style={{ width: `${value}%` }} />}
    </div>
  );
}
