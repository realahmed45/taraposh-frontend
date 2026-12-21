"use client";

import { useState } from "react";
import { Announcement, MenuEditor } from "@/components/admin/content/Menus";
import { Faq } from "@/components/admin/content/Faq";
import { HomeSections } from "@/components/admin/content/HomeSections";
import { Pages } from "@/components/admin/content/Pages";
import { Chips, ErrorState, Loading, PageHeader } from "@/components/admin/ui";
import { useLoad } from "@/lib/admin/hooks";
import type { Settings, SettingsResponse } from "@/lib/admin/types";

type Tab = "home" | "announcement" | "menus" | "pages" | "faq";

export default function ContentPage() {
  const [tab, setTab] = useState<Tab>("home");
  const { data, error, reload, setData } = useLoad<SettingsResponse>("/admin/settings");
  const onSaved = (s: Settings) => setData((d) => ({ ...d, settings: s }));
  const needsSettings = tab === "home" || tab === "announcement" || tab === "menus";

  return (
    <>
      <PageHeader title="Content" sub="What customers read: the home page, menus, policies and FAQ." />
      <div className="mb-5">
        <Chips<Tab>
          label="Content sections"
          value={tab}
          onChange={setTab}
          options={[
            { value: "home", label: "Home page" },
            { value: "announcement", label: "Announcement" },
            { value: "menus", label: "Menus" },
            { value: "pages", label: "Pages" },
            { value: "faq", label: "FAQ" },
          ]}
        />
      </div>

      {needsSettings && !data && (error ? <ErrorState message={error} onRetry={reload} /> : <Loading />)}
      {data && tab === "home" && <HomeSections settings={data.settings} onSaved={onSaved} />}
      {data && tab === "announcement" && <Announcement settings={data.settings} onSaved={onSaved} />}
      {data && tab === "menus" && (
        <div className="space-y-5">
          <MenuEditor which="menu" settings={data.settings} onSaved={onSaved} />
          <MenuEditor which="footerMenu" settings={data.settings} onSaved={onSaved} />
        </div>
      )}
      {tab === "pages" && <Pages />}
      {tab === "faq" && <Faq />}
    </>
  );
}
