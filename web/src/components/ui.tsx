import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { COLOUR_SWATCH, label } from "../lib/format";

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

// ---------------------------------------------------------------- Buttons
type Variant = "primary" | "secondary" | "danger" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-forest-600 text-white hover:bg-forest-700 disabled:bg-forest-300",
  secondary: "border border-slate-300 bg-white text-navy-900 hover:bg-slate-50 disabled:text-slate-400",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
  ghost: "text-forest-700 hover:bg-forest-50",
};

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed",
        VARIANTS[variant], className)}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function ButtonLink({ to, children, variant = "primary", className }: { to: string; children: ReactNode; variant?: Variant; className?: string }) {
  return (
    <Link to={to} className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition", VARIANTS[variant], className)}>
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------- Layout bits
export function Card({ children, className, title, actions, subtitle }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; subtitle?: ReactNode }) {
  return (
    <section className={cx("rounded-xl border border-slate-200 bg-white shadow-card", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            {title && <h2 className="text-base font-semibold text-navy-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label: l, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "green" | "orange" }) {
  return (
    <div className={cx("rounded-xl border bg-white p-4 shadow-card",
      tone === "green" ? "border-forest-200" : tone === "orange" ? "border-orange-200" : "border-slate-200")}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{l}</div>
      <div className={cx("mt-1 text-2xl font-semibold", tone === "orange" ? "text-orange-600" : "text-navy-900")}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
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
    <div className="flex items-center gap-3 py-10 text-sm text-slate-500" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-500 border-t-transparent" />
      {text}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
      <div className="font-medium">Could not load this data</div>
      <div className="mt-1">{msg}</div>
      {onRetry && <button onClick={onRetry} className="mt-2 font-medium underline">Try again</button>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/50 px-6 py-10 text-center">
      <div className="text-sm font-medium text-navy-900">{title}</div>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "success" }) {
  const t = { info: "border-slate-200 bg-slate-50 text-slate-700", warn: "border-orange-200 bg-orange-50 text-orange-900", success: "border-forest-200 bg-forest-50 text-forest-900" }[tone];
  return <div className={cx("rounded-lg border px-4 py-3 text-sm", t)}>{children}</div>;
}

// ---------------------------------------------------------------- Badges
const STATUS_TONE: Record<string, string> = {
  available: "bg-forest-50 text-forest-700 ring-forest-200",
  approved: "bg-forest-50 text-forest-700 ring-forest-200",
  active: "bg-forest-50 text-forest-700 ring-forest-200",
  published: "bg-forest-50 text-forest-700 ring-forest-200",
  collected: "bg-forest-50 text-forest-700 ring-forest-200",
  completed: "bg-forest-100 text-forest-800 ring-forest-300",
  fulfilled: "bg-forest-100 text-forest-800 ring-forest-300",
  received: "bg-forest-50 text-forest-700 ring-forest-200",
  reserved: "bg-sky-50 text-sky-700 ring-sky-200",
  partially_reserved: "bg-sky-50 text-sky-700 ring-sky-200",
  in_collection: "bg-sky-50 text-sky-700 ring-sky-200",
  collection_scheduled: "bg-sky-50 text-sky-700 ring-sky-200",
  assigned: "bg-sky-50 text-sky-700 ring-sky-200",
  in_progress: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  arrived: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  processing: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  open: "bg-slate-50 text-slate-700 ring-slate-200",
  pending: "bg-slate-50 text-slate-700 ring-slate-200",
  proposed: "bg-orange-50 text-orange-700 ring-orange-200",
  partially_matched: "bg-orange-50 text-orange-700 ring-orange-200",
  partially_fulfilled: "bg-orange-50 text-orange-700 ring-orange-200",
  skipped: "bg-orange-50 text-orange-700 ring-orange-200",
  draft: "bg-slate-50 text-slate-600 ring-slate-200",
  withdrawn: "bg-slate-100 text-slate-500 ring-slate-200",
  archived: "bg-slate-100 text-slate-500 ring-slate-200",
  cancelled: "bg-slate-100 text-slate-500 ring-slate-200",
  released: "bg-slate-100 text-slate-500 ring-slate-200",
  expired: "bg-slate-100 text-slate-500 ring-slate-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
  suspended: "bg-red-50 text-red-700 ring-red-200",
};

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  return (
    <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
      STATUS_TONE[status] ?? "bg-slate-50 text-slate-700 ring-slate-200")}>
      {label(status)}
    </span>
  );
}

export function VerificationBadge({ level }: { level?: string | null }) {
  if (!level) return null;
  const tone = level === "processor_verified" ? "bg-forest-600 text-white ring-forest-600"
    : level === "collector_inspected" ? "bg-sky-50 text-sky-800 ring-sky-200" : "bg-white text-slate-600 ring-slate-300";
  const icon = level === "processor_verified" ? "✓✓" : level === "collector_inspected" ? "✓" : "•";
  return (
    <span title="Fabric types are supplier-declared until physically inspected" className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tone)}>
      <span aria-hidden>{icon}</span>{label(level)}
    </span>
  );
}

export function DemoBadge({ show = true, text = "Demonstration data" }: { show?: boolean; text?: string }) {
  if (!show) return null;
  return <span className="inline-flex items-center whitespace-nowrap rounded border border-dashed border-orange-300 bg-orange-50 px-1.5 py-0.5 text-[11px] font-medium text-orange-700">{text}</span>;
}

export function Swatch({ colour }: { colour: string }) {
  const bg = COLOUR_SWATCH[colour] ?? "#ccc";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-3 rounded-full border border-slate-300" style={{ background: bg }} />
      {label(colour)}
    </span>
  );
}

// ---------------------------------------------------------------- Forms
export function Field({ label: l, htmlFor, error, hint, children, required }: { label: string; htmlFor?: string; error?: string; hint?: ReactNode; children: ReactNode; required?: boolean }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-navy-800">
        {l}{required && <span className="text-red-600"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const inputCls = "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/30 disabled:bg-slate-50";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} {...rest} className={cx(inputCls, className)} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { options: string[]; placeholder?: string }>(
  function Select({ options, placeholder, className, ...rest }, ref) {
    return (
      <select ref={ref} {...rest} className={cx(inputCls, className)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
      </select>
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
            className={cx("rounded-full border px-3 py-1 text-xs font-medium transition",
              on ? "border-forest-600 bg-forest-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-forest-400")}>
            {swatch ? <Swatch colour={o} /> : label(o)}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- Table
export interface Column<T> { key: string; header: ReactNode; render?: (row: T) => ReactNode; className?: string }

export function DataTable<T extends Record<string, any>>({ rows, columns, empty = "Nothing here yet", rowKey }: { rows: T[]; columns: Column<T>[]; empty?: string; rowKey?: (r: T, i: number) => string }) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead>
          <tr className="text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            {columns.map((c) => <th key={c.key} className={cx("whitespace-nowrap px-5 py-2", c.className)}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r, i) : i} className="hover:bg-slate-50/60">
              {columns.map((c) => (
                <td key={c.key} className={cx("px-5 py-2.5 align-top", c.className)}>{c.render ? c.render(r) : (r[c.key] ?? "—")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center bg-navy-900/40 p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Close">✕</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</dt>
          <dd className="mt-0.5 text-sm text-navy-900">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
