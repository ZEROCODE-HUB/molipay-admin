import { createFileRoute } from "@tanstack/react-router";
import { IibbPage } from "@/features/taxes/components/iibb-page";

export const Route = createFileRoute("/admin/comercios/impuestos/ingresos-brutos/")({
  head: () => ({ meta: [{ title: "Ingresos Brutos — Admin — Moli" }] }),
  component: IibbPage,
});
