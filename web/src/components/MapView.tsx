import { useState } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { exactGrams, km, label } from "../lib/format";

export interface MapStop { seq: number; lat: number; lng: number; title: string; planned_g: number; status: string }
interface Props {
  hub: { lat: number; lng: number; name: string };
  start?: { lat: number; lng: number; kind: string } | null;
  stops: MapStop[];
  legs?: number[];
  routeLabel?: string;
  totalM?: number;
  height?: number;
}

const STATUS_COLOUR: Record<string, string> = { pending: "#64748b", arrived: "#4f46e5", collected: "#226f45", skipped: "#f97316" };

/** Leaflet + OpenStreetMap tiles. The ordered list below always renders, so the
 * route is still usable if tiles fail to load (offline venue Wi-Fi, etc.). */
export function MapView({ hub, start, stops, legs, routeLabel, totalM, height = 380 }: Props) {
  const [tilesFailed, setTilesFailed] = useState(false);
  const ordered = [...stops].sort((a, b) => a.seq - b.seq);
  const path: [number, number][] = [
    ...(start ? [[start.lat, start.lng] as [number, number]] : []),
    ...ordered.map((s) => [s.lat, s.lng] as [number, number]),
    [hub.lat, hub.lng],
  ];
  const bounds = path.length > 1 ? path : [[hub.lat - 0.01, hub.lng - 0.01], [hub.lat + 0.01, hub.lng + 0.01]] as [number, number][];

  return (
    <div className="space-y-3">
      {routeLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-navy-900">{routeLabel}</span>
          {totalM !== undefined && <span className="text-slate-500">≈ {km(totalM)} straight-line, not road distance</span>}
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-slate-200" style={{ height }}>
        <MapContainer bounds={bounds} boundsOptions={{ padding: [30, 30] }} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{ tileerror: () => setTilesFailed(true) }}
          />
          <Polyline positions={path} pathOptions={{ color: "#226f45", weight: 3, dashArray: "6 6" }} />
          {start && (
            <CircleMarker center={[start.lat, start.lng]} radius={7} pathOptions={{ color: "#0f1b2d", fillColor: "#ffffff", fillOpacity: 1 }}>
              <Tooltip>Collector start point</Tooltip>
            </CircleMarker>
          )}
          {ordered.map((s) => (
            <CircleMarker key={s.seq} center={[s.lat, s.lng]} radius={11}
              pathOptions={{ color: "#ffffff", weight: 2, fillColor: STATUS_COLOUR[s.status] ?? "#64748b", fillOpacity: 1 }}>
              <Tooltip permanent direction="center" className="!border-0 !bg-transparent !p-0 !text-xs !font-bold !text-white !shadow-none">{s.seq}</Tooltip>
            </CircleMarker>
          ))}
          <CircleMarker center={[hub.lat, hub.lng]} radius={13} pathOptions={{ color: "#ffffff", weight: 2, fillColor: "#0f1b2d", fillOpacity: 1 }}>
            <Tooltip direction="top" offset={[0, -10]}>{hub.name}</Tooltip>
          </CircleMarker>
        </MapContainer>
      </div>
      {tilesFailed && <p className="text-xs text-orange-700">Map tiles could not be loaded. Use the ordered stop list below.</p>}
      <ol className="space-y-1 text-sm">
        {start && <li className="text-slate-500">Start: {label(start.kind)}</li>}
        {ordered.map((s, i) => (
          <li key={s.seq} className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: STATUS_COLOUR[s.status] ?? "#64748b" }}>{s.seq}</span>
            <span>{s.title}</span>
            <span className="text-slate-500">· {exactGrams(s.planned_g)} planned · {label(s.status)}</span>
            {legs?.[i] !== undefined && <span className="text-slate-400">· leg {km(legs[i])}</span>}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-navy-900 text-[10px] font-bold text-white">H</span>
          {hub.name}{legs && legs.length > ordered.length && <span className="text-slate-400">· leg {km(legs[legs.length - 1])}</span>}
        </li>
      </ol>
    </div>
  );
}
