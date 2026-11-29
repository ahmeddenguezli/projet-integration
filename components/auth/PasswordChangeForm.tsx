"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function PasswordChangeForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json() as { error?: string; role?: string };
      if (!response.ok) {
        setError(result.error ?? "Le changement de mot de passe a échoué.");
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

  return (
    <form className="mt-6 flex flex-col gap-4" onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Nouveau mot de passe
        <input
          required
          minLength={10}
          maxLength={128}
          autoComplete="new-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]"
        />
      </label>
      <p className="-mt-2 text-[11px] text-[#738099]">10 caractères minimum, avec une minuscule, une majuscule et un chiffre.</p>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Confirmer le mot de passe
        <input
          required
          minLength={10}
          maxLength={128}
          autoComplete="new-password"
          type="password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          className="h-11 rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]"
        />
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
