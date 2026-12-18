import { tenantSettings } from "@rentevent/db";
import { PageBody } from "@/components/app/page-header";
import { tenantDb } from "@/server/context";
import { MenuSettings } from "./menu-settings";

export const metadata = { title: "Menú" };

export default async function MenuSettingsPage() {
  const hidden = await tenantDb(async (tx) => (await tx.select({ v: tenantSettings.navHidden }).from(tenantSettings))[0]?.v ?? ["/app/emails"], "configuracion");
  return (
    <PageBody className="max-w-3xl">
      <MenuSettings hidden={hidden} />
    </PageBody>
  );
}
