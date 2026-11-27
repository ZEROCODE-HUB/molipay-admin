import { userMessage } from "@/shared/lib/errors";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useDebouncedValue } from "@/shared/hooks/use-debounced-value";
import { Badge } from "@/shared/ui/badge";
import { Card } from "@/shared/ui/card";
import { HeaderHint } from "@/shared/ui/header-hint";
import { listMerchants } from "@/features/merchants/merchants.supabase";
import {
  SUBESTADO_LABEL,
  type CalculoBatch,
  type TaxAplicado,
  type BatchV2,
} from "@/features/payment-links/credits.supabase";
import { esDyc } from "@/features/payment-links/batches.rules";
import { formatDateTime } from "@/shared/lib/format";

// Piezas comunes de las pantallas de Acreditaciones.

export function fmt(n: number | null | undefined) {
  const v = Number(n ?? 0);
  const s = Math.abs(v).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${v < 0 ? "−" : ""}$ ${s}`;
}

/** Importe alineado a la derecha; negativo en rojo con signo menos. */
export function Amount({
  v,
  className = "",
  strong = false,
}: {
  v: number | null | undefined;
  className?: string;
  strong?: boolean;
}) {
  const n = Number(v ?? 0);
  return (
    <span
      className={`font-mono tabular-nums whitespace-nowrap ${n < 0 ? "text-red-600" : ""} ${strong ? "font-medium" : ""} ${className}`}
    >
      {fmt(n)}
    </span>
  );
}

export function date(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Fecha local de hoy (YYYY-MM-DD) desplazada en dias. */
export function todayIso(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function errMsg(e: unknown) {
  return userMessage(e);
}

const TONE_SUBESTADO: Record<string, "neutral" | "success" | "warn" | "danger"> = {
  listo: "success",
  acreditado: "success",
  negativo: "danger",
  no_conciliado: "warn",
  sin_tasa: "warn",
  sin_calcular: "warn",
  comercio_inactivo: "danger",
  programado: "neutral",
  liquidado: "neutral",
  legacy: "neutral",
};

/** Estado del lote con su subestado (Pendiente · Listo, Pendiente · No conciliado...). */
export function StatusBatch({
  lote: batch,
}: {
  lote: Pick<BatchV2, "estado" | "subestado" | "motivo_no_elegible" | "legacy" | "es_negativo">;
}) {
  const sub = batch.subestado;
  const tone = TONE_SUBESTADO[sub] ?? "neutral";
  const text =
    batch.estado === "Pendiente" && sub && sub !== "pendiente"
      ? `Pendiente · ${SUBESTADO_LABEL[sub] ?? sub}`
      : batch.legacy
        ? `${batch.estado} (histórico)`
        : batch.estado === "Acreditado" && batch.es_negativo
          ? "Acreditado · Negativo"
          : batch.estado;
  return (
    <span title={batch.motivo_no_elegible ?? undefined}>
      <Badge tone={batch.estado === "Acreditado" ? "success" : tone}>{text}</Badge>
    </span>
  );
}

export function Kpi({
  label,
  value,
  sub,
  hint,
  tone,
  onClick,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  hint?: string;
  tone?: "warn" | "danger" | "success";
  onClick?: () => void;
}) {
  const border =
    tone === "danger"
      ? "border-red-300"
      : tone === "warn"
        ? "border-amber-300"
        : tone === "success"
          ? "border-emerald-300"
          : "";
  const inner = (
    <>
      <div className="text-[11px] text-muted-foreground flex items-center gap-1">
        {label}
        {hint && <HeaderHint title={label} text={hint} />}
      </div>
      <div className="font-mono text-lg font-medium mt-1 tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>}
    </>
  );
  return (
    <Card
      className={`p-4 ${border} ${onClick ? "cursor-pointer hover:bg-muted/40 transition" : ""}`}
    >
      {onClick ? (
        <button type="button" onClick={onClick} className="block w-full text-left">
          {inner}
        </button>
      ) : (
        inner
      )}
    </Card>
  );
}

/** Buscador de comercio (nombre de usuario o legajo). */
/**
 * Buscador de comercios en un solo campo: al abrir muestra la lista y se filtra
 * mientras se escribe (usuario, nombre, legajo o CUIT). Teclado: flechas, Enter y Esc.
 */
export function MerchantPicker({
  value,
  onChange,
  placeholder = "Buscar por nombre, usuario, legajo o CUIT",
  allowEmpty = true,
}: {
  value: string;
  onChange: (id: string, label: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [selectedLabel, setSelectedLabel] = useState("");
  const search = useDebouncedValue(q, 250);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const query = useQuery({
    queryKey: ["comercios-picker", search],
    queryFn: () => listMerchants({ page: 0, pageSize: 30, search: search || undefined }),
    staleTime: 30_000,
    enabled: open || !!value,
  });
  const rows = query.data?.rows ?? [];
  const labelOf = (c: (typeof rows)[number]) => `${c.nombreComercio ?? c.usuario} · ${c.legajo}`;
  const options: { id: string; title: string; sub: string; label: string }[] = [
    ...(allowEmpty
      ? [{ id: "", title: "Todos los comercios", sub: "Sin filtrar", label: "" }]
      : []),
    ...rows.map((c) => ({
      id: c.id,
      title: c.nombreComercio ?? c.usuario,
      sub: [c.legajo, c.cliente?.cuit].filter(Boolean).join(" · "),
      label: labelOf(c),
    })),
  ];
  const current = value ? (rows.find((r) => r.id === value) ?? null) : null;
  const shown = value ? (current ? labelOf(current) : selectedLabel || "Comercio elegido") : "";

  useEffect(() => {
    if (!value) setSelectedLabel("");
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const pick = (o: (typeof options)[number]) => {
    setSelectedLabel(o.label);
    onChange(o.id, o.label);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="relative">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open ? q : shown}
          onFocus={() => {
            setOpen(true);
            setActive(0);
          }}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((i) => Math.min(i + 1, options.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && open && options[active]) {
              e.preventDefault();
              pick(options[active]!);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder={
            value
              ? shown
              : allowEmpty
                ? `Todos los comercios · ${placeholder.toLowerCase()}`
                : placeholder
          }
          className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-9 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        {value && allowEmpty ? (
          <button
            type="button"
            aria-label="Quitar filtro de comercio"
            onClick={() => pick(options[0]!)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <X size={14} />
          </button>
        ) : (
          <ChevronDown
            size={14}
            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition ${open ? "rotate-180" : ""}`}
          />
        )}
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-xl border bg-popover p-1 shadow-lg animate-in fade-in-0 zoom-in-95"
        >
          {query.isFetching && rows.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted-foreground">Buscando…</li>
          )}
          {!query.isFetching && options.length === (allowEmpty ? 1 : 0) && (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              No hay comercios que coincidan con «{q}».
            </li>
          )}
          {options.map((o, i) => (
            <li
              key={o.id || "todos"}
              role="option"
              aria-selected={o.id === value}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                i === active ? "bg-muted" : ""
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{o.title}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{o.sub}</span>
              </span>
              {o.id === value && <Check size={14} className="shrink-0 text-primary" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Row = {
  label: string;
  valor: number;
  signo?: "-" | "+" | "=";
  nota?: string;
  strong?: boolean;
};

/** Datos de una liquidacion de lote, independientes de la fuente (vista o calculo). */
export type DataSettlement = {
  estimado: boolean;
  estado: string;
  fechaAcreditacion?: string | null;
  calculadoAt?: string | null;
  archivo?: string | null;
  conciliado?: boolean | null;
  bruto: number;
  impuestosPayway: number;
  costoPayway: number;
  netoPayway: number;
  tasaPct: number;
  tasa: number;
  iva: number;
  cierrePct: number;
  cierre: number;
  cierreBase?: number | null;
  asignados?: { nombre: string; monto: number }[];
  iibb?: { alicuota: number; monto: number } | null;
  dyc?: { alicuota: number; monto: number } | null;
  retencion?: number;
  compensacion?: number;
  recuperacion?: number;
  neto: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const pctTxt = (n: number) =>
  `${(Math.round(n * 100) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;
const amountTxt = (n: number) => (n < 0 ? `− ${fmt(Math.abs(n))}` : fmt(n));

function RowExtracto({
  concepto: concept,
  detalle: detail,
  base,
  alicuota: rate,
  importe: amount,
  tipo: kind = "linea",
}: {
  concepto: string;
  detalle?: string;
  base?: number | null;
  alicuota?: string | null;
  importe: number;
  tipo?: "linea" | "subtotal" | "referencia";
}) {
  const sub = kind === "subtotal";
  return (
    <tr
      className={
        sub ? "border-t bg-muted/30 font-medium" : "border-t border-dashed first:border-t-0"
      }
    >
      <td className={`py-2 pl-4 pr-2 align-top ${sub ? "" : "pl-6"}`}>
        <div className={kind === "referencia" ? "text-muted-foreground" : ""}>{concept}</div>
        {detail && (
          <div className="text-[11px] font-normal text-muted-foreground leading-tight">
            {detail}
          </div>
        )}
      </td>
      <td className="py-2 px-2 text-right align-top font-mono tabular-nums text-xs text-muted-foreground whitespace-nowrap">
        {base != null ? fmt(base) : ""}
      </td>
      <td className="py-2 px-2 text-right align-top font-mono tabular-nums text-xs text-muted-foreground whitespace-nowrap">
        {rate ?? ""}
      </td>
      <td
        className={`py-2 pl-2 pr-4 text-right align-top font-mono tabular-nums whitespace-nowrap ${
          kind === "referencia" ? "text-muted-foreground" : ""
        }`}
      >
        {amountTxt(amount)}
      </td>
    </tr>
  );
}

function SectionExtracto({ letra, titulo: title }: { letra: string; titulo: string }) {
  return (
    <tr className="border-t-2 border-border">
      <td
        colSpan={4}
        className="bg-muted/50 px-4 py-1.5 text-[11px] font-medium text-muted-foreground"
      >
        {letra}. {title}
      </td>
    </tr>
  );
}

/**
 * Liquidacion de un lote con formato de extracto: resumen (bruto,
 * deducciones, neto), detalle contable por seccion (Payway, cargos MoliPay,
 * compensaciones) con base, alicuota e importe, y notas sobre el origen de
 * los datos. Se usa en el detalle del lote, la apertura y la ejecucion.
 */
export function ExtractoSettlement({ d }: { d: DataSettlement }) {
  const asignados = (d.asignados ?? []).filter((x) => Number(x.monto) > 0);
  const asignadosTotal = r2(asignados.reduce((t, x) => t + Number(x.monto), 0));
  const iibbMonto = Number(d.iibb?.monto ?? 0);
  const dycMonto = Number(d.dyc?.monto ?? 0);
  const ret = Number(d.retencion ?? 0);
  const comp = Number(d.compensacion ?? 0);
  const recup = Number(d.recuperacion ?? 0);
  const compensaciones = r2(ret + comp + recup);
  const cargosMolipay = d.estimado
    ? r2(d.netoPayway - d.neto)
    : r2(d.tasa + d.iva + d.cierre + iibbMonto + dycMonto + asignadosTotal);
  const deducciones = r2(d.bruto - d.neto);
  const arancelPct = d.bruto > 0 ? (d.costoPayway / d.bruto) * 100 : 0;
  const ivaPct = d.tasa > 0 ? (d.iva / d.tasa) * 100 : 0;
  const closingBase =
    d.cierreBase ?? (d.cierrePct > 0 ? r2(d.cierre / (d.cierrePct / 100)) : d.netoPayway);
  const credited = d.estado === "Acreditado";
  const labelNet = credited
    ? "Neto acreditado"
    : d.estimado
      ? "Neto estimado a acreditar"
      : "Neto a acreditar";

  return (
    <div className="space-y-3">
      {/* Resumen */}
      <div className="grid grid-cols-3 divide-x rounded-lg border">
        <div className="px-4 py-3">
          <div className="text-[11px] text-muted-foreground">Importe bruto</div>
          <div className="mt-1 font-mono text-lg tabular-nums">{fmt(d.bruto)}</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-muted-foreground">Total deducciones</div>
          <div className="mt-1 font-mono text-lg tabular-nums">
            {amountTxt(-Math.max(deducciones, 0))}
          </div>
        </div>
        <div className="bg-muted/40 px-4 py-3">
          <div className="text-[11px] text-muted-foreground">{labelNet}</div>
          <div
            className={`mt-1 font-mono text-lg font-medium tabular-nums ${d.neto < 0 ? "text-red-700" : ""}`}
          >
            {fmt(d.neto)}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {credited
              ? `Acreditado${d.fechaAcreditacion ? ` el ${date(d.fechaAcreditacion)}` : ""}`
              : d.estimado
                ? "Proyección"
                : "Pendiente de acreditación"}
          </div>
        </div>
      </div>

      {/* Detalle */}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px]">
              <th className="py-2 pl-4 pr-2 text-left">Concepto</th>
              <th className="py-2 px-2 text-right">Base de cálculo</th>
              <th className="py-2 px-2 text-right">Alícuota</th>
              <th className="py-2 pl-2 pr-4 text-right">Importe (ARS)</th>
            </tr>
          </thead>
          <tbody>
            <SectionExtracto letra="A" titulo="Liquidación del adquirente (Payway)" />
            <RowExtracto concepto="Ventas brutas del lote" importe={d.bruto} />
            {!d.estimado && (
              <RowExtracto
                concepto="Impuestos retenidos por Payway"
                detalle="Informados en el archivo de liquidación. Se muestran como referencia."
                importe={-d.impuestosPayway}
                tipo="referencia"
              />
            )}
            <RowExtracto
              concepto="Arancel Payway (costo de servicio)"
              detalle={
                d.estimado
                  ? "Estimado con la tasa Payway del comercio"
                  : "Según archivo de liquidación"
              }
              base={d.bruto}
              alicuota={pctTxt(arancelPct)}
              importe={-d.costoPayway}
            />
            <RowExtracto
              concepto={d.estimado ? "Neto estimado de Payway" : "Neto liquidado por Payway"}
              importe={d.netoPayway}
              tipo="subtotal"
            />

            <SectionExtracto letra="B" titulo="Cargos MoliPay" />
            {d.estimado ? (
              <RowExtracto
                concepto="Tasa de servicio, IVA y comisión de cierre"
                detalle="Estimados con los parámetros vigentes"
                base={d.netoPayway}
                alicuota={pctTxt(d.tasaPct)}
                importe={-cargosMolipay}
              />
            ) : (
              <>
                <RowExtracto
                  concepto="Tasa de servicio MoliPay"
                  base={d.netoPayway}
                  alicuota={pctTxt(d.tasaPct)}
                  importe={-d.tasa}
                />
                {d.iva > 0 && (
                  <RowExtracto
                    concepto="IVA sobre tasa de servicio"
                    base={d.tasa}
                    alicuota={pctTxt(ivaPct)}
                    importe={-d.iva}
                  />
                )}
                <RowExtracto
                  concepto="Comisión de cierre de lote"
                  base={closingBase}
                  alicuota={pctTxt(d.cierrePct)}
                  importe={-d.cierre}
                />
                {iibbMonto > 0 && (
                  <RowExtracto
                    concepto="Retención IIBB / SIRCUPA oficial"
                    alicuota={pctTxt(Number(d.iibb?.alicuota ?? 0))}
                    importe={-iibbMonto}
                  />
                )}
                {dycMonto > 0 && (
                  <RowExtracto
                    concepto="Débitos y Créditos"
                    alicuota={pctTxt(Number(d.dyc?.alicuota ?? 0))}
                    importe={-dycMonto}
                  />
                )}
                {asignados.length > 0 && (
                  <RowExtracto
                    concepto="Impuestos asignados (cálculo anterior)"
                    detalle={`${asignados.map((x) => x.nombre).join(", ")}. Ya no se aplican: se quitan al recalcular el lote.`}
                    importe={-asignadosTotal}
                  />
                )}
              </>
            )}
            <RowExtracto concepto="Total cargos MoliPay" importe={-cargosMolipay} tipo="subtotal" />

            {compensaciones > 0 && (
              <>
                <SectionExtracto letra="C" titulo="Compensaciones y retenciones" />
                {ret > 0 && (
                  <RowExtracto
                    concepto="Retención por contracargo"
                    detalle="Se libera si la disputa se resuelve a favor del comercio"
                    importe={-ret}
                  />
                )}
                {comp > 0 && (
                  <RowExtracto
                    concepto="Compensación de adelanto"
                    detalle="Importe adelantado al comercio"
                    importe={-comp}
                  />
                )}
                {recup > 0 && (
                  <RowExtracto
                    concepto="Recupero de deuda"
                    detalle="Contracargos o liquidaciones negativas anteriores"
                    importe={-recup}
                  />
                )}
                <RowExtracto
                  concepto="Total compensaciones"
                  importe={-compensaciones}
                  tipo="subtotal"
                />
              </>
            )}

            <tr className="border-t-2 border-foreground/40">
              <td className="py-3 pl-4 pr-2 font-medium" colSpan={3}>
                {labelNet}
              </td>
              <td
                className={`py-3 pl-2 pr-4 text-right font-mono text-base font-medium tabular-nums ${d.neto < 0 ? "text-red-700" : ""}`}
              >
                {fmt(d.neto)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Notas */}
      <ul className="space-y-0.5 text-[11px] leading-snug text-muted-foreground">
        {d.estimado ? (
          <li>
            Proyección sobre las ventas registradas. Los importes definitivos surgen del archivo de
            liquidación de Payway.
          </li>
        ) : (
          <li>
            Fuente: archivo de liquidacion de Payway{d.archivo ? ` (${d.archivo})` : ""}.{" "}
            {d.conciliado != null &&
              (d.conciliado
                ? "Conciliado con la cuenta recaudadora."
                : "Pendiente de conciliación con la cuenta recaudadora.")}
          </li>
        )}
        <li>
          La tasa MoliPay y el cierre de lote se calculan sobre el neto que liquida Payway, con la
          tasa configurada para el comercio y la bandera. El IVA se calcula sobre la tasa; IIBB y
          Débitos y Créditos, sobre el importe bruto.
          {d.calculadoAt && !credited
            ? ` Cálculo del ${formatDateTime(d.calculadoAt)}; al acreditar se recalcula con los valores vigentes.`
            : ""}
        </li>
      </ul>
    </div>
  );
}

/** Liquidacion de un lote de la vista v_lotes_acreditacion (o de un calculo de revision). */
export function CadenaAmounts({
  lote: batch,
  calculo,
}: {
  lote: Pick<
    BatchV2,
    "importe_bruto" | "costo_servicio_payway" | "impuestos_payway" | "neto_payway"
  > &
    Partial<BatchV2>;
  calculo?: CalculoBatch | null;
}) {
  const gross = Number(batch.importe_bruto ?? 0);
  const imps: TaxAplicado[] = calculo?.impuestos ?? batch.impuestos_detalle ?? [];
  const d: DataSettlement = {
    estimado: batch.origen === "venta",
    estado: batch.estado ?? "",
    fechaAcreditacion: batch.fecha_acreditacion ?? null,
    calculadoAt: batch.calculado_at ?? null,
    archivo: batch.importacion_archivo ?? null,
    conciliado: batch.origen === "archivo" ? (batch.conciliado ?? null) : null,
    bruto: gross,
    impuestosPayway: Number(batch.impuestos_payway ?? 0),
    costoPayway: Number(batch.costo_servicio_payway ?? 0),
    netoPayway: Number(calculo?.neto_payway ?? batch.neto_payway ?? 0),
    tasaPct: Number(calculo?.tasa_pct ?? batch.tasa_molipay_pct ?? 0),
    tasa: Number(calculo?.tasa_monto ?? batch.tasa_molipay_monto ?? 0),
    iva: Number(calculo?.iva_tasa_monto ?? batch.iva_tasa_monto ?? 0),
    cierrePct: Number(calculo?.cierre_pct ?? batch.comision_cierre_lote_pct ?? 0),
    cierre: Number(calculo?.cierre_monto ?? batch.comision_cierre_lote_monto ?? 0),
    cierreBase: calculo?.cierre_base_monto ?? null,
    asignados: imps
      .filter((i) => i.fuente !== "taxpayer_registry" && !esDyc(i))
      .map((i) => ({ nombre: i.nombre, monto: Number(i.monto) })),
    iibb: (() => {
      const item = imps.find((i) => i.fuente === "taxpayer_registry");
      return item ? { alicuota: Number(item.alicuota ?? 0), monto: Number(item.monto) } : null;
    })(),
    dyc: (() => {
      const item = imps.find(esDyc);
      return item ? { alicuota: Number(item.alicuota ?? 0), monto: Number(item.monto) } : null;
    })(),
    retencion: Number(calculo?.retencion_contracargos ?? batch.retencion_contracargos ?? 0),
    compensacion: Number(calculo?.compensacion_adelantos ?? batch.compensacion_adelantos ?? 0),
    recuperacion: Number(calculo?.recuperacion_deuda ?? batch.recuperacion_deuda ?? 0),
    neto: Number(calculo?.neto_a_acreditar ?? batch.neto_a_acreditar ?? batch.importe_neto ?? 0),
  };
  return <ExtractoSettlement d={d} />;
}
