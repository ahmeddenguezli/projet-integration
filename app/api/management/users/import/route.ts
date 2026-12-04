import { Role } from "@prisma/client";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import * as XLSX from "@e965/xlsx";
import { auditCredentialDeliveryFailure, createManagedAccount, deliverTemporaryCredential, type ManagedAccountInput } from "@/lib/account-management";
import { ApiError, apiErrorResponse, fieldError, jsonNotAuthenticated } from "@/lib/api-response";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

function normalizeHeader(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]/g, "");
}

function rowValue(row: Record<string, unknown>, ...headers: string[]) {
  const keys = new Map(Object.keys(row).map((key) => [normalizeHeader(key), key]));
  for (const header of headers) {
    const key = keys.get(normalizeHeader(header));
    const value = key ? row[key] : undefined;
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value).trim();
      if (text) return text;
    }
  }
  return undefined;
}

function splitList(value?: string) {
  return value ? value.split(/[;,|]/).map((part) => part.trim()).filter(Boolean) : [];
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/** Nom de la colonne du fichier correspondant à chaque champ du compte. */
const COLUMN_LABELS: Record<string, string> = {
  name: "nom",
  email: "email",
  studentNumber: "matricule",
  staffNumber: "matricule professionnel",
  phone: "telephone",
  address: "adresse",
  specialtyId: "specialite",
  academicClassId: "classe",
  groupId: "groupe",
  courseCodes: "codes cours",
  departmentId: "departement",
};

function importError(error: unknown): { column?: string; error: string } {
  if (error instanceof ApiError) {
    const field = error.fields ? Object.keys(error.fields)[0] : undefined;
    return { column: field ? COLUMN_LABELS[field] ?? field : undefined, error: error.message };
  }
  if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
    const meta = ("meta" in error && error.meta && typeof error.meta === "object" ? error.meta : {}) as {
      target?: unknown;
      driverAdapterError?: { cause?: { constraint?: { fields?: unknown } } };
    };
    const target = meta.target ?? meta.driverAdapterError?.cause?.constraint?.fields;
    const field = Array.isArray(target) ? String(target[0]) : typeof target === "string" ? target : undefined;
    return {
      column: field ? COLUMN_LABELS[field] ?? field : undefined,
      error: "Cette valeur est déjà utilisée par un autre compte.",
    };
  }
  return { error: "La ligne n’a pas pu être importée. Vérifiez ses informations et ses affectations." };
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return jsonNotAuthenticated();
    if (session.user.role !== Role.DIRECTOR && session.user.role !== Role.DEPARTMENT_HEAD) {
      throw new ApiError(403, "Vous ne pouvez pas importer de comptes.");
    }

    const form = await request.formData();
    const file = form.get("file");
    const roleValue = form.get("role");
    const departmentValue = form.get("departmentId");
    if (!(file instanceof File)) throw fieldError(400, "file", "Sélectionnez un fichier CSV ou Excel.");
    if (file.size === 0 || file.size > 2 * 1024 * 1024) {
      throw fieldError(400, "file", file.size === 0 ? "Le fichier est vide." : "Le fichier dépasse 2 Mo.");
    }
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      throw fieldError(400, "file", "Format non pris en charge. Utilisez un fichier CSV ou Excel.");
    }
    const role = roleValue === Role.STUDENT ? Role.STUDENT : roleValue === Role.PROFESSOR ? Role.PROFESSOR : null;
    if (!role) throw fieldError(400, "role", "L’import groupé accepte uniquement les étudiants ou les enseignants.");
    if (session.user.role === Role.DEPARTMENT_HEAD && role !== Role.STUDENT) {
      throw fieldError(403, "role", "Un chef de département ne peut importer que des étudiants.");
    }
    const departmentId = session.user.role === Role.DEPARTMENT_HEAD
      ? session.user.departmentId
      : typeof departmentValue === "string" ? departmentValue : null;
    if (!departmentId) throw fieldError(400, "departmentId", "Sélectionnez un département.");

    const workbook = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", sheetRows: 502 });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
    if (!firstSheet) throw new ApiError(400, "Le fichier ne contient aucune feuille lisible.");
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "", raw: false });
    if (rows.length === 0) throw new ApiError(400, "Le fichier ne contient aucune ligne à importer.");
    if (rows.length > 500) throw new ApiError(400, "L’import est limité à 500 comptes par fichier.");

    const imported: { row: number; name: string; email: string; role: Role; credentialDelivery: string }[] = [];
    const credentials: { row: number; name: string; email: string; temporaryPassword: string }[] = [];
    const errors: { row: number; name: string; column?: string; error: string }[] = [];

    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 2;
      const name = rowValue(row, "name", "nom", "nom complet", "fullname") ?? "";
      try {
        if (name.length < 2) throw fieldError(400, "name", "Nom complet manquant ou trop court (2 caractères minimum).");
        const specialtyValue = rowValue(row, "specialtyId", "specialiteid", "specialite", "specialtycode");
        const specialty = specialtyValue
          ? await prisma.specialty.findFirst({
              where: {
                departmentId,
                OR: [
                  ...(isUuid(specialtyValue) ? [{ id: specialtyValue }] : []),
                  { code: { equals: specialtyValue, mode: "insensitive" } },
                  { name: { equals: specialtyValue, mode: "insensitive" } },
                ],
              },
              select: { id: true },
            })
          : null;
        if (specialtyValue && !specialty) throw fieldError(400, "specialtyId", "Spécialité introuvable dans le département.");

        const classValue = rowValue(row, "academicClassId", "classeid", "classe", "classcode");
        const matchingClasses = classValue
          ? await prisma.academicClass.findMany({
              where: {
                OR: [
                  ...(isUuid(classValue) ? [{ id: classValue }] : []),
                  { code: { equals: classValue, mode: "insensitive" } },
                ],
                specialty: {
                  departmentId,
                  ...(specialty ? { id: specialty.id } : {}),
                },
              },
              orderBy: [{ academicYear: { isCurrent: "desc" } }, { yearLevel: "asc" }],
              select: { id: true },
              take: 2,
            })
          : [];
        if (matchingClasses.length > 1) {
          throw fieldError(400, "academicClassId", "La classe est ambiguë. Indiquez également le code ou le nom de la spécialité.");
        }
        const academicClass = matchingClasses[0] ?? null;
        if (classValue && !academicClass) throw fieldError(400, "academicClassId", "Classe introuvable dans le département.");

        const groupValue = rowValue(row, "groupId", "groupeid", "groupe", "groupcode");
        const matchingGroups = groupValue
          ? await prisma.studentGroup.findMany({
              where: {
                OR: [
                  ...(isUuid(groupValue) ? [{ id: groupValue }] : []),
                  { code: { equals: groupValue, mode: "insensitive" } },
                ],
                academicClass: {
                  ...(academicClass ? { id: academicClass.id } : {}),
                  specialty: {
                    departmentId,
                    ...(specialty ? { id: specialty.id } : {}),
                  },
                },
              },
              select: { id: true },
              take: 2,
            })
          : [];
        if (matchingGroups.length > 1) {
          throw fieldError(400, "groupId", "Le groupe est ambigu. Indiquez la classe ou la spécialité correspondante.");
        }
        const group = matchingGroups[0] ?? null;
        if (groupValue && !group) throw fieldError(400, "groupId", "Groupe introuvable dans la classe ou la spécialité.");

        const input: ManagedAccountInput = {
          name,
          role,
          departmentId,
          email: rowValue(row, "email", "e-mail", "adresse email"),
          studentNumber: rowValue(row, "studentNumber", "numero etudiant", "matricule"),
          staffNumber: rowValue(row, "staffNumber", "matricule professionnel"),
          phone: rowValue(row, "phone", "telephone", "tel"),
          address: rowValue(row, "address", "adresse"),
          academicClassId: academicClass?.id,
          specialtyId: specialty?.id,
          groupId: group?.id,
          courseCodes: splitList(rowValue(row, "courseCodes", "codes cours", "cours")),
        };

        const created = await prisma.$transaction((transaction) =>
          createManagedAccount(transaction, session.user, input),
        );
        let delivery = "displayed";
        try {
          const sent = await deliverTemporaryCredential({
            email: created.user.email,
            name: created.user.name,
            password: created.temporaryPassword,
            departmentName: created.departmentName,
          });
          delivery = sent ? "sent" : "displayed";
          if (!sent) {
            credentials.push({
              row: rowNumber,
              name: created.user.name,
              email: created.user.email,
              temporaryPassword: created.temporaryPassword,
            });
          }
        } catch {
          delivery = "failed";
          credentials.push({
            row: rowNumber,
            name: created.user.name,
            email: created.user.email,
            temporaryPassword: created.temporaryPassword,
          });
          await auditCredentialDeliveryFailure({ id: created.user.id }, session.user.id);
        }
        imported.push({
          row: rowNumber,
          name: created.user.name,
          email: created.user.email,
          role: created.user.role,
          credentialDelivery: delivery,
        });
      } catch (error) {
        errors.push({ row: rowNumber, name, ...importError(error) });
      }
    }

    return NextResponse.json({ imported, credentials, errors }, { status: 200 });
  } catch (error) {
    unstable_rethrow(error);
    return apiErrorResponse(error);
  }
}
