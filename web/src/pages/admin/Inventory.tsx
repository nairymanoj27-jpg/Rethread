import { useState } from "react";
import { Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, Modal, PageHeader, Select, StatusBadge, Swatch, VerificationBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { CONDITIONS, FABRICS, dateTime, exactGrams, grams, label, lotValue } from "../../lib/format";

const STATUSES = ["available", "partially_reserved", "reserved", "collected", "withdrawn", "expired", "rejected"];

function LotHistory({ code }: { code: string }) {
  const q = useGet<any>(`/api/admin/lots/${code}`);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { lot, allocations, events } = q.data;
  return (
    <div className="space-y-5">
      <KeyValue items={[
        ["Seller", `${lot.seller_name} (${label(lot.seller_category)})`], ["Phone", lot.seller_phone],
        ["Pickup address", lot.pickup_address], ["Locality", lot.locality],
        ["Declared", exactGrams(lot.estimated_g)], ["Reserved", exactGrams(lot.allocated_g)], ["Available", exactGrams(lot.available_g)],
        ["Verification", <VerificationBadge level={lot.verification} />],
      ]} />
      <div>
        <h3 className="mb-2 text-sm font-semibold">Allocation history</h3>
        <DataTable rows={allocations} empty="Never allocated" columns={[
          { key: "request_code", header: "Request", render: (a) => <span className="font-mono text-xs">{a.request_code}</span> },
          { key: "allocated_g", header: "Grams", render: (a) => exactGrams(a.allocated_g) },
          { key: "score", header: "Score" }, { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
          { key: "release_reason", header: "Release reason", render: (a) => a.release_reason ?? "—" },
        ]} />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Inventory events (append-only)</h3>
        <DataTable rows={events} rowKey={(e) => String(e.id)} columns={[
          { key: "id", header: "#" }, { key: "created_at", header: "When", render: (e) => dateTime(e.created_at) },
          { key: "event_type", header: "Event", render: (e) => label(e.event_type) },
          { key: "quantity_g", header: "Qty", render: (e) => grams(e.quantity_g) },
          { key: "allocated_delta_g", header: "Reserved Δ", render: (e) => e.allocated_delta_g || "—" },
          { key: "actor", header: "Actor", render: (e) => e.actor ?? "system" },
          { key: "reason", header: "Reason", render: (e) => e.reason ?? "—" },
        ]} />
      </div>
    </div>
  );
}

export default function AdminInventory() {
  const [fabric, setFabric] = useState("");
  const [condition, setCondition] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const qs = new URLSearchParams(Object.entries({ fabric, condition, status }).filter(([, v]) => v));
  const q = useGet<any[]>(`/api/admin/lots${qs.toString() ? `?${qs}` : ""}`);
  return (
    <div>
      <PageHeader title="Inventory" subtitle="All material lots. Stock levels can only change through allocation, pickup and release workflows." />
      <Card title="Material lots" actions={<div className="flex flex-wrap gap-2">
        <Select aria-label="Fabric" options={FABRICS} placeholder="All fabrics" value={fabric} onChange={(e) => setFabric(e.target.value)} className="w-40" />
        <Select aria-label="Condition" options={CONDITIONS} placeholder="All conditions" value={condition} onChange={(e) => setCondition(e.target.value)} className="w-40" />
        <Select aria-label="Status" options={STATUSES} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44" />
      </div>}>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(l) => l.code} empty="No lots match" columns={[
            { key: "code", header: "Lot", render: (l) => <button onClick={() => setOpen(l.code)} className="font-mono text-xs font-medium text-forest-700 underline">{l.code}</button> },
            { key: "seller_name", header: "Seller", render: (l) => <div>{l.seller_name}<div className="text-xs text-charcoal-500">{label(l.seller_category)} · {l.locality}</div></div> },
            { key: "material", header: "Material", render: (l) => <div>{lotValue(l, "fabric_family")} · {lotValue(l, "format")}<div className="text-xs text-charcoal-500">{l.colour === "other" ? lotValue(l, "colour") : <Swatch colour={l.colour} />} · {label(l.condition)}</div></div> },
            { key: "estimated_g", header: "Declared", render: (l) => grams(l.estimated_g) },
            { key: "allocated_g", header: "Reserved", render: (l) => grams(l.allocated_g) },
            { key: "available_g", header: "Available", render: (l) => grams(l.available_g) },
            { key: "status", header: "Status", render: (l) => <StatusBadge status={l.status} /> },
            { key: "verification", header: "Verification", render: (l) => <VerificationBadge level={l.verification} /> },
            { key: "is_demo", header: "", render: (l) => <DemoBadge show={l.is_demo} text="Demo" /> },
          ]} />
        )}
      </Card>
      <Modal open={!!open} onClose={() => setOpen(null)} title={`Lot ${open}`}>{open && <LotHistory code={open} />}</Modal>
    </div>
  );
}
