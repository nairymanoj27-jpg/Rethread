import { useState } from "react";
import { Card, DataTable, ErrorState, LoadingState, PageHeader, Select } from "../../components/ui";
import { describe } from "../History";
import { useGet } from "../../lib/query";
import { dateTime } from "../../lib/format";

const PREFIXES = ["user", "organisation", "role", "lot", "request", "allocation", "batch", "collector", "pickup", "hub", "processing", "product"];

export default function AdminAudit() {
  const [action, setAction] = useState("");
  const q = useGet<any[]>(`/api/admin/audit${action ? `?action=${action}` : ""}`, 15000);
  return (
    <div>
      <PageHeader title="Audit logs" subtitle="Append-only record of important actions. The database rejects updates and deletes on this table." />
      <Card actions={<Select aria-label="Action type" options={PREFIXES} placeholder="All actions" value={action} onChange={(e) => setAction(e.target.value)} className="w-44" />} title="Events">
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} rowKey={(r) => String(r.id)} columns={[
            { key: "id", header: "#" },
            { key: "created_at", header: "When", render: (r) => dateTime(r.created_at) },
            { key: "actor", header: "Actor", render: (r) => r.actor ?? <span className="text-charcoal-400">system</span> },
            { key: "action", header: "Action", render: (r) => <div><div>{describe(r.action)}</div><div className="font-mono text-[11px] text-charcoal-400">{r.action}</div></div> },
            { key: "entity_code", header: "Entity", render: (r) => <span className="font-mono text-xs">{r.entity_code ?? r.entity_type}</span> },
            { key: "details", header: "Details", className: "max-w-md", render: (r) => <code className="break-all text-xs text-charcoal-500">{JSON.stringify(r.details)}</code> },
          ]} />
        )}
      </Card>
    </div>
  );
}
