import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

/** Messages d'erreur par champ : { nomDuChamp: "message" }. */
export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Champs du formulaire fautifs, avec le message à afficher sous chacun. */
    public readonly fields?: FieldErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Erreur de règle métier rattachée à un seul champ du formulaire. */
export function fieldError(status: number, field: string, message: string) {
  return new ApiError(status, message, { [field]: message });
}

function uniqueConstraintFields(error: Prisma.PrismaClientKnownRequestError): FieldErrors | undefined {
  // Moteur Prisma classique : meta.target ; driver adapter : meta.driverAdapterError.cause.constraint.fields.
  const meta = error.meta as
    | { target?: unknown; driverAdapterError?: { cause?: { constraint?: { fields?: unknown } } } }
    | undefined;
  const target = meta?.target ?? meta?.driverAdapterError?.cause?.constraint?.fields;
  const columns = Array.isArray(target)
    ? target.map(String)
    : typeof target === "string"
      ? [target]
      : [];
  if (!columns.length) return undefined;
  return Object.fromEntries(columns.map((column) => [column, "Cette valeur est déjà utilisée."]));
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, ...(error.fields ? { fields: error.fields } : {}) },
      { status: error.status },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const fields = uniqueConstraintFields(error);
      return NextResponse.json(
        {
          error: fields
            ? `Un enregistrement avec cette valeur existe déjà (${Object.keys(fields).join(", ")}).`
            : "Un enregistrement avec ces informations existe déjà.",
          ...(fields ? { fields } : {}),
        },
        { status: 409 },
      );
    }
    if (error.code === "P2003") {
      const column = typeof error.meta?.field_name === "string" ? error.meta.field_name : undefined;
      return NextResponse.json(
        {
          error: "Une référence fournie est invalide.",
          ...(column ? { fields: { [column]: "Cette sélection n’existe plus." } } : {}),
        },
        { status: 400 },
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "L’enregistrement demandé n’existe plus." }, { status: 404 });
    }
  }

  console.error("Unhandled API error", error);
  return NextResponse.json({ error: "Une erreur interne est survenue." }, { status: 500 });
}

export function jsonNotAuthenticated() {
  return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
}
