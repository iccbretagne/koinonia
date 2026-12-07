"use client";

import { useState } from "react";
import Link from "next/link";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import { useBookshopApi } from "../../_components/useBookshopApi";

export default function ApproveButton({ token, caisseHref }: { readonly token: string; readonly caisseHref: string }) {
  const { call, busy } = useBookshopApi();
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <Alert tone="success" title="C'est confirmé.">
        L&apos;ordinateur de la caisse s&apos;ouvre sous votre compte dans quelques secondes. Vous pouvez ranger votre téléphone.{" "}
        <Link href={caisseHref} className="underline">
          Retour à la librairie
        </Link>
      </Alert>
    );
  }
  return (
    <Button variant="primary" disabled={busy} onClick={async () => setDone(!!(await call("/api/bookshop/quick-login/approve", { method: "POST", json: { token } })))}>
      {busy ? "Confirmation…" : "Confirmer : prendre la caisse"}
    </Button>
  );
}
