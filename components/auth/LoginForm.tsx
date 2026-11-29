"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = (await response.json()) as {
        error?: string;
        user?: { mustChangePassword?: boolean };
      };

      if (!response.ok) {
        setError(result.error ?? "La connexion a échoué.");
        return;
      }

      router.replace(result.user?.mustChangePassword ? "/changer-mot-de-passe" : "/");
      router.refresh();
    } catch {
      setError("Le serveur est momentanément indisponible.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="mt-7 flex flex-col gap-4" onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Adresse e-mail
        <input
          required
          autoComplete="username"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Mot de passe
        <input
          required
          autoComplete="current-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]"
        />
      </label>
      {error ? (
        <p role="alert" className="rounded-lg bg-[#fff0ef] p-3 text-[12px] text-[#a33c36]">{error}</p>
      ) : null}
      <button
        type="submit"
        disabled={submitting}
        className="mt-1 h-11 rounded-lg bg-[#4a55d4] text-[13px] font-semibold text-white hover:bg-[#3f49bd] disabled:cursor-wait disabled:opacity-70"
      >
        {submitting ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
