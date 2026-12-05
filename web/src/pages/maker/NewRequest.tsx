import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { Button, Card, ChipSelect, Field, Input, Notice, PageHeader, Select, Textarea } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api } from "../../lib/api";
import { ACCEPTABLE_CONDITIONS, COLOURS, FABRICS, FORMATS } from "../../lib/format";

const schema = z.object({
  title: z.string().trim().min(3, "Give the request a title"),
  intended_use: z.string().trim().min(2, "What will you make?"),
  preferred_fabric: z.string().min(1),
  substitute_fabrics: z.array(z.string()),
  preferred_colours: z.array(z.string()),
  rejected_colours: z.array(z.string()),
  preferred_formats: z.array(z.string()),
  acceptable_conditions: z.array(z.string()).min(1, "Accept at least one condition"),
  required_g: z.coerce.number().int("Whole grams only").min(100, "At least 100 g").max(1000000),
  tolerance_pct: z.coerce.number().int().min(0).max(50),
  min_dimension_cm: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().positive().optional()),
  deadline: z.string().optional(),
  budget_note: z.string().optional(),
}).refine((v) => !v.preferred_colours.some((c) => v.rejected_colours.includes(c)), {
  message: "A colour cannot be both preferred and rejected", path: ["rejected_colours"],
});
type Form = z.infer<typeof schema>;

export default function NewRequest() {
  const navigate = useNavigate();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, control, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "Patchwork Tote Bag Material", intended_use: "Patchwork tote bag", preferred_fabric: "cotton",
      substitute_fabrics: [], preferred_colours: ["blue", "red"], rejected_colours: [], preferred_formats: ["large_patch", "medium_patch"],
      acceptable_conditions: ["clean_dry"], required_g: 5000, tolerance_pct: 10,
    },
  });
  const preferred = watch("preferred_fabric");

  const submit = async (f: Form) => {
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== undefined));
      const { code } = await api.post<{ code: string }>("/api/requests", body);
      toast("success", `Request ${code} created. Review the matches next.`);
      navigate(`/maker/requests/${code}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const chips = (name: "substitute_fabrics" | "preferred_colours" | "rejected_colours" | "preferred_formats" | "acceptable_conditions", options: string[], swatch = false) => (
    <Controller control={control} name={name} render={({ field }) => <ChipSelect options={options} value={field.value} onChange={field.onChange} swatch={swatch} />} />
  );

  return (
    <div className="max-w-4xl">
      <PageHeader title="Request material" subtitle="Describe what you need. Rethread will combine compatible offcuts from several sellers to meet it." />
      <Card>
        <form onSubmit={handleSubmit(submit)} className="grid gap-5 sm:grid-cols-2" noValidate>
          <Field label="Request title" required error={errors.title?.message}><Input {...register("title")} /></Field>
          <Field label="Intended product / use" required error={errors.intended_use?.message}><Input {...register("intended_use")} /></Field>
          <Field label="Preferred fabric" required><Select options={FABRICS} {...register("preferred_fabric")} /></Field>
          <Field label="Required quantity (grams)" required error={errors.required_g?.message} hint="5 kg = 5000 g">
            <Input type="number" min={100} step={1} {...register("required_g")} />
          </Field>
          <div className="sm:col-span-2"><Field label="Acceptable substitute fabrics" hint="Substitutes score lower than an exact match.">
            {chips("substitute_fabrics", FABRICS.filter((f) => f !== preferred))}
          </Field></div>
          <div className="sm:col-span-2"><Field label="Preferred colours" hint="Leave empty for no preference.">{chips("preferred_colours", COLOURS, true)}</Field></div>
          <div className="sm:col-span-2"><Field label="Rejected colours" error={errors.rejected_colours?.message} hint="Lots in these colours are excluded.">{chips("rejected_colours", COLOURS, true)}</Field></div>
          <div className="sm:col-span-2"><Field label="Preferred formats">{chips("preferred_formats", FORMATS)}</Field></div>
          <div className="sm:col-span-2"><Field label="Acceptable conditions" error={errors.acceptable_conditions?.message} hint="Contaminated material is never matched.">
            {chips("acceptable_conditions", ACCEPTABLE_CONDITIONS)}
          </Field></div>
          <Field label="Quantity tolerance (%)" hint="Request counts as satisfied at required × (1 − tolerance).">
            <Input type="number" min={0} max={50} {...register("tolerance_pct")} />
          </Field>
          <Field label="Minimum piece size (cm)" error={errors.min_dimension_cm?.message} hint="Optional. Lots with smaller declared pieces are excluded.">
            <Input type="number" min={1} {...register("min_dimension_cm")} />
          </Field>
          <Field label="Deadline"><Input type="date" {...register("deadline")} /></Field>
          <Field label="Budget note (optional)"><Textarea rows={1} {...register("budget_note")} /></Field>
          {error && <div className="sm:col-span-2"><Notice tone="warn">{error}</Notice></div>}
          <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Create request</Button></div>
        </form>
      </Card>
    </div>
  );
}
