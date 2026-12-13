"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardHeader, CardDescription, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/menu";
import { saveQuoteShowComponents } from "@/server/actions/settings";

/** Company setting: include each tent's parts list in quote PDFs (off = client-facing description only). */
export function ComponentsToggle({ show }: { show: boolean }) {
  const [on, setOn] = useState(show);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Componentes de las carpas en el presupuesto</CardTitle>
          <CardDescription>
            Por defecto, el PDF describe cada carpa en una línea (tipo, medidas, anclaje, superficie y lonas) y no lista sus piezas. Actívalo si quieres que el
            cliente vea también el desglose de cerchas, pilares, correas, tensores…
          </CardDescription>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <Switch
            checked={on}
            disabled={pending}
            aria-label="Incluir el desglose de componentes en el presupuesto"
            onCheckedChange={(v) => {
              setOn(v);
              start(async () => {
                const r = await saveQuoteShowComponents({ show: v });
                if (!r.ok) {
                  setOn(!v);
                  toast.error(r.error);
                  return;
                }
                toast.success(v ? "El presupuesto incluirá el desglose de componentes" : "El presupuesto ya no incluirá el desglose de componentes");
              });
            }}
          />
          {on ? "Incluido" : "No incluido"}
        </label>
      </CardHeader>
    </Card>
  );
}
