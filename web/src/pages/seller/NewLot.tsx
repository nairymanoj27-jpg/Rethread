import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { Button, Card, Field, Input, Notice, PageHeader, Select, Textarea } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api } from "../../lib/api";
import { t } from "../../lib/i18n";
import { COLOURS, CONDITIONS, FABRICS, FORMATS, label, MIN_LISTING_KG } from "../../lib/format";

const MAX_PHOTOS = 5;
const otherText = z.string().trim().max(200).optional();

const schema = z.object({
  fabric_family: z.string().min(1),
  fabric_other: otherText,
  colour: z.string().min(1),
  colour_other: otherText,
  format: z.string().min(1),
  format_other: otherText,
  condition: z.string().min(1),
  weight_kg: z.coerce.number({ invalid_type_error: "Enter the weight in kg" })
    .min(MIN_LISTING_KG, `List at least ${MIN_LISTING_KG} kg`).max(500, "Max 500 kg per lot"),
  pickup_availability: z.string().optional(),
  available_until: z.string().optional(),
  notes: z.string().max(2000).optional(),
}).superRefine((f, ctx) => {
  for (const [field, other, name] of [["fabric_family", "fabric_other", "fabric"], ["colour", "colour_other", "colour"], ["format", "format_other", "format"]] as const) {
    if (f[field] === "other" && !f[other]) ctx.addIssue({ code: "custom", path: [other], message: `Type the ${name}` });
  }
});
type Form = z.infer<typeof schema>;

// Dropdowns end with "Other", which opens a text box for anything not in the list.
const withOther = (options: string[]) => [...options, "other"];
const optionLabel = (o: string) => (o === "other" ? t("Other – type it") : label(o));

export default function NewLot() {
  const navigate = useNavigate();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { fabric_family: "cotton", colour: "blue", format: "medium_patch", condition: "clean_dry" },
  });

  const pickFiles = (list: FileList | null) => {
    setError(null);
    const all = Array.from(list ?? []);
    const ok = all.filter((f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size <= 5 * 1024 * 1024);
    if (ok.length !== all.length) setError("Only JPEG, PNG or WebP images up to 5 MB are accepted.");
    if (ok.length > MAX_PHOTOS) setError(`Only the first ${MAX_PHOTOS} photos will be uploaded.`);
    setFiles(ok.slice(0, MAX_PHOTOS));
  };

  const submit = async ({ weight_kg, ...f }: Form) => {
    setError(null);
    let code: string;
    try {
      const body = Object.fromEntries(Object.entries({ ...f, estimated_g: Math.round(weight_kg * 1000) })
        .filter(([, v]) => v !== "" && v !== undefined));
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

  const otherBox = (field: "fabric_other" | "colour_other" | "format_other", placeholder: string) => (
    <Input autoFocus placeholder={placeholder} aria-label={placeholder} className="mt-2" {...register(field)} />
  );

  return (
    <div className="max-w-3xl">
      <PageHeader title={t("Add textile offcuts")} subtitle={t("Describe what you have. A maker's request can combine your lot with others.")} />
      <div className="mb-4">
        <Notice>{t("List at least 2 kg per lot. Your NGO partner collects at the month-end pickup, once at least 5 kg is ready for an NGO's request.")}</Notice>
      </div>
      <Card>
        <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field label={t("Fabric family")} required hint={t("Your best guess. It stays 'supplier declared' until inspected.")} error={t(errors.fabric_other?.message)}>
            <Select options={withOther(FABRICS)} optionLabel={optionLabel} {...register("fabric_family")} />
            {watch("fabric_family") === "other" && otherBox("fabric_other", t("e.g. Khadi, rayon crepe"))}
          </Field>
          <Field label={t("Colour")} required error={t(errors.colour_other?.message)}>
            <Select options={withOther(COLOURS)} optionLabel={optionLabel} {...register("colour")} />
            {watch("colour") === "other" && otherBox("colour_other", t("e.g. Mustard, peacock blue"))}
          </Field>
          <Field label={t("Format")} required error={t(errors.format_other?.message)}>
            <Select options={withOther(FORMATS)} optionLabel={optionLabel} {...register("format")} />
            {watch("format") === "other" && otherBox("format_other", t("e.g. Saree borders, blouse cut-outs"))}
          </Field>
          <Field label={t("Condition")} required><Select options={CONDITIONS} {...register("condition")} /></Field>
          <Field label={t("Approximate weight (kg)")} required error={t(errors.weight_kg?.message)} hint={t("Minimum 2 kg. Decimals are fine, e.g. 2.5")}>
            <Input type="number" inputMode="decimal" min={MIN_LISTING_KG} step={0.1} placeholder={t("e.g. 2.5")} {...register("weight_kg")} />
          </Field>
          <Field label={t("Available until")}><Input type="date" {...register("available_until")} /></Field>
          <div className="sm:col-span-2"><Field label={t("Pickup availability")} hint={t("Defaults to your profile availability. Pickup address comes from your profile.")}>
            <Input placeholder={t("e.g. Saturday mornings")} {...register("pickup_availability")} />
          </Field></div>
          <div className="sm:col-span-2"><Field label={t("Notes for the collector")} hint={t("Private: only the assigned collector and hub staff see this.")}>
            <Textarea {...register("notes")} />
          </Field></div>
          <div className="sm:col-span-2"><Field label={t("Photos (up to 5, JPEG/PNG/WebP, 5 MB each)")} hint={t("Photos help makers judge colour and size. You can delete any photo later from the lot page.")}>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => pickFiles(e.target.files)} className="block text-sm" />
            {files.length > 0 && <p className="mt-1 text-xs text-charcoal-500">{files.map((f) => f.name).join(", ")}</p>}
          </Field></div>
          {error && <div className="sm:col-span-2"><Notice tone="warn">{t(error)}</Notice></div>}
          <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>{t("List material")}</Button></div>
        </form>
      </Card>
    </div>
  );
}
