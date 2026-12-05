import { useState } from "react";
import { Link } from "react-router-dom";
import { cx, DemoBadge, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { useToast } from "../../components/Toast";
import * as I from "../../components/Icons";
import { useCart } from "../../lib/cart";
import { useGet } from "../../lib/query";
import { label, PRODUCT_TYPES, rupees } from "../../lib/format";
import { ProductImage } from "../products/ProductList";

export function useAddToCart() {
  const cart = useCart();
  const toast = useToast();
  return (p: any, quantity = 1) => {
    cart.add({ code: p.code, title: p.title, price_inr: p.price_inr, photo_path: p.photo_path, maker_name: p.maker_name,
      available: p.available }, quantity);
    toast("success", `${p.title} added to your cart`);
  };
}

export default function Shop() {
  const [type, setType] = useState<string>("");
  const [q, setQ] = useState("");
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (q.trim()) params.set("q", q.trim());
  const list = useGet<any[]>(`/api/shop/products${params.size ? `?${params}` : ""}`, 15000); // live stock
  const add = useAddToCart();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-6 rounded-3xl bg-gradient-to-br from-forest-800 to-forest-600 p-8 text-white sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-sage-200">Rethread marketplace</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Handmade from rescued fabric</h1>
          <p className="mt-2 text-forest-100/90">Made by NGO artisans and livelihood trainees from offcuts collected in your city. Every item carries a QR passport showing where its fabric came from.</p>
        </div>
        <label className="relative block sm:w-72">
          <span className="sr-only">Search products</span>
          <I.IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search kurta, bag, earrings…"
            className="w-full rounded-xl border-0 py-2.5 pl-10 pr-3 text-sm text-charcoal-900 shadow-sm focus:ring-2 focus:ring-sage-300" />
        </label>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter by product type">
        {["", ...PRODUCT_TYPES.filter((t) => t !== "other")].map((t) => (
          <button key={t || "all"} onClick={() => setType(t)} aria-pressed={type === t}
            className={cx("rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition",
              type === t ? "bg-forest-600 text-white ring-forest-600" : "bg-white text-charcoal-600 ring-sand-300 hover:ring-forest-300")}>
            {t ? label(t) : "All"}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {list.isLoading ? <LoadingState /> : list.error ? <ErrorState error={list.error} /> : !list.data?.length ? (
          <EmptyState title="Nothing matches yet">Try another category or search term.</EmptyState>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.data.map((p) => {
              const soldOut = p.available <= 0;
              return (
                <div key={p.code} className="group flex flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
                  <Link to={`/shop/${p.code}`} className="relative block">
                    <ProductImage path={p.photo_path} className="aspect-[4/3] w-full" />
                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-forest-800 shadow-sm">
                      {p.source_count} sources · traceable
                    </span>
                    {soldOut && <span className="absolute inset-0 flex items-center justify-center bg-white/60 text-lg font-semibold text-charcoal-700">Sold out</span>}
                  </Link>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="text-xs text-charcoal-500">{p.maker_name}</div>
                    <Link to={`/shop/${p.code}`} className="mt-0.5 font-semibold text-charcoal-900 group-hover:text-forest-700">{p.title}</Link>
                    <div className="mt-1 text-xs text-charcoal-400">{label(p.product_type)} · {p.fabric_families.map(label).join(", ")}</div>
                    <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                      <div>
                        <div className="text-xl font-semibold tabular-nums">{rupees(p.price_inr)}</div>
                        <div className={cx("text-xs", p.available <= 3 ? "text-clay-600" : "text-charcoal-400")}>{soldOut ? "Out of stock" : `${p.available} left`}</div>
                      </div>
                      <button onClick={() => add(p)} disabled={soldOut}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-forest-700 disabled:cursor-not-allowed disabled:bg-sand-300">
                        <I.IconPlus size={16} /> Add to cart
                      </button>
                    </div>
                    {p.is_demo && <div className="mt-3"><DemoBadge text="Demo listing" /></div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
