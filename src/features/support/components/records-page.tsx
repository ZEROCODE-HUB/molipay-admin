import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/shared/ui/page-header";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { Modal, ModalBody, ModalHeader } from "@/shared/ui/modal";
import { ActionsDropdown, type ActionItem } from "@/shared/ui/actions-dropdown";
import { Badge } from "@/shared/ui/badge";
import { BtnOutline } from "@/shared/ui/button";
import { StatItem, StatStrip } from "@/shared/ui/stat-strip";
import { downloadXlsx } from "@/shared/lib/download";
import { formatMoney } from "@/shared/lib/format";
import { userMessage } from "@/shared/lib/errors";
import { QK_FUNDS, listFundsByUser, type FundRow } from "@/features/support/records.supabase";

const tone = (estado: string) => {
  const e = estado.toLowerCase();
  if (e.startsWith("activ")) return "success" as const;
  if (e.startsWith("suspend") || e.startsWith("bloque")) return "danger" as const;
  return "neutral" as const;
};

const excelRows = (data: FundRow[]) =>
  data.map((r) => ({
    Legajo: r.legajo,
    Email: r.email ?? "",
    Nombre: r.nombre ?? "",
    Subcuenta: r.subcuenta ?? r.tipo,
    CVU: r.cvu ?? "",
    Alias: r.alias ?? "",
    Disponible: r.disponible,
    Retenido: r.retenido,
    "Pendiente de acreditar": r.pendiente_acreditar,
    Balance: r.balance,
    Estado: r.estado,
  }));

export function RecordsPage() {
  const q = useQuery({ queryKey: [...QK_FUNDS, "por-usuario"], queryFn: listFundsByUser });
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const [viewing, setViewing] = useState<FundRow | null>(null);

  const totals = useMemo(
    () => ({
      balance: rows.reduce((a, r) => a + r.balance, 0),
      pendiente: rows.reduce((a, r) => a + r.pendiente_acreditar, 0),
      legajos: new Set(rows.map((r) => r.legajo)).size,
    }),
    [rows],
  );
  const estados = useMemo(() => [...new Set(rows.map((r) => r.estado))].sort(), [rows]);

  const getActions = (r: FundRow): ActionItem[] => [
    { label: "Ver detalle", icon: Eye, onClick: () => setViewing(r) },
  ];

  const columns: Column<FundRow>[] = [
    {
      key: "legajo",
      label: "Legajo",
      sortable: true,
      filterable: true,
      render: (r) => <span className="font-mono text-xs tabular-nums">{r.legajo}</span>,
    },
    {
      key: "email",
      label: "Email / nombre",
      filterable: true,
      maxWidth: 260,
      tooltip: (r) => `${r.nombre ?? ""} · ${r.email ?? ""}`,
      render: (r) => (
        <div className="min-w-0">
          <div className="truncate">{r.nombre ?? "—"}</div>
          <div className="truncate text-xs text-muted-foreground">{r.email ?? "—"}</div>
        </div>
      ),
    },
    {
      key: "subcuenta",
      label: "Subcuenta",
      render: (r) => <span className="text-xs text-muted-foreground">{r.subcuenta ?? r.tipo}</span>,
    },
    {
      key: "cvu",
      label: "CVU",
      filterable: true,
      render: (r) => <span className="font-mono text-xs tabular-nums">{r.cvu ?? "—"}</span>,
    },
    {
      key: "alias",
      label: "Alias",
      filterable: true,
      render: (r) => <span className="text-xs">{r.alias ?? "—"}</span>,
    },
    {
      key: "balance",
      label: "Balance",
      sortable: true,
      hint: "Disponible + retenido + ventas pendientes de acreditacion (solo en la subcuenta operativa del comercio).",
      render: (r) => (
        <span className="font-mono text-sm tabular-nums">{formatMoney(r.balance)}</span>
      ),
    },
    {
      key: "estado",
      label: "Estado",
      filterable: "enum",
      filterOptions: estados,
      render: (r) => <Badge tone={tone(r.estado)}>{r.estado}</Badge>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Fondos por usuario"
        description="Saldo de cada subcuenta/CVU; la suma es el total de fondos de usuarios"
        action={
          <BtnOutline
            disabled={rows.length === 0}
            onClick={() => {
              downloadXlsx("fondos_por_usuario.xlsx", excelRows(rows));
              toast.success("Archivo Excel descargado");
            }}
          >
            <Download size={14} /> Excel
          </BtnOutline>
        }
      />

      <StatStrip cols={3}>
        <StatItem
          loading={q.isLoading}
          label="Fondos de usuarios"
          value={formatMoney(totals.balance)}
          sub="Suma de los balances de todas las subcuentas"
        />
        <StatItem
          loading={q.isLoading}
          label="Ventas pendientes de acreditación"
          value={formatMoney(totals.pendiente)}
          sub="Incluidas en el balance de los comercios"
        />
        <StatItem
          loading={q.isLoading}
          label="Subcuentas"
          value={rows.length.toLocaleString("es-AR")}
          sub={`${totals.legajos.toLocaleString("es-AR")} legajos`}
        />
      </StatStrip>

      {q.isError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {userMessage(q.error)}
        </p>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          keyExtractor={(r) => r.subcuenta_id}
          loading={q.isLoading}
          refreshing={q.isFetching && !q.isLoading}
          pageSize={20}
          showDownloadButton={false}
          dateFilterColumns={[]}
          emptyMessage="No hay subcuentas con esos filtros."
          actions={(r) => <ActionsDropdown actions={getActions(r)} />}
        />
      )}

      {viewing && (
        <Modal open onClose={() => setViewing(null)} size="md">
          <ModalHeader
            title={viewing.nombre ?? viewing.legajo}
            description={`${viewing.legajo} · ${viewing.subcuenta ?? viewing.tipo}`}
            onClose={() => setViewing(null)}
          />
          <ModalBody>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <Field label="Email" value={viewing.email ?? "—"} wide />
              <Field label="CVU" value={viewing.cvu ?? "—"} mono />
              <Field label="Alias" value={viewing.alias ?? "—"} />
              <Field
                label="Estado"
                value={<Badge tone={tone(viewing.estado)}>{viewing.estado}</Badge>}
              />
              <Field label="Tipo" value={viewing.tipo} />
            </dl>
            <div className="mt-5 space-y-2 rounded-lg border p-4 text-sm">
              <Line label="Disponible" value={viewing.disponible} />
              <Line label="+ Retenido" value={viewing.retenido} />
              <Line
                label="+ Ventas pendientes de acreditación"
                value={viewing.pendiente_acreditar}
              />
              <div className="flex justify-between border-t pt-2 font-medium">
                <span>Balance</span>
                <span className="font-mono tabular-nums">{formatMoney(viewing.balance)}</span>
              </div>
            </div>
          </ModalBody>
        </Modal>
      )}
    </>
  );
}

function Field({
  label,
  value,
  mono,
  wide,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 ${mono ? "font-mono text-xs tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="font-mono tabular-nums text-foreground">{formatMoney(value)}</span>
    </div>
  );
}
