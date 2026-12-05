import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Card, DataTable, EmptyState, Field, Input, LoadingState, Notice, PageHeader, Select, StatusBadge, Textarea } from "../../components/ui";
import { QrCard } from "../../components/QrCard";
import { useToast } from "../../components/Toast";
import { api, uploadUrl } from "../../lib/api";
import { useAction, useGet } from "../../lib/query";
import { useQueryClient } from "@tanstack/react-query";
import { dateOnly, exactGrams, grams, label, PRODUCT_TYPES, rupees } from "../../lib/format";

const schema = z.object({
  processing_code: z.string().min(1, "Choose processed material"),
  title: z.string().trim().min(2, "Required"),
  product_type: z.string().min(1),
  description: z.string().max(2000).optional(),
  care_instructions: z.string().max(2000).optional(),
  quantity: z.coerce.number().int().min(1),
  material_used_g: z.coerce.number().int("Whole grams").min(1, "At least 1 g"),
  price_inr: z.union([z.literal(""), z.coerce.number().int("Whole rupees").min(1).max(100000)]).optional(),
  artisan_note: z.string().max(2000).optional(),
});
type Form = z.infer<typeof schema>;

export default function MakerProducts() {
  const [params] = useSearchParams();
  const toast = useToast();
  const qc = useQueryClient();
  const batches = useGet<any[]>("/api/maker/processing-batches");
  const products = useGet<any[]>("/api/maker/products");
  const [photo, setPhoto] = useState<File | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initial = useMemo<Form>(() => ({
    processing_code: params.get("processing") ?? batches.data?.find((b) => b.remaining_g > 0)?.code ?? "",
    title: "Patchwork Tote Bag", product_type: "patchwork_bag", description: "Tote bag sewn from recovered cotton offcuts.",
    care_instructions: "Hand wash cold. Dry flat.", quantity: 1, material_used_g: 1000, price_inr: 499, artisan_note: "",
  }), [params, batches.data]);
  const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema), values: initial,
    resetOptions: { keepDirtyValues: true }, // live refresh must not wipe what the maker is typing
  });
  const selected = batches.data?.find((b) => b.code === watch("processing_code"));

  const submit = async (f: Form) => {
    setError(null);
    let res: { code: string };
    try {
      res = await api.post<{ code: string }>("/api/products", { ...f, price_inr: f.price_inr || undefined, publish: true });
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    // The product exists now: a failed photo must not look like a failed create, or a resubmit duplicates it.
    try {
      if (photo) await api.upload(`/api/products/${res.code}/photo`, photo);
      toast("success", `Product ${res.code} created with its QR passport`);
    } catch (e) {
      toast("error", `Product ${res.code} created, but the photo failed to upload: ${(e as Error).message}`);
    }
    setCreated(res.code);
    qc.invalidateQueries();
    reset();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Shop listings" subtitle="List what you made in the public shop: photo, price and details. Every listing gets its own QR material passport automatically." />
      <Card>
        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div><div className="font-semibold">1 · Pick your material</div><p className="mt-1 text-charcoal-600">Choose sorted fabric from one of your requests or claimed hub stock. The listing is linked to it for good.</p></div>
          <div><div className="font-semibold">2 · Add photo, price, details</div><p className="mt-1 text-charcoal-600">Priced listings appear in the shop within seconds. Leave the price empty to keep it unlisted.</p></div>
          <div><div className="font-semibold">3 · Print the QR code</div><p className="mt-1 text-charcoal-600">The QR is made from the product code and opens its public passport: sources, weights and journey. Download or print it for the tag.</p></div>
        </div>
      </Card>
      {created && (
        <Card title="Listing published">
          <div className="flex flex-wrap items-center gap-6">
            <QrCard code={created} />
            <p className="max-w-md text-sm text-charcoal-600">Print or display this QR code with the product. Scanning it opens the public material passport. No account is needed to view it.</p>
          </div>
        </Card>
      )}
      <Card title="New listing">
        {batches.isLoading ? <LoadingState /> : !batches.data?.length ? (
          <EmptyState title="No processed material yet">Products can be created once a processor has completed processing for one of your requests.</EmptyState>
        ) : (
          <form onSubmit={handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2" noValidate>
            <div className="sm:col-span-2">
              <Field label="Processed material" required error={errors.processing_code?.message}>
                <select className="block w-full rounded-lg border border-sand-300 px-3 py-2 text-sm" {...register("processing_code")}>
                  {batches.data.map((b) => <option key={b.code} value={b.code}>{b.code} · {b.title} · {exactGrams(b.remaining_g)} usable remaining</option>)}
                </select>
              </Field>
              {selected && <p className="mt-1 text-xs text-charcoal-500">Usable {exactGrams(selected.usable_g)}, rejected {exactGrams(selected.rejected_g)}; {exactGrams(selected.remaining_g)} not yet used by products.</p>}
            </div>
            <Field label="Title" required error={errors.title?.message}><Input {...register("title")} /></Field>
            <Field label="Product type" required><Select options={PRODUCT_TYPES} {...register("product_type")} /></Field>
            <div className="sm:col-span-2"><Field label="Description"><Textarea {...register("description")} /></Field></div>
            <div className="sm:col-span-2"><Field label="Care instructions"><Textarea rows={2} {...register("care_instructions")} /></Field></div>
            <Field label="Quantity (units)" error={errors.quantity?.message}><Input type="number" min={1} {...register("quantity")} /></Field>
            <Field label="Material used (grams)" required error={errors.material_used_g?.message} hint={selected ? `Max ${exactGrams(selected.remaining_g)}` : undefined}>
              <Input type="number" min={1} {...register("material_used_g")} />
            </Field>
            <Field label="Price per unit (₹)" error={errors.price_inr?.message} hint="Leave empty to keep it out of the shop for now">
              <Input type="number" min={1} {...register("price_inr")} />
            </Field>
            <Field label="Made by (shown in the shop)" hint="e.g. Made by trainees of our tailoring programme">
              <Input {...register("artisan_note")} />
            </Field>
            <div className="sm:col-span-2"><Field label="Product photo (JPEG/PNG/WebP, max 5 MB)">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="block text-sm" />
            </Field></div>
            {error && <div className="sm:col-span-2"><Notice tone="warn">{error}</Notice></div>}
            <div className="sm:col-span-2"><Button type="submit" loading={isSubmitting}>Publish listing & QR passport</Button></div>
          </form>
        )}
      </Card>
      <Card title="Your listings">
        {products.isLoading ? <LoadingState /> : (
          <DataTable rows={products.data ?? []} empty="No products yet" columns={[
            { key: "photo", header: "Photo", render: (p) => <PhotoEditor product={p} /> },
            { key: "title", header: "Product", render: (p) => <div><div className="font-medium">{p.title}</div><div className="text-xs text-charcoal-500">{label(p.product_type)} · {p.quantity} unit(s)</div>
              {p.price_inr && p.status === "published" && <Link to={`/shop/${p.code}`} className="text-xs text-forest-700 underline">View in shop</Link>}</div> },
            { key: "code", header: "Code", render: (p) => <span className="font-mono text-xs">{p.code}</span> },
            { key: "material_used_g", header: "Material", render: (p) => grams(p.material_used_g) },
            { key: "processing_code", header: "From", render: (p) => <span className="font-mono text-xs">{p.processing_code}</span> },
            { key: "price", header: "Shop price", render: (p) => <PriceEditor product={p} /> },
            { key: "sold", header: "Sold", render: (p) => `${p.units_sold} / ${p.quantity}` },
            { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
            { key: "created_at", header: "Created", render: (p) => dateOnly(p.created_at) },
            { key: "qr", header: "QR", render: (p) => <QrCard code={p.code} compact /> },
          ]} />
        )}
      </Card>
    </div>
  );
}

/** Set or change the shop price inline; an unpriced product is not listed in the shop. */
function PriceEditor({ product }: { product: any }) {
  const [value, setValue] = useState<string>(product.price_inr ? String(product.price_inr) : "");
  const save = useAction(() => api.patch(`/api/products/${product.code}/listing`, { price_inr: Number(value) }),
    { success: `${product.title} is listed in the shop at ${rupees(Number(value))}` });
  const changed = value !== (product.price_inr ? String(product.price_inr) : "");
  return (
    <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (Number(value) > 0) save.mutate(); }}>
      <span className="text-charcoal-400">₹</span>
      <input type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Price for ${product.title}`}
        placeholder="Not listed" className="w-20 rounded-md border border-sand-300 px-2 py-1 text-sm" />
      {changed && Number(value) > 0 && <Button type="submit" className="!px-2 !py-1 text-xs" loading={save.isPending}>Save</Button>}
    </form>
  );
}

/** Thumbnail with a button to add or replace the product photo at any time. */
function PhotoEditor({ product }: { product: any }) {
  const upload = useAction((f: File) => api.upload(`/api/products/${product.code}/photo`, f), { success: "Photo updated" });
  return (
    <label className="group relative block h-14 w-14 cursor-pointer" title={product.photo_path ? "Replace photo" : "Add photo"}>
      {product.photo_path ? <img src={uploadUrl(product.photo_path)} alt="" className="h-14 w-14 rounded-lg object-cover" />
        : <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-sand-100 text-[11px] text-charcoal-500">Add</span>}
      <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/60 py-0.5 text-center text-[10px] font-medium text-white">
        {upload.isPending ? "Uploading…" : product.photo_path ? "Change" : "Upload"}
      </span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={`Photo for ${product.title}`}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload.mutate(f); }} />
    </label>
  );
}
