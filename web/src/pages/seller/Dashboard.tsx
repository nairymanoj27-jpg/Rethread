import { ButtonLink, Card, DataTable, ErrorState, Grid, LoadingState, Notice, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, exactGrams, grams, label, rupees } from "../../lib/format";

export default function SellerDashboard() {
  const q = useGet<any>("/api/seller/summary");
  const earnings = useGet<any>("/api/seller/earnings");
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const s = q.data;
  const e = earnings.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Seller overview" subtitle="Your listed offcuts and how they are being recovered."
        actions={<ButtonLink to="/seller/new">+ Add material</ButtonLink>} />
      <Grid cols={5}>
        <StatCard label="Lots listed" value={s.lots} />
        <StatCard label="Available" value={grams(s.available_g)} tone="green" />
        <StatCard label="Reserved" value={grams(s.reserved_g)} hint="Held for a maker's request" />
        <StatCard label="Collected" value={grams(s.collected_g)} hint="Actual weight recorded by collectors" />
        <StatCard label="Earned" value={e ? rupees(e.confirmed_inr) : "—"} tone="green"
          hint={e?.pending_inr ? `+ ${rupees(e.pending_inr)} awaiting hub weighing` : "Paid on hub-confirmed weight"} />
      </Grid>
      {e && (
        <Card title="Your earnings" subtitle={`${rupees(e.rates_inr_per_kg.supplier)} per kg of your fabric confirmed at the hub`}>
          <DataTable rows={e.payouts} rowKey={(p) => p.lot_code + p.batch_code} empty="Earnings appear once a collector picks up your offcuts." columns={[
            { key: "collected_at", header: "Picked up", render: (p) => dateTime(p.collected_at) },
            { key: "lot_code", header: "Lot", render: (p) => <span className="font-mono text-xs">{p.lot_code}</span> },
            { key: "fabric_family", header: "Fabric", render: (p) => label(p.fabric_family) },
            { key: "weight", header: "Weight", render: (p) => p.received_g != null ? `${exactGrams(p.received_g)} at hub` : `${exactGrams(p.actual_g)} at pickup` },
            { key: "state", header: "Status", render: (p) => <StatusBadge status={p.state} /> },
            { key: "amount_inr", header: "Amount", render: (p) => <span className="font-semibold tabular-nums">{rupees(p.amount_inr)}</span> },
          ]} />
          <div className="mt-4"><Notice>{e.note}</Notice></div>
        </Card>
      )}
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
