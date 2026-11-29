import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json({ error: "Un enregistrement avec ces informations existe déjà." }, { status: 409 });
    }
    if (error.code === "P2003") {
      return NextResponse.json({ error: "Une référence fournie est invalide." }, { status: 400 });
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
