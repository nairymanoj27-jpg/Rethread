import { ButtonLink, Card, DataTable, ErrorState, Grid, LoadingState, Notice, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { t } from "../../lib/i18n";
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
      <PageHeader title={t("Seller overview")} subtitle={t("Your listed offcuts and how they are being recovered.")}
        actions={<ButtonLink to="/seller/new">{t("+ Add material")}</ButtonLink>} />
      <Grid cols={5}>
        <StatCard label={t("Lots listed")} value={s.lots} />
        <StatCard label={t("Available")} value={grams(s.available_g)} tone="green" />
        <StatCard label={t("Reserved")} value={grams(s.reserved_g)} hint={t("Held for a maker's request")} />
        <StatCard label={t("Collected")} value={grams(s.collected_g)} hint={t("Actual weight recorded by collectors")} />
        <StatCard label={t("Earned")} value={e ? rupees(e.confirmed_inr) : "—"} tone="green"
          hint={e?.pending_inr ? `+ ${rupees(e.pending_inr)} ${t("awaiting hub weighing")}` : t("Paid on hub-confirmed weight")} />
      </Grid>
      {e && (
        <Card title={t("Your earnings")} subtitle={`${rupees(e.rates_inr_per_kg.supplier)} ${t("per kg of your fabric confirmed at the hub")}`}>
          <DataTable rows={e.payouts} rowKey={(p) => p.lot_code + p.batch_code} empty={t("Earnings appear once a collector picks up your offcuts.")} columns={[
            { key: "collected_at", header: t("Picked up"), render: (p) => dateTime(p.collected_at) },
            { key: "lot_code", header: t("Lot"), render: (p) => <span className="font-mono text-xs">{p.lot_code}</span> },
            { key: "fabric_family", header: t("Fabric"), render: (p) => label(p.fabric_family) },
            { key: "weight", header: t("Weight"), render: (p) => p.received_g != null ? `${exactGrams(p.received_g)} ${t("at hub")}` : `${exactGrams(p.actual_g)} ${t("at pickup")}` },
            { key: "state", header: t("Status"), render: (p) => <StatusBadge status={p.state} /> },
            { key: "amount_inr", header: t("Amount"), render: (p) => <span className="font-semibold tabular-nums">{rupees(p.amount_inr)}</span> },
          ]} />
          <div className="mt-4"><Notice>{t(e.note)}</Notice></div>
        </Card>
      )}
      <Card title={t("Recent activity on your lots")}>
        <DataTable rows={s.recent_activity} empty={t("No activity yet. List your first offcuts.")} columns={[
          { key: "created_at", header: t("When"), render: (r) => dateTime(r.created_at) },
          { key: "lot_code", header: t("Lot"), render: (r) => <span className="font-mono text-xs">{r.lot_code}</span> },
          { key: "event_type", header: t("Event"), render: (r) => label(r.event_type) },
          { key: "quantity_g", header: t("Quantity"), render: (r) => grams(r.quantity_g) },
          { key: "reason", header: t("Note"), render: (r) => r.reason ?? "—" },
        ]} />
      </Card>
    </div>
  );
}
