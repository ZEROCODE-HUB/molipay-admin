import { useMemo, useState } from "react";
import { FileDown, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { downloadText } from "@/shared/lib/download";
import { userMessage } from "@/shared/lib/errors";
import { formatMoney } from "@/shared/lib/format";
import { useConfirm } from "@/shared/ui/confirm-provider";
import { useExpenseActions, useProfitability } from "../finance.hooks";
import {
  SERIES,
  currentPeriod,
  monthResult,
  periodLabel,
  ratio,
  shortPeriodLabel,
  toCsv,
  topWithOthers,
} from "../finance.rules";
import { compactMoney, percent } from "@/shared/lib/compact";
import type {
  Expense,
  ExpenseCategory,
  ExpenseRecurrence,
  ProfitabilityYear,
} from "../finance.types";
import { CategoriesPanel } from "./categories-panel";
import { ExpenseFormDialog } from "./expense-dialogs";
import {
  ChartCard,
  Donut,
  FinPage,
  FinTable,
  Kpi,
  KpiGrid,
  MoneyBars,
  QueryState,
  Row,
} from "@/shared/ui/dashboard-kit";
import { FinHeader } from "./finance-ui";

const RECURRENCE_TEXT: Record<ExpenseRecurrence, string> = {
  unico: "Único",
  mensual: "Mensual",
  anual: "Anual",
};

/**
 * Rentabilidad: comisiones (e intereses) menos gastos administrativos, por mes.
 * Los gastos se descuentan de las comisiones, no de la recaudadora.
 */
export function ProfitabilityPage() {
  const today = currentPeriod();
  const [period, setPeriod] = useState(today);
  const year = Number(period.slice(0, 4));
  const query = useProfitability(year);

  return (
    <PermissionGuard permission="finance.profitability.read">
      <FinPage>
        <FinHeader
          title="Gastos y rendimiento"
          sub="Comisiones cobradas menos los gastos de MoliPay: rendimiento mensual y acumulado"
          period={period}
          onPeriod={setPeriod}
          actions={
            query.data && (
              <button
                type="button"
                className="fin-btn ghost"
                onClick={() => exportCsv(query.data!)}
              >
                <FileDown size={14} /> Exportar CSV
              </button>
            )
          }
        />
        <QueryState query={query}>
          {query.data && <ProfitabilityContent data={query.data} period={period} />}
        </QueryState>
      </FinPage>
    </PermissionGuard>
  );
}

function exportCsv(data: ProfitabilityYear) {
  downloadText(
    `rentabilidad-${data.year}.csv`,
    toCsv([
      ["Resumen mensual"],
      ["Mes", "Comisiones", "Intereses", "Gastos", "Rendimiento"],
      ...data.months.map((m) => [
        m.period,
        m.commissions,
        m.interest,
        m.expenses,
        monthResult(m).result,
      ]),
      [],
      ["Gastos"],
      ["Mes", "Categoría", "Descripción", "Detalle", "Frecuencia", "Monto"],
      ...data.expenses.map((e) => [
        e.period,
        e.category,
        e.description,
        e.detail,
        RECURRENCE_TEXT[e.recurrence],
        e.amount,
      ]),
    ]),
    "text/csv;charset=utf-8",
  );
}

function ProfitabilityContent({ data, period }: { data: ProfitabilityYear; period: string }) {
  const confirm = useConfirm();
  const { deleteExpense } = useExpenseActions();
  const [editing, setEditing] = useState<Expense | null>(null);

  const month = data.months.find((m) => m.period === period) ?? {
    period,
    commissions: 0,
    interest: 0,
    expenses: 0,
  };
  const r = monthResult(month);
  const upTo = data.months.filter((m) => m.period <= period);
  const accIncome = upTo.reduce((s, m) => s + m.commissions + m.interest, 0);
  const accExpenses = upTo.reduce((s, m) => s + m.expenses, 0);
  const monthExpenses = useMemo(
    () => data.expenses.filter((e) => e.period === period),
    [data.expenses, period],
  );
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of monthExpenses) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    return [...map.entries()].map(([name, value]) => ({ name, value }));
  }, [monthExpenses]);

  const remove = async (e: Expense) => {
    const ok = await confirm({
      title: "Eliminar gasto",
      message: `${e.description} · ${formatMoney(e.amount)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      await deleteExpense(e.id);
      toast.success("Gasto eliminado");
    } catch (err) {
      toast.error(userMessage(err, "No se pudo eliminar el gasto."));
    }
  };

  return (
    <>
      <KpiGrid>
        <Kpi
          label="Ingresos por comisiones"
          value={compactMoney(month.commissions + month.interest)}
          sub={
            month.interest
              ? `Incluye intereses ${compactMoney(month.interest)}`
              : "Mes seleccionado"
          }
        />
        <Kpi
          label="Gastos del mes"
          value={compactMoney(month.expenses)}
          sub={`${monthExpenses.length} registros`}
        />
        <Kpi
          label="Rendimiento"
          value={compactMoney(r.result)}
          sub={month.expenses ? `Margen ${percent(r.margin)}` : "Cargá gastos para calcularlo"}
          tone={r.result >= 0 ? "up" : "dn"}
        />
        <Kpi
          label="Rendimiento acumulado"
          value={compactMoney(accIncome - accExpenses)}
          sub={`Ene–${shortPeriodLabel(period).slice(0, 3)} · gastos ${compactMoney(accExpenses)}`}
          tone={accIncome - accExpenses >= 0 ? "up" : "dn"}
        />
        <Kpi
          label="Gasto / ingreso"
          value={percent(ratio(month.expenses, r.income))}
          sub="Peso de los gastos sobre comisiones"
        />
      </KpiGrid>

      {data.canManage && (
        <ExpenseInlineForm key={period} period={period} categories={data.categories} />
      )}

      <Row kind="r2">
        <ChartCard title="Comisiones vs gastos por mes" hint={`Rendimiento mensual · ${data.year}`}>
          <MoneyBars
            data={data.months.map((m) => ({
              x: shortPeriodLabel(m.period).slice(0, 3),
              i: m.commissions + m.interest,
              g: m.expenses,
              r: Math.max(0, monthResult(m).result),
            }))}
            xKey="x"
            series={[
              { key: "i", name: "Comisiones", color: SERIES.collected },
              { key: "g", name: "Gastos", color: "#dc2626" },
              { key: "r", name: "Rendimiento", color: SERIES.commissions },
            ]}
          />
        </ChartCard>
        <ChartCard title="Gastos por categoría" hint={periodLabel(period)}>
          <Donut
            items={topWithOthers(
              byCategory,
              (c) => c.value,
              (c) => c.name,
            )}
            centerValue={compactMoney(month.expenses)}
            centerLabel="gastos"
          />
        </ChartCard>
      </Row>

      <Row kind="r2b">
        <ChartCard flush title="Resumen mensual" hint="Estado de resultado aproximado">
          <FinTable>
            <thead>
              <tr>
                <th>Mes</th>
                <th>Comisiones</th>
                <th>Intereses</th>
                <th>Gastos</th>
                <th>Rendimiento</th>
                <th>Margen</th>
              </tr>
            </thead>
            <tbody>
              {data.months.map((m) => {
                const x = monthResult(m);
                return (
                  <tr key={m.period} className={m.period === period ? "sel" : ""}>
                    <td>{periodLabel(m.period)}</td>
                    <td>{formatMoney(m.commissions)}</td>
                    <td>{formatMoney(m.interest)}</td>
                    <td>{formatMoney(m.expenses)}</td>
                    <td className={x.result >= 0 ? "up" : "dn"}>{formatMoney(x.result)}</td>
                    <td>{percent(x.margin)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total {data.year}</td>
                <td>{formatMoney(data.months.reduce((s, m) => s + m.commissions, 0))}</td>
                <td>{formatMoney(data.months.reduce((s, m) => s + m.interest, 0))}</td>
                <td>{formatMoney(data.months.reduce((s, m) => s + m.expenses, 0))}</td>
                <td>{formatMoney(data.months.reduce((s, m) => s + monthResult(m).result, 0))}</td>
                <td />
              </tr>
            </tfoot>
          </FinTable>
        </ChartCard>

        <ChartCard flush title="Gastos cargados" hint={periodLabel(period)}>
          <FinTable>
            <thead>
              <tr>
                <th>Categoría</th>
                <th className="left">Descripción</th>
                <th className="left">Detalle</th>
                <th className="left">Frecuencia</th>
                <th>Monto</th>
                {data.canManage && <th />}
              </tr>
            </thead>
            <tbody>
              {monthExpenses.map((e) => (
                <tr key={e.id}>
                  <td>{e.category}</td>
                  <td className="left wrap">
                    <b>{e.description}</b>
                  </td>
                  <td className="left wrap text-[color:var(--fin-mut)]">{e.detail ?? "—"}</td>
                  <td className="left">{RECURRENCE_TEXT[e.recurrence]}</td>
                  <td>{formatMoney(e.amount)}</td>
                  {data.canManage && (
                    <td>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          aria-label="Editar"
                          className="rounded p-1 text-[color:var(--fin-mut)] hover:bg-[color:var(--fin-hover)]"
                          onClick={() => setEditing(e)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Eliminar"
                          className="rounded p-1 text-[color:var(--fin-bad)] hover:bg-[color:var(--fin-hover)]"
                          onClick={() => void remove(e)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {monthExpenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="left">
                    No hay gastos cargados en {periodLabel(period)}.
                  </td>
                </tr>
              )}
            </tbody>
            {monthExpenses.length > 0 && (
              <tfoot>
                <tr>
                  <td>Total del mes</td>
                  <td colSpan={3} />
                  <td>{formatMoney(month.expenses)}</td>
                  {data.canManage && <td />}
                </tr>
              </tfoot>
            )}
          </FinTable>
        </ChartCard>
      </Row>

      {editing && (
        <ExpenseFormDialog
          key={editing.id}
          open
          onClose={() => setEditing(null)}
          expense={editing}
          defaultPeriod={period}
          categories={data.categories}
        />
      )}
      <CategoriesPanel
        categories={data.categories}
        expenses={data.expenses}
        year={data.year}
        canManage={data.canManage}
      />
    </>
  );
}

/** "1.500,50" o "1500.50" -> 1500.5 (null si no es un monto valido). */
function parseAmount(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Carga rapida, como en la propuesta: mes, categoria, descripcion, detalle y monto. */
function ExpenseInlineForm({
  period,
  categories,
}: {
  period: string;
  categories: ExpenseCategory[];
}) {
  const { saveExpense } = useExpenseActions();
  const active = categories.filter((c) => c.active);
  const [month, setMonth] = useState(period);
  const [categoryId, setCategoryId] = useState(active[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("");
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>("unico");
  const [saving, setSaving] = useState(false);

  const add = async () => {
    const value = parseAmount(amount);
    const category = categoryId || active[0]?.id;
    if (!category) return toast.error("Creá una categoría primero.");
    if (description.trim().length < 2) return toast.error("Ingresá una descripción.");
    if (value == null) return toast.error("Ingresá un monto mayor a cero.");
    setSaving(true);
    try {
      await saveExpense({
        period: month,
        categoryId: category,
        description: description.trim(),
        detail: detail.trim(),
        amount: value,
        recurrence,
      });
      toast.success("Gasto cargado");
      setDescription("");
      setDetail("");
      setAmount("");
    } catch (e) {
      toast.error(userMessage(e, "No se pudo cargar el gasto."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ChartCard
      className="mb-4"
      title="Cargar gasto"
      hint={
        <span className="flex flex-wrap items-center gap-2">
          Sueldos, honorarios, infraestructura, impuestos propios… Se restan de las comisiones.
          <a href="#categorias" className="fin-btn ghost !px-2.5 !py-1 !text-[11px] no-underline">
            <Tags size={12} /> Administrar categorías
          </a>
        </span>
      }
    >
      <div className="fin-form">
        <div>
          <label htmlFor="fin-g-mes">Mes</label>
          <input
            id="fin-g-mes"
            type="month"
            className="fin-input"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fin-g-cat">Categoría</label>
          <select
            id="fin-g-cat"
            className="fin-input"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="fin-g-desc">Descripción</label>
          <input
            id="fin-g-desc"
            className="fin-input"
            maxLength={200}
            placeholder="Ej.: Honorarios contador"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fin-g-det">Detalle</label>
          <input
            id="fin-g-det"
            className="fin-input"
            maxLength={1000}
            placeholder="Opcional"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fin-g-monto">Monto ($)</label>
          <input
            id="fin-g-monto"
            className="fin-input text-right"
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fin-g-rec">Frecuencia</label>
          <select
            id="fin-g-rec"
            className="fin-input"
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}
          >
            {(Object.keys(RECURRENCE_TEXT) as ExpenseRecurrence[]).map((k) => (
              <option key={k} value={k}>
                {RECURRENCE_TEXT[k]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <button
            type="button"
            className="fin-btn w-full justify-center"
            disabled={saving}
            onClick={() => void add()}
          >
            <Plus size={14} /> Agregar
          </button>
        </div>
      </div>
    </ChartCard>
  );
}
