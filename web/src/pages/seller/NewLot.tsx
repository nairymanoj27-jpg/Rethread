import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { Button, Card, Field, Input, Notice, PageHeader, Select, Textarea } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api } from "../../lib/api";
import { COLOURS, CONDITIONS, FABRICS, FORMATS } from "../../lib/format";

const optInt = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().int().positive().optional());

const schema = z.object({
  fabric_family: z.string().min(1),
  colour: z.string().min(1),
  format: z.string().min(1),
  condition: z.string().min(1),
  estimated_g: z.coerce.number().int("Whole grams only").min(1, "Must be at least 1 g").max(500000, "Max 500 kg per lot"),
  piece_count: optInt,
  min_dimension_cm: optInt,
  pickup_availability: z.string().optional(),
  available_until: z.string().optional(),
  notes: z.string().max(2000).optional(),
});
type Form = z.infer<typeof schema>;

export default function NewLot() {
  const navigate = useNavigate();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { fabric_family: "cotton", colour: "blue", format: "medium_patch", condition: "clean_dry" },
  });

  const pickFiles = (list: FileList | null) => {
    const ok = Array.from(list ?? []).filter((f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size <= 5 * 1024 * 1024);
    if (ok.length !== (list?.length ?? 0)) setError("Only JPEG, PNG or WebP images up to 5 MB are accepted.");
    setFiles(ok.slice(0, 5));
  };

  const submit = async (f: Form) => {
    setError(null);
    let code: string;
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== undefined));
      ({ code } = await api.post<{ code: string }>("/api/lots", body));
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    // The lot exists now: a failed photo must not look like a failed listing, or a resubmit duplicates it.
    try {
      for (const file of files) await api.upload(`/api/lots/${code}/photos`, file);
      toast("success", `Lot ${code} listed`);
    } catch (e) {
      toast("error", `Lot ${code} listed, but a photo failed to upload: ${(e as Error).message}`);
    }
    navigate(`/seller/lots/${code}`);
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Add textile offcuts" subtitle="Describe what you have. A maker's request can combine your lot with others." />
      <Card>
        <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="Fabric family" required hint="Your best guess. It stays 'supplier declared' until inspected.">
            <Select options={FABRICS} {...register("fabric_family")} />
          </Field>
          <Field label="Colour" required><Select options={COLOURS} {...register("colour")} /></Field>
          <Field label="Format" required><Select options={FORMATS} {...register("format")} /></Field>
          <Field label="Condition" required><Select options={CONDITIONS} {...register("condition")} /></Field>
          <Field label="Approximate weight (grams)" required error={errors.estimated_g?.message} hint="Kitchen scale is fine. 1 kg = 1000 g.">
            <Input type="number" min={1} step={1} {...register("estimated_g")} />
          </Field>
          <Field label="Piece count" error={errors.piece_count?.message}><Input type="number" min={1} {...register("piece_count")} /></Field>
          <Field label="Smallest piece side (cm)" error={errors.min_dimension_cm?.message} hint="Optional. Helps makers who need a minimum size.">
            <Input type="number" min={1} {...register("min_dimension_cm")} />
          </Field>
          <Field label="Available until"><Input type="date" {...register("available_until")} /></Field>
          <div className="sm:col-span-2"><Field label="Pickup availability" hint="Defaults to your profile availability. Pickup address comes from your profile.">
            <Input placeholder="e.g. Saturday mornings" {...register("pickup_availability")} />
          </Field></div>
          <div className="sm:col-span-2"><Field label="Notes for the collector" hint="Private: only the assigned collector and hub staff see this.">
            <Textarea {...register("notes")} />
          </Field></div>
          <div className="sm:col-span-2"><Field label="Photos (up to 5, JPEG/PNG/WebP, 5 MB each)" hint="Photos help makers judge colour and size. They do not prove fibre composition.">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => pickFiles(e.target.files)} className="block text-sm" />
            {files.length > 0 && <p className="mt-1 text-xs text-charcoal-500">{files.map((f) => f.name).join(", ")}</p>}
          </Field></div>
          {error && <div className="sm:col-span-2"><Notice tone="warn">{error}</Notice></div>}
          <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>List material</Button></div>
        </form>
      </Card>
    </div>
  );
}
