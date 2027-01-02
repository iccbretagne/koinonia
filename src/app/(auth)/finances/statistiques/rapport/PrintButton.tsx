"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui";

/** Impression ou « Enregistrer en PDF » du navigateur. */
export default function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden="true" /> Imprimer ou enregistrer en PDF
    </Button>
  );
}
