import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { VALIDATION_SUMMARY, zodFieldErrors } from "@/lib/validation";

const credentialsSchema = z.object({
  email: z
    .string({ error: "L’adresse e-mail est obligatoire." })
    .trim()
    .min(1, "L’adresse e-mail est obligatoire.")
    .email("Adresse e-mail invalide (ex. nom@iset.rnu.tn).")
    .max(320, "L’adresse e-mail est trop longue (320 caractères maximum)."),
  password: z
    .string({ error: "Le mot de passe est obligatoire." })
    .min(1, "Le mot de passe est obligatoire.")
    .max(128, "Le mot de passe est trop long (128 caractères maximum)."),
});

const lockoutWindowMs = 15 * 60 * 1000;
const maxAttempts = 5;
const dummyHash = hashPassword("unmatched-iset-space-login");

export async function POST(request: Request) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: VALIDATION_SUMMARY, fields: zodFieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const email = parsed.data.email.toLocaleLowerCase("en-US");
  const key = createHash("sha256").update(email).digest("hex");
  const now = new Date();
  const attempt = await prisma.loginAttempt.findUnique({ where: { key } });

  if (attempt?.lockedUntil && attempt.lockedUntil > now) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      departmentId: true,
      passwordHash: true,
      isActive: true,
      mustChangePassword: true,
    },
  });
  const passwordMatches = await verifyPassword(
    parsed.data.password,
    user?.passwordHash ?? (await dummyHash),
  );

  if (!user || !user.isActive || !passwordMatches) {
    const windowExpired =
      !attempt || now.getTime() - attempt.windowStarted.getTime() >= lockoutWindowMs;
    const nextCount = windowExpired ? 1 : attempt.attempts + 1;
    const lockedUntil =
      nextCount >= maxAttempts ? new Date(now.getTime() + lockoutWindowMs) : null;

    await prisma.loginAttempt.upsert({
      where: { key },
      create: { key, attempts: nextCount, windowStarted: now, lockedUntil },
      update: {
        attempts: nextCount,
        windowStarted: windowExpired ? now : attempt.windowStarted,
        lockedUntil,
      },
    });

    return NextResponse.json(
      { error: "Adresse e-mail ou mot de passe invalide." },
      { status: 401 },
    );
  }

  await prisma.loginAttempt.deleteMany({ where: { key } });
  await createSession(user.id);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      departmentId: user.departmentId,
      mustChangePassword: user.mustChangePassword,
    },
  });
}
