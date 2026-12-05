import { useEffect, useState, type ReactNode } from "react";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { exactGrams, km, label } from "../lib/format";

// Single host without a/b/c subdomains: OSM has deprecated those, and its usage policy blocks
// tile requests that arrive without a Referer.
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const STATUS_COLOUR: Record<string, string> = {
  pending: "#76936a", arrived: "#6d28d9", collected: "#226845", skipped: "#c46f34",
  available: "#2f7f55", partially_reserved: "#0284c7", reserved: "#0369a1", expired: "#a8946c", rejected: "#b91c1c",
};

/** OSM tiles with failure detection; shows a notice when tiles cannot load. */
function Tiles({ onFail }: { onFail: () => void }) {
  // Leaflet measures its box once; when the layout around it changes, re-measure so no grey strip appears.
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  // Tile servers reject requests without a Referer. Set the policy on the tiles themselves so a
  // page-wide "no referrer" setting (some browser extensions inject one) cannot blank the map.
  return <TileLayer attribution={OSM_ATTR} url={OSM_URL} maxZoom={19}
    referrerPolicy="strict-origin-when-cross-origin" eventHandlers={{ tileerror: onFail }} />;
}

/** Keeps the view fitted when the points change (e.g. switching batches). */
function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [36, 36] });
    else if (points.length === 1) map.setView(points[0], 15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export function MapFrame({ points, height = 380, children, legend }: { points: [number, number][]; height?: number; children: ReactNode; legend?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const center: [number, number] = points[0] ?? [12.9716, 77.533];
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-sand-200 shadow-inner" style={{ height }}>
        <MapContainer center={center} zoom={13} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
          <Tiles onFail={() => setFailed(true)} />
          <FitBounds points={points} />
          {children}
        </MapContainer>
        {legend && <div className="pointer-events-none absolute bottom-6 left-2 z-[500] rounded-lg bg-white/95 px-3 py-2 text-[11px] text-charcoal-600 shadow-card">{legend}</div>}
      </div>
      {failed && <p className="mt-2 text-xs text-clay-600">Map tiles could not be loaded (offline or blocked). The list view still shows every location and the stop order.</p>}
    </div>
  );
}

export function LegendDot({ colour, text, ring }: { colour: string; text: string; ring?: boolean }) {
  return (
    <span className="mr-3 inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: ring ? "#fff" : colour, border: `2px solid ${colour}` }} />{text}
    </span>
  );
}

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

/** Collection route: collector start → numbered stops → hub, plus an ordered list fallback. */
export function MapView({ hub, start, stops, legs, routeLabel, totalM, height = 400 }: Props) {
  const ordered = [...stops].sort((a, b) => a.seq - b.seq);
  const path: [number, number][] = [
    ...(start ? [[start.lat, start.lng] as [number, number]] : []),
    ...ordered.map((s) => [s.lat, s.lng] as [number, number]),
    [hub.lat, hub.lng],
  ];
  return (
    <div className="space-y-3">
      {routeLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-charcoal-900"><span className="h-0.5 w-6 border-t-2 border-dashed border-forest-600" />{routeLabel}</span>
          {totalM !== undefined && <span className="text-charcoal-400">≈ {km(totalM)} straight-line · not road distance</span>}
        </div>
      )}
      <MapFrame points={path} height={height} legend={<>
        <LegendDot colour="#20221f" text="Hub" /><LegendDot colour="#20221f" text="Collector start" ring />
        <LegendDot colour={STATUS_COLOUR.pending} text="Pending" /><LegendDot colour={STATUS_COLOUR.collected} text="Collected" /><LegendDot colour={STATUS_COLOUR.skipped} text="Skipped" />
      </>}>
        <Polyline positions={path} pathOptions={{ color: "#226845", weight: 3.5, dashArray: "7 7", opacity: 0.9 }} />
        {start && (
          <CircleMarker center={[start.lat, start.lng]} radius={8} pathOptions={{ color: "#20221f", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}>
            <Tooltip>Collector start point</Tooltip>
          </CircleMarker>
        )}
        {ordered.map((s) => (
          <CircleMarker key={s.seq} center={[s.lat, s.lng]} radius={13}
            pathOptions={{ color: "#ffffff", weight: 2.5, fillColor: STATUS_COLOUR[s.status] ?? "#76936a", fillOpacity: 1 }}>
            <Tooltip permanent direction="center" className="stop-label">{s.seq}</Tooltip>
            <Popup><div className="text-sm"><div className="font-semibold">Stop {s.seq}</div>{s.title}<div>{exactGrams(s.planned_g)} planned · {label(s.status)}</div></div></Popup>
          </CircleMarker>
        ))}
        <CircleMarker center={[hub.lat, hub.lng]} radius={14} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#20221f", fillOpacity: 1 }}>
          <Tooltip permanent direction="center" className="stop-label">H</Tooltip>
          <Popup>{hub.name}</Popup>
        </CircleMarker>
      </MapFrame>
      <ol className="divide-y divide-sand-100 rounded-xl border border-sand-200 bg-sand-50/50 text-sm">
        {start && <li className="flex items-center gap-3 px-3 py-2 text-charcoal-500"><span className="h-5 w-5 rounded-full border-[3px] border-charcoal-800 bg-white" />Start: {label(start.kind)}</li>}
        {ordered.map((s, i) => (
          <li key={s.seq} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: STATUS_COLOUR[s.status] ?? "#76936a" }}>{s.seq}</span>
            <span className="font-medium text-charcoal-800">{s.title}</span>
            <span className="text-charcoal-400">{exactGrams(s.planned_g)} · {label(s.status)}</span>
            {legs?.[i] !== undefined && <span className="ml-auto text-xs text-charcoal-400">leg {km(legs[i])}</span>}
          </li>
        ))}
        <li className="flex items-center gap-3 px-3 py-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-charcoal-800 text-[10px] font-bold text-white">H</span>
          <span className="font-medium">{hub.name}</span>
          {legs && legs.length > ordered.length && <span className="ml-auto text-xs text-charcoal-400">leg {km(legs[legs.length - 1])}</span>}
        </li>
      </ol>
    </div>
  );
}

/** A single private pickup point (seller's own view). */
export function PointMap({ lat, lng, title, height = 220 }: { lat: number; lng: number; title: string; height?: number }) {
  return (
    <MapFrame points={[[lat, lng]]} height={height}>
      <CircleMarker center={[lat, lng]} radius={11} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#226845", fillOpacity: 1 }}>
        <Tooltip>{title}</Tooltip>
      </CircleMarker>
    </MapFrame>
  );
}
