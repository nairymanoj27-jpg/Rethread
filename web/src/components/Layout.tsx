import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, type Role } from "../lib/auth";
import { label } from "../lib/format";
import { cx, DemoBadge } from "./ui";

interface NavItem { to: string; label: string; end?: boolean }

const NAV: Record<Role, { title: string; items: NavItem[] }> = {
  seller: { title: "Seller", items: [
    { to: "/seller", label: "Overview", end: true },
    { to: "/seller/new", label: "Add Material" },
    { to: "/seller/inventory", label: "Inventory" },
    { to: "/seller/collections", label: "Collections" },
  ] },
  maker: { title: "Maker", items: [
    { to: "/maker", label: "Overview", end: true },
    { to: "/maker/new", label: "Request Material" },
    { to: "/maker/requests", label: "My Requests" },
    { to: "/maker/matching", label: "Matching" },
    { to: "/maker/tracking", label: "Collection Tracking" },
    { to: "/maker/products", label: "My Products" },
  ] },
  ngo: { title: "NGO / Collection partner", items: [
    { to: "/ngo", label: "Overview", end: true },
    { to: "/ngo/organisation", label: "Organisation" },
    { to: "/ngo/batches", label: "Assigned Collections" },
    { to: "/ngo/map", label: "Map" },
    { to: "/ngo/receiving", label: "Hub Receiving" },
  ] },
  collector: { title: "Collector", items: [
    { to: "/collector", label: "My Pickups", end: true },
  ] },
  processor: { title: "Processor", items: [
    { to: "/processor", label: "Inspection Queue", end: true },
    { to: "/processor/records", label: "Processing Records" },
  ] },
  admin: { title: "Admin", items: [
    { to: "/admin", label: "Overview", end: true },
    { to: "/admin/users", label: "Users", end: true },
    { to: "/admin/users?role=seller", label: "Sellers" },
    { to: "/admin/users?role=maker", label: "Makers" },
    { to: "/admin/ngos", label: "NGOs" },
    { to: "/admin/inventory", label: "Inventory" },
    { to: "/admin/requests", label: "Requests" },
    { to: "/admin/allocations", label: "Allocations" },
    { to: "/admin/batches", label: "Collections" },
    { to: "/admin/processing", label: "Processing" },
    { to: "/admin/products", label: "Products" },
    { to: "/admin/audit", label: "Audit Logs" },
    { to: "/admin/demo", label: "Demo Controls" },
  ] },
};

const ROLE_ORDER: Role[] = ["admin", "ngo", "collector", "processor", "maker", "seller"];

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-600">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden><path d="M8 22c4-10 10-10 15-12M8 16c4-4 8-4 13-6" stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round" /></svg>
      </span>
      <span className={cx("text-lg font-semibold tracking-tight", light ? "text-white" : "text-navy-900")}>Rethread</span>
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  const roles = ROLE_ORDER.filter((r) => user.roles.includes(r));
  return (
    <nav className="flex flex-col gap-6 px-3 py-4" aria-label="Main">
      {roles.map((role) => (
        <div key={role}>
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-forest-200/80">{NAV[role].title}</div>
          <ul className="space-y-0.5">
            {NAV[role].items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} onClick={onNavigate}
                  className={({ isActive }) => cx("block rounded-md px-3 py-1.5 text-sm transition",
                    isActive && !item.to.includes("?") ? "bg-white/15 font-medium text-white" : "text-forest-50/90 hover:bg-white/10")}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div>
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-forest-200/80">Account</div>
        <ul className="space-y-0.5">
          {[{ to: "/history", label: "History" }, { to: "/profile", label: "Profile" }, { to: "/products", label: "Product showcase" }].map((i) => (
            <li key={i.to}>
              <NavLink to={i.to} onClick={onNavigate} className={({ isActive }) => cx("block rounded-md px-3 py-1.5 text-sm", isActive ? "bg-white/15 font-medium text-white" : "text-forest-50/90 hover:bg-white/10")}>{i.label}</NavLink>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

export function AppLayout({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 bg-forest-800 lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <div className="border-b border-white/10 px-5 py-4"><Logo light /></div>
          <Sidebar />
        </div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-[1200] bg-navy-900/50 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="h-full w-72 overflow-y-auto bg-forest-800" onClick={(e) => e.stopPropagation()}>
            <div className="border-b border-white/10 px-5 py-4"><Logo light /></div>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-[1000] flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-md p-1.5 text-navy-900 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
            <div className="lg:hidden"><Logo /></div>
          </div>
          {user && (
            <div className="flex items-center gap-3 text-sm">
              <DemoBadge show={user.is_demo} text="Demo account" />
              <div className="hidden text-right sm:block">
                <div className="font-medium leading-tight">{user.display_name}</div>
                <div className="text-xs text-slate-500">{user.roles.map(label).join(", ")}{user.organisation_name ? ` · ${user.organisation_name}` : ""}</div>
              </div>
              <button onClick={() => { logout(); navigate("/login"); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">Log out</button>
            </div>
          )}
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}

export function PublicLayout({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/products" className="text-slate-700 hover:text-forest-700">Products</Link>
            {user ? <Link to="/" className="rounded-lg bg-forest-600 px-3 py-1.5 font-medium text-white hover:bg-forest-700">Dashboard</Link>
              : <><Link to="/login" className="text-slate-700 hover:text-forest-700">Log in</Link>
                <Link to="/register" className="rounded-lg bg-forest-600 px-3 py-1.5 font-medium text-white hover:bg-forest-700">Join</Link></>}
          </nav>
        </div>
      </header>
      <main>{children ?? <Outlet />}</main>
      <footer className="mt-16 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-xs text-slate-500">
          Rethread is a hackathon prototype (HackBites 4.0). All people, organisations, hubs and locations shown are fictional demonstration data. Map data © OpenStreetMap contributors.
        </div>
      </footer>
    </div>
  );
}
