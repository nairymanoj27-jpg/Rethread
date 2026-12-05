import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, Select, StatusBadge } from "../../components/ui";
import { LIVE, useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";

const STATUSES = ["open", "partially_matched", "reserved", "collection_scheduled", "in_collection", "processing", "fulfilled", "partially_fulfilled", "cancelled"];

export default function AdminRequests() {
  const [status, setStatus] = useState("");
  const q = useGet<any[]>(`/api/admin/requests${status ? `?status=${status}` : ""}`, LIVE);
  return (
    <div>
      <PageHeader title="Requests" subtitle="Open a request to inspect its matching results, explanations and allocated lots." />
      <Card title="Material requests" actions={<Select aria-label="Status" options={STATUSES} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} className="w-52" />}>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(r) => r.code} columns={[
            { key: "code", header: "Request", render: (r) => <div><Link to={`/maker/requests/${r.code}`} className="font-medium text-forest-700 underline">{r.title}</Link><div className="font-mono text-xs text-charcoal-500">{r.code} <DemoBadge show={r.is_demo} text="Demo" /></div></div> },
            { key: "maker_name", header: "Maker" },
            { key: "preferred_fabric", header: "Fabric", render: (r) => label(r.preferred_fabric) },
            { key: "progress", header: "Reserved / required", render: (r) => `${grams(r.allocated_g)} / ${grams(r.required_g)}` },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
            { key: "batch_code", header: "Batch", render: (r) => r.batch_code ? <Link to={`/batches/${r.batch_code}`} className="font-mono text-xs underline">{r.batch_code}</Link> : "—" },
            { key: "created_at", header: "Created", render: (r) => dateTime(r.created_at) },
          ]} />
        )}
      </Card>
    </div>
  );
}
