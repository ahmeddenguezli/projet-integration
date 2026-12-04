/**
 * Validation des formulaires côté navigateur.
 *
 * - `validateForm` contrôle chaque champ d'après ses attributs HTML
 *   (required, type, min, max, minLength, maxLength, pattern) et renvoie un
 *   message français par champ fautif ;
 * - `readFailure` lit une réponse d'erreur de l'API ({ error, fields }) ;
 * - les deux produisent le même format { nomDuChamp: message } afin
 *   d'afficher chaque erreur sous le champ concerné.
 */
export type FieldErrors = Record<string, string>;

export const REQUIRED_MESSAGE = "Ce champ est obligatoire.";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isControl(element: Element): element is Control {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  );
}

function controlError(control: Control): string | null {
  const value = control.value.trim();

  if (control instanceof HTMLSelectElement) {
    return control.required && !value ? "Veuillez faire un choix dans la liste." : null;
  }

  if (!value) return control.required ? REQUIRED_MESSAGE : null;

  const type = control instanceof HTMLInputElement ? control.type : "text";
  // min / max / step n'existent que sur <input> ; vides pour un <textarea>.
  const bounds = control as HTMLInputElement;

  if (type === "number") {
    const number = Number(value.replace(",", "."));
    if (!Number.isFinite(number)) return "Veuillez saisir un nombre valide.";
    if (bounds.min !== "" && number < Number(bounds.min)) {
      return `La valeur doit être supérieure ou égale à ${bounds.min}.`;
    }
    if (bounds.max !== "" && number > Number(bounds.max)) {
      return `La valeur doit être inférieure ou égale à ${bounds.max}.`;
    }
    if (bounds.step === "1" && !Number.isInteger(number)) return "Veuillez saisir un nombre entier.";
    return null;
  }

  if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "Adresse e-mail invalide (ex. nom@iset.rnu.tn).";
  }

  if (type === "url") {
    try {
      const url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
    } catch {
      return "Lien invalide : il doit commencer par http:// ou https://.";
    }
  }

  if ((type === "date" || type === "datetime-local" || type === "time") && control.validity.badInput) {
    return "Veuillez saisir une date ou une heure valide.";
  }
  if ((type === "date" || type === "datetime-local") && bounds.min && value < bounds.min) {
    return "Cette date est trop ancienne.";
  }
  if (type === "date" && bounds.max && value > bounds.max) {
    return "Cette date est trop éloignée.";
  }

  if (control.minLength > 0 && value.length < control.minLength) {
    return `Saisissez au moins ${control.minLength} caractères (${value.length} saisi${value.length > 1 ? "s" : ""}).`;
  }
  if (control.maxLength > 0 && value.length > control.maxLength) {
    return `Saisissez au maximum ${control.maxLength} caractères.`;
  }

  if (control instanceof HTMLInputElement && control.pattern) {
    try {
      if (!new RegExp(`^(?:${control.pattern})$`).test(value)) {
        return control.title || "Le format de ce champ est invalide.";
      }
    } catch {
      // motif invalide : on laisse le serveur trancher
    }
  }
  return null;
}

/** Valide tous les champs nommés du formulaire ; un message par champ fautif. */
export function validateForm(form: HTMLFormElement): FieldErrors {
  const errors: FieldErrors = {};
  for (const element of Array.from(form.elements)) {
    if (!isControl(element) || !element.name || element.disabled) continue;
    if (element instanceof HTMLInputElement && (element.type === "checkbox" || element.type === "radio" || element.type === "hidden" || element.type === "file")) {
      continue;
    }
    if (element.name in errors) continue;
    const message = controlError(element);
    if (message) errors[element.name] = message;
  }
  return errors;
}

export type Failure = { message: string; fields: FieldErrors };

/** Extrait { message, fields } d'une réponse d'erreur de l'API. */
export function readFailure(result: unknown, fallback: string): Failure {
  const body = (result ?? {}) as { error?: unknown; fields?: unknown };
  const fields: FieldErrors = {};
  if (body.fields && typeof body.fields === "object") {
    for (const [name, message] of Object.entries(body.fields as Record<string, unknown>)) {
      if (typeof message === "string") fields[name] = message;
    }
  }
  return { message: typeof body.error === "string" ? body.error : fallback, fields };
}

/** Donne le focus au premier champ fautif (ou au groupe de cases à cocher du même nom). */
export function focusFirstInvalid(form: HTMLFormElement, names: string[]) {
  for (const name of names) {
    const target = form.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"], [data-field="${CSS.escape(name)}"]`);
    if (target) {
      target.focus();
      return;
    }
  }
}
