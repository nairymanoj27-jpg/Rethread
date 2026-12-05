import { useParams } from "react-router-dom";
import { Card, DataTable, DemoBadge, ErrorState, LoadingState, Notice, StatusBadge, VerificationBadge } from "../../components/ui";
import { WeightFlow } from "../../components/WeightBar";
import { QrCard } from "../../components/QrCard";
import { useGet } from "../../lib/query";
import { dateTime, exactGrams, label } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

export default function Passport() {
  const { code = "" } = useParams();
  const q = useGet<any>(`/api/public/passport/${code}`);
  if (q.isLoading) return <LoadingState text="Loading material passport…" />;
  if (q.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={q.error} /></div>;
  const { product: p, material: m, journey: j, disclaimer } = q.data;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div className="overflow-hidden rounded-2xl border border-forest-200 bg-white shadow-card">
        <div className="bg-forest-700 px-6 py-3 text-sm font-medium uppercase tracking-wider text-forest-50">Material passport</div>
        <div className="grid gap-6 p-6 md:grid-cols-[12rem_1fr_auto]">
          <ProductImage path={p.photo_path} className="aspect-square w-full rounded-xl" />
          <div>
            <div className="flex flex-wrap items-center gap-2"><DemoBadge show={p.is_demo} /><VerificationBadge level={m.processing_verification} /></div>
            <h1 className="mt-2 text-2xl font-semibold">{p.title}</h1>
            <div className="text-charcoal-600">{label(p.product_type)} · made by a {label(p.maker_type).toLowerCase()}</div>
            <div className="mt-3 font-mono text-sm">{p.product_code}</div>
            <p className="mt-3 text-sm text-charcoal-700">{p.description}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {m.fabric_families.map((f: string) => <span key={f} className="rounded-full bg-forest-50 px-3 py-1 font-medium text-forest-800">{label(f)}</span>)}
              <span className="rounded-full bg-sand-100 px-3 py-1">{m.source_count} sources combined</span>
              <span className="rounded-full bg-sand-100 px-3 py-1">{exactGrams(p.material_used_g)} used in this product</span>
            </div>
          </div>
          <QrCard code={p.product_code} compact actions />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recorded weights" subtitle="Each figure was recorded at a separate stage.">
          <WeightFlow stages={[
            { label: "Allocated", g: m.allocated_g }, { label: "Collected", g: m.collected_g },
            { label: "Received at hub", g: m.received_g }, { label: "Usable", g: m.usable_g },
            { label: "Rejected", g: m.rejected_g, tone: "orange" }, { label: "Process loss", g: m.loss_g, tone: "grey" },
          ]} />
          <div className="mt-4 flex flex-wrap gap-2">{m.verification_levels.map((v: string) => <VerificationBadge key={v} level={v} />)}</div>
        </Card>
        <Card title="Journey">
          <ol className="relative space-y-4 border-l-2 border-forest-200 pl-5">
            {j.milestones.map((s: any) => (
              <li key={s.label} className="relative">
                <span className="absolute -left-[1.72rem] top-1 h-3 w-3 rounded-full border-2 border-white bg-forest-500" />
                <div className="text-sm font-medium">{s.label}</div>
                <div className="text-xs text-charcoal-500">{dateTime(s.at)} · <span className="font-mono">{s.reference}</span></div>
              </li>
            ))}
          </ol>
          <div className="mt-4 space-y-1 text-sm text-charcoal-600">
            <div>Hub: {j.hub_name} <DemoBadge show={j.hub_is_demo} text="Demo hub" /></div>
            <div>Collection partner: {j.organisation_name} <DemoBadge show={j.organisation_is_demo} text="Demo" /></div>
            <div>Pickup: {j.collector_label}</div>
          </div>
        </Card>
      </div>

      <Card title="Material sources" subtitle="Locality and supplier category only. Names, addresses and contact details are never published.">
        <DataTable rows={m.sources} rowKey={(s) => s.source_label} columns={[
          { key: "source_label", header: "Source", render: (s) => <span>{s.source_label} <DemoBadge show={s.is_demo} text="Demo" /></span> },
          { key: "seller_category", header: "Supplier type", render: (s) => label(s.seller_category) },
          { key: "locality", header: "Locality" },
          { key: "fabric", header: "Fabric", render: (s) => s.verified_fabric ? `${label(s.verified_fabric)} (verified)` : `${label(s.declared_fabric)} (declared)` },
          { key: "colour", header: "Colour", render: (s) => label(s.colour) },
          { key: "allocated_g", header: "Allocated", render: (s) => exactGrams(s.allocated_g) },
          { key: "collected_g", header: "Collected", render: (s) => exactGrams(s.collected_g) },
          { key: "received_g", header: "Received", render: (s) => exactGrams(s.received_g) },
          { key: "usable_g", header: "Usable", render: (s) => exactGrams(s.usable_g) },
          { key: "verification", header: "Verification", render: (s) => <VerificationBadge level={s.verification} /> },
        ]} />
      </Card>

      <div className="flex flex-wrap gap-4 text-sm">
        <span>Collection <span className="font-mono">{j.collection_code}</span> <StatusBadge status="completed" /></span>
        <span>Processing <span className="font-mono">{j.processing_code}</span> <StatusBadge status="completed" /></span>
      </div>
      <Notice>{disclaimer}</Notice>
    </div>
  );
}
