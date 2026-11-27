import { useState } from "react";
import { toast } from "sonner";
import { userMessage } from "@/shared/lib/errors";
import { FormDialog } from "@/shared/ui/form-dialog";
import { Input, Label, Select } from "@/shared/ui/form-controls";
import { useExpenseActions } from "../finance.hooks";
import type { Expense, ExpenseCategory, ExpenseRecurrence } from "../finance.types";

const RECURRENCE_LABEL: Record<ExpenseRecurrence, string> = {
  unico: "Único (una vez)",
  mensual: "Mensual",
  anual: "Anual",
};

/** "1.500,50" o "1500.50" -> 1500.5 (null si no es un monto valido). */
function parseAmount(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Alta o edicion de un gasto: mes, categoria, descripcion, detalle y monto. */
export function ExpenseFormDialog({
  open,
  onClose,
  expense,
  defaultPeriod,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  expense: Expense | null;
  defaultPeriod: string;
  categories: ExpenseCategory[];
}) {
  const { saveExpense } = useExpenseActions();
  const active = categories.filter((c) => c.active || c.id === expense?.categoryId);
  const [period, setPeriod] = useState(expense?.period ?? defaultPeriod);
  const [categoryId, setCategoryId] = useState(expense?.categoryId ?? active[0]?.id ?? "");
  const [description, setDescription] = useState(expense?.description ?? "");
  const [detail, setDetail] = useState(expense?.detail ?? "");
  const [amount, setAmount] = useState(expense ? expense.amount.toFixed(2).replace(".", ",") : "");
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>(expense?.recurrence ?? "unico");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const value = parseAmount(amount);
    if (!categoryId) return setError("Elegí una categoría.");
    if (description.trim().length < 2) return setError("Ingresá una descripción.");
    if (value == null) return setError("Ingresá un monto mayor a cero.");
    setError(null);
    setSaving(true);
    try {
      await saveExpense({
        id: expense?.id,
        period,
        categoryId,
        description: description.trim(),
        detail: detail.trim(),
        amount: value,
        recurrence,
      });
      toast.success(expense ? "Gasto actualizado" : "Gasto cargado");
      onClose();
    } catch (e) {
      setError(userMessage(e, "No se pudo guardar el gasto."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={expense ? "Editar gasto" : "Cargar gasto"}
      description="Se descuenta de las comisiones del mes para calcular la rentabilidad."
      submitLabel={expense ? "Guardar" : "Agregar"}
      onSubmit={() => void submit()}
      isSubmitting={saving}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="g-mes">Mes</Label>
          <Input
            id="g-mes"
            type="month"
            value={period}
            onChange={(e) => e.target.value && setPeriod(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="g-cat">Categoría</Label>
          <Select id="g-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="g-desc">Descripción</Label>
        <Input
          id="g-desc"
          value={description}
          maxLength={200}
          placeholder="Ej.: Honorarios del contador"
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="g-det">Detalle (opcional)</Label>
        <textarea
          id="g-det"
          value={detail}
          maxLength={1000}
          placeholder="Ej.: factura B 0003-00001234, balance anual"
          onChange={(e) => setDetail(e.target.value)}
          className="h-20 w-full resize-none rounded-md border bg-card px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="g-monto">Monto ($)</Label>
          <Input
            id="g-monto"
            inputMode="decimal"
            placeholder="0,00"
            className="text-right font-mono tabular-nums"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="g-rec">Frecuencia</Label>
          <Select
            id="g-rec"
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}
          >
            {(Object.keys(RECURRENCE_LABEL) as ExpenseRecurrence[]).map((r) => (
              <option key={r} value={r}>
                {RECURRENCE_LABEL[r]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </FormDialog>
  );
}
