import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

/** Copia un texto al portapapeles (API keys). Avisa si el navegador no lo permite. */
export function CopyButton({ value, label = "API key" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("sin portapapeles");
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copiada`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("No se pudo copiar. Seleccioná el texto y copialo a mano.");
    }
  };
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void copy();
      }}
      aria-label={`Copiar ${label}`}
      title={`Copiar ${label}`}
      className="inline-grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
    >
      {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
    </button>
  );
}

/** API key en monoespaciado con su boton de copiar. */
export function ApiKeyValue({ value, short = false }: { value: string; short?: boolean }) {
  const shown = short && value.length > 22 ? `${value.slice(0, 14)}…${value.slice(-4)}` : value;
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <code className="truncate font-mono text-xs" title={value}>
        {shown}
      </code>
      <CopyButton value={value} />
    </span>
  );
}
