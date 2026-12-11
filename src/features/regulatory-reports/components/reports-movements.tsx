import { useState } from "react";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Input, Label } from "@/shared/ui/form-controls";
import { Download, Search } from "lucide-react";
import { BtnOutline } from "@/shared/ui/button";
import { downloadXlsx } from "@/shared/lib/download";
import { type Movimiento } from "@/features/regulatory-reports/reports.types";
import { useCuitOptions, useMovementsByCuit } from "@/features/regulatory-reports/reports.hooks";

/** "AAAA-MM-DD" de hoy + `offset` dias, en hora local. */
function isoDay(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const INGRESOS = new Set(["Depósito", "Cobro con tarjeta", "Acreditación", "Cobro"]);

const DATE_INPUT =
  "mt-1 w-full h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40 [color-scheme:light] dark:[color-scheme:dark]";
import { userMessage } from "@/shared/lib/errors";

export function ReportsMovements() {
  const [cuit, setCuit] = useState("");
  const [consulta, setConsulta] = useState("");
  const valid = /^\d{11}$/.test(cuit);
  // Por defecto, los ultimos 30 dias.
  const [from, setFrom] = useState(() => isoDay(-30));
  const [to, setTo] = useState(() => isoDay(0));
  const options = useCuitOptions().data ?? [];
  const { data: all = [], isFetching, error } = useMovementsByCuit(consulta);
  // Por defecto, solo lo que cuentan los demas reportes (operaciones completadas):
  // asi el Excel suma lo mismo que Comisiones, Unidad de negocio y los dashboards.
  const [soloCompletadas, setSoloCompletadas] = useState(true);
  const rows = all.filter(
    (r) =>
      (!from || r.dia >= from) && (!to || r.dia <= to) && (!soloCompletadas || r.completada),
  );

  const columns: Column<Movimiento>[] = [
    {
      key: "coelsaId",
      label: "ID COELSA",
      sortable: true,
      filterable: true,
      render: (r) => <span className="font-mono text-xs">{r.coelsaId}</span>,
    },
    {
      key: "legajo",
      label: "Legajo",
      sortable: true,
      filterable: true,
      render: (r) => <span className="font-mono tabular-nums">{r.legajo}</span>,
    },
    { key: "email", label: "Email", filterable: true, render: (r) => r.email },
    {
      key: "cvu",
      label: "CVU",
      filterable: true,
      render: (r) => <span className="font-mono text-xs tabular-nums">{r.cvu}</span>,
    },
    {
      key: "dia",
      label: "Día",
      sortable: true,
      filterable: "date",
      render: (r) => <span className="font-mono tabular-nums">{r.dia}</span>,
    },
    {
      key: "hora",
      label: "Hora",
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{r.hora}</span>,
    },
    {
      key: "tipo",
      label: "Tipo",
      sortable: true,
      filterable: "enum",
      filterOptions: [
        "Depósito",
        "Transferencia",
        "Retiro",
        "Cobro con tarjeta",
        "Acreditación",
        "Cobro",
        "Pago",
      ],
      render: (r) => r.tipo,
    },
    {
      key: "monto",
      label: "Monto",
      sortable: true,
      render: (r) => <span className="font-mono tabular-nums">{r.monto}</span>,
    },
    {
      key: "cvuRemitente",
      label: "CVU remitente",
      filterable: true,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums">{r.cvuRemitente || "—"}</span>
      ),
    },
    {
      key: "cuitRemitente",
      label: "CUIT remitente",
      filterable: true,
      render: (r) => (
        <span className="font-mono tabular-nums text-xs">{r.cuitRemitente || "—"}</span>
      ),
    },
    {
      key: "nombreRemitente",
      label: "Nombre remitente",
      filterable: true,
      render: (r) => r.nombreRemitente || "—",
    },
  ];

  // Excel extendido para requerimientos de UIF / juzgados: origen y destino
  // segun el sentido (en un deposito el origen es la contraparte).
  const excelRows = rows.map((r) => {
    // Lo que entra a la cuenta del cliente: el origen es la contraparte.
    const entrante = INGRESOS.has(r.tipo);
    return {
      "ID COELSA": r.coelsaId,
      Legajo: r.legajo,
      "Cliente (nombre / razón social)": r.clienteNombre,
      "CUIT cliente": r.clienteCuit,
      Email: r.email,
      Día: r.dia,
      Hora: r.hora,
      Tipo: r.tipo,
      Operación: r.tipoOperacion,
      Canal: r.canal,
      Estado: r.estado,
      Monto: r.monto,
      "CBU/CVU origen": entrante ? r.cvuRemitente : r.cvu,
      "CBU/CVU destino": entrante ? r.cvu : r.cvuRemitente,
      "CUIT contraparte": r.cuitRemitente,
      "Cuenta en reportes": r.completada ? "Sí" : "No",
      "Nombre contraparte": r.nombreRemitente,
    };
  });

  // Totales al pie del Excel: solo completadas, por sentido.
  const completadas = rows.filter((r) => r.completada);
  const sumar = (xs: typeof rows) =>
    Math.round(xs.reduce((a, r) => a + r.montoNum, 0) * 100) / 100;
  const entradas = completadas.filter((r) => INGRESOS.has(r.tipo));
  const salidas = completadas.filter((r) => !INGRESOS.has(r.tipo));
  const totalRows = [
    { "ID COELSA": "TOTAL ENTRADAS (completadas)", Monto: sumar(entradas), Tipo: `${entradas.length} operaciones` },
    { "ID COELSA": "TOTAL SALIDAS (completadas)", Monto: sumar(salidas), Tipo: `${salidas.length} operaciones` },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Ingresá un CUIT (11 dígitos) para consultar y descargar en Excel los movimientos de personas
        físicas y jurídicas fuera de la plataforma.
      </p>
      <div className="flex items-end gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <Label htmlFor="cuit-mov">CUIT</Label>
          <Input
            id="cuit-mov"
            value={cuit}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, 11);
              setCuit(v);
              if (v.length !== 11) setConsulta("");
            }}
            placeholder="Buscá por CUIT o nombre"
            list="cuit-mov-opciones"
            autoComplete="off"
          />
          <datalist id="cuit-mov-opciones">
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </datalist>
        </div>
        <div className="min-w-[160px]">
          <Label htmlFor="mov-desde">Desde</Label>
          <input
            id="mov-desde"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={DATE_INPUT}
          />
        </div>
        <div className="min-w-[160px]">
          <Label htmlFor="mov-hasta">Hasta</Label>
          <input
            id="mov-hasta"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={DATE_INPUT}
          />
        </div>
        <button
          disabled={!valid}
          onClick={() => setConsulta(cuit)}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Search size={14} /> Buscar
        </button>
      </div>
      {cuit.length > 0 && !valid && (
        <p className="text-xs text-amber-600">El CUIT debe tener 11 dígitos numéricos.</p>
      )}
      {valid && consulta && (
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BtnOutline
              onClick={() =>
                downloadXlsx(`movimientos_${consulta}_${from || "inicio"}_${to || "hoy"}.xlsx`, [
                  ...excelRows,
                  {},
                  ...totalRows,
                ])
              }
            >
              <Download size={14} /> Descargar Excel
            </BtnOutline>
            <span className="text-sm text-muted-foreground">
              {rows.length} movimientos encontrados
            </span>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={soloCompletadas}
                onChange={(e) => setSoloCompletadas(e.target.checked)}
              />
              Solo operaciones completadas (las que cuentan los reportes)
            </label>
          </div>
        </div>
      )}
      {error ? <p className="text-sm text-red-600">{userMessage(error)}</p> : null}
      {consulta && valid && isFetching ? (
        <p className="text-sm text-muted-foreground">Buscando movimientos…</p>
      ) : null}
      {consulta &&
        valid &&
        !isFetching &&
        !error &&
        (rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No se encontraron movimientos para el CUIT consultado.
          </p>
        ) : (
          <DataTable
            columns={columns}
            data={rows}
            keyExtractor={(r) => r.id}
            pageSize={10}
            showDownloadButton={false}
          />
        ))}
    </div>
  );
}
