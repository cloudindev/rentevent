"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, Download, FileCode2, FileSignature, FileText, MoreHorizontal, Pencil, Send, Undo2, Wallet, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { SendDialog, type SendRequest, type SendResult } from "@/components/app/send-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Checkbox } from "@/components/ui/menu";
import { formatEUR } from "@/lib/utils";
import {
  createRectificationAction,
  deleteDraftInvoiceAction,
  issueInvoiceAction,
  issueProformaAction,
  registerPaymentAction,
  reopenProformaAction,
  sendInvoiceEmailAction,
  shareInvoiceAction,
} from "@/server/actions/finance";
import { PAYMENT_METHODS } from "./status";
import { useAction } from "./use-action";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

export function InvoiceActions({
  invoice,
  accounts,
}: {
  invoice: { id: string; fullNumber: string | null; proformaNumber: string | null; status: string; kind: string; total: number; paid: number; clientEmail: string | null; clientPhone: string | null; rectified: boolean };
  accounts: { id: string; name: string }[];
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [dialog, setDialog] = useState<null | "issue" | "proforma" | "reopen" | "pay" | "rect" | "delete">(null);
  // send the current document, or generate it first ("proforma" / "factura") and send it
  const [send, setSend] = useState<null | "actual" | "proforma" | "factura">(null);
  const proforma = !invoice.fullNumber && !!invoice.proformaNumber;
  const docName = invoice.fullNumber ? `la factura ${invoice.fullNumber}` : proforma ? `la proforma ${invoice.proformaNumber}` : "el documento";

  /** Generates (when asked) and delivers by email and/or WhatsApp. */
  const deliver = async (req: SendRequest): Promise<SendResult> => {
    if (send === "proforma" || send === "factura") {
      const r = send === "proforma" ? await issueProformaAction({ invoiceId: invoice.id }) : await issueInvoiceAction({ invoiceId: invoice.id });
      if (!r.ok) return r;
    }
    const sent: string[] = [];
    if (req.email) {
      const r = await sendInvoiceEmailAction({ invoiceId: invoice.id, to: req.email, message: req.message });
      if (!r.ok) {
        router.refresh();
        return { ok: false, error: r.fieldErrors?.to ?? r.error };
      }
      sent.push("correo");
    }
    let whatsappText: string | undefined;
    if (req.whatsapp) {
      const r = await shareInvoiceAction({ invoiceId: invoice.id, phone: req.phone, message: req.message });
      if (!r.ok) {
        router.refresh();
        return { ok: false, error: r.error };
      }
      whatsappText = r.data.text;
      sent.push("WhatsApp");
    }
    toast.success(`${send === "proforma" ? "Proforma generada y enviada" : send === "factura" ? "Factura emitida y enviada" : "Enviado"} por ${sent.join(" y ")}`);
    router.refresh();
    return { ok: true, whatsappText };
  };
  const openSend = (mode: "actual" | "proforma" | "factura") => {
    setDialog(null);
    setSend(mode);
  };
  const outstanding = Math.round((invoice.total - invoice.paid) * 100) / 100;
  // a fully paid invoice has no "Registrar cobro" button: its payments are corrected with a negative one from the menu
  const correctable = outstanding <= 0.005 && Math.abs(invoice.paid) > 0.005 && invoice.status !== "anulada";
  const [pay, setPay] = useState({ amount: outstanding, paidOn: today(), method: "transferencia" as const, bankAccountId: accounts[0]?.id ?? "", reference: "", createMovement: true });
  const [reason, setReason] = useState("");
  const close = () => setDialog(null);
  const draft = !invoice.fullNumber;

  return (
    <>
      {draft && !proforma ? (
        <>
          <Button asChild variant="outline" size="sm">
            <a href={`/app/ventas/${invoice.id}/pdf`} target="_blank" rel="noreferrer">
              <FileText /> Vista previa
            </a>
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}>
            <Trash2 /> Borrar
          </Button>
          {invoice.kind !== "rectificativa" && (
            <Button variant="outline" size="sm" onClick={() => setDialog("proforma")}>
              <FileSignature /> Generar proforma
            </Button>
          )}
          <Button size="sm" onClick={() => setDialog("issue")}>
            <BadgeCheck /> Emitir factura
          </Button>
        </>
      ) : proforma ? (
        <>
          <Button asChild variant="outline" size="sm">
            <a href={`/app/ventas/${invoice.id}/pdf`} target="_blank" rel="noreferrer">
              <FileText /> PDF
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSend("actual")}>
            <Send /> Enviar
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDialog("issue")}>
            <BadgeCheck /> Emitir factura
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setPay((p) => ({ ...p, amount: outstanding }));
              setDialog("pay");
            }}
          >
            <Wallet /> Registrar cobro
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label="Más acciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => window.open(`/app/ventas/${invoice.id}/pdf?descargar=1`, "_blank")}>
                <Download /> Descargar PDF
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDialog("reopen")}>
                <Pencil /> Modificar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("delete")}>
                <Trash2 /> Borrar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : (
        <>
          <Button asChild variant="outline" size="sm">
            <a href={`/app/ventas/${invoice.id}/pdf`} target="_blank" rel="noreferrer">
              <FileText /> PDF
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSend("actual")}>
            <Send /> Enviar
          </Button>
          {outstanding > 0.005 && invoice.status !== "anulada" && (
            <Button
              size="sm"
              onClick={() => {
                setPay((p) => ({ ...p, amount: outstanding }));
                setDialog("pay");
              }}
            >
              <Wallet /> Registrar cobro
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label="Más acciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => window.open(`/app/ventas/${invoice.id}/pdf?descargar=1`, "_blank")}>
                <Download /> Descargar PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => window.open(`/app/ventas/${invoice.id}/xml`, "_self")}>
                <FileCode2 /> Descargar XML (factura electrónica)
              </DropdownMenuItem>
              {correctable && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setPay((p) => ({ ...p, amount: -Math.round(invoice.paid * 100) / 100, createMovement: true }));
                      setDialog("pay");
                    }}
                  >
                    <Wallet /> Corregir cobro
                  </DropdownMenuItem>
                </>
              )}
              {invoice.kind !== "rectificativa" && !invoice.rectified && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setDialog("rect")}>
                    <Undo2 /> Rectificar
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}

      <Dialog open={dialog === "issue"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Emitir factura</DialogTitle>
            <DialogDescription>
              {proforma
                ? `Se emite la factura definitiva de la proforma ${invoice.proformaNumber}, con el siguiente número de la serie y la fecha de hoy. El vencimiento de la proforma se mantiene.`
                : "Se asignará el siguiente número de la serie y la fecha de hoy."}{" "}
              Una vez emitida no se puede modificar: los cambios se hacen con una rectificativa.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => run(() => issueInvoiceAction({ invoiceId: invoice.id }), { onOk: () => close(), success: "Factura emitida" })}>
              Emitir
            </Button>
            <Button disabled={pending} onClick={() => openSend("factura")}>
              <Send /> Emitir y enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "proforma"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Generar factura proforma</DialogTitle>
            <DialogDescription>
              Es la solicitud de pago al cliente, sin validez fiscal: lleva numeración propia (PF), la fecha de hoy y el vencimiento según las condiciones de pago del cliente, contado desde hoy. Al registrar el cobro se emite la factura definitiva.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => run(() => issueProformaAction({ invoiceId: invoice.id }), { onOk: () => close(), success: "Proforma generada" })}>
              Generar
            </Button>
            <Button disabled={pending} onClick={() => openSend("proforma")}>
              <Send /> Generar y enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "reopen"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Modificar la proforma</DialogTitle>
            <DialogDescription>
              Vuelve a ser un borrador editable y la proforma {invoice.proformaNumber} deja de valer. Al generarla de nuevo llevará otro número PF y el vencimiento se contará desde ese día. Si ya la habías enviado, envía la nueva al cliente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button disabled={pending} onClick={() => run(() => reopenProformaAction({ invoiceId: invoice.id }), { onOk: () => close(), success: "La proforma vuelve a ser un borrador" })}>
              <Pencil /> Modificar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "delete"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{proforma ? `Borrar la proforma ${invoice.proformaNumber}` : "Borrar borrador"}</DialogTitle>
            <DialogDescription>{proforma ? "La proforma no tiene validez fiscal, así que se puede borrar. Si ya la habías enviado, avisa al cliente de que queda sin efecto." : "El borrador no tiene número, así que se puede borrar sin romper la numeración."}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button variant="danger" disabled={pending} onClick={() => run(() => deleteDraftInvoiceAction({ invoiceId: invoice.id }), { success: "Borrador eliminado", onOk: () => router.push("/app/ventas") })}>
              Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "pay"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{correctable ? "Corregir cobro" : "Registrar cobro"}</DialogTitle>
            <DialogDescription>
              {proforma
                ? `Pendiente: ${formatEUR(outstanding)}. Al registrar el cobro se emite la factura definitiva de la proforma ${invoice.proformaNumber} y el cobro se apunta en ella.`
                : correctable
                  ? `Cobrado: ${formatEUR(invoice.paid)}. Un importe negativo resta lo cobrado (por ejemplo, un cobro apuntado por error o una devolución).`
                  : `Pendiente: ${formatEUR(outstanding)}`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Importe" htmlFor="p-amount">
              <Input id="p-amount" type="number" step="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.valueAsNumber || 0 })} />
            </Field>
            <Field label="Fecha" htmlFor="p-date">
              <Input id="p-date" type="date" value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} />
            </Field>
          </div>
          <Field label="Forma de pago" htmlFor="p-method">
            <NativeSelect id="p-method" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as typeof pay.method })}>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Cuenta" htmlFor="p-acc">
            <NativeSelect id="p-acc" value={pay.bankAccountId} onChange={(e) => setPay({ ...pay, bankAccountId: e.target.value })}>
              <option value="">Sin cuenta (caja)</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Referencia" htmlFor="p-ref">
            <Input id="p-ref" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
          </Field>
          {pay.bankAccountId && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={pay.createMovement} onCheckedChange={(v) => setPay({ ...pay, createMovement: v === true })} /> Crear el movimiento bancario conciliado
            </label>
          )}
          <DialogFooter>
            <Button
              disabled={pending || !pay.amount}
              onClick={() =>
                run(() => registerPaymentAction({ invoiceId: invoice.id, ...pay, bankAccountId: pay.bankAccountId || null, reference: pay.reference || null }), {
                  onOk: (d) => {
                    toast.success(d?.issued ? `Factura ${d.issued} emitida y cobro registrado` : "Cobro registrado");
                    close();
                  },
                })
              }
            >
              {proforma ? "Registrar y emitir factura" : "Registrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "rect"} onOpenChange={(o) => !o && close()}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Rectificar {invoice.fullNumber}</DialogTitle>
            <DialogDescription>Se crea un borrador de rectificativa en la serie R por el importe total en negativo. Puedes ajustar las líneas antes de emitirla.</DialogDescription>
          </DialogHeader>
          <Field label="Motivo" htmlFor="r-reason">
            <Textarea id="r-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Error en el NIF del cliente, devolución parcial…" />
          </Field>
          <DialogFooter>
            <Button disabled={pending || reason.trim().length < 3} onClick={() => run(() => createRectificationAction({ invoiceId: invoice.id, reason }), { onOk: (d) => router.push(`/app/ventas/${d.id}`) })}>
              Crear rectificativa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SendDialog
        open={!!send}
        onOpenChange={(o) => !o && setSend(null)}
        title={send === "proforma" ? "Generar y enviar la proforma" : send === "factura" ? "Emitir y enviar la factura" : `Enviar ${docName}`}
        description={
          send === "proforma"
            ? "Se genera la proforma y se envía al cliente: por correo con el PDF adjunto y por WhatsApp con el enlace al PDF."
            : send === "factura"
              ? "Se emite la factura y se envía al cliente: por correo con el PDF adjunto y por WhatsApp con el enlace al PDF."
              : "Por correo va el PDF adjunto; por WhatsApp, el enlace al PDF."
        }
        email={invoice.clientEmail}
        phone={invoice.clientPhone}
        messageHint="Vacío: mensaje estándar con el número, el importe y el vencimiento."
        submitLabel={send === "proforma" ? "Generar y enviar" : send === "factura" ? "Emitir y enviar" : "Enviar"}
        onSend={deliver}
      />
    </>
  );
}
