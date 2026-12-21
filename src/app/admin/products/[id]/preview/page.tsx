"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/admin/ui";
import { cx, rs } from "@/lib/format";
import { useLoad } from "@/lib/admin/hooks";

interface PreviewVariant {
  id: string;
  sku: string;
  label: string;
  options: { axis: string; axisName: string; slug: string; name: string }[];
  price: number;
  compareAtPrice: number | null;
  available: boolean;
  lowStock: number | null;
}

/** GET /admin/catalog/products/:id/preview: the product exactly as the shop shows it. */
interface Preview {
  id: string;
  slug: string;
  title: string;
  description: string;
  categories: { name: string; slug: string }[];
  attributes: { key: string; name: string; values: { slug: string; name: string }[] }[];
  material: string;
  plating: string;
  stones: string;
  weight: string;
  size: string;
  boxContents: string;
  care: string;
  images: { id: string; url: string; alt: string; variantIds: string[] }[];
  variants: PreviewVariant[];
  isDemo: boolean;
  previewStatus: "draft" | "published" | "scheduled" | "archived";
}

export default function ProductPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const valid = /^[a-f0-9]{24}$/.test(id ?? "");
  const { data, error, reload } = useLoad<Preview>(valid ? `/admin/catalog/products/${id}/preview` : null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [imageId, setImageId] = useState<string | null>(null);

  const back = valid ? `/admin/products/${id}` : "/admin/products";

  if (!valid) {
    return (
      <>
        <PageHeader title="Preview" back="/admin/products" backLabel="Products" />
        <Empty action={<ButtonLink href="/admin/products">Back to products</ButtonLink>}>That product doesn&apos;t exist. It may have been removed.</Empty>
      </>
    );
  }
  if (error && !data) {
    return (
      <>
        <PageHeader title="Preview" back={back} backLabel="Edit" />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Preview" back={back} backLabel="Edit" />
        <Loading rows={6} />
      </>
    );
  }

  const variant = data.variants.find((v) => v.id === variantId) ?? data.variants.find((v) => v.available) ?? data.variants[0] ?? null;
  // Photos for the chosen variant first; photos with no variant belong to all.
  const gallery = variant ? data.images.filter((i) => i.variantIds.length === 0 || i.variantIds.includes(variant.id)) : data.images;
  const shown = gallery.length ? gallery : data.images;
  const main = shown.find((i) => i.id === imageId) ?? shown[0] ?? null;
  const details: [string, string][] = (
    [
      ["Material", data.material],
      ["Plating", data.plating],
      ["Stones", data.stones],
      ["Weight", data.weight],
      ["Size", data.size],
      ["In the box", data.boxContents],
      ...data.attributes.map((a) => [a.name, a.values.map((v) => v.name).join(", ")] as [string, string]),
    ] as [string, string][]
  ).filter(([, v]) => !!v);
  const live = data.previewStatus === "published";

  return (
    <>
      <PageHeader
        title="Preview"
        back={back}
        backLabel="Edit"
        actions={
          live ? (
            <ButtonLink href={`/product/${data.slug}`} variant="secondary" external>
              Open the live page
            </ButtonLink>
          ) : undefined
        }
      />

      {live ? (
        <Notice tone="success" title="This piece is live" className="mb-5">
          Customers see it like this.
        </Notice>
      ) : (
        <Notice tone="warning" title={`Preview: this piece is ${data.previewStatus}, customers can't see it yet`} className="mb-5">
          This is how it will look in the shop once it is published.
        </Notice>
      )}

      <article className="overflow-hidden rounded-lg border border-line bg-white">
        <div className="grid gap-6 p-4 sm:p-6 md:grid-cols-2 md:gap-10">
          <div>
            <div className="aspect-[4/5] overflow-hidden rounded-md bg-chaandi">
              {main ? (
                // eslint-disable-next-line @next/next/no-img-element -- straight from storage
                <img src={main.url} alt={main.alt} className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center px-6 text-center text-ink-muted">No photos yet. Add at least one before publishing.</div>
              )}
            </div>
            {shown.length > 1 && (
              <ul className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
                {shown.map((i, n) => (
                  <li key={i.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setImageId(i.id)}
                      aria-label={`Show photo ${n + 1}`}
                      aria-pressed={main?.id === i.id}
                      className={cx("block aspect-[4/5] w-14 overflow-hidden rounded-md border-2", main?.id === i.id ? "border-raat" : "border-transparent")}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
                      <img src={i.url} alt="" className="size-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="min-w-0">
            {data.categories.length > 0 && <p className="text-sm text-ink-muted">{data.categories.map((c) => c.name).join(" · ")}</p>}
            <h2 className="mt-1 text-3xl">{data.title}</h2>
            {data.isDemo && <p className="mt-1 text-sm text-warning">Demo piece</p>}

            {variant ? (
              <p className="tnum mt-3 flex flex-wrap items-baseline gap-x-3 text-xl">
                <span className="font-semibold">{rs(variant.price)}</span>
                {variant.compareAtPrice != null && variant.compareAtPrice > variant.price && <s className="text-base text-ink-muted">{rs(variant.compareAtPrice)}</s>}
              </p>
            ) : (
              <p className="mt-3 text-ink-muted">No variants yet, so there is no price to show.</p>
            )}

            {data.variants.length > 1 && (
              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold">Choose an option</p>
                <div className="flex flex-wrap gap-2">
                  {data.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={variant?.id === v.id}
                      onClick={() => {
                        setVariantId(v.id);
                        setImageId(null);
                      }}
                      className={cx(
                        "min-h-11 rounded-full border px-4 text-sm font-semibold",
                        variant?.id === v.id ? "border-raat bg-raat text-white" : "border-line bg-white hover:border-raat",
                        !v.available && variant?.id !== v.id && "text-ink-muted line-through",
                      )}
                    >
                      {v.label || v.options.map((o) => o.name).join(" / ") || v.sku}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {variant && (
              <p className={cx("mt-4 text-sm font-semibold", variant.available ? (variant.lowStock ? "text-warning" : "text-success") : "text-error")}>
                {!variant.available ? "Sold out" : variant.lowStock ? `Only ${variant.lowStock} left` : "In stock"}
              </p>
            )}

            {data.description && <p className="mt-5 whitespace-pre-line text-[15px] leading-relaxed">{data.description}</p>}

            {details.length > 0 && (
              <dl className="mt-6 divide-y divide-line border-y border-line text-[15px]">
                {details.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-ink-muted">{k}</dt>
                    <dd className="min-w-0 break-words text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            )}

            {data.care && (
              <div className="mt-6">
                <h3 className="text-lg">Care</h3>
                <p className="mt-1 whitespace-pre-line text-[15px] text-ink-muted">{data.care}</p>
              </div>
            )}
          </div>
        </div>
      </article>

      <div className="mt-5">
        <ButtonLink href={back} variant="secondary">
          Back to editing
        </ButtonLink>
      </div>
    </>
  );
}
