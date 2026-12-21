"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { ProductEditor } from "@/components/admin/products/ProductEditor";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/admin/ui";
import { useLoad } from "@/lib/admin/hooks";
import type { AdminProduct } from "@/lib/admin/types";

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const valid = /^[a-f0-9]{24}$/.test(id ?? "");
  const { data, error, reload, setData } = useLoad<AdminProduct>(valid ? `/admin/catalog/products/${id}` : null);
  // Each save remounts the form from what the server stored.
  const [version, setVersion] = useState(0);

  return (
    <>
      <PageHeader title={data?.title ?? "Product"} back="/admin/products" backLabel="Products" />
      {!valid ? (
        <Empty action={<ButtonLink href="/admin/products">Back to products</ButtonLink>}>That product doesn&apos;t exist. It may have been removed.</Empty>
      ) : error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data ? (
        <Loading rows={6} />
      ) : (
        <ProductEditor
          key={`${String(data._id)}:${version}`}
          product={data}
          onSaved={(p) => {
            setData(() => p);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </>
  );
}
