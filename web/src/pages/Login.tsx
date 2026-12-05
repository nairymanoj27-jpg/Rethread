import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, DemoBadge, Field, Input, cx } from "../components/ui";
import * as I from "../components/Icons";
import { api } from "../lib/api";
import { homePath, useAuth, type User } from "../lib/auth";
import { useGet } from "../lib/query";

const schema = z.object({
  username: z.string().min(3, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
});
type Form = z.infer<typeof schema>;

/** Presentation for each of the eight demo accounts. */
const DEMO: Record<string, { title: string; text: string; icon: ReactNode; tone: string }> = {
  admin: { title: "Admin", text: "Platform control panel, approvals, network map", icon: <I.IconShield />, tone: "bg-charcoal-800 text-white" },
  tailor: { title: "Tailor", text: "Small-scale supplier listing shop offcuts", icon: <I.IconScissors />, tone: "bg-clay-100 text-clay-600" },
  household: { title: "Household", text: "Lists fabric scraps from home", icon: <I.IconHouse />, tone: "bg-amber-50 text-amber-700" },
  ngo1: { title: "NGO 1", text: "Collection partner: runs the hub and processes material", icon: <I.IconBuilding />, tone: "bg-forest-100 text-forest-800" },
  ngo2: { title: "NGO 2", text: "Upcycling NGO: requests material and makes products", icon: <I.IconHeart />, tone: "bg-sage-100 text-sage-700" },
  ngo3: { title: "NGO 3", text: "Rehabilitation centre: trainees make products sold in the shop", icon: <I.IconTag />, tone: "bg-amber-50 text-amber-800" },
  collector1: { title: "Collector 1", text: "Large capacity, near the hub", icon: <I.IconTruck />, tone: "bg-sky-50 text-sky-700" },
  collector2: { title: "Collector 2", text: "Small capacity, west side", icon: <I.IconTruck />, tone: "bg-violet-50 text-violet-700" },
};
const ORDER = ["admin", "tailor", "household", "ngo1", "ngo2", "ngo3", "collector1", "collector2"];

export default function Login() {
  const { login, acceptToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const demo = useGet<any>("/api/auth/demo-accounts");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  const go = (user: User) => navigate(location.state?.from ?? homePath(user), { replace: true });

  const submit = async (f: Form) => {
    setError(null);
    try { go(await login(f.username.trim().toLowerCase(), f.password)); } catch (e) { setError((e as Error).message); }
  };

  const demoLogin = async (username: string) => {
    setError(null);
    setBusy(username);
    try {
      const res = await api.post<{ access_token: string; user: User }>("/api/auth/demo-login", { username });
      acceptToken(res.access_token, res.user);
      go(res.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const accounts: any[] = demo.data?.accounts ?? [];
  const sorted = [...accounts].sort((a, b) => ORDER.indexOf(a.username) - ORDER.indexOf(b.username));

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[1.35fr_1fr] lg:py-16">
      {demo.data?.enabled && (
        <section className="animate-fade-up">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight">Explore the demo</h1>
            <DemoBadge />
          </div>
          <p className="mt-2 text-charcoal-500">Choose an account to sign in instantly. Each one shows a different part of the material journey. {demo.data.notice}</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {sorted.map((a) => {
              const d = DEMO[a.username] ?? { title: a.display_name, text: a.roles.join(", "), icon: <I.IconUser />, tone: "bg-sand-100 text-charcoal-700" };
              return (
                <button key={a.username} onClick={() => demoLogin(a.username)} disabled={!!busy}
                  className={cx("group flex items-start gap-3 rounded-2xl border border-sand-200 bg-white p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-lift disabled:opacity-60",
                    a.username === "admin" && "sm:col-span-2")}>
                  <span className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", d.tone)}>{d.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-charcoal-900">{d.title}</span>
                      {busy === a.username ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-500 border-t-transparent" />
                        : <I.IconArrowRight size={16} className="text-charcoal-400 transition group-hover:translate-x-0.5 group-hover:text-forest-600" />}
                    </span>
                    <span className="mt-0.5 block text-sm text-charcoal-500">{d.text}</span>
                    <span className="mt-1.5 block truncate text-xs text-charcoal-400">{a.display_name}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-charcoal-400">One-click demo sign-in works only for seeded demonstration accounts and only while DEMO_MODE is on. No passwords are shown or sent.</p>
        </section>
      )}

      <section className="animate-fade-up [animation-delay:80ms] lg:pt-14">
        <div className="rounded-3xl border border-sand-200 bg-white p-7 shadow-card">
          <h2 className="text-xl font-semibold">Sign in with your account</h2>
          <p className="mt-1 text-sm text-charcoal-400">Use the username and password you registered with.</p>
          <form onSubmit={handleSubmit(submit)} className="mt-6 space-y-4" noValidate>
            <Field label="Username" htmlFor="username" error={errors.username?.message}>
              <Input id="username" autoComplete="username" {...register("username")} />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message}>
              <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
            </Field>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
            <Button type="submit" loading={isSubmitting} className="w-full py-3">Sign in</Button>
          </form>
          <p className="mt-5 text-center text-sm text-charcoal-500">New to Rethread? <Link to="/register" className="font-medium text-forest-700 underline underline-offset-2">Create an account</Link></p>
        </div>
      </section>
    </div>
  );
}
