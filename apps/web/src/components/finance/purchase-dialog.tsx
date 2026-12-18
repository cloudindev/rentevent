"use client";
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Info, Loader2, Paperclip, Pencil, Plus, ScanText, Trash2, Upload, Wallet, XCircle } from "lucide-react";
import { StatusPill } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/menu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { formatDate, formatEUR } from "@/lib/utils";
import { deletePurchaseAction, payPurchaseAction, savePurchaseAction } from "@/server/actions/finance";
import { PURCHASE_CATEGORIES } from "./status";
import { useAction } from "./use-action";

export type PurchaseOptions = {
  suppliers: { id: string; name: string }[];
  projects: { id: string; name: string; number: string }[];
  subrentals: { id: string; projectId: string | null; supplierId: string | null; cost: number; notes: string | null; startsAt: Date | string }[];
  accounts: { id: string; name: string }[];
};

export type PurchaseCategory = "general" | "subalquiler" | "mantenimiento" | "transporte" | "personal" | "material" | "seguros" | "suministros";

export type PurchaseValue = {
  id: string | null;
  kind: "factura" | "gasto" | "ticket";
  supplierId: string;
  projectId: string;
  subrentalId: string;
  number: string;
  issueDate: string;
  dueDate: string;
  concept: string;
  category: PurchaseCategory;
  base: number;
  /** null: several rates (the VAT amount is kept as entered) */
  vatRate: number | null;
  /** VAT amount typed or read from the invoice; null: base × rate */
  vat: number | null;
  withholding: number;
  attachmentKey?: string | null;
};

type Check = { level: "error" | "warning" | "info" | "ok"; text: string };
type ReadResult = {
  analysis: {
    usable: boolean;
    documentLabel: string;
    vatDeductible: boolean | null;
    checks: Check[];
    draft: {
      kind: PurchaseValue["kind"];
      number: string;
      issueDate: string;
      dueDate: string;
      concept: string;
      category: PurchaseCategory;
      base: number;
      vat: number;
      vatRate: number | null;
      withholding: number;
      total: number;
      supplier: { name: string; legalName: string | null; taxId: string | null; address: string | null };
    };
  };
  supplier: { id: string; name: string } | null;
  attachment: { key: string; name: string; contentType: string; size: number };
};

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const blank = (): PurchaseValue => ({ id: null, kind: "factura", supplierId: "", projectId: "", subrentalId: "", number: "", issueDate: today(), dueDate: "", concept: "", category: "general", base: 0, vatRate: 21, vat: null, withholding: 0 });
const r2 = (n: number) => Math.round(n * 100) / 100;
const MAX_UPLOAD = 4 * 1024 * 1024;

/**
 * Photos are re-encoded as JPEG of at most 2400 px (keeps the text legible, the upload small and
 * HEIC photos readable where the browser decodes them); PDFs are sent as they are.
 */
async function prepareUpload(file: File): Promise<File> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_UPLOAD) throw new Error("El PDF pesa más de 4 MB. Si es un escaneo, haz una foto de la factura o reduce el PDF.");
    return file;
  }
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) throw new Error("Este navegador no abre fotos HEIC. En el iPhone, sube la foto desde Safari o cámbiala a JPG.");
    if (file.size <= MAX_UPLOAD && /^image\/(jpeg|png|webp|gif)$/.test(file.type)) return file;
    throw new Error("Formato no admitido: sube un PDF o una foto (JPG, PNG o WEBP).");
  }
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.88, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
    if (blob && blob.size <= MAX_UPLOAD) return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  }
  throw new Error("La foto es demasiado grande. Haz otra con menos resolución.");
}

const CHECK_STYLE: Record<Check["level"], { icon: typeof CheckCircle2; cls: string }> = {
  ok: { icon: CheckCircle2, cls: "text-success" },
  info: { icon: Info, cls: "text-muted-foreground" },
  warning: { icon: AlertTriangle, cls: "text-warning" },
  error: { icon: XCircle, cls: "text-danger" },
};

/**
 * `reader`: new purchases can be filled from the supplier invoice. `enabled` when the company has an AI key
 * (its own or the platform's); otherwise the box explains how to connect one (`canConfigure`: the user may do it).
 */
export function PurchaseDialog({ options, value, trigger, reader }: { options: PurchaseOptions; value?: PurchaseValue; trigger?: React.ReactNode; reader?: { enabled: boolean; canConfigure: boolean } }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<PurchaseValue>(value ?? blank());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useAction();
  // invoice reader
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [read, setRead] = useState<ReadResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [createSupplier, setCreateSupplier] = useState(true);
  const [notDeductible, setNotDeductible] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const subs = useMemo(() => options.subrentals.filter((s) => !f.supplierId || s.supplierId === f.supplierId), [options.subrentals, f.supplierId]);
  const set = <K extends keyof PurchaseValue>(k: K, v: PurchaseValue[K]) => setF((x) => ({ ...x, [k]: v }));
  const vatAmount = f.vat ?? r2((f.base * (f.vatRate ?? 0)) / 100);
  const total = r2(f.base + vatAmount - f.withholding);

  const reset = () => {
    setF(value ?? blank());
    setErrors({});
    setRead(null);
    setReadError(null);
    setNotDeductible(false);
    setCreateSupplier(true);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
  };

  const readInvoice = async (raw: File) => {
    setReadError(null);
    setReading(true);
    try {
      const file = await prepareUpload(raw);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(raw));
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/app/compras/leer", { method: "POST", body });
      const data = (await res.json().catch(() => null)) as ({ ok: true } & ReadResult) | { ok: false; error: string } | null;
      if (!data) throw new Error(res.status === 413 ? "El archivo es demasiado grande." : "No se ha podido leer el documento. Inténtalo de nuevo.");
      if (!data.ok) throw new Error(data.error);
      setRead(data);
      const d = data.analysis.draft;
      const nd = data.analysis.vatDeductible === false && d.vat !== 0;
      setNotDeductible(nd);
      setF((x) => ({
        ...x,
        kind: d.kind,
        supplierId: data.supplier?.id ?? "",
        number: d.number,
        issueDate: d.issueDate,
        dueDate: d.dueDate,
        concept: d.concept,
        category: d.category,
        // a non-deductible VAT is part of the cost
        base: nd ? r2(d.base + d.vat) : d.base,
        vatRate: nd ? 0 : d.vatRate,
        vat: nd ? 0 : d.vatRate == null || r2((d.base * d.vatRate) / 100) !== d.vat ? d.vat : null,
        withholding: d.withholding,
      }));
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "No se ha podido leer el documento.");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const toggleDeductible = (nd: boolean) => {
    const d = read?.analysis.draft;
    if (!d) return;
    setNotDeductible(nd);
    setF((x) => ({ ...x, base: nd ? r2(d.base + d.vat) : d.base, vatRate: nd ? 0 : d.vatRate, vat: nd ? 0 : d.vatRate == null ? d.vat : null }));
  };

  const newSupplier = read && !f.supplierId && !read.supplier && createSupplier && read.analysis.draft.supplier.name.length >= 2 ? read.analysis.draft.supplier : null;
  const blocking = read?.analysis.checks.some((c) => c.level === "error") ?? false;

  return (
    <>
      <span onClick={() => (reset(), setOpen(true))}>
        {trigger ?? (
          <Button size="sm">
            <Plus /> Nuevo gasto
          </Button>
        )}
      </span>
      <Dialog open={open} onOpenChange={(o) => !reading && setOpen(o)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{f.id ? "Editar gasto" : "Nuevo gasto"}</DialogTitle>
            <DialogDescription>Imputa el coste a un proyecto para verlo en su rentabilidad.</DialogDescription>
          </DialogHeader>

          {!f.id && reader && !reader.enabled && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-subtle p-3 text-sm">
              <ScanText className="size-5 text-muted-foreground" />
              <p className="min-w-0 flex-1">
                <span className="font-medium">Rellena el gasto con una foto de la factura.</span>{" "}
                <span className="text-muted-foreground">
                  {reader.canConfigure ? "Para activarlo, conecta la clave de IA de tu empresa." : "Pide a un administrador que conecte la clave de IA de la empresa en Configuración › Inteligencia artificial."}
                </span>
              </p>
              {reader.canConfigure && (
                <Button asChild size="sm" variant="outline">
                  <a href="/app/configuracion/ia">Activar</a>
                </Button>
              )}
            </div>
          )}

          {!f.id && reader?.enabled && (
            <div
              className={`rounded-xl border border-dashed p-3 text-sm transition-colors ${dragging ? "border-primary bg-brand-50 dark:bg-brand-950" : "bg-subtle"}`}
              onDragOver={(e) => (e.preventDefault(), setDragging(true))}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files[0];
                if (file && !reading) void readInvoice(file);
              }}
            >
              <input ref={fileInput} type="file" accept="application/pdf,image/*" className="hidden" aria-label="Factura del proveedor (PDF o foto)" onChange={(e) => e.target.files?.[0] && readInvoice(e.target.files[0])} />
              {reading ? (
                <p className="flex items-center gap-2" role="status">
                  <Loader2 className="size-4 animate-spin" /> Leyendo la factura… suele tardar entre 10 y 40 segundos.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <ScanText className="size-5 text-muted-foreground" />
                  <p className="min-w-0 flex-1">
                    <span className="font-medium">{read ? "Factura leída." : "Rellena el gasto desde la factura."}</span>{" "}
                    <span className="text-muted-foreground">{read ? "Revisa los datos antes de guardar." : "Sube el PDF o haz una foto: se leen el proveedor, el número, las fechas y los importes."}</span>
                  </p>
                  {preview && (
                    <Button asChild size="sm" variant="ghost">
                      <a href={preview} target="_blank" rel="noreferrer">
                        <Eye /> Ver documento
                      </a>
                    </Button>
                  )}
                  <Button size="sm" variant={read ? "outline" : "default"} onClick={() => fileInput.current?.click()}>
                    <Upload /> {read ? "Leer otra" : "Subir factura o foto"}
                  </Button>
                </div>
              )}
              {readError && (
                <p className="mt-2 flex items-start gap-2 text-danger" role="alert">
                  <XCircle className="mt-0.5 size-4 shrink-0" /> {readError}
                </p>
              )}
              {read && !reading && (
                <div className="mt-3 space-y-2 border-t pt-3">
                  <p className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={read.analysis.draft.kind === "ticket" ? "warning" : "info"}>{read.analysis.documentLabel}</StatusPill>
                    {read.supplier ? (
                      <span className="text-muted-foreground">
                        Proveedor: <span className="text-foreground">{read.supplier.name}</span> (ya está en tus contactos)
                      </span>
                    ) : read.analysis.draft.supplier.name ? (
                      <label className="flex items-center gap-2">
                        <Checkbox checked={createSupplier} onCheckedChange={(v) => setCreateSupplier(v === true)} aria-label="Crear el proveedor al guardar" />
                        <span>
                          Crear el proveedor <span className="font-medium">{read.analysis.draft.supplier.name}</span>
                          {read.analysis.draft.supplier.taxId ? ` (NIF ${read.analysis.draft.supplier.taxId})` : ""} al guardar
                        </span>
                      </label>
                    ) : null}
                  </p>
                  <ul className="space-y-1">
                    {read.analysis.checks.map((c, i) => {
                      const S = CHECK_STYLE[c.level];
                      return (
                        <li key={i} className={`flex items-start gap-2 ${S.cls}`}>
                          <S.icon className="mt-0.5 size-4 shrink-0" />
                          <span className={c.level === "info" ? "" : "text-foreground"}>{c.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {read.analysis.vatDeductible === false && read.analysis.draft.vat !== 0 && (
                    <label className="flex items-center gap-2 font-medium">
                      <Checkbox checked={notDeductible} onCheckedChange={(v) => toggleDeductible(v === true)} aria-label="IVA no deducible" />
                      IVA no deducible: súmalo a la base del gasto
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Tipo" htmlFor="pu-kind">
              <NativeSelect id="pu-kind" value={f.kind} onChange={(e) => set("kind", e.target.value as PurchaseValue["kind"])}>
                <option value="factura">Factura</option>
                <option value="ticket">Simplificada (ticket)</option>
                <option value="gasto">Gasto sin factura</option>
              </NativeSelect>
            </Field>
            <Field label="Proveedor" htmlFor="pu-sup" className="sm:col-span-2" hint={newSupplier ? `Se creará «${newSupplier.name}» al guardar` : undefined}>
              <NativeSelect id="pu-sup" value={f.supplierId} onChange={(e) => set("supplierId", e.target.value)}>
                <option value="">{newSupplier ? `Nuevo: ${newSupplier.name}` : "Sin proveedor"}</option>
                {options.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Concepto" htmlFor="pu-concept" className="sm:col-span-2" error={errors.concept}>
              <Input id="pu-concept" value={f.concept} onChange={(e) => set("concept", e.target.value)} />
            </Field>
            <Field label="Nº factura" htmlFor="pu-num">
              <Input id="pu-num" value={f.number} onChange={(e) => set("number", e.target.value)} />
            </Field>
            <Field label="Fecha" htmlFor="pu-date" error={errors.issueDate}>
              <Input id="pu-date" type="date" value={f.issueDate} onChange={(e) => set("issueDate", e.target.value)} />
            </Field>
            <Field label="Vencimiento" htmlFor="pu-due">
              <Input id="pu-due" type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
            </Field>
            <Field label="Categoría" htmlFor="pu-cat">
              <NativeSelect id="pu-cat" value={f.subrentalId ? "subalquiler" : f.category} disabled={Boolean(f.subrentalId)} onChange={(e) => set("category", e.target.value as PurchaseValue["category"])}>
                {Object.entries(PURCHASE_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Proyecto" htmlFor="pu-proj" className="sm:col-span-2">
              <NativeSelect id="pu-proj" value={f.projectId} onChange={(e) => set("projectId", e.target.value)}>
                <option value="">Sin imputar</option>
                {options.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.number} · {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Subalquiler" htmlFor="pu-sub" hint="Fija el coste real del subalquiler" className="sm:col-span-3">
              <NativeSelect
                id="pu-sub"
                value={f.subrentalId}
                onChange={(e) => {
                  const s = options.subrentals.find((x) => x.id === e.target.value);
                  setF((x) => ({ ...x, subrentalId: e.target.value, projectId: s?.projectId ?? x.projectId, supplierId: s?.supplierId ?? x.supplierId, base: x.base || Number(s?.cost ?? 0), category: s ? "subalquiler" : x.category }));
                }}
              >
                <option value="">No es un subalquiler</option>
                {subs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatDate(s.startsAt)} · {s.notes ?? "Subalquiler"} · {formatEUR(Number(s.cost))}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Base imponible" htmlFor="pu-base" error={errors.base}>
              <Input id="pu-base" type="number" step="0.01" value={f.base} onChange={(e) => setF((x) => ({ ...x, base: e.target.valueAsNumber || 0, vat: x.vatRate == null ? x.vat : null }))} />
            </Field>
            <Field label="Tipo de IVA" htmlFor="pu-vat">
              <NativeSelect id="pu-vat" value={f.vatRate == null ? "varios" : String(f.vatRate)} onChange={(e) => setF((x) => (e.target.value === "varios" ? { ...x, vatRate: null, vat: vatAmount } : { ...x, vatRate: Number(e.target.value), vat: null }))}>
                {[...new Set([21, 10, 4, 0, ...(f.vatRate != null ? [f.vatRate] : [])])].sort((a, b) => b - a).map((v) => (
                  <option key={v} value={v}>
                    {v} %
                  </option>
                ))}
                <option value="varios">Varios tipos</option>
              </NativeSelect>
            </Field>
            <Field label="Cuota de IVA" htmlFor="pu-vat-amount" error={errors.vat} hint={f.vatRate == null ? "Suma de las cuotas de la factura" : undefined}>
              <Input id="pu-vat-amount" type="number" step="0.01" value={vatAmount} onChange={(e) => set("vat", Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 0)} />
            </Field>
            <Field label="Retención IRPF" htmlFor="pu-irpf" error={errors.withholding} hint="Solo facturas de profesionales">
              <Input id="pu-irpf" type="number" step="0.01" min="0" value={f.withholding} onChange={(e) => set("withholding", e.target.valueAsNumber || 0)} />
            </Field>
            <div className="grid content-end pb-2 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Total{f.withholding ? " a pagar" : ""}</span>
              <span className="text-lg font-semibold tabular">{formatEUR(total)}</span>
            </div>
          </div>
          <DialogFooter>
            {f.attachmentKey && (
              <Button asChild variant="ghost" className="mr-auto">
                <a href={`/api/files/${f.attachmentKey.split("/").map(encodeURIComponent).join("/")}`} target="_blank" rel="noreferrer">
                  <Paperclip /> Ver factura
                </a>
              </Button>
            )}
            <Button
              disabled={pending || reading}
              onClick={() => {
                if (blocking && !confirm("La lectura ha detectado un problema (marcado en rojo). ¿Guardar de todas formas?")) return;
                run(
                  () =>
                    savePurchaseAction({
                      id: f.id,
                      kind: f.kind,
                      supplierId: f.supplierId || null,
                      projectId: f.projectId || null,
                      subrentalId: f.subrentalId || null,
                      number: f.number || null,
                      issueDate: f.issueDate,
                      dueDate: f.dueDate || null,
                      concept: f.concept,
                      category: f.category,
                      base: f.base,
                      vatRate: f.vatRate ?? 0,
                      vat: f.vatRate == null || f.vat != null ? vatAmount : null,
                      withholding: f.withholding,
                      newSupplier: newSupplier ? { name: newSupplier.name, legalName: newSupplier.legalName, taxId: newSupplier.taxId, address: newSupplier.address } : null,
                      attachment: read?.attachment ?? null,
                    }),
                  { success: "Gasto guardado", onOk: () => setOpen(false), onError: (r) => setErrors(r.fieldErrors ?? {}) },
                );
              }}
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PurchaseRowActions({ value, status, total, options }: { value: PurchaseValue; status: string; total: number; options: PurchaseOptions }) {
  const [payOpen, setPayOpen] = useState(false);
  const [paidOn, setPaidOn] = useState(today());
  const [account, setAccount] = useState(options.accounts[0]?.id ?? "");
  const { pending, run } = useAction();
  return (
    <div className="flex items-center justify-end gap-1">
      {status !== "pagada" && (
        <Button variant="outline" size="sm" onClick={() => setPayOpen(true)}>
          <Wallet /> Pagar
        </Button>
      )}
      <PurchaseDialog
        options={options}
        value={value}
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label="Editar gasto">
            <Pencil />
          </Button>
        }
      />
      {status !== "pagada" && (
        <Button variant="ghost" size="icon-sm" aria-label="Borrar gasto" disabled={pending} onClick={() => confirm("¿Borrar este gasto?") && run(() => deletePurchaseAction({ id: value.id! }), { success: "Compra borrada" })}>
          <Trash2 />
        </Button>
      )}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Registrar pago</DialogTitle>
            <DialogDescription>{formatEUR(total)} · se crea el movimiento bancario conciliado.</DialogDescription>
          </DialogHeader>
          <Field label="Fecha de pago" htmlFor="pp-date">
            <Input id="pp-date" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Cuenta" htmlFor="pp-acc">
            <NativeSelect id="pp-acc" value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Sin cuenta (caja)</option>
              {options.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <DialogFooter>
            <Button disabled={pending} onClick={() => run(() => payPurchaseAction({ id: value.id!, paidOn, bankAccountId: account || null, movementId: null }), { success: "Pago registrado", onOk: () => setPayOpen(false) })}>
              Registrar pago
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
