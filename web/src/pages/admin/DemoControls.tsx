import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, DataTable, Field, Input, Notice, PageHeader } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { label } from "../../lib/format";

export default function AdminDemo() {
  const [confirm, setConfirm] = useState("");
  const navigate = useNavigate();
  const demo = useGet<any>("/api/auth/demo-accounts");
  const rec = useGet<any>("/api/admin/reconciliation");
  const reset = useAction(() => api.post("/api/admin/demo/reset", { confirm }), {
    success: (r: any) => `Demo data reset: ${r.users} users, ${r.lots} lots. Demo product ${r.demo_product}.`,
    onSuccess: () => { setConfirm(""); navigate("/admin"); },
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Demo controls" subtitle="Admin only. Use before a presentation to return to the known starting scenario." />
      <Card title="Reset and reseed demonstration scenario">
        <div className="space-y-4">
          <Notice tone="warn">
            This permanently deletes ALL rows (users, lots, requests, batches, products, audit log) and recreates the deterministic demo data:
            three compatible cotton lots (2,000 g + 1,000 g + 2,000 g), noise lots, two makers, one approved demo NGO with four demo collectors,
            a pending NGO, a processor and one pre-completed demo product. Your admin session stays valid.
          </Notice>
          <Field label='Type "RESET" to confirm'><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="max-w-xs" /></Field>
          <Button variant="danger" disabled={confirm !== "RESET"} loading={reset.isPending} onClick={() => reset.mutate()}>Reset demo data</Button>
        </div>
      </Card>
      <Card title="Health checks">
        {rec.data && <Notice tone={rec.data.ok ? "success" : "warn"}>Inventory reconciliation: {rec.data.ok ? `consistent across ${rec.data.lots_checked} lots` : "inconsistencies found"}.</Notice>}
      </Card>
      {demo.data?.enabled && (
        <Card title="Demo accounts" subtitle={`Password for all: ${demo.data.password}`}>
          <DataTable rows={demo.data.accounts} rowKey={(a) => a.username} columns={[
            { key: "username", header: "Username", render: (a) => <span className="font-mono text-xs">{a.username}</span> },
            { key: "display_name", header: "Name" },
            { key: "roles", header: "Roles", render: (a) => a.roles.map(label).join(", ") },
            { key: "organisation_status", header: "Organisation", render: (a) => a.organisation_status ? label(a.organisation_status) : "—" },
          ]} />
        </Card>
      )}
    </div>
  );
}
