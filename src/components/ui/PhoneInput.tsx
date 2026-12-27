"use client";

import { ComponentProps, useState } from "react";
import { isValidPhone, PHONE_INVALID_MESSAGE } from "@/lib/phone";
import Input from "./Input";

type PhoneInputProps = Omit<ComponentProps<typeof Input>, "type" | "value"> & { readonly value: string };

/**
 * Champ téléphone : `Input` de type `tel`, qui signale un numéro incohérent (`isValidPhone`,
 * `@/lib/phone`) une fois le champ quitté. Une erreur passée par le formulaire l'emporte. Le
 * formulaire garde la vérification bloquante à l'envoi ; le serveur revérifie toujours.
 */
export default function PhoneInput({ value, error, onBlur, hint, ...props }: Readonly<PhoneInputProps>) {
  const [left, setLeft] = useState(false);
  const shownError = error ?? (left && value.trim() && !isValidPhone(value) ? PHONE_INVALID_MESSAGE : undefined);

  return (
    <Input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={value}
      error={shownError}
      hint={hint ?? "Pour un numéro étranger, commencez par l'indicatif (ex. +225)."}
      onBlur={(e) => {
        setLeft(true);
        onBlur?.(e);
      }}
      {...props}
    />
  );
}
