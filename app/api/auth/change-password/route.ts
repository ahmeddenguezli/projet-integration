import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionForPasswordChange } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { VALIDATION_SUMMARY, zodFieldErrors } from "@/lib/validation";

const passwordSchema = z.object({
  password: z.string({ error: "Le mot de passe est obligatoire." })
    .min(10, "Le mot de passe doit contenir au moins 10 caractères.")
    .max(128, "Le mot de passe est trop long (128 caractères maximum).")
    .regex(/[a-z]/, "Ajoutez une lettre minuscule.")
    .regex(/[A-Z]/, "Ajoutez une lettre majuscule.")
    .regex(/[0-9]/, "Ajoutez un chiffre."),
});

export async function POST(request: Request) {
  const session = await getSessionForPasswordChange();
  if (!session) {
    return NextResponse.json({ error: "Session de changement de mot de passe invalide." }, { status: 401 });
  }
  if (!session.user.mustChangePassword) {
    return NextResponse.json({ error: "Aucun changement de mot de passe n’est requis." }, { status: 400 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: VALIDATION_SUMMARY, fields: zodFieldErrors(parsed.error) },
      { status: 400 },
    );
  }
  if (await verifyPassword(parsed.data.password, session.user.passwordHash)) {
    return NextResponse.json(
      {
        error: "Le nouveau mot de passe est refusé.",
        fields: { password: "Choisissez un mot de passe différent du mot de passe temporaire." },
      },
      { status: 400 },
    );
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash: await hashPassword(parsed.data.password), mustChangePassword: false },
    }),
    prisma.auditLog.create({
      data: {
        actorId: session.user.id,
        action: "PASSWORD_CHANGED",
        resource: "USER",
        entityId: session.user.id,
      },
    }),
  ]);
  return NextResponse.json({ role: session.user.role });
}
