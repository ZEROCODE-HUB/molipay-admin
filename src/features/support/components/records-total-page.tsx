import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Landmark, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/shared/ui/page-header";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/shared/ui/modal";
import { Input, Label } from "@/shared/ui/form-controls";
import { formatMoney, formatDateTime } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { QK_FUNDS, getFundsTotal, registerBankBalance } from "@/features/support/records.supabase";
import { ManualTaskButton } from "@/features/regulatory-reports/components/manual-task-button";

const todayAr = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

const date = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

type Status = "ok" | "faltante" | "sobrante";

const statusOf = (diff: number): Status =>
  Math.abs(diff) < 0.01 ? "ok" : diff > 0 ? "faltante" : "sobrante";

const STATUS_UI: Record<Status, { pill: string; text: string; dot: string; label: string }> = {
  ok: {
    pill: "border-emerald-200 bg-emerald-50 text-emerald-800",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
    label: "Conciliado",
  },
  faltante: {
    pill: "border-red-200 bg-red-50 text-red-700",
    text: "text-red-700",
    dot: "bg-red-500",
    label: "Faltante en banco",
  },
  sobrante: {
    pill: "border-amber-200 bg-amber-50 text-amber-800",
    text: "text-amber-700",
    dot: "bg-amber-500",
    label: "Excedente en banco",
  },
};

const signed = (v: number) =>
  `${v > 0.005 ? "+" : v < -0.005 ? "−" : ""}${formatMoney(Math.abs(v))}`;

/** Monto compacto para el badge del encabezado de cada tarjeta ($ 500k, $ 1,2M). */
const compact = (v: number) =>
  `${v > 0.005 ? "+" : v < -0.005 ? "−" : ""}$ ${new Intl.NumberFormat("es-AR", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Math.abs(v))}`;

/** Fila de un desglose contable con linea de puntos entre el concepto y el monto. */
function Line({
  label,
  value,
  note,
  strong,
}: {
  label: string;
  value: string;
  note?: string;
  strong?: boolean;
}) {
  return (
    <div className="py-1.5">
      <div className="flex items-baseline gap-2">
        <span className={strong ? "font-medium text-foreground" : "text-foreground"}>{label}</span>
        <span className="mb-1 flex-1 border-b border-dotted border-border" aria-hidden />
        <span className={`font-mono tabular-nums ${strong ? "font-medium" : ""}`}>{value}</span>
      </div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

function FormulaCard({
  title,
  subtitle,
  audience,
  diff,
  loading,
  children,
}: {
  title: string;
  subtitle: string;
  audience: string;
  diff: number | null;
  loading: boolean;
  children: ReactNode;
}) {
  const st = diff === null ? null : STATUS_UI[statusOf(diff)];
  return (
    <section className="flex flex-col rounded-lg border border-border bg-card">
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {st && diff !== null && (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${st.pill}`}
            title={`${st.label}: ${signed(diff)}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
            {st.label === "Conciliado" ? "Conciliado" : `${st.label} ${compact(diff)}`}
          </span>
        )}
      </header>
      <div className="flex-1 px-5 py-3 text-sm">
        {loading ? (
          <div className="space-y-3 py-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-4 animate-pulse rounded bg-muted" />
            ))}
          </div>
        ) : (
          children
        )}
      </div>
      {diff !== null && st && (
        <footer className="flex items-baseline justify-between gap-4 border-t border-border px-5 py-3.5">
          <span className="text-sm font-medium text-foreground">Diferencia</span>
          <span className={`font-mono text-xl font-medium tabular-nums ${st.text}`}>
            {signed(diff)}
          </span>
        </footer>
      )}
      <p className="border-t border-border bg-muted/30 px-5 py-2 text-xs text-muted-foreground">
        {audience}
      </p>
    </section>
  );
}

/**
 * Total de fondos: lo que MoliPay le informa a sus clientes contra lo que hay en el banco.
 * Una sola formula (reunion 20/11): saldos de usuarios + impuestos retenidos - banco.
 * Diferencia positiva: se informa mas plata de la que hay en la cuenta recaudadora.
 */
export function RecordsTotalPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...QK_FUNDS, "total"], queryFn: getFundsTotal });
  const t = q.data;
  const [open, setOpen] = useState(false);

  const bankNote = t
    ? t.banco_fuente === "extracto" && t.extracto
      ? `Extracto del ${date(t.extracto.fecha)}`
      : "Saldo contable del libro mayor: todavía no se cargó un extracto"
    : undefined;

  return (
    <>
      <PageHeader
        title="Total de fondos"
        description="Control crítico: lo que MoliPay informa a sus clientes contra lo que hay en el banco"
        action={
          <div className="flex items-center gap-2">
            <ManualTaskButton
              task="fondos"
              label="Guardar foto del día"
              onDone={() => void q.refetch()}
            />
            <BtnOutline onClick={() => void q.refetch()} disabled={q.isFetching}>
              <RefreshCw size={14} className={q.isFetching ? "animate-spin" : ""} /> Recalcular
            </BtnOutline>
            <BtnPrimary onClick={() => setOpen(true)}>
              <Landmark size={14} /> Cargar saldo del banco
            </BtnPrimary>
          </div>
        }
      />

      {q.isError && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {userMessage(q.error)}
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{t ? `Calculado ${formatDateTime(t.calculado)}` : "Calculando…"}</span>
        {t && (
          <span>
            Banco:{" "}
            <span className="text-foreground">
              {t.banco_fuente === "extracto" && t.extracto
                ? `extracto del ${date(t.extracto.fecha)}`
                : "saldo contable (sin extracto cargado)"}
            </span>
          </span>
        )}
      </div>

      <div className="mb-4">
        <FormulaCard
          title="Cuadre de la cuenta recaudadora (ARS)"
          subtitle="Saldos de usuarios + impuestos retenidos vs. banco"
          audience="Separa cuánto del banco es de clientes y cuánto son obligaciones impositivas. Diferencia cero: lo informado a los clientes coincide con el banco."
          diff={t ? t.diferencia : null}
          loading={!t}
        >
          {t && (
            <>
              <Line
                label="Interno de usuarios"
                value={formatMoney(t.interno_usuarios)}
                note={`Saldos disponibles y retenidos de ${t.subcuentas.toLocaleString("es-AR")} subcuentas`}
              />
              <Line
                label="+ Impuestos retenidos sin pagar"
                value={formatMoney(t.impuestos_retenidos)}
                note={
                  t.impuestos_pagados && t.impuestos_pagados.total > 0
                    ? `Cobrados ${formatMoney(t.impuestos_cobrados ?? 0)} − pagados ${formatMoney(t.impuestos_pagados.total)} (DyC ${formatMoney(t.impuestos_pagados.dyc)} · IIBB ${formatMoney(t.impuestos_pagados.iibb)})`
                    : "IIBB y débitos y créditos retenidos, todavía no pagados al fisco"
                }
              />
              <Line label="Subtotal" value={formatMoney(t.subtotal)} strong />
              <Line label="− Banco" value={formatMoney(t.banco)} note={bankNote} />
              {t.interno_ledger != null &&
                Math.abs(t.interno_ledger - t.interno_usuarios) >= 0.01 && (
                  <p className="mt-2 rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
                    Los saldos de las subcuentas difieren en{" "}
                    {signed(t.interno_ledger - t.interno_usuarios)} de sus asientos contables.
                  </p>
                )}
            </>
          )}
        </FormulaCard>
      </div>

      <section className="rounded-lg border border-border bg-card">
        <header className="border-b border-border px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-foreground">Banco de Comercio</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Cuenta recaudadora (banco sponsor)</p>
        </header>
        <div className="grid gap-x-8 px-5 py-3 text-sm md:grid-cols-3">
          {!t ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="my-2 h-4 animate-pulse rounded bg-muted" />
            ))
          ) : (
            <>
              <Line
                label="Último extracto"
                value={t.extracto ? formatMoney(t.extracto.saldo) : "—"}
                note={
                  t.extracto
                    ? `${date(t.extracto.fecha)} · cargado ${formatDateTime(t.extracto.cargado)}${t.extracto.nota ? ` · ${t.extracto.nota}` : ""}`
                    : "Sin cargar"
                }
              />
              <Line
                label="Saldo contable"
                value={formatMoney(t.banco_contable)}
                note="Asientos de la cuenta BANCO_BDC"
              />
              <div>
                <Line
                  label="Extracto − contable"
                  value={t.extracto ? signed(t.extracto.saldo - t.banco_contable) : "—"}
                  note="Si no es cero, hay movimientos del banco sin registrar"
                />
                {t.extracto && Math.abs(t.extracto.saldo - t.banco_contable) >= 0.01 && (
                  <Link
                    to="/admin/general/movimientos"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Ver movimientos sin registrar <ArrowRight size={12} />
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {open && (
        <BankBalanceDialog
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            void qc.invalidateQueries({ queryKey: QK_FUNDS });
          }}
        />
      )}
    </>
  );
}

function BankBalanceDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [fecha, setFecha] = useState(todayAr());
  const [saldo, setSaldo] = useState("");
  const [nota, setNota] = useState("");
  const amount = Number(saldo.replace(/\./g, "").replace(",", "."));
  const valid = !!fecha && saldo.trim() !== "" && Number.isFinite(amount);

  const save = useMutation({
    mutationFn: () => registerBankBalance({ fecha, saldo: amount, nota }),
    onSuccess: () => {
      toast.success("Saldo del banco registrado");
      onSaved();
    },
    onError: (e) => toast.error(userMessage(e)),
  });

  return (
    <Modal open onClose={onClose} size="md">
      <ModalHeader
        title="Cargar saldo del banco"
        description="Saldo de la cuenta recaudadora según el extracto del Banco de Comercio"
        onClose={onClose}
      />
      <ModalBody>
        <div className="space-y-4">
          <div>
            <Label htmlFor="bank-date">Fecha del extracto</Label>
            <Input
              id="bank-date"
              type="date"
              value={fecha}
              max={todayAr()}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="bank-balance">Saldo (ARS)</Label>
            <Input
              id="bank-balance"
              inputMode="decimal"
              placeholder="46.500.000,00"
              value={saldo}
              onChange={(e) => setSaldo(e.target.value)}
            />
            {valid && (
              <p className="mt-1 text-xs text-muted-foreground">
                Se registra {formatMoney(amount)}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="bank-note">Nota (opcional)</Label>
            <Input
              id="bank-note"
              placeholder="N° de extracto o referencia"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Queda registrado con tu usuario y no se puede editar; para corregir, cargá uno nuevo.
          </p>
        </div>
      </ModalBody>
      <ModalFooter className="justify-end">
        <BtnOutline onClick={onClose}>Cancelar</BtnOutline>
        <BtnPrimary disabled={!valid || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Guardando…" : "Registrar saldo"}
        </BtnPrimary>
      </ModalFooter>
    </Modal>
  );
}
