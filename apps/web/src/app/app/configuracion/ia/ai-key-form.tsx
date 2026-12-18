"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { formatDate } from "@/lib/utils";
import { removeAiKey, saveAiKey } from "@/server/actions/settings";

type Current = { hint: string; updatedAt: string; updatedBy: string | null; readable: boolean } | null;

/** The company's own Anthropic key: used by the invoice reader and the assistant instead of the platform's. */
export function AiKeyForm({ current, platform }: { current: Current; platform: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!current);
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveAiKey({ key });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success("Clave comprobada y guardada. El lector de facturas ya está activo.");
      setKey("");
      setEditing(false);
      router.refresh();
    });

  const remove = () =>
    start(async () => {
      const r = await removeAiKey({});
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Clave desconectada");
      setConfirm(false);
      setEditing(true);
      router.refresh();
    });

  const status = current
    ? current.readable
      ? <StatusPill tone="success">Conectada</StatusPill>
      : <StatusPill tone="danger">Hay que volver a conectarla</StatusPill>
    : platform
      ? <StatusPill tone="info">Usando la de Rentevent</StatusPill>
      : <StatusPill tone="warning">Sin conectar</StatusPill>;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Clave de IA de la empresa</CardTitle>
          <CardDescription>
            Con tu propia clave de Anthropic (Claude) se activan el lector de facturas de gastos, que rellena el gasto a partir de una foto o un PDF, y el asistente.
          </CardDescription>
        </div>
        <div className="shrink-0">{status}</div>
      </CardHeader>
      <CardContent className="space-y-4">
        {current && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-subtle p-3 text-sm">
            <KeyRound className="size-4 text-muted-foreground" />
            <code className="text-xs">{current.hint}</code>
            <span className="text-muted-foreground">
              Conectada el {formatDate(current.updatedAt)}
              {current.updatedBy ? ` por ${current.updatedBy}` : ""}
            </span>
            <div className="ml-auto flex gap-2">
              {!editing && (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  Cambiar
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirm(true)}>
                Desconectar
              </Button>
            </div>
          </div>
        )}
        {current && !current.readable && (
          <p className="text-sm text-danger">La clave guardada no se puede leer (ha cambiado la configuración de seguridad del servidor). Vuelve a pegarla.</p>
        )}
        {editing && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!pending) save();
            }}
          >
            <Field label="Clave de API" htmlFor="ai-key" error={error} className="min-w-64 flex-1">
              <PasswordInput
                id="ai-key"
                autoComplete="off"
                spellCheck={false}
                placeholder="sk-ant-api03-…"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </Field>
            <div className="flex gap-2">
              {current && (
                <Button type="button" variant="ghost" onClick={() => (setEditing(false), setKey(""), setError(null))}>
                  Cancelar
                </Button>
              )}
              <Button type="submit" disabled={pending || key.trim().length < 20}>
                {pending && <Loader2 className="animate-spin" />} Comprobar y guardar
              </Button>
            </div>
          </form>
        )}
        {!current && platform && <p className="text-xs text-muted-foreground">Mientras no conectes una clave propia, se usa la de Rentevent.</p>}
      </CardContent>

      <Dialog open={confirm} onOpenChange={(o) => !pending && setConfirm(o)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Desconectar la clave de IA</DialogTitle>
            <DialogDescription>
              {platform ? "El lector de facturas y el asistente pasarán a usar la clave de Rentevent." : "El lector de facturas dejará de estar disponible y el asistente funcionará en modo básico."} La clave seguirá activa en tu cuenta de Anthropic: si no la vas a usar más, desactívala allí.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={remove} disabled={pending}>
              Desconectar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
