import { Link } from "react-router-dom";
import { Card, DataTable, ErrorState, LoadingState, Notice, PageHeader, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { grams } from "../../lib/format";

export default function HubReceiving() {
  const q = useGet<any[]>("/api/hub/receiving", 15000);
  return (
    <div className="space-y-4">
      <PageHeader title="Hub receiving" subtitle="Weigh and inspect each collected source as it arrives, then finalise the batch for processing." />
      <Notice>Separation of duties: the collector who picked up a batch cannot confirm its hub receipt.</Notice>
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="Nothing waiting at the hub" columns={[
            { key: "code", header: "Batch", render: (b) => <Link to={`/batches/${b.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{b.code}</Link> },
            { key: "request_title", header: "Request" },
            { key: "collector_name", header: "Collector" },
            { key: "stops", header: "Pickups done", render: (b) => `${b.stops_done}/${b.stops}` },
            { key: "collected_g", header: "Collected", render: (b) => grams(b.collected_g) },
            { key: "received_g", header: "Received so far", render: (b) => grams(b.received_g) },
            { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
          ]} />
        )}
      </Card>
    </div>
  );
}
