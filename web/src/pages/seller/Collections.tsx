import { Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";

export default function SellerCollections() {
  const q = useGet<any[]>("/api/seller/collections");
  return (
    <div>
      <PageHeader title="Collections" subtitle="Pickups scheduled for your lots and what was actually collected." />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="No pickups scheduled yet" columns={[
            { key: "batch_code", header: "Batch", render: (r) => <span className="font-mono text-xs">{r.batch_code}</span> },
            { key: "lot_code", header: "Lot", render: (r) => <span className="font-mono text-xs">{r.lot_code}</span> },
            { key: "fabric_family", header: "Fabric", render: (r) => label(r.fabric_family) },
            { key: "scheduled_at", header: "Scheduled", render: (r) => dateTime(r.scheduled_at) },
            { key: "batch_status", header: "Batch status", render: (r) => <StatusBadge status={r.batch_status} /> },
            { key: "pickup_status", header: "Pickup", render: (r) => <StatusBadge status={r.pickup_status} /> },
            { key: "planned_g", header: "Planned", render: (r) => grams(r.planned_g) },
            { key: "actual_g", header: "Collected", render: (r) => grams(r.actual_g) },
            { key: "collector_label", header: "Collector", render: (r) => r.collector_label ?? "Not assigned yet" },
            { key: "hub_name", header: "Hub", render: (r) => <span>{r.hub_name} <DemoBadge show={r.hub_is_demo} text="Demo hub" /></span> },
          ]} />
        )}
      </Card>
    </div>
  );
}
