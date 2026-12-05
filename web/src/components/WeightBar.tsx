import { exactGrams } from "../lib/format";

export interface Stage { label: string; g: number | null | undefined; tone?: "green" | "grey" | "orange" }

/** Each recorded weight is a separate fact; this shows them side by side. */
export function WeightFlow({ stages }: { stages: Stage[] }) {
  const max = Math.max(1, ...stages.map((s) => s.g ?? 0));
  return (
    <div className="space-y-2">
      {stages.map((s) => (
        <div key={s.label} className="grid grid-cols-[9rem_1fr_6rem] items-center gap-3 text-sm">
          <div className="text-charcoal-600">{s.label}</div>
          <div className="h-2.5 overflow-hidden rounded-full bg-sand-100">
            {s.g != null && (
              <div className={s.tone === "orange" ? "h-full bg-clay-400" : s.tone === "grey" ? "h-full bg-charcoal-400" : "h-full bg-forest-500"}
                style={{ width: `${Math.max(2, (100 * s.g) / max)}%` }} />
            )}
          </div>
          <div className="text-right font-medium tabular-nums">{s.g == null ? <span className="text-charcoal-400">not yet</span> : exactGrams(s.g)}</div>
        </div>
      ))}
    </div>
  );
}

/** Progress of allocated grams towards a requested quantity. */
export function ProgressBar({ value, total, threshold }: { value: number; total: number; threshold?: number }) {
  const pct = Math.min(100, (100 * value) / Math.max(1, total));
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-full bg-sand-100">
        <div className="h-full rounded-full bg-forest-500 transition-all" style={{ width: `${pct}%` }} />
        {threshold !== undefined && threshold < total && (
          <div className="absolute top-0 h-full w-0.5 bg-navy-700/60" style={{ left: `${(100 * threshold) / total}%` }} title="Minimum acceptable (tolerance)" />
        )}
      </div>
      <div className="mt-1 flex justify-between text-xs text-charcoal-500">
        <span>{exactGrams(value)} reserved</span>
        <span>{exactGrams(total)} requested</span>
      </div>
    </div>
  );
}
