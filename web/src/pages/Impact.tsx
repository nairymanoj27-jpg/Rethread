import type { ReactNode } from "react";
import { ButtonLink, ErrorState, LoadingState } from "../components/ui";
import { WeightFlow } from "../components/WeightBar";
import * as I from "../components/Icons";
import { useGet } from "../lib/query";
import { grams, label, rupees } from "../lib/format";

const SHARE_STYLE: Record<string, { name: string; bar: string }> = {
  supplier: { name: "Household or tailor", bar: "bg-forest-600" },
  partner: { name: "NGO collection partner", bar: "bg-sage-500" },
  platform: { name: "Rethread operations", bar: "bg-clay-400" },
};

function Big({ icon, value, text, hint }: { icon: ReactNode; value: ReactNode; text: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-card">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest-700">{icon}</div>
      <div className="mt-3 font-display text-3xl font-semibold tabular-nums text-charcoal-900">{value}</div>
      <div className="mt-1 text-sm font-medium text-charcoal-700">{text}</div>
      {hint && <div className="mt-1 text-xs text-charcoal-400">{hint}</div>}
    </div>
  );
}

/** Public impact page. Recorded weights only; rupees are derived from hub-confirmed weight. */
export default function Impact() {
  const q = useGet<any>("/api/public/impact", 15000); // refreshes live during a demo
  if (q.isLoading) return <LoadingState />;
  if (q.error) return <ErrorState error={q.error} />;
  const d = q.data;
  const t = d.totals;
  const rates: Record<string, number> = d.pricing.rates_inr_per_kg;
  const price: number = d.pricing.maker_price_inr_per_kg;
  const maxCategory = Math.max(1, ...d.by_supplier_category.map((c: any) => c.received_g));

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <div className="max-w-3xl">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-600">Live impact</div>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">Fabric that was headed for the bin, and the people paid to rescue it</h1>
        <p className="mt-3 text-charcoal-500">Every number below comes from a weight someone actually recorded: at the doorstep, at the hub or during sorting. Nothing is estimated or converted into carbon claims.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Big icon={<I.IconHouse />} value={grams(t.collected_g)} text="Collected from homes and tailoring shops" hint="Weighed at the doorstep by the collector" />
        <Big icon={<I.IconLeaf />} value={grams(t.usable_g)} text="Recovered as usable material"
          hint={d.usable_share_pct != null ? `${d.usable_share_pct}% of what reached the hub` : undefined} />
        <Big icon={<I.IconHeart />} value={rupees(d.supplier_income_inr)} text="Earned by households and tailors"
          hint={`${d.suppliers_paid} ${d.suppliers_paid === 1 ? "supplier" : "suppliers"} paid so far`} />
        <Big icon={<I.IconLayers />} value={d.avg_sources_per_collection || "—"} text="Sources combined per pickup"
          hint="Small offcut piles nobody could collect alone, joined into one trip" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">Where every {rupees(price)} per kg goes</h2>
          <p className="mt-1 text-sm text-charcoal-500">The maker pays per kilogram that reaches the hub. The split is fixed and public.</p>
          <div className="mt-5 flex h-10 overflow-hidden rounded-xl" role="img"
            aria-label={Object.entries(rates).map(([k, v]) => `${SHARE_STYLE[k].name} ${rupees(v)}`).join(", ")}>
            {Object.entries(rates).map(([k, v]) => (
              <div key={k} className={`${SHARE_STYLE[k].bar} flex items-center justify-center text-sm font-semibold text-white`}
                style={{ width: `${(100 * v) / price}%` }}>{rupees(v)}</div>
            ))}
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {Object.entries(rates).map(([k, v]) => (
              <li key={k} className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-sm ${SHARE_STYLE[k].bar}`} />
                <span className="flex-1 text-charcoal-700">{SHARE_STYLE[k].name}</span>
                <span className="font-medium tabular-nums">{rupees(v)}/kg</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-xl bg-sand-50 p-3 text-xs text-charcoal-500"><I.IconShield size={14} className="mr-1 inline text-forest-600" />{d.pricing.note}</p>
        </section>

        <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-card">
          <h2 className="text-lg font-semibold">The material journey, in recorded weights</h2>
          <p className="mt-1 mb-5 text-sm text-charcoal-500">Each stage is a separate measurement by a different person, so losses are visible rather than hidden.</p>
          <WeightFlow stages={[
            { label: "Collected", g: t.collected_g },
            { label: "Received at hub", g: t.received_g },
            { label: "Usable after sorting", g: t.usable_g },
            { label: "Rejected (stained, wet…)", g: t.rejected_g, tone: "orange" },
          ]} />
          <div className="mt-5 grid grid-cols-2 gap-3 text-center text-sm">
            <div className="rounded-xl bg-sand-50 py-3"><div className="font-semibold">{d.completed_collections}</div><div className="text-xs text-charcoal-500">pickups completed</div></div>
            <div className="rounded-xl bg-sand-50 py-3"><div className="font-semibold">{t.published_products}</div><div className="text-xs text-charcoal-500">products with a QR passport</div></div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-card">
        <h2 className="text-lg font-semibold">Who supplied the material</h2>
        <p className="mt-1 mb-5 text-sm text-charcoal-500">Weight confirmed at the hub, by type of supplier. Individual people are never shown.</p>
        {d.by_supplier_category.length ? (
          <div className="space-y-3">
            {d.by_supplier_category.map((c: any) => (
              <div key={c.category} className="grid grid-cols-[9rem_1fr_7rem] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_9rem]">
                <div className="text-charcoal-700">{label(c.category)}</div>
                <div className="h-3 overflow-hidden rounded-full bg-sand-100"><div className="h-full rounded-full bg-forest-500" style={{ width: `${(100 * c.received_g) / maxCategory}%` }} /></div>
                <div className="text-right tabular-nums"><span className="font-medium">{grams(c.received_g)}</span> <span className="block text-xs text-charcoal-400 sm:inline">{c.sellers} {c.sellers === 1 ? "supplier" : "suppliers"}</span></div>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-charcoal-400">No material has reached a hub yet.</p>}
      </section>

      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-forest-900 p-6 text-forest-100 sm:flex-row sm:items-center">
        <div>
          <div className="font-semibold text-white">See the journey behind a single product</div>
          <div className="text-sm text-forest-200/80">Every product carries a public QR passport tracing it back to its sources.</div>
        </div>
        <ButtonLink to="/products" variant="secondary">Browse products <I.IconArrowRight size={16} /></ButtonLink>
      </div>
      <p className="text-center text-xs text-charcoal-400">{t.disclaimer}</p>
    </div>
  );
}
