import type { CSSProperties, ReactNode } from 'react';

/* A label, a dotted leader, and a figure ruled hard right. `--row` drives the
   per-line animation delay in styles.css. */
export function Line({
  label,
  value,
  testId,
  row = 0,
}: {
  label: string;
  value: ReactNode;
  testId?: string;
  row?: number;
}) {
  return (
    <div
      className="flex items-baseline gap-3 border-b border-seam py-3"
      style={{ '--row': row } as CSSProperties}
    >
      <span className="shrink-0 text-[12px] font-medium tracking-[0.14em] text-patina uppercase">
        {label}
      </span>
      <span className="lead -translate-y-[4px] flex-1 border-b-2 border-dotted border-seam" />
      <span
        className="figure shrink-0 text-[19px] leading-none font-bold text-cream"
        data-testid={testId}
      >
        {value}
      </span>
    </div>
  );
}

/** Title case for the server's lower-case descriptors. */
export function titleCase(s: string) {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/* Verdicts are fixed: Elite, Good, Average, Below Average, Poor. The player
   model returns "above average" for what the shot model calls "Good", so it is
   mapped here. The API keeps its own wording in `message`, which is prose. */
const BANDS: Record<string, string> = { 'above average': 'Good' };

export function verdict(band: string) {
  const b = band.trim().toLowerCase();
  return BANDS[b] ?? titleCase(b);
}
