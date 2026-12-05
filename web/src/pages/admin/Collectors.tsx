import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CircleMarker, Tooltip } from "react-leaflet";
import { Button, Card, cx, DataTable, DemoBadge, ErrorState, LoadingState, Notice, PageHeader, Select, StatusBadge } from "../../components/ui";
import { LegendDot, MapFrame } from "../../components/MapView";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { grams, km, label, lotValue } from "../../lib/format";

const ACTIVE = ["proposed", "assigned", "in_progress", "collected"];

/** Month-end pickup round: the admin picks waiting lots and a collector and activates the batch. */
export default function AdminCollectors() {
  const candidates = useGet<any>("/api/admin/pickup-candidates");
  const collectors = useGet<any[]>("/api/admin/collectors");
  const batches = useGet<any>("/api/admin/batches");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [collector, setCollector] = useState("");
  const [result, setResult] = useState<any>(null);
  const activate = useAction(
    () => api.post("/api/admin/pickups", { lot_codes: [...picked], collector_user_id: collector || null }),
    { success: (r: any) => `Pickup ${r.batch_code} activated`, onSuccess: (r) => { setResult(r); setPicked(new Set()); } });

  const lots: any[] = candidates.data?.lots ?? [];
  const minG: number = candidates.data?.min_pickup_g ?? 5000;
  // Drop selections for lots that another user reserved meanwhile (the list refreshes live).
  const selected = useMemo(() => lots.filter((l) => picked.has(l.code)), [lots, picked]);
  const totalG = selected.reduce((n, l) => n + l.available_g, 0);
  const toggle = (code: string) => setPicked((p) => { const n = new Set(p); n.has(code) ? n.delete(code) : n.add(code); return n; });
  const active = (batches.data?.batches ?? []).filter((b: any) => ACTIVE.includes(b.status));
  const collectorOptions = (collectors.data ?? []).filter((c) => c.status === "active");

  if (candidates.isLoading) return <LoadingState />;
  if (candidates.error) return <ErrorState error={candidates.error} />;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Collectors & pickups"
        subtitle="Pick the lots waiting at homes and shops, choose a collector and activate the month-end pickup. The collector gets the stops, addresses and route immediately." />

      {result && (
        <Notice tone="success">
          Pickup <Link to={`/batches/${result.batch_code}`} className="font-mono font-semibold underline">{result.batch_code}</Link> is active:
          {" "}{result.stops} stops, {grams(result.planned_g)} to {result.hub}.{" "}
          {result.assignment?.assigned ? result.assignment.note : "No collector had spare capacity; assign one under Collections."}
          {" "}It now appears under the collector's <b>My pickups</b>, and as hub stock that makers can claim once it reaches the hub.
        </Notice>
      )}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card title="Waiting for pickup" subtitle="Click a dot or a row to add it to the round. Addresses are private to admin and the assigned collector.">
          {lots.length ? (
            <MapFrame points={lots.map((l) => [l.lat, l.lng] as [number, number])} height={340} legend={<>
              <LegendDot colour="#c46f34" text="Selected" /><LegendDot colour="#2f7f55" text="Waiting" />
            </>}>
              {lots.map((l) => (
                <CircleMarker key={l.code} center={[l.lat, l.lng]} radius={Math.max(8, Math.min(16, 4 + l.available_g / 500))}
                  eventHandlers={{ click: () => toggle(l.code) }}
                  pathOptions={{ color: "#fff", weight: 2, fillColor: picked.has(l.code) ? "#c46f34" : "#2f7f55", fillOpacity: 0.95 }}>
                  <Tooltip>{l.code} · {lotValue(l, "fabric_family")} · {grams(l.available_g)} · {l.locality}</Tooltip>
                </CircleMarker>
              ))}
            </MapFrame>
          ) : <p className="text-sm text-charcoal-500">Nothing is waiting. New listings appear here automatically.</p>}
          <div className="mt-4">
            <DataTable rows={lots} rowKey={(l) => l.code} empty="No lots waiting for pickup" columns={[
              { key: "pick", header: "", render: (l) => (
                <input type="checkbox" checked={picked.has(l.code)} onChange={() => toggle(l.code)} aria-label={`Select ${l.code}`}
                  className="h-4 w-4 accent-forest-600" />) },
              { key: "code", header: "Lot", render: (l) => <span className="font-mono text-xs">{l.code} <DemoBadge show={l.is_demo} text="Demo" /></span> },
              { key: "seller", header: "Supplier", render: (l) => <div>{l.seller_name}<div className="text-xs text-charcoal-500">{label(l.seller_category)} · {l.seller_phone ?? "no phone"}</div></div> },
              { key: "address", header: "Pickup address", render: (l) => <div className="max-w-[16rem] text-sm">{l.pickup_address}<div className="text-xs text-charcoal-500">{l.locality}{l.pickup_availability ? ` · ${l.pickup_availability}` : ""}</div></div> },
              { key: "material", header: "Material", render: (l) => <div>{lotValue(l, "fabric_family")}<div className="text-xs text-charcoal-500">{lotValue(l, "colour")} · {label(l.condition)}</div></div> },
              { key: "available_g", header: "Waiting", render: (l) => <span className="font-medium tabular-nums">{grams(l.available_g)}</span> },
            ]} />
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="Activate pickup batch">
            <div className="space-y-4">
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-charcoal-600">{selected.length} lots selected</span>
                  <span className="text-2xl font-semibold tabular-nums">{grams(totalG)}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand-100">
                  <div className={cx("h-full rounded-full", totalG >= minG ? "bg-forest-500" : "bg-clay-400")} style={{ width: `${Math.min(100, (100 * totalG) / minG)}%` }} />
                </div>
                <p className="mt-1 text-xs text-charcoal-500">{totalG >= minG ? "Enough for an NGO pickup." : `An NGO pickup needs at least ${grams(minG)}.`}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => setPicked(new Set(lots.map((l) => l.code)))} disabled={!lots.length}>Select all</Button>
                <Button variant="secondary" className="flex-1" onClick={() => setPicked(new Set())} disabled={!picked.size}>Clear</Button>
              </div>
              <label className="block text-sm font-medium text-charcoal-700" htmlFor="pickup-collector">Collector
                <div className="mt-1">
                  <Select id="pickup-collector" value={collector} onChange={(e) => setCollector(e.target.value)}
                    options={collectorOptions.map((c) => c.user_id)} placeholder="Automatic: nearest with spare capacity"
                    optionLabel={(id) => { const c = collectorOptions.find((x) => x.user_id === id); return c ? `${c.display_name} · ${grams(c.capacity_g)} · ${c.active_batches} active` : id; }} />
                </div>
              </label>
              <Button className="w-full py-3" disabled={totalG < minG} loading={activate.isPending} onClick={() => activate.mutate()}>
                Activate pickup batch
              </Button>
              <p className="text-xs text-charcoal-500">The collector sees each address, phone number and the suggested route under <b>My pickups</b>, and records the weight at every door.</p>
            </div>
          </Card>

          <Card title="Collectors">
            {collectors.isLoading ? <LoadingState /> : (
              <ul className="divide-y divide-sand-100">
                {(collectors.data ?? []).map((c) => (
                  <li key={c.user_id} className="py-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{c.display_name}</span>
                      <StatusBadge status={c.is_available && c.status === "active" ? "available" : "unavailable"} />
                    </div>
                    <div className="text-xs text-charcoal-500">{c.organisation_name} · capacity {grams(c.capacity_g)} · up to {c.max_stops} stops · {c.active_batches} active</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card title="Active pickups" subtitle="Open a batch to see the route map and each stop's progress.">
        <DataTable rows={active} rowKey={(b) => b.code} empty="No active pickups. Activate one above." columns={[
          { key: "code", header: "Batch", render: (b) => <Link to={`/batches/${b.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{b.code}</Link> },
          { key: "request_title", header: "For" },
          { key: "collector_name", header: "Collector", render: (b) => b.collector_name ?? <span className="text-clay-600">Unassigned</span> },
          { key: "stops", header: "Stops done", render: (b) => `${b.stops_done}/${b.stops}` },
          { key: "planned_g", header: "Planned", render: (b) => grams(b.planned_g) },
          { key: "collected_g", header: "Collected", render: (b) => grams(b.collected_g) },
          { key: "route_distance_m", header: "Route", render: (b) => km(b.route_distance_m) },
          { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
        ]} />
      </Card>
    </div>
  );
}
