import { Card, KeyValue, LoadingState, Notice, StatusBadge } from "../components/ui";
import { useGet } from "../lib/query";

export default function Pending() {
  const org = useGet<any>("/api/ngo/organisation");
  return (
    <div className="mx-auto max-w-2xl">
      <Card title="Organisation awaiting approval">
        {org.isLoading ? <LoadingState /> : (
          <div className="space-y-4">
            <Notice tone="warn">
              An admin must review and approve your organisation before you can receive collection batches or record hub and processing work.
            </Notice>
            {org.data && (
              <KeyValue items={[
                ["Organisation", org.data.organisation.name],
                ["Status", <StatusBadge status={org.data.organisation.approval_status} />],
                ["Operating area", org.data.organisation.operating_area],
                ["Review note", org.data.organisation.review_note ?? "—"],
              ]} />
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
