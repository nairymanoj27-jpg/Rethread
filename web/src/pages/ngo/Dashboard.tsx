import { Link } from "react-router-dom";
import { Card, DataTable, DemoBadge, ErrorState, Grid, LoadingState, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { grams } from "../../lib/format";

export default function NgoDashboard() {
  const s = useGet<any>("/api/ngo/summary", 15000);
  const batches = useGet<any[]>("/api/batches");
  if (s.isLoading) return <LoadingState />;
  if (s.error) return <ErrorState error={s.error} />;
  const d = s.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Collection partner overview"
        subtitle={d.organisation && <span className="flex items-center gap-2">{d.organisation.name} <StatusBadge status={d.organisation.approval_status} /> <DemoBadge show={d.organisation.is_demo} /></span>} />
      <Grid cols={4}>
        <StatCard label="Active batches" value={d.active_batches} />
        <StatCard label="Pending pickups" value={d.pending_pickups} tone={d.pending_pickups ? "orange" : "default"} />
        <StatCard label="Completed pickups" value={d.completed_pickups} tone="green" />
        <StatCard label="Unassigned batches" value={d.unassigned_batches} tone={d.unassigned_batches ? "orange" : "default"} hint="Need admin assignment" />
        <StatCard label="Material collected" value={grams(d.collected_g)} />
        <StatCard label="Received at hub" value={grams(d.received_g)} />
        <StatCard label="Processing queue" value={d.processing_queue} />
        <StatCard label="Completed batches" value={d.completed_batches} />
      </Grid>
      <Card title="Collection batches" actions={<Link to="/ngo/batches" className="text-sm text-forest-700 underline">All batches</Link>}>
        <DataTable rows={(batches.data ?? []).slice(0, 8)} empty="No batches yet" columns={[
          { key: "code", header: "Batch", render: (b) => <Link to={`/batches/${b.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{b.code}</Link> },
          { key: "request_title", header: "For request" },
          { key: "collector_name", header: "Collector", render: (b) => b.collector_name ?? <span className="text-orange-600">Unassigned</span> },
          { key: "stops", header: "Stops", render: (b) => `${b.stops_done}/${b.stops}` },
          { key: "planned_g", header: "Planned", render: (b) => grams(b.planned_g) },
          { key: "status", header: "Status", render: (b) => <StatusBadge status={b.status} /> },
        ]} />
      </Card>
    </div>
  );
}
