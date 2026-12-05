import { Card, DemoBadge, KeyValue, LoadingState, PageHeader, StatusBadge } from "../components/ui";
import { useGet } from "../lib/query";
import { grams, label } from "../lib/format";

export default function Profile() {
  const q = useGet<any>("/api/auth/me");
  if (q.isLoading || !q.data) return <LoadingState />;
  const { user, profile } = q.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Profile" actions={<DemoBadge show={user.is_demo} text="Demo account" />} />
      <Card title="Account">
        <KeyValue items={[
          ["Name", user.display_name], ["Username", user.username], ["Roles", user.roles.map(label).join(", ")],
          ["Status", <StatusBadge status={user.status} />],
          ["Organisation", user.organisation_name ?? "—"],
          ["Organisation status", user.organisation_status ? <StatusBadge status={user.organisation_status} /> : "—"],
        ]} />
      </Card>
      {profile.seller && <Card title="Seller profile"><KeyValue items={[
        ["Category", label(profile.seller.category)], ["Locality (public)", profile.seller.locality],
        ["Pickup address (private)", profile.seller.address_line], ["Availability", profile.seller.availability ?? "—"],
      ]} /></Card>}
      {profile.maker && <Card title="Maker profile"><KeyValue items={[
        ["Maker type", label(profile.maker.maker_type)], ["Organisation", profile.maker.organisation_name ?? "—"],
        ["Locality", profile.maker.locality], ["Product interests", profile.maker.product_interests.join(", ") || "—"],
        ["Preferred fabrics", profile.maker.preferred_fabrics.map(label).join(", ") || "—"],
      ]} /></Card>}
      {profile.collector && <Card title="Collector profile"><KeyValue items={[
        ["Capacity", grams(profile.collector.capacity_g)], ["Max stops", profile.collector.max_stops],
        ["Max active batches", profile.collector.max_active_batches],
        ["Available", profile.collector.is_available ? "Yes" : "No"], ["Vehicle", profile.collector.vehicle ?? "—"],
      ]} /></Card>}
    </div>
  );
}
