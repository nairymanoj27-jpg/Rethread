import { Link } from "react-router-dom";
import { ButtonLink, cx } from "../components/ui";
import * as I from "../components/Icons";
import { useGet } from "../lib/query";
import { grams } from "../lib/format";

/** Scattered offcuts → thread → finished tote. Pure SVG, no assets. */
function HeroArt() {
  const patches = [
    { x: 30, y: 40, w: 70, h: 52, r: -12, c: "#2f6fd6" }, { x: 120, y: 18, w: 54, h: 44, r: 9, c: "#c84a3c" },
    { x: 60, y: 130, w: 80, h: 48, r: 6, c: "#2f7f55" }, { x: 20, y: 215, w: 56, h: 60, r: -7, c: "#d9b25a" },
    { x: 110, y: 230, w: 66, h: 40, r: 14, c: "#2f6fd6" }, { x: 150, y: 110, w: 42, h: 58, r: -16, c: "#91ad80" },
  ];
  return (
    <svg viewBox="0 0 520 340" className="h-auto w-full" role="img" aria-label="Scattered fabric offcuts are joined by a thread into a patchwork tote bag">
      <defs>
        <pattern id="stitch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 3h3" stroke="rgba(255,255,255,.55)" strokeWidth="1" /></pattern>
        <linearGradient id="bag" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#226845" /><stop offset="1" stopColor="#17432f" /></linearGradient>
      </defs>
      {patches.map((p, i) => (
        <g key={i} transform={`rotate(${p.r} ${p.x + p.w / 2} ${p.y + p.h / 2})`} className="animate-float" style={{ animationDelay: `${i * 0.6}s` }}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="6" fill={p.c} />
          <rect x={p.x + 4} y={p.y + 4} width={p.w - 8} height={p.h - 8} rx="4" fill="none" stroke="rgba(255,255,255,.6)" strokeDasharray="4 3" />
        </g>
      ))}
      <path d="M190 60 C 260 80, 250 160, 320 170 M180 160 C 240 170, 260 180, 320 175 M170 250 C 250 240, 260 200, 320 182"
        fill="none" stroke="#76936a" strokeWidth="2.2" strokeDasharray="5 6" strokeLinecap="round" />
      <circle cx="320" cy="176" r="6" fill="#226845" />
      <g transform="translate(330 70)">
        <path d="M45 70 C 45 20, 125 20, 125 70" fill="none" stroke="#17432f" strokeWidth="9" strokeLinecap="round" />
        <path d="M20 70 h130 l-10 170 H30 Z" fill="url(#bag)" />
        <g>
          <rect x="34" y="84" width="48" height="56" fill="#2f6fd6" opacity=".95" />
          <rect x="82" y="84" width="54" height="40" fill="#c84a3c" opacity=".95" />
          <rect x="82" y="124" width="54" height="50" fill="#2f6fd6" opacity=".85" />
          <rect x="34" y="140" width="48" height="56" fill="#c84a3c" opacity=".85" />
          <rect x="34" y="196" width="102" height="34" fill="#2f6fd6" opacity=".9" />
        </g>
        <path d="M34 84h102v146H34z M82 84v146 M34 140h48 M82 124h54 M82 174h54 M34 196h102" fill="none" stroke="rgba(255,255,255,.7)" strokeDasharray="4 3" />
        <g transform="translate(118 196)">
          <rect width="44" height="44" rx="8" fill="#fff" stroke="#cfdcc6" />
          <path d="M8 8h10v10H8zM26 8h10v10H26zM8 26h10v10H8zM26 26h4v4h-4zM32 32h4v4h-4z" fill="#20221f" />
        </g>
      </g>
    </svg>
  );
}

const FLOW = [
  { icon: <I.IconHouse />, title: "Seller", text: "Households and tailors list offcuts: fabric, colour, size, condition, approximate grams." },
  { icon: <I.IconSpark />, title: "Matching", text: "A maker's request is scored against every lot with explainable rules, then reserved safely." },
  { icon: <I.IconTruck />, title: "Collection", text: "One consolidated batch. The best available collector is assigned with a suggested route." },
  { icon: <I.IconFlask />, title: "Processing", text: "Hub weighs and inspects; processor records usable, rejected and lost grams." },
  { icon: <I.IconTag />, title: "Maker", text: "A finished product carries a QR material passport showing its verified journey." },
];

const ROLES = [
  { icon: <I.IconScissors />, title: "Tailors & workshops", text: "Turn daily offcuts into a resource instead of waste.", cta: "Supply offcuts", to: "/register" },
  { icon: <I.IconHouse />, title: "Households", text: "List old fabric pieces; we handle the pickup.", cta: "List material", to: "/register" },
  { icon: <I.IconHeart />, title: "Makers & upcycling NGOs", text: "Request exactly the material you need, combined from many sources.", cta: "Request material", to: "/register" },
  { icon: <I.IconBuilding />, title: "Collection partners", text: "Run pickups and a hub; get batches matched to your capacity.", cta: "Partner with us", to: "/register" },
];

export default function Landing() {
  const stats = useGet<any>("/api/public/stats");
  const s = stats.data;
  return (
    <div className="-mt-[68px]">
      {/* HERO */}
      <section className="relative overflow-hidden bg-gradient-to-b from-sage-100 via-sand-50 to-canvas pt-[68px]">
        <div className="weave absolute inset-0 opacity-60" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-16">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-forest-200 bg-white/80 px-3 py-1 text-xs font-medium text-forest-800 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-forest-500" /> Circular Textile Intelligence Network
            </span>
            <h1 className="mt-5 font-display text-[2.6rem] font-semibold leading-[1.08] tracking-tight text-charcoal-900 sm:text-6xl">
              Every scrap has a <span className="relative whitespace-nowrap text-forest-700">second thread
                <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden><path d="M2 7 C 50 1, 150 1, 198 6" stroke="#91ad80" strokeWidth="3" fill="none" strokeDasharray="6 5" strokeLinecap="round" /></svg>
              </span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-charcoal-500">
              Rethread starts from what makers need and works backwards: it finds compatible offcuts across many homes and tailoring shops,
              combines them into one reservation, one pickup and one traceable product.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/login" className="px-5 py-3 text-base">Try the live demo <I.IconArrowRight size={18} /></ButtonLink>
              <ButtonLink to="/register" variant="secondary" className="px-5 py-3 text-base">Create an account</ButtonLink>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-charcoal-500">
              {["Explainable matching", "Transaction-safe stock", "QR material passport"].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><I.IconCheck size={16} className="text-forest-600" />{t}</span>
              ))}
            </div>
          </div>
          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="absolute -inset-4 rounded-[2rem] bg-white/60 blur-2xl" aria-hidden />
            <div className="relative rounded-3xl border border-sand-200 bg-white/80 p-6 shadow-lift backdrop-blur">
              <HeroArt />
              <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                {[["3 sources", "combined"], ["5.0 kg", "one request"], ["1 pickup", "one passport"]].map(([a, b]) => (
                  <div key={a} className="rounded-xl bg-sand-50 py-2"><div className="font-semibold text-charcoal-900">{a}</div><div className="text-charcoal-400">{b}</div></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-600">The problem</div>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Offcuts are useful. They are just scattered.</h2>
            <p className="mt-4 text-charcoal-500">A maker may need 5 kg of cotton, but it sits as 1 kg here and 2 kg there across homes and tailoring shops. No one can afford to collect it piece by piece, so it is thrown away. The supply exists; the coordination does not.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[["Fragmented", "Small, irregular lots in many places", <I.IconLayers key="l" />],
              ["Unverified", "Fabric type is a guess until inspected", <I.IconSearch key="s" />],
              ["Uneconomic", "One pickup per household does not pay", <I.IconTruck key="t" />],
              ["Untraceable", "Upcycled claims are hard to check", <I.IconQr key="q" />]].map(([t, d, icon]) => (
              <div key={t as string} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-card">
                <span className="inline-flex rounded-xl bg-clay-100 p-2 text-clay-600">{icon}</span>
                <div className="mt-3 font-semibold">{t}</div>
                <div className="mt-1 text-sm text-charcoal-400">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PROCESS */}
      <section id="how" className="scroll-mt-20 bg-forest-900 py-20 text-white">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-sage-300">How material recovery works</div>
          <h2 className="mt-2 max-w-2xl font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">From a tailor's floor to a finished product, in five recorded steps.</h2>
          <ol className="relative mt-12 grid gap-4 md:grid-cols-5">
            <div className="absolute left-0 right-0 top-7 hidden h-px border-t border-dashed border-sage-400/40 md:block" aria-hidden />
            {FLOW.map((f, i) => (
              <li key={f.title} className="relative animate-fade-up rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:bg-white/[0.08]" style={{ animationDelay: `${i * 80}ms` }}>
                <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-sage-300 text-forest-900">{f.icon}</span>
                <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-sage-300">Step {i + 1}</div>
                <div className="mt-1 text-lg font-semibold">{f.title}</div>
                <p className="mt-2 text-sm leading-relaxed text-forest-100/75">{f.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* HOW IT WORKS DETAIL */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-600">Under the hood</div>
        <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Built so every claim can be checked</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            [<I.IconSpark key="1" />, "Explainable matching", "Rule-based scoring on fabric, colour, format, condition and quantity. Every score shows its reasons. No black-box AI."],
            [<I.IconShield key="2" />, "No double booking", "Reservations happen inside a database transaction with row locks. The same gram can never be promised to two makers."],
            [<I.IconMap key="3" />, "Smart collection", "Collectors are chosen by availability, capacity and route distance. Routes are a clearly-labelled nearest-neighbour suggestion."],
            [<I.IconLayers key="4" />, "Every weight recorded", "Supplier estimate, allocated, collected, received, usable and rejected are kept as separate facts. Nothing is overwritten."],
            [<I.IconCheck key="5" />, "Honest verification", "Fabric is supplier-declared until a collector inspects it and processor-verified only after processing."],
            [<I.IconQr key="6" />, "Private by design", "Passports describe sources by locality and type only. Names, addresses and phone numbers never leave the platform."],
          ].map(([icon, t, d]) => (
            <div key={t as string} className="group rounded-2xl border border-sand-200 bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
              <span className="inline-flex rounded-xl bg-forest-50 p-2.5 text-forest-700 transition group-hover:bg-forest-600 group-hover:text-white">{icon}</span>
              <div className="mt-4 font-semibold">{t}</div>
              <p className="mt-1.5 text-sm leading-relaxed text-charcoal-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* IMPACT */}
      <section className="bg-gradient-to-br from-sage-100 to-sand-100 py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-600">Impact, measured honestly</div>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Recorded grams, not guesses</h2>
            <p className="mt-4 text-charcoal-500">These figures are live totals of weights actually recorded on the platform. We deliberately do not convert them into carbon or water savings without a verified methodology.</p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {[["Listed", s?.listed_g, <I.IconBox key="a" />], ["Reserved", s?.reserved_g, <I.IconLayers key="b" />], ["Collected", s?.collected_g, <I.IconTruck key="c" />],
              ["Received at hub", s?.received_g, <I.IconInbox key="d" />], ["Usable", s?.usable_g, <I.IconLeaf key="e" />], ["Products", s?.published_products, <I.IconTag key="f" />]].map(([l, v, icon], i) => (
              <div key={l as string} className="rounded-2xl border border-white bg-white/80 p-5 shadow-card">
                <span className="text-forest-600">{icon}</span>
                <div className="mt-3 text-2xl font-semibold tabular-nums">{v === undefined ? <span className="skeleton inline-block h-7 w-16" /> : i === 5 ? (v as number) : grams(v as number)}</div>
                <div className="text-xs text-charcoal-400">{l as string}</div>
              </div>
            ))}
            <p className="col-span-full text-xs text-charcoal-400">{s?.disclaimer}</p>
          </div>
        </div>
      </section>

      {/* ROLES */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-600">Who participates</div>
        <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Find your place in the loop</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <Link key={r.title} to={r.to} className="group flex flex-col rounded-2xl border border-sand-200 bg-white p-6 shadow-card transition hover:-translate-y-1 hover:border-forest-300 hover:shadow-lift">
              <span className="inline-flex w-fit rounded-xl bg-sage-100 p-2.5 text-forest-700">{r.icon}</span>
              <div className="mt-4 font-semibold">{r.title}</div>
              <p className="mt-1.5 flex-1 text-sm text-charcoal-500">{r.text}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-forest-700">{r.cta} <I.IconArrowRight size={16} className="transition group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
        <div className={cx("mt-14 flex flex-col items-start justify-between gap-6 rounded-3xl bg-forest-700 p-8 text-white shadow-lift sm:flex-row sm:items-center sm:p-10")}>
          <div>
            <h3 className="font-display text-2xl font-semibold text-white">See the whole journey in two minutes</h3>
            <p className="mt-1 text-forest-100/80">Sign in with a demo account and follow 5 kg of cotton from three sources to a QR-tagged tote bag.</p>
          </div>
          <ButtonLink to="/login" variant="secondary" className="shrink-0 px-5 py-3">Open the demo <I.IconArrowRight size={18} /></ButtonLink>
        </div>
      </section>
    </div>
  );
}
