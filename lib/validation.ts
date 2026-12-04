import { z } from "zod";
import { ApiError, type FieldErrors } from "@/lib/api-response";
import { SLOT_COUNT } from "@/lib/time-slots";

type RawIssue = {
  code: string;
  input?: unknown;
  origin?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
  expected?: string;
  format?: string;
};

/**
 * Messages français par défaut pour toutes les règles Zod. Un message passé
 * explicitement à une règle (`.min(10, "…")`) reste prioritaire.
 */
function frenchIssueMessage(issue: RawIssue): string | undefined {
  switch (issue.code) {
    case "invalid_type":
      if (issue.input === undefined || issue.input === null) return "Ce champ est obligatoire.";
      if (issue.expected === "number" || issue.expected === "int") return "Veuillez saisir un nombre valide.";
      if (issue.expected === "date") return "Veuillez saisir une date valide.";
      if (issue.expected === "array") return "Sélection invalide.";
      return "Valeur invalide.";
    case "too_small": {
      const min = Number(issue.minimum);
      if (issue.origin === "string") {
        return min <= 1 ? "Ce champ est obligatoire." : `Saisissez au moins ${min} caractères.`;
      }
      if (issue.origin === "array") {
        return min <= 1 ? "Sélectionnez au moins un élément." : `Sélectionnez au moins ${min} éléments.`;
      }
      if (issue.origin === "date") return "La date est trop ancienne.";
      return `La valeur doit être supérieure ou égale à ${min}.`;
    }
    case "too_big": {
      const max = Number(issue.maximum);
      if (issue.origin === "string") return `Saisissez au maximum ${max} caractères.`;
      if (issue.origin === "array") return `Sélectionnez au maximum ${max} éléments.`;
      if (issue.origin === "date") return "La date est trop éloignée.";
      return `La valeur doit être inférieure ou égale à ${max}.`;
    }
    case "invalid_format":
      if (issue.format === "uuid" || issue.format === "guid") return "Sélection invalide : choisissez une valeur dans la liste.";
      if (issue.format === "email") return "Adresse e-mail invalide.";
      if (issue.format === "url") return "Lien invalide (ex. https://exemple.tn).";
      if (issue.format === "date" || issue.format === "datetime") return "Date invalide.";
      return "Format invalide.";
    case "invalid_value":
      return "Valeur non autorisée : choisissez une option de la liste.";
    case "unrecognized_keys":
      return "Champ non reconnu.";
    default:
      return undefined;
  }
}

z.config({ customError: (issue) => frenchIssueMessage(issue as RawIssue) });

/** Convertit une erreur Zod en { champ: message } (un message par champ, le premier gagne). */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.length ? String(issue.path[0]) : "_form";
    if (!(field in fields)) fields[field] = issue.message;
  }
  return fields;
}

export const VALIDATION_SUMMARY = "Certains champs du formulaire sont invalides. Corrigez-les puis réessayez.";

/**
 * Valide `input` avec `schema`. En cas d'échec, lève une ApiError 400 dont
 * `fields` indique chaque champ fautif et la raison.
 */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, VALIDATION_SUMMARY, zodFieldErrors(result.error));
  }
  return result.data;
}

const SLOT_ERROR = `Choisissez un créneau valide (S1 à S${SLOT_COUNT}).`;

/** Numéro de créneau (1 = S1 … ${SLOT_COUNT} = S${SLOT_COUNT}). */
export const slotSchema = z
  .number({ error: SLOT_ERROR })
  .int(SLOT_ERROR)
  .min(1, SLOT_ERROR)
  .max(SLOT_COUNT, SLOT_ERROR);

/** Date « AAAA-MM-JJ » existante. */
export const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Saisissez une date valide au format JJ/MM/AAAA.");
