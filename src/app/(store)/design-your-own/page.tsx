import type { Metadata } from "next";
import { DesignYourOwn } from "@/components/store/DesignYourOwn";
import { apiGet } from "@/lib/api";
import type { CustomOptions } from "@/lib/custom";
import type { City } from "@/lib/types";

export const metadata: Metadata = {
  title: "Design your own",
  description: "Tell us your idea in five short steps: shape, colours, size and date. We reply with a price and a making time.",
};

export default async function Page() {
  const [{ data: options }, { data: cities }] = await Promise.all([
    apiGet<CustomOptions>("/custom/options", { revalidate: 60, tags: ["custom-options"] }),
    apiGet<{ cities: City[] }>("/cities", { revalidate: 120, tags: ["cities"] }),
  ]);
  return <DesignYourOwn options={options} cities={cities?.cities ?? []} />;
}
