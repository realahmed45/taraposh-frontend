"use client";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";

export default function StoreError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState title="Something went wrong on our side" action={<Button onClick={reset}>Try again</Button>}>
      Nothing was lost. Please try again in a moment.
    </EmptyState>
  );
}
