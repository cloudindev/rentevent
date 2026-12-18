"use client";
import { useState } from "react";
import { Mail, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/menu";
import { waPhone, waUrl } from "@/lib/whatsapp";

/** `whatsapp`: that channel was chosen (`phone` may still be empty: the contact is picked in WhatsApp). */
export type SendRequest = {
  email: string | null;
  whatsapp: boolean;
  phone: string | null;
  message: string;
};
/** `whatsappText`: the message (with the document link) to open in WhatsApp when that channel was chosen. */
export type SendResult =
  { ok: true; whatsappText?: string } | { ok: false; error: string };

/**
 * Send a document by email and/or WhatsApp. Email goes out from the server; WhatsApp opens
 * wa.me with the message ready, so it is sent from the user's own number (no API or cost).
 * The WhatsApp tab is opened on click, before awaiting, so the browser does not block it.
 */
type SendDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  email: string | null;
  phone: string | null;
  defaultMessage?: string;
  messageHint?: string;
  submitLabel?: string;
  onSend: (req: SendRequest) => Promise<SendResult>;
};

export function SendDialog(props: SendDialogProps) {
  const [pending, setPending] = useState(false);
  return (
    <Dialog
      open={props.open}
      onOpenChange={(o) => !pending && props.onOpenChange(o)}
    >
      {/* mounted on each opening: the fields start from the current document and client */}
      {props.open && (
        <SendForm {...props} pending={pending} setPending={setPending} />
      )}
    </Dialog>
  );
}

function SendForm({
  onOpenChange,
  title,
  description,
  email,
  phone,
  defaultMessage = "",
  messageHint,
  submitLabel = "Enviar",
  onSend,
  pending,
  setPending,
}: SendDialogProps & { pending: boolean; setPending: (p: boolean) => void }) {
  const [to, setTo] = useState(email ?? "");
  const [tel, setTel] = useState(phone ?? "");
  const [byMail, setByMail] = useState(!!email || !phone);
  const [byWa, setByWa] = useState(!!phone);
  const [message, setMessage] = useState(defaultMessage);

  const mailOk = !byMail || /^\S+@\S+\.\S+$/.test(to.trim());
  const telOk = !byWa || !tel.trim() || !!waPhone(tel);
  const canSend = (byMail || byWa) && mailOk && telOk && !pending;

  const submit = async () => {
    // open the tab now (user gesture); it is pointed at WhatsApp once the server answers
    const win = byWa ? window.open("", "_blank") : null;
    setPending(true);
    try {
      const r = await onSend({
        email: byMail ? to.trim() : null,
        whatsapp: byWa,
        phone: byWa ? tel.trim() || null : null,
        message,
      });
      if (!r.ok) {
        win?.close();
        toast.error(r.error);
        return;
      }
      if (win && r.whatsappText) {
        win.opener = null;
        win.location.href = waUrl(tel.trim() || null, r.whatsappText);
      } else win?.close();
      onOpenChange(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <Checkbox
            checked={byMail}
            onCheckedChange={(v) => setByMail(v === true)}
            aria-label="Enviar por correo"
          />
          <Mail className="size-4 text-muted-foreground" /> Correo electrónico
        </label>
        {byMail && (
          <Field
            label="Para"
            htmlFor="send-to"
            error={mailOk ? undefined : "Correo no válido"}
          >
            <Input
              id="send-to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="cliente@empresa.es"
            />
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm font-medium">
          <Checkbox
            checked={byWa}
            onCheckedChange={(v) => setByWa(v === true)}
            aria-label="Enviar por WhatsApp"
          />
          <MessageCircle className="size-4 text-muted-foreground" /> WhatsApp
        </label>
        {byWa && (
          <Field
            label="Teléfono"
            htmlFor="send-tel"
            error={telOk ? undefined : "Teléfono no válido"}
            hint={
              phone
                ? "El de la ficha del cliente. Se abrirá WhatsApp con el mensaje escrito: solo tienes que enviarlo."
                : "Vacío: eliges el contacto en WhatsApp."
            }
          >
            <Input
              id="send-tel"
              type="tel"
              value={tel}
              onChange={(e) => setTel(e.target.value)}
              placeholder="600 000 000"
            />
          </Field>
        )}
        <Field label="Mensaje" htmlFor="send-msg" hint={messageHint}>
          <Textarea
            id="send-msg"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          Cancelar
        </Button>
        <Button disabled={!canSend} onClick={submit}>
          <Send /> {submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
