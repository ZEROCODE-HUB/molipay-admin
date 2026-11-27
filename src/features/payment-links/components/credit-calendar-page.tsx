import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, List } from "lucide-react";
import { saveSelection } from "@/features/payment-links/credits.supabase";
import { MerchantPicker } from "@/features/payment-links/components/credits-common";
import { BatchBreakdown } from "@/features/payment-links/components/batch-breakdown";
import { PermissionGuard } from "@/features/rbac/access-gate";
import { ViewSwitch } from "@/shared/ui/dashboard-kit";
import { BatchesDelDay } from "./batches-del-day";
import { CreditAgenda } from "./credit-agenda";
import { CreditCalendarMonth } from "./credit-calendar-month";

type View = "lista" | "mes";

/**
 * Calendario de acreditaciones: lista por fecha (como Mercado Pago, pedido de
 * Mailen) o grilla mensual. El selector de vista queda siempre arriba a la derecha.
 */
export function CreditCalendarPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("lista");
  const [merchant, setMerchant] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<string | null>(null);

  const merchantFilter = <MerchantPicker value={merchant} onChange={(id) => setMerchant(id)} />;

  return (
    <PermissionGuard recurso="comercios">
      <div className="fin">
        <header className="fin-top">
          <div>
            <h1>Calendario de acreditaciones</h1>
            <div className="fin-sub">
              Por fecha y por cliente: cuánto se espera cobrar, cuánto llegó en el archivo de Payway
              y cuánto ya se acreditó
            </div>
          </div>
          <ViewSwitch<View>
            value={view}
            onChange={setView}
            options={[
              { key: "lista", label: "Lista por fecha", icon: List },
              { key: "mes", label: "Calendario mensual", icon: CalendarDays },
            ]}
          />
        </header>

        <div key={view} className="fin-view">
          {view === "lista" ? (
            <CreditAgenda
              merchant={merchant}
              merchantFilter={merchantFilter}
              onOpenDay={setDay}
              onOpenBatch={setBreakdown}
            />
          ) : (
            <CreditCalendarMonth
              merchant={merchant}
              merchantFilter={merchantFilter}
              day={day}
              onSelectDay={setDay}
            />
          )}
        </div>
      </div>

      {day && (
        <BatchesDelDay
          f={day}
          comercio={merchant}
          onClose={() => setDay(null)}
          onApertura={setBreakdown}
          onEjecutar={(ids) => {
            saveSelection(ids);
            void navigate({ to: "/admin/comercios/link-pago/ejecucion" });
          }}
        />
      )}
      <div className="relative z-[80]">
        <BatchBreakdown loteId={breakdown} onClose={() => setBreakdown(null)} />
      </div>
    </PermissionGuard>
  );
}
