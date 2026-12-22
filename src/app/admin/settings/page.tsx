"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AccountSection } from "@/components/admin/settings/Account";
import { CitiesSection } from "@/components/admin/settings/Cities";
import { AlertsSection, BusinessSection, DeliverySection, MessagesSection, PaymentsSection, ShopSection, deliverySummary } from "@/components/admin/settings/Sections";
import { ShopFactsSection } from "@/components/admin/settings/ShopFacts";
import { TeamSection } from "@/components/admin/settings/Team";
import { Chips, ErrorState, Loading, PageHeader } from "@/components/admin/ui";
import { useLoad } from "@/lib/admin/hooks";
import type { Settings, SettingsResponse } from "@/lib/admin/types";

const TABS = [
  { value: "business", label: "Business" },
  { value: "facts", label: "Shop facts" },
  { value: "delivery", label: "Delivery" },
  { value: "payments", label: "Payments" },
  { value: "messages", label: "Messages" },
  { value: "alerts", label: "Alerts" },
  { value: "shop", label: "Shop" },
  { value: "team", label: "Team" },
  { value: "account", label: "Account" },
] as const;
type Tab = (typeof TABS)[number]["value"];

function SettingsInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.value === raw) ? (raw as Tab) : "business";
  const needsSettings = tab !== "team" && tab !== "account" && tab !== "facts";
  const { data, error, reload, setData } = useLoad<SettingsResponse>("/admin/settings");
  const onSaved = (s: Settings) => setData((d) => ({ ...d, settings: s }));

  return (
    <>
      <PageHeader title="Settings" sub={data ? deliverySummary(data.settings) : undefined} />
      <div className="mb-5">
        <Chips label="Settings sections" value={tab} options={[...TABS]} onChange={(t) => router.replace(`${pathname}?tab=${t}`, { scroll: false })} />
      </div>

      {tab === "facts" && <ShopFactsSection />}
      {tab === "team" && <TeamSection />}
      {tab === "account" && <AccountSection />}

      {needsSettings && !data && (error ? <ErrorState message={error} onRetry={reload} /> : <Loading rows={5} />)}
      {needsSettings && data && (
        <div className="space-y-5" key={tab}>
          {tab === "business" && <BusinessSection settings={data.settings} onSaved={onSaved} />}
          {tab === "delivery" && (
            <>
              <DeliverySection settings={data.settings} onSaved={onSaved} />
              <CitiesSection defaultFee={data.settings.delivery.defaultFee} />
            </>
          )}
          {tab === "payments" && <PaymentsSection settings={data.settings} onSaved={onSaved} integrations={data.integrations} />}
          {tab === "messages" && <MessagesSection settings={data.settings} onSaved={onSaved} integrations={data.integrations} />}
          {tab === "alerts" && <AlertsSection settings={data.settings} onSaved={onSaved} alertKinds={data.alertKinds} integrations={data.integrations} />}
          {tab === "shop" && <ShopSection settings={data.settings} onSaved={onSaved} integrations={data.integrations} />}
        </div>
      )}
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<Loading rows={5} />}>
      <SettingsInner />
    </Suspense>
  );
}
