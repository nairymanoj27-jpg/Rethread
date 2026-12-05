import { Link } from "react-router-dom";
import { Card, DataTable, ErrorState, Grid, LoadingState, PageHeader, StatCard, StatusBadge, VerificationBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, grams } from "../../lib/format";

export default function ProcessorQueue({ completed }: { completed?: boolean }) {
  const q = useGet<any[]>("/api/processing", 15000);
  const rows = (q.data ?? []).filter((p) => (completed ? p.status === "completed" : p.status !== "completed"));
  const all = q.data ?? [];
  return (
    <div className="space-y-6">
      <PageHeader title={completed ? "Processing records" : "Inspection queue"}
        subtitle={completed ? "Completed processing with reconciled weights." : "Material received at the hub and waiting for inspection and processing."} />
      {!completed && (
        <Grid cols={4}>
          <StatCard label="Awaiting inspection" value={all.filter((p) => p.status === "pending").length} tone="orange" />
          <StatCard label="In progress" value={all.filter((p) => p.status === "in_progress").length} />
          <StatCard label="Completed" value={all.filter((p) => p.status === "completed").length} tone="green" />
          <StatCard label="Usable recorded" value={grams(all.reduce((s, p) => s + (p.usable_g ?? 0), 0))} />
        </Grid>
      )}
      <Card>
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : (
          <DataTable rows={rows} empty={completed ? "No completed records yet" : "Queue is empty"} columns={[
            { key: "code", header: "Processing", render: (p) => <Link to={`/processor/${p.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{p.code}</Link> },
            { key: "request_title", header: "Request", render: (p) => <div><div>{p.request_title}</div><div className="font-mono text-xs text-charcoal-500">{p.batch_code}</div></div> },
            { key: "inputs", header: "Input lots" },
            { key: "input_g", header: "Input", render: (p) => grams(p.input_g) },
            { key: "usable_g", header: "Usable", render: (p) => grams(p.usable_g) },
            { key: "rejected_g", header: "Rejected", render: (p) => grams(p.rejected_g) },
            { key: "loss_g", header: "Loss", render: (p) => grams(p.loss_g) },
            { key: "verification_level", header: "Verification", render: (p) => <VerificationBadge level={p.verification_level} /> },
            { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
            { key: "created_at", header: "Received", render: (p) => dateTime(p.created_at) },
          ]} />
        )}
      </Card>
    </div>
  );
}
