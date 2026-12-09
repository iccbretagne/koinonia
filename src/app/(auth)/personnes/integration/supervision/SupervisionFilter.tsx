"use client";

import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui";

const OPTIONS = [
  { value: "tous", label: "Tous" },
  { value: "en-retard", label: "En retard" },
  { value: "sans-berger", label: "Sans berger" },
  { value: "msdp-en-attente", label: "MSDP en attente" },
];

export default function SupervisionFilter({ value }: { readonly value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <SegmentedControl label="Filtrer" value={value} options={OPTIONS} onChange={(v) => router.replace(`${pathname}?filtre=${v}`)} />
  );
}
