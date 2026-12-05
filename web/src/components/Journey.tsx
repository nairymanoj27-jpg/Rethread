import { DataTable, StatusBadge, VerificationBadge, cx } from "./ui";
import { exactGrams, label } from "../lib/format";

const STEPS = [
  { key: "open", label: "Request posted" },
  { key: "reserved", label: "Material reserved" },
  { key: "collection_scheduled", label: "Collection scheduled" },
  { key: "in_collection", label: "Pickups in progress" },
  { key: "processing", label: "At hub / processing" },
  { key: "fulfilled", label: "Ready for products" },
];
const ORDER: Record<string, number> = {
  open: 0, partially_matched: 0, reserved: 1, collection_scheduled: 2, in_collection: 3, processing: 4,
  fulfilled: 5, partially_fulfilled: 5,
};

export function RequestJourney({ status }: { status: string }) {
  if (status === "cancelled") return <StatusBadge status="cancelled" />;
  const at = ORDER[status] ?? 0;
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {STEPS.map((s, i) => (
        <li key={s.key} className={cx("rounded-lg border px-3 py-2 text-xs",
          i < at ? "border-forest-200 bg-forest-50 text-forest-800" : i === at ? "border-forest-500 bg-white font-semibold text-forest-800 ring-2 ring-forest-500/20" : "border-sand-200 bg-white text-charcoal-400")}>
          <div className="text-[10px] uppercase tracking-wide">Step {i + 1}</div>
          {s.label}
        </li>
      ))}
    </ol>
  );
}

const diff = (a?: number | null, b?: number | null) => {
  if (a == null || b == null) return null;
  const d = a - b;
  if (d === 0) return null;
  return <span className={d < 0 ? "text-clay-600" : "text-sky-700"}> ({d > 0 ? "+" : ""}{d.toLocaleString("en-IN")})</span>;
};

/** Per-source weight reconciliation: every weight is a separate recorded fact. */
export function StopsReconciliation({ stops, showPrivate }: { stops: any[]; showPrivate?: boolean }) {
  return (
    <DataTable rows={stops} rowKey={(s) => String(s.seq)} columns={[
      { key: "seq", header: "#" },
      { key: "source", header: "Source", render: (s) => (
        <div>
          <div className="font-medium">{showPrivate && s.seller_name ? s.seller_name : `${label(s.seller_category)}, ${s.locality}`}</div>
          <div className="font-mono text-xs text-charcoal-500">{s.lot_code}</div>
        </div>) },
      { key: "material", header: "Material", render: (s) => <div><div>{label(s.fabric_family)} · {label(s.colour)}</div><VerificationBadge level={s.verification} /></div> },
      ...(showPrivate ? [{ key: "estimated_g", header: "Supplier est.", render: (s: any) => exactGrams(s.estimated_g) }] : []),
      { key: "planned_g", header: "Allocated", render: (s) => exactGrams(s.planned_g) },
      { key: "actual_g", header: "Collected", render: (s) => <span>{exactGrams(s.actual_g)}{diff(s.actual_g, s.planned_g)}</span> },
      { key: "received_g", header: "Received", render: (s) => <span>{exactGrams(s.received_g)}{diff(s.received_g, s.actual_g)}</span> },
      { key: "usable_g", header: "Usable", render: (s) => exactGrams(s.usable_g) },
      { key: "rejected_g", header: "Rejected", render: (s) => exactGrams(s.rejected_g) },
      { key: "status", header: "Pickup", render: (s) => <StatusBadge status={s.status} /> },
      { key: "notes", header: "Discrepancy notes", render: (s) => (
        <div className="max-w-[14rem] text-xs text-charcoal-600">
          {[s.discrepancy_reason && `Pickup: ${s.discrepancy_reason}`, s.receiving_discrepancy_reason && `Hub: ${s.receiving_discrepancy_reason}`,
            s.skip_reason && `Skipped: ${s.skip_reason}`].filter(Boolean).join(" · ") || "—"}
        </div>) },
    ]} />
  );
}
