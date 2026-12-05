import { Card, DataTable, ErrorState, LoadingState, PageHeader } from "../components/ui";
import { useGet } from "../lib/query";
import { dateTime } from "../lib/format";

export function describe(action: string): string {
  const map: Record<string, string> = {
    "user.registered": "Registered account", "lot.created": "Listed material", "lot.withdrawn": "Withdrew a lot",
    "request.created": "Created a material request", "allocation.reserved": "Reserved material",
    "allocation.insufficient": "Not enough matching material yet", "request.cancelled": "Cancelled a request",
    "batch.created": "Collection batch generated", "collector.assigned": "Collector assigned",
    "collector.unassigned": "No collector available", "pickup.arrived": "Arrived at pickup",
    "pickup.collected": "Collected material", "pickup.skipped": "Skipped a pickup", "hub.received": "Recorded hub receipt",
    "hub.finalised": "Finalised hub receiving", "processing.started": "Started processing",
    "processing.completed": "Completed processing", "processing.corrected": "Corrected processing record",
    "product.created": "Created a product",
  };
  return map[action] ?? action;
}

export default function History() {
  const q = useGet<any[]>("/api/me/activity");
  return (
    <div>
      <PageHeader title="History" subtitle="Your recorded actions, from the append-only audit log." />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="No activity yet" columns={[
            { key: "created_at", header: "When", render: (r) => dateTime(r.created_at) },
            { key: "action", header: "Action", render: (r) => describe(r.action) },
            { key: "entity_code", header: "Reference", render: (r) => <span className="font-mono text-xs">{r.entity_code ?? "—"}</span> },
            { key: "details", header: "Details", render: (r) => <code className="text-xs text-charcoal-500">{JSON.stringify(r.details)}</code> },
          ]} />
        )}
      </Card>
    </div>
  );
}
