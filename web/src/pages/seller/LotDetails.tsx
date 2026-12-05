import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, PageHeader, StatusBadge, Swatch, VerificationBadge } from "../../components/ui";
import { api, uploadUrl } from "../../lib/api";
import { PointMap } from "../../components/MapView";
import { t } from "../../lib/i18n";
import { useAction, useGet } from "../../lib/query";
import { dateOnly, dateTime, grams, label, lotValue } from "../../lib/format";

export default function LotDetails() {
  const { code } = useParams();
  const q = useGet<any>(`/api/lots/${code}`);
  const withdraw = useAction(() => api.post(`/api/lots/${code}/withdraw`), { success: () => t("Lot withdrawn") });
  const upload = useAction((f: File) => api.upload(`/api/lots/${code}/photos`, f), { success: () => t("Photo added") });
  const removePhoto = useAction((name: string) => api.del(`/api/lots/${code}/photos/${name}`), { success: () => t("Photo deleted") });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { lot, allocations, events, can_withdraw } = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title={<span className="font-mono">{lot.code}</span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={lot.status} /><VerificationBadge level={lot.verification} /><DemoBadge show={lot.is_demo} /></span>}
        actions={can_withdraw && <Button variant="danger" loading={withdraw.isPending}
          onClick={() => window.confirm(t("Withdraw this lot? Makers will no longer be matched to it.")) && withdraw.mutate()}>{t("Withdraw lot")}</Button>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={t("Lot details")} className="lg:col-span-2">
          <KeyValue items={[
            [t("Fabric (supplier declared)"), lotValue(lot, "fabric_family")],
            [t("Colour"), lot.colour === "other" ? lotValue(lot, "colour") : <Swatch colour={lot.colour} />],
            [t("Format"), lotValue(lot, "format")], [t("Condition"), label(lot.condition)],
            [t("Declared weight"), grams(lot.estimated_g)], [t("Available"), grams(lot.available_g)],
            [t("Reserved"), grams(lot.allocated_g)],
            [t("Locality (public)"), lot.locality], [t("Pickup address (private)"), lot.pickup_address],
            [t("Availability"), lot.pickup_availability ?? "—"], [t("Available until"), dateOnly(lot.available_until)],
            [t("Notes"), lot.notes ?? "—"],
          ]} />
        </Card>
        <div className="space-y-6">
        <Card title={t("Pickup location")} subtitle={t("Private: only you, the assigned collector, hub staff and admin see this.")}>
          <PointMap lat={lot.pickup_lat} lng={lot.pickup_lng} title={lot.pickup_address} />
        </Card>
        <Card title={t("Photos")} subtitle={t("Photos do not prove fibre composition.")}>
          <div className="grid grid-cols-2 gap-2">
            {lot.photo_paths.map((p: string, i: number) => (
              <LotPhoto key={p} name={p} index={i} deleting={removePhoto.isPending && removePhoto.variables === p}
                onDelete={() => window.confirm(t("Delete this photo? This cannot be undone.")) && removePhoto.mutate(p)} />
            ))}
          </div>
          {lot.photo_paths.length === 0 && <p className="text-sm text-charcoal-500">{t("No photos yet.")}</p>}
          {lot.photo_paths.length < 5 ? (
            <label className="mt-3 block text-sm">
              <span className="cursor-pointer font-medium text-forest-700 underline">{t("Add photo")} ({lot.photo_paths.length}/5)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload.mutate(f); }} />
            </label>
          ) : <p className="mt-3 text-xs text-charcoal-500">{lot.photo_paths.length}/5 · {t("Delete one to add another.")}</p>}
        </Card>
        </div>
      </div>
      <Card title={t("Allocations and collections")} subtitle={t("Reserved quantities are managed by the platform; sellers cannot edit allocated stock.")}>
        <DataTable rows={allocations} empty={t("Not allocated to any request yet")} columns={[
          { key: "request_code", header: t("Request"), render: (r) => <span className="font-mono text-xs">{r.request_code}</span> },
          { key: "intended_use", header: t("For") },
          { key: "allocated_g", header: t("Allocated"), render: (r) => grams(r.allocated_g) },
          { key: "status", header: t("Status"), render: (r) => <StatusBadge status={r.status} /> },
          { key: "batch_code", header: t("Collection"), render: (r) => r.batch_code ? <span className="font-mono text-xs">{r.batch_code} <StatusBadge status={r.batch_status} /></span> : "—" },
          { key: "actual_g", header: t("Collected"), render: (r) => grams(r.actual_g) },
          { key: "release_reason", header: t("Note"), render: (r) => r.release_reason ?? "—" },
        ]} />
      </Card>
      <Card title={t("Inventory ledger")} subtitle={t("Append-only events for this lot.")}>
        <DataTable rows={events} columns={[
          { key: "created_at", header: t("When"), render: (r) => dateTime(r.created_at) },
          { key: "event_type", header: t("Event"), render: (r) => label(r.event_type) },
          { key: "quantity_g", header: t("Quantity"), render: (r) => grams(r.quantity_g) },
          { key: "allocated_delta_g", header: t("Reserved Δ"), render: (r) => r.allocated_delta_g ? `${r.allocated_delta_g > 0 ? "+" : ""}${r.allocated_delta_g} g` : "—" },
          { key: "reason", header: t("Reason"), render: (r) => r.reason ?? "—" },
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
        <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-sand-100 p-2 text-center text-xs text-charcoal-500">{t("Photo file not found")}</div>
      ) : (
        <img src={uploadUrl(name)} alt={`Offcut lot photo ${index + 1}`} onError={() => setBroken(true)} className="aspect-square w-full rounded-lg object-cover" />
      )}
      <button type="button" onClick={onDelete} disabled={deleting} aria-label={`Delete photo ${index + 1}`}
        className="absolute right-1.5 top-1.5 rounded-full bg-white/95 px-2 py-0.5 text-xs font-medium text-red-700 shadow-sm ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50">
        {deleting ? t("Deleting…") : t("Delete")}
      </button>
    </div>
  );
}
