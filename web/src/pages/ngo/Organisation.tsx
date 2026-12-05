import { Card, DataTable, DemoBadge, ErrorState, KeyValue, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";

export default function Organisation() {
  const q = useGet<any>("/api/ngo/organisation");
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const { organisation: o, hubs, members } = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title={o.name} subtitle={<span className="flex items-center gap-2"><StatusBadge status={o.approval_status} /><DemoBadge show={o.is_demo} /></span>} />
      <Card title="Organisation and approval">
        <KeyValue items={[
          ["Category", label(o.category)], ["Contact person", o.contact_person], ["Operating area", o.operating_area],
          ["Collection capacity", `${o.collection_capacity_kg} kg / week`], ["Collectors", o.collectors_count],
          ["Hub details", o.hub_details ?? "—"], ["Approval status", <StatusBadge status={o.approval_status} />],
          ["Reviewed", dateTime(o.reviewed_at)], ["Review note", o.review_note ?? "—"],
        ]} />
      </Card>
      <Card title="Hubs">
        <DataTable rows={hubs} empty="No hubs registered" columns={[
          { key: "name", header: "Hub", render: (h) => <span>{h.name} <DemoBadge show={h.is_demo} text="Demo hub" /></span> },
          { key: "locality", header: "Locality" }, { key: "address_line", header: "Address" },
        ]} />
      </Card>
      <Card title="Members and permissions" subtitle="Collector and processor permissions are granted by an admin.">
        <DataTable rows={members} columns={[
          { key: "display_name", header: "Member", render: (m) => <span>{m.display_name} <DemoBadge show={m.collector_is_demo} text="Demo collector" /></span> },
          { key: "roles", header: "Permissions", render: (m) => m.roles.map(label).join(", ") },
          { key: "capacity_g", header: "Capacity", render: (m) => grams(m.capacity_g) },
          { key: "max_stops", header: "Max stops", render: (m) => m.max_stops ?? "—" },
          { key: "is_available", header: "Available", render: (m) => m.is_available == null ? "—" : m.is_available ? "Yes" : "No" },
          { key: "status", header: "Account", render: (m) => <StatusBadge status={m.status} /> },
        ]} />
      </Card>
    </div>
  );
}
