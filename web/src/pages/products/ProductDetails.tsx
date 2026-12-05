import { Link, useParams } from "react-router-dom";
import { ButtonLink, DemoBadge, ErrorState, KeyValue, LoadingState, VerificationBadge } from "../../components/ui";
import { QrCard } from "../../components/QrCard";
import { useGet } from "../../lib/query";
import { exactGrams, label } from "../../lib/format";
import { ProductImage } from "./ProductList";

export default function ProductDetails() {
  const { code = "" } = useParams();
  const q = useGet<any>(`/api/public/passport/${code}`);
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={q.error} /></div>;
  const { product: p, material: m } = q.data;
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link to="/products" className="text-sm text-forest-700 underline">← All products</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <ProductImage path={p.photo_path} className="aspect-square w-full rounded-2xl" />
        <div className="space-y-5">
          <div>
            <div className="flex items-center gap-2"><DemoBadge show={p.is_demo} /><VerificationBadge level={m.processing_verification} /></div>
            <h1 className="mt-2 text-3xl font-semibold">{p.title}</h1>
            <div className="mt-1 text-charcoal-600">{label(p.product_type)} · {p.quantity} unit(s)</div>
          </div>
          <p className="text-charcoal-700">{p.description}</p>
          <KeyValue items={[
            ["Material used", exactGrams(p.material_used_g)], ["Fabrics", m.fabric_families.map(label).join(", ")],
            ["Sources combined", m.source_count], ["Usable material recovered", exactGrams(m.usable_g)],
            ["Care", p.care_instructions || "—"], ["Product code", <span className="font-mono">{p.product_code}</span>],
          ]} />
          <div className="flex flex-wrap items-center gap-6">
            <QrCard code={p.product_code} title="Material passport" caption="Scan to see where this product's material came from" />
            <ButtonLink to={`/p/${p.product_code}`}>View material passport</ButtonLink>
          </div>
          <p className="text-xs text-charcoal-500">Purchasing is not available in this prototype.</p>
        </div>
      </div>
    </div>
  );
}
