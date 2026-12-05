import { useState } from "react";
import { CircleMarker, Polyline, Popup, Tooltip } from "react-leaflet";
import { Card, DataTable, ErrorState, Grid, LoadingState, PageHeader, Segmented, StatCard, StatusBadge } from "../../components/ui";
import { LegendDot, MapFrame, STATUS_COLOUR } from "../../components/MapView";
import * as I from "../../components/Icons";
import { useGet } from "../../lib/query";
import { exactGrams, grams, label } from "../../lib/format";

export default function NetworkMap() {
  const q = useGet<any>("/api/admin/map", 20000);
  const [filter, setFilter] = useState("all");
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { lots, hubs, collectors, batches } = q.data;
  const shown = lots.filter((l: any) => filter === "all" || (filter === "available" ? ["available", "partially_reserved"].includes(l.status) : l.status === filter));
  const points: [number, number][] = [...lots.map((l: any) => [l.lat, l.lng]), ...hubs.map((h: any) => [h.lat, h.lng])];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Network map" subtitle="Every listed lot, hub, collector start point and active collection route. Private locations — admin only." />
      <Grid cols={4}>
        <StatCard label="Lots on map" value={lots.length} icon={<I.IconBox />} />
        <StatCard label="Available now" value={grams(lots.filter((l: any) => ["available", "partially_reserved"].includes(l.status)).reduce((s: number, l: any) => s + l.available_g, 0))} tone="green" icon={<I.IconLeaf />} />
        <StatCard label="Hubs" value={hubs.length} icon={<I.IconBuilding />} />
        <StatCard label="Active routes" value={batches.length} icon={<I.IconTruck />} />
      </Grid>
      <Card title="Map" actions={<Segmented value={filter} onChange={setFilter} options={[
        { value: "all", label: "All lots" }, { value: "available", label: "Available" }, { value: "reserved", label: "Reserved" }, { value: "collected", label: "Collected" }]} />}>
        <MapFrame points={points} height={520} legend={<>
          <LegendDot colour={STATUS_COLOUR.available} text="Available" /><LegendDot colour={STATUS_COLOUR.reserved} text="Reserved" />
          <LegendDot colour={STATUS_COLOUR.collected} text="Collected" /><LegendDot colour="#20221f" text="Hub" /><LegendDot colour="#c46f34" text="Collector" ring />
        </>}>
          {batches.map((b: any) => (
            <Polyline key={b.code} positions={[...b.stops.map((s: any) => [s.lat, s.lng]), [b.hub_lat, b.hub_lng]]} pathOptions={{ color: "#226845", weight: 3, dashArray: "6 6" }}>
              <Tooltip sticky>{b.code} · {label(b.status)} · {grams(b.planned_g)}</Tooltip>
            </Polyline>
          ))}
          {shown.map((l: any) => (
            <CircleMarker key={l.code} center={[l.lat, l.lng]} radius={Math.max(7, Math.min(16, 5 + l.estimated_g / 400))}
              pathOptions={{ color: "#fff", weight: 2, fillColor: STATUS_COLOUR[l.status] ?? "#76936a", fillOpacity: 0.9 }}>
              <Popup><div className="space-y-0.5 text-sm"><div className="font-mono text-xs">{l.code}</div><div className="font-semibold">{l.seller_name}</div>
                <div>{label(l.fabric_family)} · {label(l.colour)} · {exactGrams(l.available_g)} available of {exactGrams(l.estimated_g)}</div><div>{label(l.status)}</div></div></Popup>
            </CircleMarker>
          ))}
          {collectors.map((c: any) => (
            <CircleMarker key={c.display_name} center={[c.lat, c.lng]} radius={8} pathOptions={{ color: "#c46f34", weight: 3, fillColor: "#fff", fillOpacity: 1 }}>
              <Tooltip>{c.display_name} · {grams(c.capacity_g)} · {c.is_available ? "available" : "unavailable"}</Tooltip>
            </CircleMarker>
          ))}
          {hubs.map((h: any) => (
            <CircleMarker key={h.name} center={[h.lat, h.lng]} radius={14} pathOptions={{ color: "#fff", weight: 3, fillColor: "#20221f", fillOpacity: 1 }}>
              <Tooltip permanent direction="center" className="stop-label">H</Tooltip>
              <Popup>{h.name} · {h.organisation_name} ({label(h.approval_status)})</Popup>
            </CircleMarker>
          ))}
        </MapFrame>
      </Card>
      <Card title="Locations (list view)">
        <DataTable rows={shown} rowKey={(l) => l.code} columns={[
          { key: "code", header: "Lot", render: (l) => <span className="font-mono text-xs">{l.code}</span> },
          { key: "seller_name", header: "Supplier", render: (l) => <div>{l.seller_name}<div className="text-xs text-charcoal-400">{label(l.seller_category)} · {l.locality}</div></div> },
          { key: "fabric", header: "Material", render: (l) => `${label(l.fabric_family)} · ${label(l.colour)}` },
          { key: "available_g", header: "Available", render: (l) => exactGrams(l.available_g) },
          { key: "coords", header: "Coordinates", render: (l) => <span className="font-mono text-xs">{l.lat.toFixed(4)}, {l.lng.toFixed(4)}</span> },
          { key: "status", header: "Status", render: (l) => <StatusBadge status={l.status} /> },
        ]} />
      </Card>
    </div>
  );
}
