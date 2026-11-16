import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Download, Loader2, Upload } from "lucide-react";
import {
  QK_REGISTRIES,
  generateRegistryDemo,
  listRegistriesIibb,
} from "@/features/taxes/iibb-registry.supabase";
import { userMessage } from "@/shared/lib/errors";
import { BtnOutline, BtnPrimary } from "@/shared/ui/button";
// Normalizacion retroactiva desactivada por ahora: se abria desde aca.
// import { NormalizationIibbDialog } from "@/features/taxes/components/iibb-normalization";
import { n } from "@/features/taxes/iibb-registry.rules";
import { download as downloadBlob, latin1, monthEnCurso } from "@/features/taxes/tax-reports.rules";
import { TarjetaAction } from "./iibb-registry-parts";
import { RegistriesIibbTable } from "./iibb-registry";

/**
 * Gestion de padrones: cargar el padron SIRCUPA del mes y las cargas hechas.
 */
export function RegistriesManagement({
  puedeEditar: canEdit,
  onCargar,
}: {
  puedeEditar: boolean;
  onCargar: () => void;
}) {
  const [generatingDemo, setGeneratingDemo] = useState(false);
  const period = monthEnCurso();
  const registries = useQuery({ queryKey: QK_REGISTRIES, queryFn: listRegistriesIibb });
  const missing =
    registries.isSuccess &&
    !registries.data.some(
      (r) =>
        r.estado === "Vigente" && r.periodo === period && (r.organismo ?? "SIRCUPA") === "SIRCUPA",
    );

  // Padron de prueba con los clientes cargados: se descarga y se vuelve a subir.
  const downloadDemo = async () => {
    setGeneratingDemo(true);
    try {
      const d = await generateRegistryDemo();
      if (d.incluidos === 0) {
        toast.error("Ningún cliente tiene un CUIT de 11 dígitos.");
        return;
      }
      downloadBlob(
        `padron-prueba-sircupa-${d.periodo}.txt`,
        new Blob([latin1(d.txt)], { type: "text/plain;charset=iso-8859-1" }),
      );
      toast.success(
        `Padrón de prueba ${d.periodo}: ${n(d.incluidos)} CUIT` +
          (d.sinVerificador > 0 ? ` (${n(d.sinVerificador)} sin dígito verificador válido)` : "") +
          "." +
          (d.omitidos > 0
            ? ` ${n(d.omitidos)} cliente(s) sin CUIT de 11 dígitos quedaron afuera.`
            : "") +
          " Subilo con «Cargar padrón» como archivo de prueba.",
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setGeneratingDemo(false);
    }
  };

  return (
    <>
      <div className="mb-4">
        <h3 className="font-display font-semibold text-base">Gestión de padrones</h3>
        <p className="text-sm text-muted-foreground">
          Un padrón por mes: de él salen la alícuota y el CRC de cada CUIT
        </p>
      </div>

      {missing && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          <AlertTriangle size={16} className="shrink-0" />
          Falta el padrón SIRCUPA de {period}: sin él las retenciones y el reporte no tienen
          alícuota ni CRC.
        </div>
      )}

      <div className="mb-6">
        <TarjetaAction
          titulo="Cargar padrón"
          texto="Subí el padrón SIRCUPA del mes (.txt, hasta 100 MB) y seguí el procesamiento en tiempo real."
        >
          <div className="flex flex-wrap items-center gap-2">
            <BtnPrimary onClick={onCargar} disabled={!canEdit}>
              <Upload size={14} /> Cargar padrón
            </BtnPrimary>
            <BtnOutline
              onClick={downloadDemo}
              disabled={generatingDemo}
              title="Arma un padrón SIRCUPA con los CUIT de los clientes cargados, vigente este mes, para probar la carga"
            >
              {generatingDemo ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Download size={14} />
              )}
              Padrón de prueba
            </BtnOutline>
          </div>
        </TarjetaAction>
      </div>

      <div className="border-t pt-4">
        <h4 className="mb-3 text-sm font-semibold">Padrones cargados</h4>
        <RegistriesIibbTable
          puedeEditar={canEdit}
          vacio="Todavía no cargaste padrones. Al cargar uno, aparece acá."
        />
      </div>
    </>
  );
}
