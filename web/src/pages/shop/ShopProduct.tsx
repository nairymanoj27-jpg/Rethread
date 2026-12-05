import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, DemoBadge, ErrorState, KeyValue, LoadingState, VerificationBadge } from "../../components/ui";
import { QrCard } from "../../components/QrCard";
import * as I from "../../components/Icons";
import { useGet } from "../../lib/query";
import { exactGrams, label, rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";
import { useAddToCart } from "./Shop";

export default function ShopProduct() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const add = useAddToCart();
  const [qty, setQty] = useState(1);
  const product = useGet<any>(`/api/shop/products/${code}`, 15000);
  const passport = useGet<any>(`/api/public/passport/${code}`);
  if (product.isLoading) return <LoadingState />;
  if (product.error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={product.error} /></div>;
  const p = product.data;
  const m = passport.data?.material;
  const soldOut = p.available <= 0;
  const max = Math.min(p.available, 20);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link to="/shop" className="text-sm text-forest-700 underline">← Back to the shop</Link>
      <div className="mt-4 grid gap-10 lg:grid-cols-2">
        <ProductImage path={p.photo_path} className="aspect-square w-full rounded-3xl" />
        <div className="space-y-6">
          <div>
            <div className="text-sm text-charcoal-500">{p.maker_name}</div>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{p.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <VerificationBadge level={p.processing_verification} />
              {p.is_demo && <DemoBadge text="Demo listing" />}
            </div>
          </div>
          <div className="text-3xl font-semibold tabular-nums">{rupees(p.price_inr)}</div>
          <p className="text-charcoal-700">{p.description}</p>
          {p.artisan_note && (
            <div className="flex gap-3 rounded-2xl bg-sage-50 p-4 text-sm text-charcoal-700">
              <I.IconHeart className="mt-0.5 shrink-0 text-forest-600" />{p.artisan_note}
            </div>
          )}

          <div className="rounded-2xl border border-sand-200 bg-white p-4">
            {soldOut ? <div className="font-medium text-charcoal-600">Sold out. The maker may list more soon.</div> : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center rounded-xl border border-sand-300">
                  <button className="px-3 py-2 text-lg disabled:text-charcoal-300" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">−</button>
                  <span className="w-8 text-center font-medium tabular-nums" aria-live="polite">{qty}</span>
                  <button className="px-3 py-2 text-lg disabled:text-charcoal-300" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max} aria-label="Increase quantity">+</button>
                </div>
                <Button variant="secondary" onClick={() => add(p, qty)}>Add to cart</Button>
                <Button onClick={() => { add(p, qty); navigate("/checkout"); }}>Buy now</Button>
                <span className="text-sm text-charcoal-500">{p.available} in stock</span>
              </div>
            )}
          </div>

          <div>
            <h2 className="mb-2 font-semibold">Where the fabric came from</h2>
            <KeyValue items={[
              ["Fabric", p.fabric_families.map(label).join(", ")],
              ["Sources combined", `${p.source_count} homes and tailoring shops`],
              ["Collected via hub in", p.hub_locality],
              ["Usable fabric recovered", m ? exactGrams(m.usable_g) : "…"],
              ["Care", passport.data?.product.care_instructions || "—"],
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <QrCard code={p.code} title="Material passport" caption="Scan to trace this product back to its sources" />
            <Link to={`/p/${p.code}`} className="text-sm font-medium text-forest-700 underline">Open the full material passport</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
