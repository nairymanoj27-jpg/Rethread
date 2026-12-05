import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, Card, DemoBadge, Field, Input } from "../components/ui";
import { homePath, useAuth } from "../lib/auth";
import { useGet } from "../lib/query";
import { label } from "../lib/format";

const schema = z.object({
  username: z.string().min(3, "Enter your username"),
  password: z.string().min(1, "Enter your password"),
});
type Form = z.infer<typeof schema>;

const ROLE_HINT: Record<string, string> = {
  admin: "Platform control panel",
  seller: "Lists textile offcuts",
  maker: "Requests material, creates products",
  ngo: "Collection partner coordinator / hub staff",
  collector: "Performs assigned pickups",
  processor: "Inspects and processes material",
};

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string | null>(null);
  const demo = useGet<any>("/api/auth/demo-accounts");
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  const submit = async (f: Form) => {
    setError(null);
    try {
      const user = await login(f.username.trim().toLowerCase(), f.password);
      navigate(location.state?.from ?? homePath(user), { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const quick = (username: string) => {
    setValue("username", username);
    setValue("password", demo.data?.password ?? "");
    handleSubmit(submit)();
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 lg:grid-cols-[24rem_1fr]">
      <Card title="Log in to Rethread">
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <Field label="Username" htmlFor="username" error={errors.username?.message}>
            <Input id="username" autoComplete="username" {...register("username")} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
          </Field>
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          <Button type="submit" loading={isSubmitting} className="w-full">Log in</Button>
          <p className="text-center text-sm text-slate-600">New here? <Link to="/register" className="font-medium text-forest-700 underline">Create an account</Link></p>
        </form>
      </Card>

      {demo.data?.enabled && (
        <Card title={<span className="flex items-center gap-2">Demo accounts <DemoBadge /></span>}
          subtitle={<>{demo.data.notice} Password for every demo account: <code className="rounded bg-slate-100 px-1">{demo.data.password}</code></>}>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {demo.data.accounts.map((a: any) => (
              <button key={a.username} onClick={() => quick(a.username)} disabled={isSubmitting}
                className="rounded-lg border border-slate-200 p-3 text-left transition hover:border-forest-400 hover:bg-forest-50">
                <div className="text-sm font-medium">{a.display_name}</div>
                <div className="font-mono text-xs text-slate-500">{a.username}</div>
                <div className="mt-1 text-xs text-forest-700">{a.roles.map(label).join(", ")} · {ROLE_HINT[a.roles[0]] ?? ""}</div>
                {a.organisation_status && a.organisation_status !== "approved" && (
                  <div className="mt-1 text-xs text-orange-700">Organisation {a.organisation_status}</div>
                )}
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
