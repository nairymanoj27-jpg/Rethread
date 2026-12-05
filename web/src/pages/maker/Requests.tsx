import { useState } from "react";
import { Link } from "react-router-dom";
import { ButtonLink, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, Select, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateOnly, grams, label } from "../../lib/format";

const STATUSES = ["open", "partially_matched", "reserved", "collection_scheduled", "in_collection", "processing", "fulfilled", "partially_fulfilled", "cancelled"];

export default function Requests({ matchingOnly }: { matchingOnly?: boolean }) {
  const [status, setStatus] = useState("");
  const q = useGet<any[]>(`/api/requests${status ? `?status=${status}` : ""}`);
  const rows = (q.data ?? []).filter((r) => !matchingOnly || ["open", "partially_matched"].includes(r.status));
  return (
    <div>
      <PageHeader title={matchingOnly ? "Matching" : "My requests"}
        subtitle={matchingOnly ? "Requests still looking for material. Open one to see scored, explained matches." : "Full history of your material requests."}
        actions={<ButtonLink to="/maker/new">+ Request material</ButtonLink>} />
      <Card title={matchingOnly ? "Awaiting material" : "Requests"}
        actions={!matchingOnly && <div className="w-56"><Select aria-label="Filter by status" options={STATUSES} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} /></div>}>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={rows} empty={matchingOnly ? "No requests awaiting material" : "No requests yet"} columns={[
            { key: "code", header: "Request", render: (r) => (
              <div><Link to={`/maker/requests/${r.code}`} className="font-medium text-forest-700 underline">{r.title}</Link>
                <div className="font-mono text-xs text-charcoal-500">{r.code} <DemoBadge show={r.is_demo} text="Demo" /></div></div>) },
            { key: "preferred_fabric", header: "Fabric", render: (r) => label(r.preferred_fabric) },
            { key: "required_g", header: "Reserved / required", render: (r) => `${grams(r.allocated_g)} / ${grams(r.required_g)}` },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
            { key: "batch_code", header: "Collection", render: (r) => r.batch_code ? <span className="font-mono text-xs">{r.batch_code}</span> : "—" },
            { key: "deadline", header: "Deadline", render: (r) => dateOnly(r.deadline) },
            { key: "created_at", header: "Created", render: (r) => dateOnly(r.created_at) },
          ]} />
        )}
      </Card>
    </div>
  );
}
