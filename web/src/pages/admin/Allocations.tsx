import { useState } from "react";
import { Button, Card, DataTable, ErrorState, LoadingState, Notice, PageHeader, Select, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, LIVE, useGet } from "../../lib/query";
import { dateTime, exactGrams, label } from "../../lib/format";

export default function AdminAllocations() {
  const [status, setStatus] = useState("");
  const q = useGet<any>(`/api/admin/allocations${status ? `?status=${status}` : ""}`, LIVE);
  const rec = useGet<any>("/api/admin/reconciliation");
  const expire = useAction(() => api.post("/api/admin/reservations/expire"), { success: (r: any) => `${r.expired} expired reservation(s) released` });
  return (
    <div className="space-y-6">
      <PageHeader title="Allocations" subtitle="Reservations made by the allocation engine, failed attempts and inventory reconciliation."
        actions={<Button variant="secondary" loading={expire.isPending} onClick={() => expire.mutate()}>Release expired reservations</Button>} />
      <Card title="Inventory reconciliation" subtitle="Checks lot.allocated_g = Σ ledger deltas = Σ active allocations for every lot.">
        {rec.isLoading ? <LoadingState /> : rec.data && (
          rec.data.ok ? <Notice tone="success">All {rec.data.lots_checked} lots are consistent. No negative stock.</Notice> : (
            <div className="space-y-2">
              <Notice tone="warn">{rec.data.inconsistent_lots.length} inconsistent lot(s), {rec.data.negative_stock_lots} with negative stock.</Notice>
              <DataTable rows={rec.data.inconsistent_lots} columns={[
                { key: "code", header: "Lot" }, { key: "allocated_g", header: "Stored" },
                { key: "ledger_allocated_g", header: "Ledger" }, { key: "active_allocations_g", header: "Allocations" },
              ]} />
            </div>)
        )}
      </Card>
      <Card title="Allocations" actions={<Select aria-label="Status" options={["reserved", "in_collection", "collected", "released", "expired"]} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44" />}>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data.allocations} columns={[
            { key: "request_code", header: "Request", render: (a) => <span className="font-mono text-xs">{a.request_code}</span> },
            { key: "lot_code", header: "Lot", render: (a) => <span className="font-mono text-xs">{a.lot_code}</span> },
            { key: "lot", header: "Source", render: (a) => `${label(a.fabric_family)} · ${a.locality}` },
            { key: "allocated_g", header: "Grams", render: (a) => exactGrams(a.allocated_g) },
            { key: "score", header: "Score" },
            { key: "status", header: "Status", render: (a) => <StatusBadge status={a.status} /> },
            { key: "reserved_until", header: "Hold until", render: (a) => dateTime(a.reserved_until) },
            { key: "explanation", header: "Explanation", className: "max-w-sm", render: (a) => <span className="text-xs">{a.release_reason ? `Released: ${a.release_reason}` : a.explanation}</span> },
          ]} />
        )}
      </Card>
      <Card title="Insufficient allocation attempts" subtitle="Requests where compatible stock did not reach the maker's tolerance threshold.">
        {q.data && <DataTable rows={q.data.insufficient_attempts} empty="None recorded" columns={[
          { key: "created_at", header: "When", render: (f) => dateTime(f.created_at) },
          { key: "request_code", header: "Request", render: (f) => <span className="font-mono text-xs">{f.request_code}</span> },
          { key: "required", header: "Required", render: (f) => exactGrams(f.details.required_g) },
          { key: "allocated", header: "Reserved", render: (f) => exactGrams(f.details.allocated_g) },
          { key: "shortfall", header: "Shortfall", render: (f) => <span className="text-clay-600">{exactGrams(f.details.shortfall_g)}</span> },
        ]} />}
      </Card>
    </div>
  );
}
