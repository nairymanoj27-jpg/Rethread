import { Link } from "react-router-dom";
import { DemoBadge, EmptyState, ErrorState, LoadingState, VerificationBadge } from "../../components/ui";
import { uploadUrl } from "../../lib/api";
import { useGet } from "../../lib/query";
import { grams, label } from "../../lib/format";

export function ProductImage({ path, className }: { path?: string | null; className?: string }) {
  if (path) return <img src={uploadUrl(path)} alt="" className={`${className} object-cover`} />;
  return (
    <div className={`${className} flex items-center justify-center bg-[repeating-linear-gradient(45deg,#dcefe2_0_12px,#f0f7f2_12px_24px)]`}>
      <svg viewBox="0 0 32 32" className="h-12 w-12 opacity-60" aria-hidden><path d="M8 22c4-10 10-10 15-12M8 16c4-4 8-4 13-6" stroke="#226f45" strokeWidth="2.5" fill="none" strokeLinecap="round" /></svg>
    </div>
  );
}

export default function ProductList() {
  const q = useGet<any[]>("/api/public/products");
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Products made from recovered offcuts</h1>
      <p className="mt-1 text-sm text-charcoal-600">Every product has a public material passport. Checkout is not part of this prototype.</p>
      <div className="mt-8">
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} /> : !q.data?.length ? <EmptyState title="No published products yet" /> : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {q.data.map((p) => (
              <Link key={p.product_code} to={`/products/${p.product_code}`} className="group overflow-hidden rounded-xl border border-sand-200 bg-white shadow-card transition hover:border-forest-300">
                <ProductImage path={p.photo_path} className="aspect-[4/3] w-full" />
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-medium group-hover:text-forest-700">{p.title}</div>
                    <DemoBadge show={p.is_demo} text="Demo" />
                  </div>
                  <div className="text-sm text-charcoal-600">{label(p.product_type)} · {(p.fabric_families ?? []).map(label).join(", ")} · {grams(p.material_used_g)} recovered material</div>
                  <div className="flex items-center justify-between">
                    <VerificationBadge level={p.processing_verification} />
                    <span className="text-xs text-charcoal-500">{p.source_count} sources</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
