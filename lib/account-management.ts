import { randomBytes } from "node:crypto";
import { Role, type Prisma, type User } from "@prisma/client";
import nodemailer from "nodemailer";
import { ApiError, fieldError } from "@/lib/api-response";
import { canCreateAccountRole } from "@/lib/authorization";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { assertClassHasAvailableSeat } from "@/lib/academic-class";

export type ManagedAccountInput = {
  name: string;
  email?: string;
  role: Role;
  departmentId?: string;
  studentNumber?: string;
  staffNumber?: string;
  phone?: string;
  address?: string;
  academicClassId?: string;
  specialtyId?: string;
  groupId?: string;
  courseCodes?: string[];
};

export function generateTemporaryPassword() {
  return `${randomBytes(12).toString("base64url")}aA7!`;
}

function emailLocalPart(name: string) {
  const normalized = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  return normalized || `compte.${randomBytes(4).toString("hex")}`;
}

export async function resolveInstitutionalEmail(
  transaction: Prisma.TransactionClient,
  name: string,
  email?: string,
) {
  const requested = email?.trim().toLocaleLowerCase("en-US");
  if (requested) {
    const existing = await transaction.user.findUnique({ where: { email: requested }, select: { id: true } });
    if (existing) throw fieldError(409, "email", "Cette adresse e-mail est déjà utilisée.");
    return requested;
  }

  const domain = (process.env.INSTITUTIONAL_EMAIL_DOMAIN ?? "iset.rnu.tn")
    .trim()
    .toLocaleLowerCase("en-US");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    throw new ApiError(500, "Le domaine institutionnel des e-mails est mal configuré.");
  }
  const base = emailLocalPart(name);
  for (let suffix = 0; suffix < 1000; suffix += 1) {
    const candidate = `${base}${suffix ? suffix + 1 : ""}@${domain}`;
    const existing = await transaction.user.findUnique({ where: { email: candidate }, select: { id: true } });
    if (!existing) return candidate;
  }
  throw fieldError(409, "email", "Impossible de générer une adresse institutionnelle unique : saisissez une adresse e-mail.");
}

export async function createManagedAccount(
  transaction: Prisma.TransactionClient,
  actor: { id: string; role: Role; departmentId: string | null },
  input: ManagedAccountInput,
) {
  if (!canCreateAccountRole(actor.role, input.role)) {
    throw new ApiError(403, "Vous ne pouvez pas créer ce type de compte.");
  }

  const departmentId = actor.role === Role.DEPARTMENT_HEAD ? actor.departmentId : input.departmentId;
  if (!departmentId) throw fieldError(400, "departmentId", "Choisissez le département du compte.");
  const department = await transaction.department.findUnique({
    where: { id: departmentId },
    select: { id: true, name: true, headId: true },
  });
  if (!department) throw fieldError(400, "departmentId", "Ce département n’existe pas.");
  if (input.role === Role.DEPARTMENT_HEAD && department.headId) {
    throw fieldError(409, "departmentId", "Ce département possède déjà un chef. Attribuez d’abord le poste depuis la gestion des départements.");
  }

  let academicClass: {
    id: string;
    specialtyId: string;
    yearLevel: number;
    capacity: number;
  } | null = null;
  let specialtyId = input.specialtyId || null;
  const groupId = input.groupId || null;

  if (input.role === Role.STUDENT) {
    if (input.academicClassId) {
      academicClass = await transaction.academicClass.findFirst({
        where: {
          id: input.academicClassId,
          specialty: { departmentId },
        },
        select: {
          id: true,
          specialtyId: true,
          yearLevel: true,
          capacity: true,
        },
      });
      if (!academicClass) throw fieldError(400, "academicClassId", "Cette classe n’appartient pas au département sélectionné.");
      if (specialtyId && specialtyId !== academicClass.specialtyId) {
        throw fieldError(400, "specialtyId", "Cette spécialité ne correspond pas à la classe sélectionnée.");
      }
      specialtyId = academicClass.specialtyId;
    }

    if (specialtyId) {
      const specialty = await transaction.specialty.findFirst({
        where: { id: specialtyId, departmentId },
        select: { id: true },
      });
      if (!specialty) throw fieldError(400, "specialtyId", "Cette spécialité n’appartient pas au département sélectionné.");
    }

    if (groupId) {
      const group = await transaction.studentGroup.findFirst({
        where: {
          id: groupId,
          academicClass: {
            ...(academicClass ? { id: academicClass.id } : {}),
            specialty: { departmentId },
          },
        },
        select: { id: true, code: true, academicClassId: true, academicClass: { select: { specialtyId: true } } },
      });
      if (!group || (academicClass && group.academicClassId !== academicClass.id)) {
        throw fieldError(400, "groupId", "Ce groupe n’appartient pas à la classe sélectionnée.");
      }
      if (specialtyId && specialtyId !== group.academicClass.specialtyId) {
        throw fieldError(400, "groupId", "Ce groupe ne correspond pas à la spécialité sélectionnée.");
      }
      if (!academicClass) {
        academicClass = await transaction.academicClass.findUnique({
          where: { id: group.academicClassId },
          select: {
            id: true,
            specialtyId: true,
            yearLevel: true,
            capacity: true,
          },
        });
        if (!academicClass) throw fieldError(400, "groupId", "La classe de ce groupe n’existe plus.");
        specialtyId = academicClass.specialtyId;
      }
    }
    if (academicClass) await assertClassHasAvailableSeat(transaction, academicClass.id);
  } else if (input.academicClassId || input.specialtyId || input.groupId) {
    const message = "Les affectations de classe et de groupe sont réservées aux étudiants.";
    throw new ApiError(400, message, {
      ...(input.academicClassId ? { academicClassId: message } : {}),
      ...(input.specialtyId ? { specialtyId: message } : {}),
      ...(input.groupId ? { groupId: message } : {}),
    });
  }

  const courseCodes = [...new Set(input.courseCodes ?? [])];
  if (input.role !== Role.PROFESSOR && courseCodes.length) {
    throw fieldError(400, "courseCodes", "Seuls les enseignants peuvent recevoir des affectations de cours.");
  }
  const courses = courseCodes.length
    ? await transaction.course.findMany({
        where: { code: { in: courseCodes }, departmentId },
        select: { id: true, code: true },
      })
    : [];
  if (courses.length !== courseCodes.length) {
    throw fieldError(400, "courseCodes", "Un ou plusieurs codes de cours sont invalides ou hors département.");
  }

  const email = await resolveInstitutionalEmail(transaction, input.name, input.email);
  const temporaryPassword = generateTemporaryPassword();
  const user = await transaction.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      role: input.role,
      departmentId,
      studentNumber: input.role === Role.STUDENT ? input.studentNumber?.trim() || null : null,
      staffNumber: input.role !== Role.STUDENT ? input.staffNumber?.trim() || null : null,
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      academicClassId: academicClass?.id ?? null,
      specialtyId,
      groupId,
      courseAssignments: courses.length
        ? { create: courses.map((course) => ({ course: { connect: { id: course.id } } })) }
        : undefined,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      departmentId: true,
      studentNumber: true,
      staffNumber: true,
    },
  });

  if (input.role === Role.DEPARTMENT_HEAD) {
    await transaction.department.update({
      where: { id: departmentId },
      data: { headId: user.id },
    });
  }
  await transaction.auditLog.create({
    data: {
      actorId: actor.id,
      action: "ACCOUNT_CREATED",
      resource: "USER",
      entityId: user.id,
      metadata: {
        email: user.email,
        role: user.role,
        departmentId,
      },
    },
  });

  return { user, temporaryPassword, departmentName: department.name };
}

export async function deliverTemporaryCredential(input: {
  email: string;
  name: string;
  password: string;
  departmentName: string;
}) {
  const smtpUrl = process.env.SMTP_URL;
  if (!smtpUrl) return false;
  const from = process.env.SMTP_FROM;
  if (!from) throw new Error("SMTP_FROM doit être défini lorsque SMTP_URL est configuré.");
  if (new URL(smtpUrl).protocol !== "smtps:") {
    throw new Error("SMTP_URL doit utiliser une connexion chiffrée smtps://.");
  }

  const transport = nodemailer.createTransport(smtpUrl);
  await transport.sendMail({
    from,
    to: input.email,
    subject: "Votre compte ISET Space",
    text: [
      `Bonjour ${input.name},`,
      "",
      `Votre compte ISET Space pour ${input.departmentName} est prêt.`,
      `Adresse e-mail : ${input.email}`,
      `Mot de passe temporaire : ${input.password}`,
      "",
      "Vous devrez choisir un nouveau mot de passe lors de votre première connexion.",
      process.env.APP_URL ?? "http://localhost:3000",
    ].join("\n"),
  });
  return true;
}

export async function auditCredentialDeliveryFailure(
  user: Pick<User, "id">,
  actorId: string,
) {
  await prisma.auditLog.create({
    data: {
      actorId,
      action: "CREDENTIAL_DELIVERY_FAILED",
      resource: "USER",
      entityId: user.id,
    },
  });
}
