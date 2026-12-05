import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, ErrorState, Grid, LoadingState, Notice, PageHeader, StatCard } from "../../components/ui";
import { WeightFlow } from "../../components/WeightBar";
import { LIVE, useGet } from "../../lib/query";
import { grams, label, rupees } from "../../lib/format";

export default function AdminOverview() {
  const q = useGet<any>("/api/admin/overview", LIVE); // new lots, orders and requests appear on their own
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const d = q.data;
  const r = d.users.by_role;
  const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-6">
      <PageHeader title="Platform overview" subtitle="Every number below is a live database query." />
      {(d.unassigned_batches > 0 || d.organisations.pending > 0 || !d.reconciliation_ok) && (
        <div className="space-y-2">
          {d.unassigned_batches > 0 && <Notice tone="warn">{d.unassigned_batches} collection batch(es) have no suitable collector. <Link to="/admin/batches" className="font-medium underline">Assign manually</Link></Notice>}
          {d.organisations.pending > 0 && <Notice tone="warn">{d.organisations.pending} organisation(s) awaiting approval. <Link to="/admin/ngos" className="font-medium underline">Review</Link></Notice>}
          {!d.reconciliation_ok && <Notice tone="warn">Inventory reconciliation found inconsistencies. <Link to="/admin/allocations" className="font-medium underline">Inspect</Link></Notice>}
        </div>
      )}
      <Grid cols={5}>
        <StatCard label="Users" value={d.users.total} hint={`${d.users.suspended} suspended`} />
        <StatCard label="Sellers" value={r.seller ?? 0} />
        <StatCard label="Makers" value={r.maker ?? 0} />
        <StatCard label="NGO organisations" value={d.organisations.total} hint={`${d.organisations.pending} pending`} />
        <StatCard label="Collectors / processors" value={`${r.collector ?? 0} / ${r.processor ?? 0}`} />
        <StatCard label="Material lots" value={d.lots.total} />
        <StatCard label="Available weight" value={grams(d.lots.available_g)} tone="green" />
        <StatCard label="Reserved weight" value={grams(d.weights.reserved_g)} />
        <StatCard label="Active requests" value={d.requests.active} hint={`${d.requests.total} total`} />
        <StatCard label="Products" value={d.products} />
        <StatCard label="Shop orders" value={d.orders.total} hint={`${d.orders.to_ship} to ship · ${rupees(d.orders.revenue_inr)} paid`} tone={d.orders.to_ship ? "orange" : "default"} />
        <StatCard label="Collection batches" value={sum(d.batches)} hint={Object.entries(d.batches).map(([k, v]) => `${label(k)} ${v}`).join(" · ")} />
        <StatCard label="Processing batches" value={sum(d.processing)} hint={Object.entries(d.processing).map(([k, v]) => `${label(k)} ${v}`).join(" · ")} />
        <StatCard label="Reconciliation" value={d.reconciliation_ok ? "Consistent" : "Check"} tone={d.reconciliation_ok ? "green" : "orange"} hint="Lots vs ledger vs allocations" />
      </Grid>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Stock by declared fabric">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.available_by_fabric.map((x: any) => ({ fabric: label(x.fabric_family), Available: x.available_g / 1000, Reserved: x.allocated_g / 1000 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="fabric" tick={{ fontSize: 12 }} />
                <YAxis unit=" kg" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => `${v} kg`} />
                <Legend />
                <Bar dataKey="Available" stackId="a" fill="#2f8a57" />
                <Bar dataKey="Reserved" stackId="a" fill="#8cc6a2" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Recovery pipeline (recorded weights)" subtitle={d.weights.disclaimer}>
          <WeightFlow stages={[
            { label: "Listed", g: d.weights.listed_g }, { label: "Reserved now", g: d.weights.reserved_g },
            { label: "Collected", g: d.weights.collected_g }, { label: "Received at hub", g: d.weights.received_g },
            { label: "Usable", g: d.weights.usable_g }, { label: "Rejected", g: d.weights.rejected_g, tone: "orange" },
          ]} />
        </Card>
      </div>
    </div>
  );
}
