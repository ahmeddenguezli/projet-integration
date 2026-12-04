"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { focusFirstInvalid, readFailure, validateForm, type FieldErrors } from "@/lib/form-validation";

const inputBase = "h-11 rounded-lg border px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4]";

export function LoginForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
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

    const clientErrors = validateForm(form);
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      focusFirstInvalid(form, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    const data = new FormData(form);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? "").trim(),
          password: String(data.get("password") ?? ""),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        user?: { mustChangePassword?: boolean };
      };

      if (!response.ok) {
        const failure = readFailure(result, "La connexion a échoué.");
        setFieldErrors(failure.fields);
        setError(failure.message);
        if (Object.keys(failure.fields).length) focusFirstInvalid(form, Object.keys(failure.fields));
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

  const field = (name: "email" | "password") => ({
    "aria-invalid": fieldErrors[name] ? (true as const) : undefined,
    "aria-describedby": fieldErrors[name] ? `login-error-${name}` : undefined,
    className: `${inputBase} ${fieldErrors[name] ? "border-[#d9534f] bg-[#fffafa]" : "border-[#e5e9f1]"}`,
    onChange: () => clear(name),
  });
  const message = (name: string) =>
    fieldErrors[name] ? (
      <span id={`login-error-${name}`} role="alert" className="text-[11px] font-normal text-[#a33c36]">{fieldErrors[name]}</span>
    ) : null;

  return (
    <form ref={formRef} noValidate className="mt-7 flex flex-col gap-4" onSubmit={submit}>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Adresse e-mail
        <input name="email" required autoComplete="username" type="email" maxLength={320} {...field("email")} />
        {message("email")}
      </label>
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
        Mot de passe
        <input name="password" required autoComplete="current-password" type="password" maxLength={128} {...field("password")} />
        {message("password")}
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
