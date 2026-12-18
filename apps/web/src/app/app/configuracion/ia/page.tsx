import { PageBody } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { env } from "@/lib/env";
import { tenantDb } from "@/server/context";
import { secretInfo } from "@/server/secrets";
import { AiKeyForm } from "./ai-key-form";

export const metadata = { title: "Inteligencia artificial" };

export default async function AiSettingsPage() {
  const info = await tenantDb((tx, ctx) => secretInfo(tx, ctx.tenantId, "anthropic_api_key"), "configuracion");
  return (
    <PageBody className="max-w-3xl">
      <AiKeyForm
        current={info ? { hint: info.hint, updatedAt: info.updatedAt.toISOString(), updatedBy: info.updatedBy, readable: info.readable } : null}
        platform={Boolean(env.anthropicKey)}
      />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cómo conseguir la clave</CardTitle>
            <CardDescription>Se tarda unos cinco minutos. La cuenta y la factura de Anthropic son de tu empresa.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              Entra en{" "}
              <a className="font-medium underline" href="https://console.anthropic.com" target="_blank" rel="noreferrer">
                console.anthropic.com
              </a>{" "}
              y crea una cuenta con el correo de la empresa.
            </li>
            <li>En <span className="font-medium">Billing</span>, añade una tarjeta y algo de crédito (con 10 € hay para cientos de facturas). Te recomendamos fijar un límite de gasto mensual.</li>
            <li>En <span className="font-medium">API keys</span>, pulsa <span className="font-medium">Create key</span>, llámala «Rentevent» y cópiala. Solo se muestra una vez.</li>
            <li>Pégala arriba y pulsa <span className="font-medium">Comprobar y guardar</span>.</li>
          </ol>
          <ul className="mt-4 space-y-1 border-t pt-4 text-xs text-muted-foreground">
            <li>Coste orientativo: entre 2 y 8 céntimos por factura leída. Lo cobra Anthropic directamente a tu empresa.</li>
            <li>La clave se guarda cifrada y nadie puede volver a verla: aquí solo se muestran el principio y el final.</li>
            <li>Los documentos se envían a Anthropic solo para leerlos. Según sus condiciones comerciales, lo que llega por la API no se usa para entrenar sus modelos.</li>
          </ul>
        </CardContent>
      </Card>
    </PageBody>
  );
}
