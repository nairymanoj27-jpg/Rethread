import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, Select, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, exactGrams, grams, km } from "../../lib/format";

function AssignControl({ batch, collectors }: { batch: any; collectors: any[] }) {
  const [pick, setPick] = useState("");
  const assign = useAction((id: string | null) => api.post(`/api/admin/batches/${batch.code}/assign`, { collector_user_id: id }),
    { success: (r: any) => r.note });
  if (!["proposed", "assigned"].includes(batch.status) || batch.stops_done > 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button variant="secondary" className="!px-2 !py-1 text-xs" loading={assign.isPending && !pick} onClick={() => assign.mutate(null)}>Auto-assign</Button>
      <select aria-label="Collector" className="rounded border border-slate-300 px-1 py-1 text-xs" value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">Manual…</option>
        {collectors.map((c) => <option key={c.user_id} value={c.user_id}>{c.display_name} ({grams(c.capacity_g)}, {c.is_available ? "available" : "unavailable"})</option>)}
      </select>
      <Button className="!px-2 !py-1 text-xs" disabled={!pick} loading={assign.isPending && !!pick} onClick={() => assign.mutate(pick)}>Assign</Button>
    </div>
  );
}

function Collectors({ rows }: { rows: any[] }) {
  const update = useAction((v: { id: string; is_available: boolean }) => api.patch(`/api/admin/collectors/${v.id}`, { is_available: v.is_available }),
    { success: "Collector updated" });
  return (
    <DataTable rows={rows} rowKey={(c) => c.user_id} columns={[
      { key: "display_name", header: "Collector", render: (c) => <span>{c.display_name} <DemoBadge show={c.is_demo} text="Demo collector" /></span> },
      { key: "organisation_name", header: "Organisation", render: (c) => <div>{c.organisation_name} <StatusBadge status={c.approval_status} /></div> },
      { key: "capacity_g", header: "Capacity", render: (c) => grams(c.capacity_g) },
      { key: "max_stops", header: "Max stops" },
      { key: "active_batches", header: "Active", render: (c) => `${c.active_batches}/${c.max_active_batches}` },
      { key: "is_available", header: "Available", render: (c) => (
        <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => update.mutate({ id: c.user_id, is_available: !c.is_available })}>
          {c.is_available ? "Yes · mark unavailable" : "No · mark available"}</Button>) },
    ]} />
  );
}

export default function AdminBatches() {
  const [status, setStatus] = useState("");
  const q = useGet<any>(`/api/admin/batches${status ? `?status=${status}` : ""}`, 15000);
  const collectors = useGet<any[]>("/api/admin/collectors");
  return (
    <div className="space-y-6">
      <PageHeader title="Collections" subtitle="Collection batches, collector assignment, pickup progress and discrepancies." />
      <Card title="Collection batches" actions={<Select aria-label="Status" options={["proposed", "assigned", "in_progress", "collected", "received", "completed", "cancelled"]} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44" />}>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data.batches} rowKey={(b) => b.code} columns={[
            { key: "code", header: "Batch", render: (b) => <Link to={`/batches/${b.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{b.code}</Link> },
            { key: "request_code", header: "Request", render: (b) => <span className="font-mono text-xs">{b.request_code}</span> },
            { key: "collector_name", header: "Collector", render: (b) => b.collector_name ?? <span className="text-orange-600">Unassigned</span> },
            { key: "progress", header: "Stops", render: (b) => `${b.stops_done}/${b.stops}` },
            { key: "planned_g", header: "Planned", render: (b) => grams(b.planned_g) },
            { key: "collected_g", header: "Collected", render: (b) => grams(b.collected_g) },
            { key: "received_g", header: "Received", render: (b) => grams(b.received_g) },
            { key: "route_distance_m", header: "Route", render: (b) => km(b.route_distance_m) },
            { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
            { key: "assignment_note", header: "Assignment", className: "max-w-xs", render: (b) => <span className="text-xs">{b.assignment_note ?? "—"}</span> },
            { key: "assign", header: "", render: (b) => <AssignControl batch={b} collectors={collectors.data ?? []} /> },
            { key: "created_at", header: "Created", render: (b) => dateTime(b.created_at) },
          ]} />
        )}
      </Card>
      <Card title="Discrepancies and skipped pickups">
        {q.data && <DataTable rows={q.data.discrepancies} empty="No discrepancies recorded" columns={[
          { key: "batch_code", header: "Batch", render: (d) => <span className="font-mono text-xs">{d.batch_code}</span> },
          { key: "seq", header: "Stop" }, { key: "lot_code", header: "Lot", render: (d) => <span className="font-mono text-xs">{d.lot_code}</span> },
          { key: "planned_g", header: "Planned", render: (d) => exactGrams(d.planned_g) },
          { key: "actual_g", header: "Collected", render: (d) => exactGrams(d.actual_g) },
          { key: "received_g", header: "Received", render: (d) => exactGrams(d.received_g) },
          { key: "why", header: "Reason", render: (d) => <span className="text-xs">{[d.discrepancy_reason, d.receiving_discrepancy_reason, d.skip_reason].filter(Boolean).join(" · ")}</span> },
          { key: "status", header: "Status", render: (d) => <StatusBadge status={d.status} /> },
        ]} />}
      </Card>
      <Card title="Collectors" subtitle="Toggle availability to demonstrate how the assignment engine reacts.">
        {collectors.isLoading ? <LoadingState /> : <Collectors rows={collectors.data ?? []} />}
      </Card>
    </div>
  );
}
