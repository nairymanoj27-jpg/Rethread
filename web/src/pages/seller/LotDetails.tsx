import { useParams } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, PageHeader, StatusBadge, Swatch, VerificationBadge } from "../../components/ui";
import { api, uploadUrl } from "../../lib/api";
import { PointMap } from "../../components/MapView";
import { useAction, useGet } from "../../lib/query";
import { dateOnly, dateTime, grams, label } from "../../lib/format";

export default function LotDetails() {
  const { code } = useParams();
  const q = useGet<any>(`/api/lots/${code}`);
  const withdraw = useAction(() => api.post(`/api/lots/${code}/withdraw`), { success: "Lot withdrawn" });
  const upload = useAction((f: File) => api.upload(`/api/lots/${code}/photos`, f), { success: "Photo added" });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { lot, allocations, events, can_withdraw } = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title={<span className="font-mono">{lot.code}</span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={lot.status} /><VerificationBadge level={lot.verification} /><DemoBadge show={lot.is_demo} /></span>}
        actions={can_withdraw && <Button variant="danger" loading={withdraw.isPending}
          onClick={() => window.confirm("Withdraw this lot? Makers will no longer be matched to it.") && withdraw.mutate()}>Withdraw lot</Button>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Lot details" className="lg:col-span-2">
          <KeyValue items={[
            ["Fabric (supplier declared)", label(lot.fabric_family)], ["Colour", <Swatch colour={lot.colour} />],
            ["Format", label(lot.format)], ["Condition", label(lot.condition)],
            ["Declared weight", grams(lot.estimated_g)], ["Available", grams(lot.available_g)],
            ["Reserved", grams(lot.allocated_g)], ["Pieces", lot.piece_count ?? "—"],
            ["Smallest side", lot.min_dimension_cm ? `${lot.min_dimension_cm} cm` : "—"],
            ["Locality (public)", lot.locality], ["Pickup address (private)", lot.pickup_address],
            ["Availability", lot.pickup_availability ?? "—"], ["Available until", dateOnly(lot.available_until)],
            ["Notes", lot.notes ?? "—"],
          ]} />
        </Card>
        <div className="space-y-6">
        <Card title="Pickup location" subtitle="Private: only you, the assigned collector, hub staff and admin see this.">
          <PointMap lat={lot.pickup_lat} lng={lot.pickup_lng} title={lot.pickup_address} />
        </Card>
        <Card title="Photos" subtitle="Photos do not prove fibre composition.">
          <div className="grid grid-cols-2 gap-2">
            {lot.photo_paths.map((p: string) => <img key={p} src={uploadUrl(p)} alt="Offcut lot" className="aspect-square w-full rounded-lg object-cover" />)}
          </div>
          {lot.photo_paths.length < 5 && (
            <label className="mt-3 block text-sm">
              <span className="font-medium text-forest-700 underline">Add photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
            </label>
          )}
        </Card>
        </div>
      </div>
      <Card title="Allocations and collections" subtitle="Reserved quantities are managed by the platform; sellers cannot edit allocated stock.">
        <DataTable rows={allocations} empty="Not allocated to any request yet" columns={[
          { key: "request_code", header: "Request", render: (r) => <span className="font-mono text-xs">{r.request_code}</span> },
          { key: "intended_use", header: "For" },
          { key: "allocated_g", header: "Allocated", render: (r) => grams(r.allocated_g) },
          { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          { key: "batch_code", header: "Collection", render: (r) => r.batch_code ? <span className="font-mono text-xs">{r.batch_code} <StatusBadge status={r.batch_status} /></span> : "—" },
          { key: "actual_g", header: "Collected", render: (r) => grams(r.actual_g) },
          { key: "release_reason", header: "Note", render: (r) => r.release_reason ?? "—" },
        ]} />
      </Card>
      <Card title="Inventory ledger" subtitle="Append-only events for this lot.">
        <DataTable rows={events} columns={[
          { key: "created_at", header: "When", render: (r) => dateTime(r.created_at) },
          { key: "event_type", header: "Event", render: (r) => label(r.event_type) },
          { key: "quantity_g", header: "Quantity", render: (r) => grams(r.quantity_g) },
          { key: "allocated_delta_g", header: "Reserved Δ", render: (r) => r.allocated_delta_g ? `${r.allocated_delta_g > 0 ? "+" : ""}${r.allocated_delta_g} g` : "—" },
          { key: "reason", header: "Reason", render: (r) => r.reason ?? "—" },
        ]} />
      </Card>
    </div>
  );
}
