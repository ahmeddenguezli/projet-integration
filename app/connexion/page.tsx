import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { LoginForm } from "@/components/auth/LoginForm";

export const instant = false;

export default async function LoginPage() {
  if (await getCurrentSession()) redirect("/");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-10">
      <section className="w-full max-w-[420px] rounded-2xl border border-[#e5e9f1] bg-white p-7 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4a55d4]">ISET DE RADÈS</p>
        <h1 className="mt-2 text-[26px] font-bold text-[#152449]">Connexion à ISET Space</h1>
        <p className="mt-2 text-[13px] leading-6 text-[#738099]">
          Accédez à votre espace étudiant, enseignant ou administration.
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
