import { ButtonLink } from "../components/ui";
import { useGet } from "../lib/query";
import { grams } from "../lib/format";

const STEPS = [
  ["Sellers list offcuts", "Households, tailoring shops and workshops record small, irregular textile offcuts: fabric, colour, format, condition and approximate weight."],
  ["Makers post demand", "A maker asks for, say, 5 kg of clean blue or red cotton for patchwork tote bags."],
  ["Matching engine scores lots", "Rule-based, explainable scoring: fabric, colour, format, condition and quantity. Every score comes with a plain-English reason."],
  ["Multi-source allocation", "Several small lots are combined to meet one request, reserved inside a database transaction so no gram is promised twice."],
  ["One consolidated pickup", "A single collection batch is generated and a suitable collector is assigned automatically, with a suggested route."],
  ["Hub and processing", "Actual, received, usable and rejected weights are recorded as separate facts. Mass balance is enforced."],
  ["Traceable product", "The finished product gets a QR material passport showing its verified journey, without exposing any supplier's private details."],
];

const ROLES = [
  ["Sellers", "Households, tailors and workshops with offcuts"],
  ["Makers", "Artists, design students, small businesses"],
  ["Collection partners", "NGOs that run pickups and hubs"],
  ["Processors", "Inspect, sort and verify material"],
  ["Customers", "Scan a product's QR to see its provenance"],
];

export default function Landing() {
  const stats = useGet<any>("/api/public/stats");
  return (
    <div>
      <section className="bg-gradient-to-b from-forest-50 to-canvas">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-block rounded-full bg-forest-100 px-3 py-1 text-xs font-medium text-forest-800">Circular Textile Intelligence Network</span>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-navy-900 sm:text-5xl">
              Maker demand that activates scattered textile offcuts.
            </h1>
            <p className="mt-5 text-lg text-slate-600">
              Small offcuts from homes and tailoring shops are too fragmented to be useful alone. Rethread combines compatible material from many sources
              into one request, one pickup and one traceable product.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/register">Join Rethread</ButtonLink>
              <ButtonLink to="/login" variant="secondary">Log in / demo accounts</ButtonLink>
              <ButtonLink to="/products" variant="ghost">Browse products →</ButtonLink>
            </div>
          </div>
          <div className="rounded-2xl border border-forest-200 bg-white p-6 shadow-card">
            <div className="text-sm font-medium text-slate-500">Example: one 5 kg cotton request</div>
            <div className="mt-4 space-y-3">
              {[["Household, Rajajinagar", 2000], ["Tailoring shop, Basaveshwaranagar", 1000], ["Tailoring shop, Chandra Layout", 2000]].map(([who, g]) => (
                <div key={who as string} className="flex items-center gap-3">
                  <div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-forest-500" style={{ width: `${(Number(g) / 2000) * 100}%` }} /></div>
                  <div className="w-56 text-sm text-slate-700">{who}</div>
                  <div className="w-16 text-right text-sm font-medium">{grams(Number(g))}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t pt-4 text-sm text-slate-600">
              → 1 collection batch · 1 assigned collector · 1 QR material passport
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-semibold">The problem</h2>
        <p className="mt-3 max-w-3xl text-slate-600">
          A maker may need 5 kg of cotton, but that material sits as a few hundred grams here and a couple of kilos there, across households and
          tailoring shops. Nobody can afford to collect it piece by piece, so it gets thrown away. Rethread starts from the demand and works backwards
          to the supply.
        </p>
      </section>

      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-semibold">How material recovery works</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="rounded-xl border border-slate-200 p-5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-forest-600 text-sm font-semibold text-white">{i + 1}</div>
                <div className="mt-3 font-medium">{t}</div>
                <p className="mt-1 text-sm text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold">Who participates</h2>
          <ul className="mt-5 space-y-3">
            {ROLES.map(([r, d]) => (
              <li key={r} className="flex gap-3"><span className="mt-1.5 h-2 w-2 rounded-full bg-forest-500" /><div><span className="font-medium">{r}</span> <span className="text-slate-600">· {d}</span></div></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-semibold">Why traceability matters</h2>
          <p className="mt-3 text-slate-600">
            Upcycled products are easy to claim and hard to check. Every Rethread product links to the recorded weights at each stage: allocated,
            collected, received at the hub, usable and rejected. Fabric types start as supplier-declared and are upgraded only when a collector or
            processor inspects them. Sources are shown at locality level, never with names or addresses.
          </p>
          {stats.data && (
            <div className="mt-6 grid grid-cols-3 gap-3">
              {[["Listed", stats.data.listed_g], ["Collected", stats.data.collected_g], ["Usable", stats.data.usable_g]].map(([l, g]) => (
                <div key={l as string} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-xs text-slate-500">{l}</div>
                  <div className="text-lg font-semibold">{grams(Number(g))}</div>
                </div>
              ))}
              <p className="col-span-3 text-xs text-slate-500">{stats.data.disclaimer}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
