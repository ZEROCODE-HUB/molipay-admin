import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { userMessage } from "@/shared/lib/errors";
import { formatMoney } from "@/shared/lib/format";
import { useExpenseActions } from "../finance.hooks";
import type { Expense, ExpenseCategory } from "../finance.types";
import { ChartCard, FinBadge, FinTable } from "@/shared/ui/dashboard-kit";

type Draft = { id?: string; name: string; description: string };

/**
 * Categorias de gastos parametrizables (tabla expense_categories): agregar,
 * renombrar, describir y activar/desactivar. Una desactivada no aparece al cargar
 * gastos, pero sus gastos viejos se conservan.
 */
export function CategoriesPanel({
  categories,
  expenses,
  year,
  canManage,
}: {
  categories: ExpenseCategory[];
  expenses: Expense[];
  year: number;
  canManage: boolean;
}) {
  const { saveCategory } = useExpenseActions();
  const [draft, setDraft] = useState<Draft>({ name: "", description: "" });
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const usage = new Map<string, { count: number; total: number }>();
  for (const e of expenses) {
    const u = usage.get(e.categoryId) ?? { count: 0, total: 0 };
    usage.set(e.categoryId, { count: u.count + 1, total: u.total + e.amount });
  }

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(userMessage(e, "No se pudo guardar la categoría."));
    } finally {
      setBusy(false);
    }
  };

  const valid = (d: Draft) => d.name.trim().length >= 2;

  return (
    <section id="categorias" className="scroll-mt-20">
      <ChartCard
        flush
        title="Categorías de gastos"
        hint="Parametrizables: sumá las que necesites (ej.: Seguros, Balance anual, Anticipo de ganancias)"
      >
        {canManage && (
          <div className="fin-form px-5 pb-4">
            <div>
              <label htmlFor="fin-cat-nombre">Nueva categoría</label>
              <input
                id="fin-cat-nombre"
                className="fin-input"
                maxLength={80}
                placeholder="Nombre"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="fin-cat-desc">Descripción</label>
              <input
                id="fin-cat-desc"
                className="fin-input"
                maxLength={200}
                placeholder="Opcional: qué incluye"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </div>
            <div>
              <button
                type="button"
                className="fin-btn w-full justify-center"
                disabled={busy || !valid(draft)}
                onClick={() =>
                  void run(async () => {
                    await saveCategory({
                      name: draft.name.trim(),
                      description: draft.description.trim() || null,
                    });
                    setDraft({ name: "", description: "" });
                  }, "Categoría agregada")
                }
              >
                <Plus size={14} /> Agregar categoría
              </button>
            </div>
          </div>
        )}
        <FinTable>
          <thead>
            <tr>
              <th>Categoría</th>
              <th className="left">Descripción</th>
              <th>Gastos {year}</th>
              <th>Total {year}</th>
              <th>Estado</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => {
              const u = usage.get(c.id);
              const isEditing = editing?.id === c.id;
              return (
                <tr key={c.id}>
                  <td>
                    {isEditing ? (
                      <input
                        className="fin-input w-full"
                        maxLength={80}
                        value={editing.name}
                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      />
                    ) : (
                      <b className={c.active ? "" : "text-[color:var(--fin-mut)] line-through"}>
                        {c.name}
                      </b>
                    )}
                  </td>
                  <td className="left wrap">
                    {isEditing ? (
                      <input
                        className="fin-input w-full"
                        maxLength={200}
                        value={editing.description}
                        onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                      />
                    ) : (
                      <span className="text-[color:var(--fin-mut)]">{c.description ?? "—"}</span>
                    )}
                  </td>
                  <td>{u?.count ?? 0}</td>
                  <td>{formatMoney(u?.total ?? 0)}</td>
                  <td>
                    {c.active ? (
                      <FinBadge tone="ok">ACTIVA</FinBadge>
                    ) : (
                      <FinBadge tone="mut">INACTIVA</FinBadge>
                    )}
                  </td>
                  {canManage && (
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              aria-label="Guardar"
                              disabled={busy || !valid(editing)}
                              className="rounded p-1 text-[color:var(--fin-ok)] hover:bg-[color:var(--fin-hover)]"
                              onClick={() =>
                                void run(async () => {
                                  await saveCategory({
                                    id: c.id,
                                    name: editing.name.trim(),
                                    description: editing.description.trim() || null,
                                  });
                                  setEditing(null);
                                }, "Categoría actualizada")
                              }
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancelar"
                              className="rounded p-1 text-[color:var(--fin-mut)] hover:bg-[color:var(--fin-hover)]"
                              onClick={() => setEditing(null)}
                            >
                              <X size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label="Editar"
                              className="rounded p-1 text-[color:var(--fin-mut)] hover:bg-[color:var(--fin-hover)]"
                              onClick={() =>
                                setEditing({
                                  id: c.id,
                                  name: c.name,
                                  description: c.description ?? "",
                                })
                              }
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="fin-btn ghost !px-2.5 !py-1 !text-[11px]"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    saveCategory({
                                      id: c.id,
                                      name: c.name,
                                      description: c.description,
                                      active: !c.active,
                                    }),
                                  c.active ? "Categoría desactivada" : "Categoría activada",
                                )
                              }
                            >
                              {c.active ? "Desactivar" : "Activar"}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </FinTable>
      </ChartCard>
    </section>
  );
}
