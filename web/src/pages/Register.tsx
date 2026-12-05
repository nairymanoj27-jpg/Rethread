import { useState } from "react";
import { Controller, useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, ChipSelect, Field, Input, Select, Textarea, cx } from "../components/ui";
import { api } from "../lib/api";
import { homePath, useAuth, type User } from "../lib/auth";
import { FABRICS, LOCALITIES, MAKER_TYPES, ORG_CATEGORIES, SELLER_CATEGORIES, label } from "../lib/format";

type AccountType = "seller" | "maker" | "ngo";

const base = {
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,40}$/, "3-40 characters: lowercase letters, digits, . _ -"),
  password: z.string().min(8, "At least 8 characters"),
  consent: z.literal(true, { errorMap: () => ({ message: "Please agree to the privacy notice to continue" }) }),
};

/** Explicit, unticked-by-default consent. The API refuses registration without it. */
function Consent({ reg, error }: { reg: UseFormRegisterReturn; error?: string }) {
  return (
    <div className="sm:col-span-2">
      <label className="flex items-start gap-2.5 rounded-xl border border-sand-200 bg-sand-50 p-3 text-sm text-charcoal-700">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-forest-600" aria-invalid={!!error} {...reg} />
        <span>I agree that Rethread stores the details above to run pickups and payouts, as explained in the{" "}
          <Link to="/privacy" target="_blank" className="font-medium text-forest-700 underline">privacy notice</Link>.
          My address and phone are shown only to the assigned collector, hub staff and admin, never publicly.</span>
      </label>
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

const sellerSchema = z.object({
  ...base,
  name: z.string().trim().min(1, "Required"),
  phone: z.string().trim().min(6, "Enter a phone number"),
  category: z.enum(["household", "tailoring_shop", "workshop"]),
  locality: z.string().min(1, "Choose a locality"),
  address_line: z.string().trim().min(3, "Enter a pickup address"),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  availability: z.string().optional(),
});
const makerSchema = z.object({
  ...base,
  name: z.string().trim().min(1, "Required"),
  phone: z.string().optional(),
  email: z.string().optional(),
  maker_type: z.enum(["artist", "design_student", "independent_maker", "small_business", "ngo", "other"]),
  organisation_name: z.string().optional(),
  locality: z.string().min(1, "Choose a locality"),
  product_interests: z.string().optional(),
  preferred_fabrics: z.array(z.string()),
});
const ngoSchema = z.object({
  ...base,
  organisation_name: z.string().trim().min(2, "Required"),
  contact_person: z.string().trim().min(1, "Required"),
  phone: z.string().optional(),
  email: z.string().optional(),
  category: z.enum(["ngo", "social_enterprise", "community_group", "recycler", "other"]),
  operating_area: z.string().trim().min(2, "Required"),
  collection_capacity_kg: z.coerce.number().int().min(0),
  collectors_count: z.coerce.number().int().min(0),
  hub_details: z.string().optional(),
});

const TYPES: { id: AccountType; title: string; text: string }[] = [
  { id: "seller", title: "Seller", text: "I have textile offcuts (household, tailoring shop or workshop)." },
  { id: "maker", title: "Buyer / Maker", text: "I need material to make bags, accessories or décor." },
  { id: "ngo", title: "NGO / Collection partner", text: "We collect material and run a hub. Requires admin approval." },
];

function useFinish() {
  const { acceptToken } = useAuth();
  const navigate = useNavigate();
  return (res: { access_token: string; user: User }) => {
    acceptToken(res.access_token, res.user);
    navigate(homePath(res.user), { replace: true });
  };
}

function nonEmpty<T extends Record<string, unknown>>(o: T) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined)) as T;
}

function SellerForm() {
  const finish = useFinish();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<z.infer<typeof sellerSchema>>({
    resolver: zodResolver(sellerSchema), defaultValues: { category: "household", locality: "", lat: 12.9716, lng: 77.533 },
  });
  const pickLocality = (name: string) => {
    const l = LOCALITIES.find((x) => x.name === name);
    if (l) { setValue("lat", l.lat); setValue("lng", l.lng); }
  };
  const useDevice = () => navigator.geolocation?.getCurrentPosition((p) => {
    setValue("lat", Number(p.coords.latitude.toFixed(5))); setValue("lng", Number(p.coords.longitude.toFixed(5)));
  });
  const submit = async (f: z.infer<typeof sellerSchema>) => {
    setError(null);
    try { finish(await api.post("/api/auth/register", nonEmpty({ account_type: "seller", ...f }))); } catch (e) { setError((e as Error).message); }
  };
  return (
    <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Name" required error={errors.name?.message}><Input {...register("name")} /></Field>
      <Field label="Phone" required error={errors.phone?.message} hint="Shared only with your assigned collector"><Input {...register("phone")} /></Field>
      <Field label="Username" required error={errors.username?.message}><Input autoComplete="username" {...register("username")} /></Field>
      <Field label="Password" required error={errors.password?.message}><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
      <Field label="Seller category" required><Select options={SELLER_CATEGORIES} {...register("category")} /></Field>
      <Field label="Locality" required error={errors.locality?.message} hint="Only the locality is ever shown publicly">
        <Select options={LOCALITIES.map((l) => l.name)} placeholder="Choose…" {...register("locality", { onChange: (e) => pickLocality(e.target.value) })} />
      </Field>
      <div className="sm:col-span-2"><Field label="Pickup address" required error={errors.address_line?.message} hint="Private: visible only to the assigned collector, hub staff and admin"><Input {...register("address_line")} /></Field></div>
      <Field label="Pickup latitude" error={errors.lat?.message}><Input type="number" step="any" {...register("lat")} /></Field>
      <Field label="Pickup longitude" error={errors.lng?.message}><Input type="number" step="any" {...register("lng")} /></Field>
      <div className="sm:col-span-2 -mt-2"><button type="button" onClick={useDevice} className="text-xs font-medium text-forest-700 underline">Use my device location</button></div>
      <div className="sm:col-span-2"><Field label="Preferred collection availability"><Input placeholder="e.g. Weekdays after 4 pm" {...register("availability")} /></Field></div>
      <Consent reg={register("consent")} error={errors.consent?.message} />
      {error && <p className="text-sm text-red-600 sm:col-span-2" role="alert">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Create seller account</Button></div>
    </form>
  );
}

function MakerForm() {
  const finish = useFinish();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, formState: { errors, isSubmitting } } = useForm<z.infer<typeof makerSchema>>({
    resolver: zodResolver(makerSchema), defaultValues: { maker_type: "design_student", locality: "", preferred_fabrics: [] },
  });
  const submit = async (f: z.infer<typeof makerSchema>) => {
    setError(null);
    const interests = (f.product_interests ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    try { finish(await api.post("/api/auth/register", nonEmpty({ account_type: "maker", ...f, product_interests: interests }))); } catch (e) { setError((e as Error).message); }
  };
  return (
    <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Name" required error={errors.name?.message}><Input {...register("name")} /></Field>
      <Field label="Maker type" required><Select options={MAKER_TYPES} {...register("maker_type")} /></Field>
      <Field label="Username" required error={errors.username?.message}><Input autoComplete="username" {...register("username")} /></Field>
      <Field label="Password" required error={errors.password?.message}><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
      <Field label="Phone"><Input {...register("phone")} /></Field>
      <Field label="Email"><Input type="email" {...register("email")} /></Field>
      <Field label="Organisation name (if any)"><Input {...register("organisation_name")} /></Field>
      <Field label="Locality" required error={errors.locality?.message}><Select options={LOCALITIES.map((l) => l.name)} placeholder="Choose…" {...register("locality")} /></Field>
      <div className="sm:col-span-2"><Field label="Product interests" hint="Comma separated, e.g. patchwork bags, hair bands"><Input {...register("product_interests")} /></Field></div>
      <div className="sm:col-span-2"><Field label="Preferred material categories">
        <Controller control={control} name="preferred_fabrics" render={({ field }) => <ChipSelect options={FABRICS} value={field.value} onChange={field.onChange} />} />
      </Field></div>
      <Consent reg={register("consent")} error={errors.consent?.message} />
      {error && <p className="text-sm text-red-600 sm:col-span-2" role="alert">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Create maker account</Button></div>
    </form>
  );
}

function NgoForm() {
  const finish = useFinish();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof ngoSchema>>({
    resolver: zodResolver(ngoSchema), defaultValues: { category: "ngo", collection_capacity_kg: 50, collectors_count: 1 },
  });
  const submit = async (f: z.infer<typeof ngoSchema>) => {
    setError(null);
    try { finish(await api.post("/api/auth/register", nonEmpty({ account_type: "ngo", ...f }))); } catch (e) { setError((e as Error).message); }
  };
  return (
    <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label="Organisation name" required error={errors.organisation_name?.message}><Input {...register("organisation_name")} /></Field>
      <Field label="Organisation category" required><Select options={ORG_CATEGORIES} {...register("category")} /></Field>
      <Field label="Contact person" required error={errors.contact_person?.message}><Input {...register("contact_person")} /></Field>
      <Field label="Phone"><Input {...register("phone")} /></Field>
      <Field label="Username" required error={errors.username?.message}><Input autoComplete="username" {...register("username")} /></Field>
      <Field label="Password" required error={errors.password?.message}><Input type="password" autoComplete="new-password" {...register("password")} /></Field>
      <Field label="Email"><Input type="email" {...register("email")} /></Field>
      <Field label="Operating area" required error={errors.operating_area?.message}><Input placeholder="e.g. West Bengaluru" {...register("operating_area")} /></Field>
      <Field label="Collection capacity (kg / week)"><Input type="number" min={0} {...register("collection_capacity_kg")} /></Field>
      <Field label="Number of collectors"><Input type="number" min={0} {...register("collectors_count")} /></Field>
      <div className="sm:col-span-2"><Field label="Hub details (if any)"><Textarea {...register("hub_details")} /></Field></div>
      <Consent reg={register("consent")} error={errors.consent?.message} />
      {error && <p className="text-sm text-red-600 sm:col-span-2" role="alert">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Submit for approval</Button></div>
    </form>
  );
}

export default function Register() {
  const [type, setType] = useState<AccountType | null>(null);
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Create your Rethread account</h1>
      <p className="mt-1 text-sm text-charcoal-600">Choose how you take part. Admin accounts cannot be created here.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {TYPES.map((t) => (
          <button key={t.id} onClick={() => setType(t.id)} aria-pressed={type === t.id}
            className={cx("rounded-xl border p-4 text-left transition", type === t.id ? "border-forest-600 bg-forest-50 ring-2 ring-forest-500/30" : "border-sand-200 bg-white hover:border-forest-300")}>
            <div className="font-medium">{t.title}</div>
            <div className="mt-1 text-sm text-charcoal-600">{t.text}</div>
          </button>
        ))}
      </div>
      {type && (
        <Card className="mt-6" title={`${label(type === "ngo" ? "ngo" : type)} details`}>
          {type === "seller" && <SellerForm />}
          {type === "maker" && <MakerForm />}
          {type === "ngo" && <NgoForm />}
        </Card>
      )}
    </div>
  );
}
