import { Link } from "react-router-dom";
import { Card, DataTable, ErrorState, LoadingState, PageHeader, StatusBadge, VerificationBadge } from "../../components/ui";
import { LIVE, useGet } from "../../lib/query";
import { dateTime, exactGrams, label } from "../../lib/format";

export default function AdminProcessing() {
  const q = useGet<any>("/api/admin/processing", LIVE);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  return (
    <div className="space-y-6">
      <PageHeader title="Processing" subtitle="Weight reconciliation, verification and rejected material." />
      <Card title="Processing batches">
        <DataTable rows={q.data.processing} rowKey={(p) => p.code} columns={[
          { key: "code", header: "Processing", render: (p) => <Link to={`/processor/${p.code}`} className="font-mono text-xs font-medium text-forest-700 underline">{p.code}</Link> },
          { key: "batch_code", header: "Batch", render: (p) => <span className="font-mono text-xs">{p.batch_code}</span> },
          { key: "input_g", header: "Input", render: (p) => exactGrams(p.input_g) },
          { key: "usable_g", header: "Usable", render: (p) => exactGrams(p.usable_g) },
          { key: "rejected_g", header: "Rejected", render: (p) => exactGrams(p.rejected_g) },
          { key: "loss_g", header: "Loss", render: (p) => exactGrams(p.loss_g) },
          { key: "balanced", header: "Mass balance", render: (p) => p.status !== "completed" ? "—" : p.balanced ? <span className="text-forest-700">✓ balanced</span> : <span className="text-red-600">✗</span> },
          { key: "verification_level", header: "Verification", render: (p) => <VerificationBadge level={p.verification_level} /> },
          { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
          { key: "completed_at", header: "Completed", render: (p) => dateTime(p.completed_at) },
        ]} />
      </Card>
      <Card title="Rejected material">
        <DataTable rows={q.data.rejections} empty="No rejections recorded" columns={[
          { key: "processing_code", header: "Processing", render: (r) => <span className="font-mono text-xs">{r.processing_code}</span> },
          { key: "lot_code", header: "Lot", render: (r) => <span className="font-mono text-xs">{r.lot_code}</span> },
          { key: "input_g", header: "Input", render: (r) => exactGrams(r.input_g) },
          { key: "rejected_g", header: "Rejected", render: (r) => exactGrams(r.rejected_g) },
          { key: "rejection_reasons", header: "Reasons", render: (r) => r.rejection_reasons.map(label).join(", ") },
        ]} />
      </Card>
    </div>
  );
}
