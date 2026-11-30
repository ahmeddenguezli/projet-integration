export const EXAM_TYPE_VALUES = [
  "CONTRÔLE CONTINU",
  "EXAMEN TP",
  "EXAMEN",
  "DS",
] as const;

export const EXAM_TYPE_LABELS: Record<(typeof EXAM_TYPE_VALUES)[number], string> = {
  "CONTRÔLE CONTINU": "Contrôle continu",
  "EXAMEN TP": "Examen TP",
  EXAMEN: "Examen",
  DS: "Devoir surveillé (DS)",
};

const continuousAssessmentTypes = ["CONTRÔLE CONTINU", "EXAMEN TP"] as const;

export function examTypesForRole(role: string) {
  return role === "DEPARTMENT_HEAD" ? EXAM_TYPE_VALUES : continuousAssessmentTypes;
}

export function canCreateExamType(role: string, type: string) {
  return examTypesForRole(role).some((allowedType) => allowedType === type);
}

export function canAssignExamProctors(role: string) {
  return role === "DEPARTMENT_HEAD";
}
