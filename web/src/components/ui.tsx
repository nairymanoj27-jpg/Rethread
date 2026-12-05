import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { COLOUR_SWATCH, label } from "../lib/format";
import { IconAlert, IconCheck, IconInbox, IconInfo, IconX } from "./Icons";

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------- Buttons
type Variant = "primary" | "secondary" | "danger" | "ghost" | "soft";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-forest-600 text-white shadow-sm hover:bg-forest-700 hover:shadow-lift active:translate-y-px disabled:bg-forest-300 disabled:shadow-none",
  secondary: "border border-sand-300 bg-white text-charcoal-800 shadow-sm hover:border-forest-300 hover:bg-forest-50/50 disabled:text-charcoal-400",
  danger: "bg-clay-600 text-white shadow-sm hover:bg-clay-500 disabled:opacity-50",
  ghost: "text-forest-700 hover:bg-forest-50",
  soft: "bg-forest-50 text-forest-800 hover:bg-forest-100",
};
const BTN = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:shadow-ring disabled:cursor-not-allowed";

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button {...rest} disabled={disabled || loading} className={cx(BTN, VARIANTS[variant], className)}>
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function ButtonLink({ to, children, variant = "primary", className }: { to: string; children: ReactNode; variant?: Variant; className?: string }) {
  return <Link to={to} className={cx(BTN, VARIANTS[variant], className)}>{children}</Link>;
}

// ---------------------------------------------------------------- Layout bits
export function Card({ children, className, title, actions, subtitle, flush }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; subtitle?: ReactNode; flush?: boolean }) {
  return (
    <section className={cx("animate-fade-up rounded-2xl border border-sand-200 bg-white shadow-card", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-charcoal-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-charcoal-400">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-7 flex animate-fade-up flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-forest-600">{eyebrow}</div>}
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-charcoal-900">{title}</h1>
        {subtitle && <div className="mt-1.5 max-w-3xl text-sm text-charcoal-400">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label: l, value, hint, tone = "default", icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "green" | "orange"; icon?: ReactNode }) {
  const accent = tone === "green" ? "bg-forest-500" : tone === "orange" ? "bg-clay-400" : "bg-sage-300";
  return (
    <div className="group relative animate-fade-up overflow-hidden rounded-2xl border border-sand-200 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <span className={cx("absolute inset-x-0 top-0 h-1", accent)} />
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-400">{l}</div>
        {icon && <span className={cx("rounded-lg p-1.5", tone === "orange" ? "bg-clay-100 text-clay-600" : "bg-forest-50 text-forest-700")}>{icon}</span>}
      </div>
      <div className={cx("mt-2 text-2xl font-semibold tabular-nums tracking-tight", tone === "orange" ? "text-clay-600" : "text-charcoal-900")}>{value}</div>
      {hint && <div className="mt-1 text-xs text-charcoal-400">{hint}</div>}
    </div>
  );
}

export function Grid({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4", 5: "sm:grid-cols-2 lg:grid-cols-5" }[cols];
  return <div className={cx("grid grid-cols-1 gap-4", c)}>{children}</div>;
}

// ---------------------------------------------------------------- States
export function LoadingState({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="space-y-3 py-6" role="status" aria-label={text}>
      <div className="flex items-center gap-2 text-sm text-charcoal-400">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-500 border-t-transparent" />{text}
      </div>
      <div className="skeleton h-4 w-2/3" /><div className="skeleton h-4 w-1/2" /><div className="skeleton h-4 w-3/5" />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="flex gap-3 rounded-xl border border-clay-400/40 bg-clay-100/60 p-4 text-sm text-clay-600" role="alert">
      <IconAlert className="mt-0.5 shrink-0" />
      <div>
        <div className="font-semibold">Could not load this data</div>
        <div className="mt-0.5 text-charcoal-600">{msg}</div>
        {onRetry && <button onClick={onRetry} className="mt-2 font-medium underline">Try again</button>}
      </div>
    </div>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="weave flex flex-col items-center rounded-xl border border-dashed border-sand-300 px-6 py-10 text-center">
      <span className="mb-3 rounded-full bg-white p-3 text-sage-500 shadow-card">{icon ?? <IconInbox size={22} />}</span>
      <div className="text-sm font-semibold text-charcoal-800">{title}</div>
      {children && <div className="mt-1 max-w-md text-sm text-charcoal-400">{children}</div>}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "success" }) {
  const t = {
    info: ["border-sage-200 bg-sage-50 text-charcoal-700", <IconInfo key="i" className="text-sage-600" />],
    warn: ["border-clay-400/40 bg-clay-100/50 text-charcoal-800", <IconAlert key="a" className="text-clay-600" />],
    success: ["border-forest-200 bg-forest-50 text-forest-900", <IconCheck key="c" className="text-forest-600" />],
  }[tone];
  return <div className={cx("flex animate-fade-in gap-3 rounded-xl border px-4 py-3 text-sm", t[0] as string)}><span className="mt-0.5 shrink-0">{t[1]}</span><div className="min-w-0">{children}</div></div>;
}

// ---------------------------------------------------------------- Badges
const STATUS_TONE: Record<string, string> = {
  available: "green", approved: "green", active: "green", published: "green", collected: "green", received: "green",
  completed: "solid", fulfilled: "solid",
  reserved: "blue", partially_reserved: "blue", in_collection: "blue", collection_scheduled: "blue", assigned: "blue",
  in_progress: "violet", arrived: "violet", processing: "violet",
  open: "grey", pending: "grey", draft: "grey",
  proposed: "amber", partially_matched: "amber", partially_fulfilled: "amber", skipped: "amber",
  withdrawn: "muted", archived: "muted", cancelled: "muted", released: "muted", expired: "muted",
  rejected: "red", suspended: "red", confirmed: "green", paid: "green", placed: "blue", shipped: "solid", delivered: "solid",
  awaiting_payment: "amber", claimed: "solid", at_hub: "green", on_the_way: "blue", unavailable: "muted", payment_pending: "amber", cash_on_delivery: "violet",
};
const TONE_CLS: Record<string, string> = {
  green: "bg-forest-50 text-forest-700 ring-forest-200 [--dot:theme(colors.forest.500)]",
  solid: "bg-forest-600 text-white ring-forest-600 [--dot:white]",
  blue: "bg-sky-50 text-sky-700 ring-sky-200 [--dot:theme(colors.sky.500)]",
  violet: "bg-violet-50 text-violet-700 ring-violet-200 [--dot:theme(colors.violet.500)]",
  grey: "bg-sand-50 text-charcoal-600 ring-sand-300 [--dot:theme(colors.charcoal.400)]",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 [--dot:theme(colors.amber.500)]",
  muted: "bg-sand-100 text-charcoal-400 ring-sand-200 [--dot:theme(colors.sand.400)]",
  red: "bg-red-50 text-red-700 ring-red-200 [--dot:theme(colors.red.500)]",
};

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONE_CLS[STATUS_TONE[status] ?? "grey"])}>
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--dot)]" />{label(status)}
    </span>
  );
}

export function VerificationBadge({ level }: { level?: string | null }) {
  if (!level) return null;
  const tone = level === "processor_verified" ? "bg-forest-600 text-white ring-forest-600"
    : level === "collector_inspected" ? "bg-sky-50 text-sky-800 ring-sky-200" : "bg-white text-charcoal-500 ring-sand-300";
  const icon = level === "processor_verified" ? "✓✓" : level === "collector_inspected" ? "✓" : "•";
  return (
    <span title="Fabric types are supplier-declared until physically inspected" className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tone)}>
      <span aria-hidden>{icon}</span>{label(level)}
    </span>
  );
}

export function DemoBadge({ show = true, text = "Demonstration data" }: { show?: boolean; text?: string }) {
  if (!show) return null;
  return <span className="inline-flex items-center whitespace-nowrap rounded-md border border-dashed border-clay-400/60 bg-clay-100/50 px-1.5 py-0.5 text-[10.5px] font-medium text-clay-600">{text}</span>;
}

export function Swatch({ colour }: { colour: string }) {
  const bg = COLOUR_SWATCH[colour] ?? "#ccc";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-3 rounded-full border border-sand-300 shadow-inner" style={{ background: bg }} />
      {label(colour)}
    </span>
  );
}

// ---------------------------------------------------------------- Forms
export function Field({ label: l, htmlFor, error, hint, children, required }: { label: string; htmlFor?: string; error?: string; hint?: ReactNode; children: ReactNode; required?: boolean }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-charcoal-700">
        {l}{required && <span className="text-clay-500"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-charcoal-400">{hint}</p>}
      {error && <p className="text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const inputCls = "block w-full rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 shadow-sm transition placeholder:text-charcoal-400/70 hover:border-sage-400 focus:border-forest-500 focus:outline-none focus:ring-4 focus:ring-forest-500/15 disabled:bg-sand-50";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} {...rest} className={cx(inputCls, className)} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { options: string[]; placeholder?: string; optionLabel?: (o: string) => string }>(
  function Select({ options, placeholder, optionLabel = label, className, ...rest }, ref) {
    // The arrow is a real element: the earlier background-image arrow was never generated by Tailwind,
    // so dropdowns looked like plain text boxes.
    return (
      <span className="relative block">
        <select ref={ref} {...rest} className={cx(inputCls, "cursor-pointer appearance-none pr-9", className)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o} value={o}>{optionLabel(o)}</option>)}
        </select>
        <svg viewBox="0 0 20 20" aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 fill-charcoal-500">
          <path d="M5.2 7.7a.75.75 0 0 1 1.06.04L10 11.8l3.74-4.06a.75.75 0 1 1 1.1 1.02l-4.3 4.66a.75.75 0 0 1-1.1 0l-4.3-4.66a.75.75 0 0 1 .06-1.06Z" />
        </svg>
      </span>
    );
  });

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} rows={3} {...rest} className={cx(inputCls, className)} />;
});

/** Multi-select rendered as toggle chips. */
export function ChipSelect({ options, value, onChange, swatch }: { options: string[]; value: string[]; onChange: (v: string[]) => void; swatch?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button type="button" key={o} aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cx("rounded-full border px-3 py-1.5 text-xs font-medium transition duration-150",
              on ? "border-forest-600 bg-forest-600 text-white shadow-sm" : "border-sand-300 bg-white text-charcoal-600 hover:border-forest-400 hover:text-forest-700")}>
            {swatch ? <Swatch colour={o} /> : label(o)}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Table
export interface Column<T> { key: string; header: ReactNode; render?: (row: T) => ReactNode; className?: string }

/** Table on desktop; stacked cards on phones so nothing scrolls sideways. */
export function DataTable<T extends Record<string, any>>({ rows, columns, empty = "Nothing here yet", rowKey }: { rows: T[]; columns: Column<T>[]; empty?: string; rowKey?: (r: T, i: number) => string }) {
  if (!rows.length) return <EmptyState title={empty} />;
  const cell = (c: Column<T>, r: T) => (c.render ? c.render(r) : (r[c.key] ?? "—"));
  return (
    <>
      <div className="-mx-5 hidden overflow-x-auto md:block">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-y border-sand-100 bg-sand-50/70 text-left text-[11px] font-semibold uppercase tracking-wider text-charcoal-400">
              {columns.map((c) => <th key={c.key} className={cx("whitespace-nowrap px-5 py-2.5", c.className)}>{c.header}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-100">
            {rows.map((r, i) => (
              <tr key={rowKey ? rowKey(r, i) : i} className="transition-colors hover:bg-forest-50/40">
                {columns.map((c) => <td key={c.key} className={cx("px-5 py-3 align-top text-charcoal-700", c.className)}>{cell(c, r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((r, i) => (
          <li key={rowKey ? rowKey(r, i) : i} className="rounded-xl border border-sand-200 bg-sand-50/40 p-3">
            <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1.5 text-sm">
              {columns.map((c) => (
                <div key={c.key} className="contents">
                  {c.header ? <dt className="text-[11px] font-semibold uppercase tracking-wide text-charcoal-400">{c.header}</dt> : <dt />}
                  <dd className="min-w-0 break-words text-charcoal-700">{cell(c, r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1500] flex animate-fade-in items-center justify-center bg-charcoal-900/40 p-4 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl animate-scale-in overflow-y-auto rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex items-center justify-between border-b border-sand-100 bg-white px-5 py-3.5">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-charcoal-400 hover:bg-sand-100" aria-label="Close"><IconX /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-400">{k}</dt>
          <dd className="mt-1 break-words text-sm text-charcoal-900">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small segmented filter control. */
export function Segmented({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-sand-100 p-1">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={cx("rounded-lg px-3 py-1.5 text-xs font-medium transition", value === o.value ? "bg-white text-forest-800 shadow-sm" : "text-charcoal-500 hover:text-charcoal-800")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
