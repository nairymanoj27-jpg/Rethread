import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge, cx } from "../../components/ui";
import { MapView } from "../../components/MapView";
import { useGet } from "../../lib/query";
import { grams } from "../../lib/format";

export default function NgoMap() {
  const list = useGet<any[]>("/api/batches");
  const active = (list.data ?? []).filter((b) => ["proposed", "assigned", "in_progress", "collected"].includes(b.status));
  const [picked, setPicked] = useState<string | null>(null);
  const code = picked ?? active[0]?.code ?? null;
  const detail = useGet<any>(code ? `/api/batches/${code}` : null);
  return (
    <div className="space-y-4">
      <PageHeader title="Map" subtitle="Authorised pickup locations and the suggested stop order for active batches." />
      {list.isLoading ? <LoadingState /> : !active.length ? <EmptyState title="No active batches" /> : (
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <Card title="Active batches">
            <ul className="space-y-1">
              {active.map((b) => (
                <li key={b.code}>
                  <button onClick={() => setPicked(b.code)} className={cx("w-full rounded-md px-3 py-2 text-left text-sm", b.code === code ? "bg-forest-50 ring-1 ring-forest-300" : "hover:bg-sand-50")}>
                    <div className="font-mono text-xs">{b.code}</div>
                    <div className="flex items-center justify-between gap-2"><span>{grams(b.planned_g)} · {b.stops} stops</span><StatusBadge status={b.status} /></div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={code ? <Link className="underline" to={`/batches/${code}`}>{code}</Link> : "Batch"}>
            {detail.isLoading ? <LoadingState /> : detail.error ? <ErrorState error={detail.error} /> : detail.data?.route ? (
              <MapView key={code} hub={{ lat: detail.data.hub.lat, lng: detail.data.hub.lng, name: detail.data.hub.name }} start={detail.data.route.start}
                legs={detail.data.route.legs_m} routeLabel={detail.data.route.label} totalM={detail.data.route.total_m} height={460}
                stops={detail.data.stops.map((s: any) => ({ seq: s.seq, lat: s.pickup_lat, lng: s.pickup_lng, planned_g: s.planned_g, status: s.status, title: `${s.seller_name} · ${s.locality}` }))} />
            ) : <EmptyState title="Route not available for your role" />}
          </Card>
        </div>
      )}
    </div>
  );
}
