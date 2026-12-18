"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/menu";
import { ALWAYS_VISIBLE, NAV } from "@/components/app/nav";
import { saveNavHidden } from "@/server/actions/settings";

/** Which sections appear in the main menu, for everyone in the company. */
export function MenuSettings({ hidden: initial }: { hidden: string[] }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(initial);
  const [pending, start] = useTransition();

  const toggle = (href: string, label: string, on: boolean) => {
    const before = hidden;
    const next = on ? hidden.filter((h) => h !== href) : [...hidden, href];
    setHidden(next);
    start(async () => {
      const r = await saveNavHidden({ hidden: next });
      if (!r.ok) {
        setHidden(before);
        toast.error(r.error);
        return;
      }
      toast.success(on ? `«${label}» vuelve a aparecer en el menú` : `«${label}» ya no aparece en el menú`);
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Menú principal</CardTitle>
          <CardDescription>
            Elige qué secciones aparecen en el menú de la izquierda para todos los usuarios de la empresa. Ocultar una sección no borra nada: sus datos se conservan y puedes volver a activarla cuando quieras.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {NAV.map((g, gi) => (
          <div key={gi}>
            <p className="pb-1.5 text-xs font-medium text-muted-foreground">{g.label ?? "General"}</p>
            <div className="divide-y rounded-lg border">
              {g.items.map((it) => {
                const fixed = ALWAYS_VISIBLE.has(it.href);
                const on = fixed || !hidden.includes(it.href);
                return (
                  <label key={it.href} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <it.icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
                    <span className="flex-1">
                      {it.label}
                      {fixed && <span className="ml-2 text-xs text-muted-foreground">Siempre visible</span>}
                    </span>
                    <Switch checked={on} disabled={fixed || pending} aria-label={`Mostrar ${it.label} en el menú`} onCheckedChange={(v) => toggle(it.href, it.label, v)} />
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">Configuración está siempre en el menú. Los permisos de cada rol se siguen aplicando: un usuario solo ve las secciones a las que tiene acceso.</p>
      </CardContent>
    </Card>
  );
}
