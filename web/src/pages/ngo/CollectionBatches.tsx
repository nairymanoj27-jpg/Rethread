import { Link } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, grams, km } from "../../lib/format";

export default function CollectionBatches({ collectorView }: { collectorView?: boolean }) {
  const q = useGet<any[]>("/api/batches", 15000);
  const me = useGet<any>(collectorView ? "/api/auth/me" : null);
  const available = me.data?.profile?.collector?.is_available;
  const toggle = useAction((v: boolean) => api.post("/api/collector/availability", { is_available: v }),
    { success: (r: any) => (r.is_available ? "You are available for new batches" : "You will not be auto-assigned new batches") });
  return (
    <div>
      <PageHeader title={collectorView ? "My pickups" : "Assigned collections"}
        subtitle={collectorView ? "Batches assigned to you. Open a batch to see stops, the suggested route and record weights." : "Collection batches for your organisation."}
        actions={collectorView && available !== undefined && (
          <Button variant={available ? "secondary" : "primary"} loading={toggle.isPending} onClick={() => toggle.mutate(!available)}>
            {available ? "Available · set unavailable" : "Unavailable · set available"}
          </Button>)} />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="No collection batches yet" columns={[
            { key: "code", header: "Batch", render: (b) => <Link to={`/batches/${b.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{b.code}</Link> },
            { key: "request_title", header: "Request", render: (b) => <div><div>{b.request_title}</div><div className="font-mono text-xs text-charcoal-500">{b.request_code}</div></div> },
            { key: "collector_name", header: "Collector", render: (b) => b.collector_name ? <span>{b.collector_name} <DemoBadge show={b.collector_is_demo} text="Demo collector" /></span> : <span className="text-clay-600">Unassigned</span> },
            { key: "stops", header: "Stops done", render: (b) => `${b.stops_done}/${b.stops}` },
            { key: "planned_g", header: "Planned", render: (b) => grams(b.planned_g) },
            { key: "collected_g", header: "Collected", render: (b) => grams(b.collected_g) },
            { key: "route_distance_m", header: "Route est.", render: (b) => km(b.route_distance_m) },
            { key: "hub_name", header: "Hub", render: (b) => <span>{b.hub_name} <DemoBadge show={b.hub_is_demo} text="Demo hub" /></span> },
            { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
            { key: "created_at", header: "Created", render: (b) => dateTime(b.created_at) },
          ]} />
        )}
      </Card>
    </div>
  );
}
