import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, PageHeader, StatusBadge, Swatch, VerificationBadge } from "../../components/ui";
import { api, uploadUrl } from "../../lib/api";
import { PointMap } from "../../components/MapView";
import { useAction, useGet } from "../../lib/query";
import { dateOnly, dateTime, grams, label, lotValue } from "../../lib/format";

export default function LotDetails() {
  const { code } = useParams();
  const q = useGet<any>(`/api/lots/${code}`);
  const withdraw = useAction(() => api.post(`/api/lots/${code}/withdraw`), { success: "Lot withdrawn" });
  const upload = useAction((f: File) => api.upload(`/api/lots/${code}/photos`, f), { success: "Photo added" });
  const removePhoto = useAction((name: string) => api.del(`/api/lots/${code}/photos/${name}`), { success: "Photo deleted" });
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
            ["Fabric (supplier declared)", lotValue(lot, "fabric_family")],
            ["Colour", lot.colour === "other" ? lotValue(lot, "colour") : <Swatch colour={lot.colour} />],
            ["Format", lotValue(lot, "format")], ["Condition", label(lot.condition)],
            ["Declared weight", grams(lot.estimated_g)], ["Available", grams(lot.available_g)],
            ["Reserved", grams(lot.allocated_g)],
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
            {lot.photo_paths.map((p: string, i: number) => (
              <LotPhoto key={p} name={p} index={i} deleting={removePhoto.isPending && removePhoto.variables === p}
                onDelete={() => window.confirm("Delete this photo? This cannot be undone.") && removePhoto.mutate(p)} />
            ))}
          </div>
          {lot.photo_paths.length === 0 && <p className="text-sm text-charcoal-500">No photos yet.</p>}
          {lot.photo_paths.length < 5 ? (
            <label className="mt-3 block text-sm">
              <span className="cursor-pointer font-medium text-forest-700 underline">Add photo ({lot.photo_paths.length}/5)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload.mutate(f); }} />
            </label>
          ) : <p className="mt-3 text-xs text-charcoal-500">{lot.photo_paths.length}/5 photos. Delete one to add another.</p>}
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

/** One lot photo with a delete button. A photo whose file is missing (e.g. uploaded on another
 * laptop) shows a placeholder instead of a broken image, and can still be deleted. */
function LotPhoto({ name, index, deleting, onDelete }: { name: string; index: number; deleting: boolean; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="group relative">
      {broken ? (
        <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-sand-100 p-2 text-center text-xs text-charcoal-500">Photo file not found</div>
      ) : (
        <img src={uploadUrl(name)} alt={`Offcut lot photo ${index + 1}`} onError={() => setBroken(true)} className="aspect-square w-full rounded-lg object-cover" />
      )}
      <button type="button" onClick={onDelete} disabled={deleting} aria-label={`Delete photo ${index + 1}`}
        className="absolute right-1.5 top-1.5 rounded-full bg-white/95 px-2 py-0.5 text-xs font-medium text-red-700 shadow-sm ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50">
        {deleting ? "Deleting…" : "Delete"}
      </button>
    </div>
  );
}
