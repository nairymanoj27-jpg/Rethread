import { Link } from "react-router-dom";
import { Card, DataTable, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, grams } from "../../lib/format";

export default function Tracking() {
  const q = useGet<any[]>("/api/maker/tracking", 15000);
  return (
    <div>
      <PageHeader title="Collection tracking" subtitle="Status of every consolidated pickup for your requests. Updates automatically." />
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="No collections yet. Reserve material on a request to generate one." columns={[
            { key: "batch_code", header: "Batch", render: (r) => <Link to={`/batches/${r.batch_code}`} className="font-mono text-xs font-medium text-forest-700 underline">{r.batch_code}</Link> },
            { key: "title", header: "Request", render: (r) => <Link to={`/maker/requests/${r.request_code}`} className="underline">{r.title}</Link> },
            { key: "status", header: "Collection", render: (r) => <StatusBadge status={r.status} /> },
            { key: "stops", header: "Stops" },
            { key: "planned_g", header: "Planned", render: (r) => grams(r.planned_g) },
            { key: "collected_g", header: "Collected", render: (r) => grams(r.collected_g) },
            { key: "received_g", header: "Received", render: (r) => grams(r.received_g) },
            { key: "processing", header: "Processing", render: (r) => r.processing_code ? <StatusBadge status={r.processing_status} /> : "—" },
            { key: "usable_g", header: "Usable", render: (r) => grams(r.usable_g) },
            { key: "created_at", header: "Scheduled", render: (r) => dateTime(r.created_at) },
          ]} />
        )}
      </Card>
    </div>
  );
}
