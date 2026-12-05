import { ButtonLink, Card, DataTable, ErrorState, Grid, LoadingState, PageHeader, StatCard } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";

export default function SellerDashboard() {
  const q = useGet<any>("/api/seller/summary");
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const s = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Seller overview" subtitle="Your listed offcuts and how they are being recovered."
        actions={<ButtonLink to="/seller/new">+ Add material</ButtonLink>} />
      <Grid cols={5}>
        <StatCard label="Lots listed" value={s.lots} />
        <StatCard label="Available" value={grams(s.available_g)} tone="green" />
        <StatCard label="Reserved" value={grams(s.reserved_g)} hint="Held for a maker's request" />
        <StatCard label="Collected" value={grams(s.collected_g)} hint="Actual weight recorded by collectors" />
        <StatCard label="Active collections" value={s.active_collections} tone={s.active_collections ? "orange" : "default"} />
      </Grid>
      <Card title="Recent activity on your lots">
        <DataTable rows={s.recent_activity} empty="No activity yet. List your first offcuts." columns={[
          { key: "created_at", header: "When", render: (r) => dateTime(r.created_at) },
          { key: "lot_code", header: "Lot", render: (r) => <span className="font-mono text-xs">{r.lot_code}</span> },
          { key: "event_type", header: "Event", render: (r) => label(r.event_type) },
          { key: "quantity_g", header: "Quantity", render: (r) => grams(r.quantity_g) },
          { key: "reason", header: "Note", render: (r) => r.reason ?? "—" },
        ]} />
      </Card>
    </div>
  );
}
