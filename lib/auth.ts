import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createOpaqueSessionToken, hashSessionToken } from "@/lib/security";

export const SESSION_COOKIE = "iset_space_session";
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export type AuthenticatedSession = NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>;

export async function createSession(userId: string) {
  const token = createOpaqueSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: { userId, tokenHash: hashSessionToken(token), expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

async function loadCurrentSession(allowPasswordChange: boolean) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: {
        include: {
          department: true,
          headedDepartment: true,
          specialty: true,
          academicClass: true,
          studentGroup: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    cookieStore.delete(SESSION_COOKIE);
    return null;
  }
  if (!session.user.isActive) {
    await prisma.session.deleteMany({ where: { userId: session.userId } });
    cookieStore.delete(SESSION_COOKIE);
    return null;
  }
  if (session.user.mustChangePassword && !allowPasswordChange) return null;

  return session;
}

export function getCurrentSession() {
  return loadCurrentSession(false);
}

export function getSessionForPasswordChange() {
  return loadCurrentSession(true);
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) redirect("/connexion");
  return session;
}

export function hasRole(session: AuthenticatedSession, ...roles: Role[]) {
  return roles.includes(session.user.role);
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(token) },
    });
  }
  cookieStore.delete(SESSION_COOKIE);
}
