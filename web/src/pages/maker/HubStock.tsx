import { Button, ButtonLink, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { dateTime, grams, label } from "../../lib/format";

const AT_HUB = ["received", "completed"];

/** Material gathered by the month-end pickup, waiting at the hub for an NGO or maker to claim. */
export default function HubStock() {
  const q = useGet<any[]>("/api/hub-stock");
  const claim = useAction((code: string) => api.post(`/api/hub-stock/${code}/claim`),
    { success: "Claimed. The stock is now yours and appears in your requests and shop listings." });
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const rows = q.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Hub stock" subtitle="Fabric collected in the month-end pickup round. Claim a batch once it reaches the hub; after sorting you can turn it into shop listings." />
      {!rows.length ? <EmptyState title="No hub stock yet">When the admin activates a pickup round, it appears here and becomes claimable once the hub receives it.</EmptyState> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => {
            const atHub = AT_HUB.includes(r.batch_status);
            return (
              <Card key={r.request_code}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{r.title}</div>
                    <div className="mt-0.5 font-mono text-xs text-charcoal-500">{r.batch_code}</div>
                  </div>
                  <StatusBadge status={r.claimed_by ? "claimed" : atHub ? "at_hub" : "on_the_way"} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-charcoal-500">Planned</dt><dd className="font-medium tabular-nums">{grams(r.planned_g)}</dd></div>
                  <div><dt className="text-xs text-charcoal-500">At hub</dt><dd className="font-medium tabular-nums">{grams(r.received_g)}</dd></div>
                  <div><dt className="text-xs text-charcoal-500">Usable after sorting</dt><dd className="font-medium tabular-nums">{grams(r.usable_g)}</dd></div>
                </dl>
                <div className="mt-3 text-xs text-charcoal-500">
                  {r.sources} sources · {(r.fabrics ?? []).map(label).join(", ") || "—"} · pickup <StatusBadge status={r.batch_status} />
                  {r.received_at && <> · received {dateTime(r.received_at)}</>}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {!r.claimed_by && (atHub
                    ? <Button loading={claim.isPending && claim.variables === r.request_code} onClick={() => claim.mutate(r.request_code)}>Claim this stock</Button>
                    : <span className="text-sm text-charcoal-500">Claimable once the hub receives it.</span>)}
                  {r.claimed_by && <span className="text-sm">Claimed by <b>{r.claimed_by}</b></span>}
                  {r.claimed_by_me && r.processing_status === "completed" && (
                    <ButtonLink to={`/maker/products?processing=${r.processing_code}`} variant="secondary">Create shop listing</ButtonLink>)}
                  {r.claimed_by_me && r.processing_status !== "completed" && <span className="text-sm text-charcoal-500">Being sorted at the hub; listings open after processing.</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
