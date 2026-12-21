"use client";

import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { BagProvider } from "./Bag";
import { BagDrawer } from "./BagDrawer";

export function StoreProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <BagProvider>
        {children}
        <BagDrawer />
      </BagProvider>
    </ToastProvider>
  );
}
