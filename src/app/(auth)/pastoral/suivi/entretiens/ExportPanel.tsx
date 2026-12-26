"use client";

import { useId, useState } from "react";
import { Download } from "lucide-react";
import { Input, RadioGroup, buttonClasses } from "@/components/ui";

/**
 * Export PDF du carnet (spec 105) : une ou plusieurs personnes, période facultative ; à partir
 * de deux personnes, un PDF unique ou une archive d'un PDF par personne.
 */
export default function ExportPanel({
  churchId,
  contactIds,
}: Readonly<{ churchId: string; contactIds: string[] }>) {
  const uid = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [format, setFormat] = useState<"pdf" | "zip">("pdf");
  const several = contactIds.length > 1;
  const invalid = !!from && !!to && from > to;

  const params = new URLSearchParams({ churchId, contactIds: contactIds.join(",") });
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (several) params.set("format", format);
  const href = `/api/care/notebook/export?${params.toString()}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input id={`${uid}-from`} type="date" label="Du (facultatif)" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input
          id={`${uid}-to`}
          type="date"
          label="Au (facultatif)"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          error={invalid ? "La fin précède le début." : undefined}
        />
      </div>
      {several && (
        <RadioGroup
          legend="Fichier"
          variant="chips"
          value={format}
          onChange={setFormat}
          options={[
            { value: "pdf", label: "Un seul PDF" },
            { value: "zip", label: "Un PDF par personne (ZIP)" },
          ]}
        />
      )}
      <div>
        {invalid || contactIds.length === 0 ? (
          <span className={`${buttonClasses("primary", "sm")} pointer-events-none opacity-45`} aria-disabled="true">
            <Download aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Exporter
          </span>
        ) : (
          <a href={href} className={buttonClasses("primary", "sm")} download>
            <Download aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Exporter {several ? `${contactIds.length} personnes` : ""}
          </a>
        )}
      </div>
    </div>
  );
}
