import { useState } from "react";
import { Link } from "react-router-dom";
import { ButtonLink, Card, DataTable, DemoBadge, ErrorState, LoadingState, PageHeader, Select, StatusBadge, Swatch, VerificationBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateOnly, grams, label, lotValue } from "../../lib/format";

const STATUSES = ["available", "partially_reserved", "reserved", "collected", "withdrawn"];

export default function Inventory() {
  const [status, setStatus] = useState("");
  const q = useGet<any[]>(`/api/lots${status ? `?status=${status}` : ""}`);
  return (
    <div>
      <PageHeader title="Inventory" subtitle="Quantities are calculated by the server from reservations and pickups."
        actions={<ButtonLink to="/seller/new">+ Add material</ButtonLink>} />
      <Card actions={<div className="w-52"><Select aria-label="Filter by status" options={STATUSES} placeholder="All statuses" value={status} onChange={(e) => setStatus(e.target.value)} /></div>} title="Your lots">
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={q.data ?? []} empty="No lots match this filter" columns={[
            { key: "code", header: "Lot", render: (r) => <Link className="font-mono text-xs font-medium text-forest-700 underline" to={`/seller/lots/${r.code}`}>{r.code}</Link> },
            { key: "fabric", header: "Material", render: (r) => <div><div>{lotValue(r, "fabric_family")} · {lotValue(r, "format")}</div><div className="text-xs text-charcoal-500">{r.colour === "other" ? lotValue(r, "colour") : <Swatch colour={r.colour} />} · {label(r.condition)}</div></div> },
            { key: "estimated_g", header: "Declared", render: (r) => grams(r.estimated_g) },
            { key: "available_g", header: "Available", render: (r) => grams(r.status === "withdrawn" ? 0 : r.available_g) },
            { key: "allocated_g", header: "Reserved", render: (r) => grams(r.allocated_g) },
            { key: "collected_g", header: "Collected", render: (r) => grams(r.collected_g || null) },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
            { key: "verification", header: "Verification", render: (r) => <VerificationBadge level={r.verification} /> },
            { key: "created_at", header: "Listed", render: (r) => <div>{dateOnly(r.created_at)} <DemoBadge show={r.is_demo} text="Demo" /></div> },
          ]} />
        )}
      </Card>
    </div>
  );
}
