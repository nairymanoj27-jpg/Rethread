import { Link } from "react-router-dom";
import { ButtonLink, Card, DataTable, ErrorState, Grid, LoadingState, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { describe } from "../History";
import { useGet } from "../../lib/query";
import { dateTime, grams } from "../../lib/format";

export default function MakerDashboard() {
  const s = useGet<any>("/api/maker/summary");
  const reqs = useGet<any[]>("/api/requests");
  if (s.isLoading) return <LoadingState />;
  if (s.error) return <ErrorState error={s.error} />;
  const d = s.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Maker overview" subtitle="Your demand drives which scattered offcuts get recovered."
        actions={<ButtonLink to="/maker/new">+ Request material</ButtonLink>} />
      <Grid cols={4}>
        <StatCard label="Active requests" value={d.active_requests} hint="Open or partially matched" />
        <StatCard label="Matched requests" value={d.matched_requests} hint="Reserved → processing" tone="green" />
        <StatCard label="Reserved material" value={grams(d.reserved_g)} />
        <StatCard label="Active collections" value={d.active_collections} />
        <StatCard label="Collected" value={grams(d.collected_g)} />
        <StatCard label="Received at hub" value={grams(d.received_g)} />
        <StatCard label="Usable after processing" value={grams(d.usable_g)} tone="green" />
        <StatCard label="Products created" value={d.products} />
      </Grid>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Latest requests" actions={<Link to="/maker/requests" className="text-sm text-forest-700 underline">All requests</Link>}>
          <DataTable rows={(reqs.data ?? []).slice(0, 6)} empty="No requests yet" columns={[
            { key: "code", header: "Request", render: (r) => <Link to={`/maker/requests/${r.code}`} className="font-medium text-forest-700 underline">{r.title}</Link> },
            { key: "progress", header: "Reserved", render: (r) => `${grams(r.allocated_g)} / ${grams(r.required_g)}` },
            { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]} />
        </Card>
        <Card title="Recent activity">
          <DataTable rows={d.recent_activity} empty="No activity yet" columns={[
            { key: "created_at", header: "When", render: (r) => dateTime(r.created_at) },
            { key: "action", header: "Action", render: (r) => describe(r.action) },
            { key: "entity_code", header: "Ref", render: (r) => <span className="font-mono text-xs">{r.entity_code}</span> },
          ]} />
        </Card>
      </div>
    </div>
  );
}
