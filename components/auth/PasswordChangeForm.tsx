"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { focusFirstInvalid, readFailure, validateForm, type FieldErrors } from "@/lib/form-validation";

const inputBase = "h-11 rounded-lg border px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]";

function passwordRuleError(password: string) {
  if (password.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  if (!/[a-z]/.test(password)) return "Ajoutez une lettre minuscule.";
  if (!/[A-Z]/.test(password)) return "Ajoutez une lettre majuscule.";
  if (!/[0-9]/.test(password)) return "Ajoutez un chiffre.";
  return null;
}

export function PasswordChangeForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  function clear(name: string) {
    setFieldErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");

    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");

    const clientErrors = validateForm(form);
    if (!clientErrors.password) {
      const rule = passwordRuleError(password);
      if (rule) clientErrors.password = rule;
    }
    if (!clientErrors.confirmation && password !== confirmation) {
      clientErrors.confirmation = "Les deux mots de passe ne correspondent pas.";
    }
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      focusFirstInvalid(form, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string; role?: string };
      if (!response.ok) {
        const failure = readFailure(result, "Le changement de mot de passe a échoué.");
        setFieldErrors(failure.fields);
        setError(failure.message);
        if (Object.keys(failure.fields).length) focusFirstInvalid(form, Object.keys(failure.fields));
        return;
      }

      const homeByRole: Record<string, string> = {
        STUDENT: "/",
        PROFESSOR: "/professeur",
        DEPARTMENT_HEAD: "/chef-departement",
        DIRECTOR: "/directeur",
      };
      router.replace(homeByRole[result.role ?? ""] ?? "/");
      router.refresh();
    } catch {
      setError("Le serveur est momentanément indisponible.");
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: "password" | "confirmation") => ({
    "aria-invalid": fieldErrors[name] ? (true as const) : undefined,
    "aria-describedby": fieldErrors[name] ? `pwd-error-${name}` : undefined,
    className: `${inputBase} ${fieldErrors[name] ? "border-[#d9534f] bg-[#fffafa]" : "border-[#e5e9f1]"}`,
    onChange: () => clear(name),
  });
  const message = (name: string) =>
    fieldErrors[name] ? (
      <span id={`pwd-error-${name}`} role="alert" className="text-[11px] font-normal text-[#a33c36]">{fieldErrors[name]}</span>
    ) : null;

  return (
    <form noValidate className="mt-6 flex flex-col gap-4" onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Nouveau mot de passe
        <input name="password" required maxLength={128} autoComplete="new-password" type="password" {...field("password")} />
        {message("password")}
      </label>
      <p className="-mt-2 text-[11px] text-[#738099]">10 caractères minimum, avec une minuscule, une majuscule et un chiffre.</p>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Confirmer le mot de passe
        <input name="confirmation" required maxLength={128} autoComplete="new-password" type="password" {...field("confirmation")} />
        {message("confirmation")}
      </label>
      {error ? <p role="alert" className="rounded-lg bg-[#fff0ef] p-3 text-[12px] text-[#a33c36]">{error}</p> : null}
      <button
        type="submit"
        disabled={submitting}
        className="mt-1 h-11 rounded-lg bg-[#4a55d4] text-[13px] font-semibold text-white hover:bg-[#3f49bd] disabled:cursor-wait disabled:opacity-70"
      >
        {submitting ? "Mise à jour…" : "Définir mon mot de passe"}
      </button>
    </form>
  );
}
