import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/components/auth/PasswordChangeForm";
import { getSessionForPasswordChange } from "@/lib/auth";

export const instant = false;

export default async function ChangePasswordPage() {
  const session = await getSessionForPasswordChange();
  if (!session) redirect("/connexion");
  if (!session.user.mustChangePassword) redirect("/");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-10">
      <section className="w-full max-w-[440px] rounded-2xl border border-[#e5e9f1] bg-white p-7 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4a55d4]">ISET DE RADÈS</p>
        <h1 className="mt-2 text-[26px] font-bold text-[#152449]">Sécurisez votre compte</h1>
        <p className="mt-2 text-[13px] leading-6 text-[#738099]">
          Bonjour {session.user.name}, choisissez un mot de passe personnel avant de continuer.
        </p>
        <PasswordChangeForm />
      </section>
    </main>
  );
}
