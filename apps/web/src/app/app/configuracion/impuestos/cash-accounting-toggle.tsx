"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/menu";
import { saveCashAccounting } from "@/server/actions/settings";

/** Company setting: the company applies the Régimen especial del criterio de caja (VAT paid when collected). */
export function CashAccountingToggle({ on: initial }: { on: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Régimen especial del criterio de caja</CardTitle>
          <CardDescription>
            Con este régimen, el IVA de cada factura se ingresa cuando se cobra (como tarde, el 31 de diciembre del año siguiente), en lugar de al prestar el servicio.
            Si tu empresa está acogida, actívalo: las facturas llevarán la mención obligatoria «Régimen especial del criterio de caja».
          </CardDescription>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <Switch
            checked={on}
            disabled={pending}
            aria-label="La empresa aplica el régimen especial del criterio de caja"
            onCheckedChange={(v) => {
              setOn(v);
              start(async () => {
                const r = await saveCashAccounting({ on: v });
                if (!r.ok) {
                  setOn(!v);
                  toast.error(r.error);
                  return;
                }
                toast.success(v ? "Las facturas llevarán la mención del criterio de caja" : "Las facturas ya no llevarán la mención del criterio de caja");
              });
            }}
          />
          {on ? "Acogida" : "No acogida"}
        </label>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">
        Pueden acogerse las empresas que facturan menos de 2 millones de euros al año. Se solicita a Hacienda con el modelo 036 durante el mes de diciembre y se aplica desde el 1 de enero
        siguiente. Consulta con tu asesor antes de activarlo: el programa solo añade la mención en las facturas.
      </CardContent>
    </Card>
  );
}
