import { cookies } from "next/headers";
import PageHeader from "@/components/ui/PageHeader";
import { listOrigins, listPublisherSites, listTills } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import { TILL_START_PATH } from "@/modules/bookshop/schemas";
import { readTillCookie, TILL_COOKIE } from "../../../../api/bookshop/quick-login/_cookie";
import SettingsClient from "./SettingsClient";
import TillsSection from "./TillsSection";

export default async function Page() {
  const { churchId } = await requireBookshopPage("parametres");
  const value = (await cookies()).get(TILL_COOKIE)?.value;
  const mine = value ? readTillCookie(`${TILL_COOKIE}=${value}`) : null;
  const [origins, sites, tills] = await Promise.all([listOrigins(churchId), listPublisherSites(churchId), listTills(churchId, mine && { id: mine.id, key: mine.secret })]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Paramètres" description="Origines du stock, boutiques d'éditeurs interrogées par la recherche ISBN et postes de caisse." />
      <SettingsClient origins={origins} sites={sites} />
      <TillsSection tills={tills} startPath={TILL_START_PATH} />
    </div>
  );
}
