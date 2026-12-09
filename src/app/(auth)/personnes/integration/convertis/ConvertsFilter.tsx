"use client";

import { usePathname, useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui";

const OPTIONS = [
  { value: "ouverts", label: "En cours" },
  { value: "a-affecter", label: "À affecter" },
  { value: "clos", label: "Terminés" },
  { value: "tous", label: "Tous" },
];

export default function ConvertsFilter({ value }: { readonly value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <SegmentedControl
      label="Filtrer les suivis"
      value={value}
      options={OPTIONS}
      onChange={(v) => router.replace(`${pathname}?filtre=${v}`)}
    />
  );
}
