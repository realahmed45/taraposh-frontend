"use client";

import { ProductEditor } from "@/components/admin/products/ProductEditor";
import { PageHeader } from "@/components/admin/ui";

export default function NewProductPage() {
  return (
    <>
      <PageHeader title="New product" back="/admin/products" backLabel="Products" sub="Saved as a draft until you publish it." />
      <ProductEditor product={null} />
    </>
  );
}
