"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/portal/Dialog";
import { MAX_CLASS_CAPACITY } from "@/lib/academic-class";
import { EXAM_TYPE_LABELS, examTypesForRole } from "@/lib/exam-permissions";
import {
  focusFirstInvalid,
  readFailure,
  validateForm,
  type FieldErrors,
} from "@/lib/form-validation";
import {
  isExamDateAndSlotAllowed,
  isSlotInPast,
  isValidSlot,
  SLOT_BREAK_MIN,
  SLOT_DURATION_MIN,
  TIME_SLOTS,
  isScheduleWeekdayAndSlotAllowed,
  todayInInstitutionTimeZone,
} from "@/lib/time-slots";
import type { WorkspaceDefinition, WorkspaceRecord } from "@/lib/workspaces";

type Profile = { email: string; phone: string | null; address: string | null; department: string } | null;

type TextOptions = {
  placeholder?: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  title?: string;
  hint?: string;
  value?: string;
  onChange?: (value: string) => void;
};

const WEEKDAYS = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
];

const OFFER_TYPES = [
  { value: "STAGE", label: "Stage" },
  { value: "EMPLOI", label: "Emploi" },
  { value: "ALTERNANCE", label: "Alternance" },
];

const SESSION_TYPES = [
  { value: "COURS", label: "Cours" },
  { value: "TD", label: "TD" },
  { value: "TP", label: "TP" },
];

/**
 * Noms de champs renvoyés par l'API → nom du champ affiché dans le formulaire,
 * quand les deux diffèrent.
 */
const SERVER_FIELD_ALIASES: Record<string, string> = {
  description: "details",
  body: "details",
  comment: "details",
  decisionNote: "details",
  resolution: "details",
  subject: "title",
  value: "grade",
  entries: "absentStudentIds",
};

const FIELD_LABELS: Record<string, string> = {
  name: "Nom complet", phone: "Téléphone", address: "Adresse", courseId: "Cours", startsAt: "Date et heure",
  topic: "Intitulé de la séance", absentStudentIds: "Étudiants absents", attendanceRecordId: "Absence à justifier",
  details: "Message / description", studentId: "Étudiant", title: "Titre / objet", recipientId: "Destinataire",
  location: "Lieu", company: "Entreprise", offerType: "Type d’offre", deadline: "Date limite", url: "Lien",
  mediaType: "Type de support", itemId: "Ouvrage", examId: "Évaluation", grade: "Note obtenue",
  maxValue: "Note maximale", coefficient: "Coefficient", id: "Élément à traiter", type: "Type d’évaluation",
  examDate: "Date", slot: "Créneau", roomId: "Salle", professorIds: "Enseignants surveillants",
  code: "Code", buildingId: "Bâtiment", newBuilding: "Nouveau bâtiment", capacity: "Capacité",
  credits: "Crédits", semesterId: "Semestre", specialtyId: "Filière", departmentId: "Département",
  professorId: "Enseignant", weekday: "Jour", sessionType: "Type de séance", groupId: "Groupe",
  academicYearId: "Année universitaire", academicClassId: "Classe", yearLevel: "Niveau", status: "Décision",
};

function todayIso() {
  return todayInInstitutionTimeZone();
}

function weekdayOfIso(value: string) {
  return new Date(`${value}T00:00:00.000Z`).getUTCDay();
}

function dateTimeLocalInput(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function RequestDialog({
  title,
  resource,
  editingRecord,
  role,
  accountName,
  records,
  profile,
  onClose,
  onCreated,
}: {
  title: string;
  resource: string;
  editingRecord?: WorkspaceRecord | null;
  role: WorkspaceDefinition["role"];
  accountName: string;
  records: WorkspaceRecord[];
  profile: Profile;
  onClose: () => void;
  onCreated: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [options, setOptions] = useState<Record<string, WorkspaceRecord[]>>({});
  const [selectedCourseId, setSelectedCourseId] = useState(String(editingRecord?.editValues?.courseId ?? ""));
  const [selectedExamDate, setSelectedExamDate] = useState(String(editingRecord?.editValues?.examDate ?? ""));
  const [selectedExamSlot, setSelectedExamSlot] = useState(String(editingRecord?.editValues?.slot ?? ""));
  const [selectedScheduleWeekday, setSelectedScheduleWeekday] = useState(String(editingRecord?.editValues?.weekday ?? ""));
  const [selectedScheduleSlot, setSelectedScheduleSlot] = useState(String(editingRecord?.editValues?.slot ?? ""));
  const [selectedScheduleClassId, setSelectedScheduleClassId] = useState(String(editingRecord?.editValues?.academicClassId ?? ""));
  const [selectedScheduleGroupId, setSelectedScheduleGroupId] = useState(
    String(
      editingRecord?.editValues?.academicClassId && !editingRecord.editValues.groupId
        ? "both"
        : editingRecord?.editValues?.groupId ?? "",
    ),
  );
  const [selectedClassId, setSelectedClassId] = useState(String(editingRecord?.editValues?.academicClassId ?? ""));
  const [classOptionsCourseId, setClassOptionsCourseId] = useState("");
  const [classOptionsError, setClassOptionsError] = useState("");
  const [groupOptionsCourseId, setGroupOptionsCourseId] = useState("");
  const [groupOptionsClassId, setGroupOptionsClassId] = useState("");
  const [groupOptionsError, setGroupOptionsError] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(String(editingRecord?.editValues?.departmentId ?? ""));
  const [selectedProfessorIds, setSelectedProfessorIds] = useState<string[]>([]);
  const [roster, setRoster] = useState<WorkspaceRecord[]>([]);
  const examRole = role === "department"
    ? "DEPARTMENT_HEAD"
    : role === "director"
      ? "DIRECTOR"
      : "PROFESSOR";
  const allowedExamTypes = examTypesForRole(examRole);

  useEffect(() => {
    let active = true;
    const optionResources =
      resource === "messagerie"
        ? ["recipients"]
        : resource === "documents" && role === "professor"
          ? ["cours"]
          : resource === "absences" && role === "professor"
            ? ["cours"]
            : resource === "notes" && role === "professor"
              ? ["cours", "etudiants", "examens"]
              : resource === "equipe"
                ? ["cours", "equipe"]
                : resource === "inscriptions"
                  ? ["cours", "etudiants", "annees"]
                  : resource === "emploi-du-temps"
                    ? ["cours", "salles"]
                    : resource === "examens"
                      ? ["cours", "salles"]
                      : resource === "classes"
                        ? ["specialites", "annees"]
                      : resource === "salles"
                        ? ["batiments"]
                        : resource === "cours"
                          ? [
                              "equipe",
                              "semestres",
                              "specialites",
                              ...(role === "director" ? ["departements"] : []),
                            ]
                          : [];
    if (!optionResources.length) return;

    Promise.all(
      optionResources.map(async (item) => {
        const response = await fetch(`/api/portal/${item}`, { cache: "no-store" });
        const result = (await response.json()) as { records?: WorkspaceRecord[] };
        if (!response.ok) throw new Error("Impossible de charger les options.");
        return [item, result.records ?? []] as const;
      }),
    )
      .then((items) => {
        if (active) setOptions((current) => ({ ...current, ...Object.fromEntries(items) }));
      })
      .catch(() => {
        if (active) setError("Impossible de charger les listes du formulaire (cours, salles, groupes…). Fermez puis rouvrez la fenêtre.");
      });

    return () => {
      active = false;
    };
  }, [resource, role]);

  useEffect(() => {
    if (resource !== "examens" || role !== "department" || !selectedCourseId) return;
    let active = true;
    fetch(`/api/portal/equipe?courseId=${encodeURIComponent(selectedCourseId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les enseignants du cours.");
        if (active) {
          setOptions((current) => ({ ...current, examProctors: result.records ?? [] }));
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Impossible de charger les enseignants du cours.");
      });
    return () => {
      active = false;
    };
  }, [resource, role, selectedCourseId]);

  useEffect(() => {
    if (!["examens", "emploi-du-temps"].includes(resource) || !selectedCourseId) return;
    let active = true;
    fetch(`/api/portal/classes?courseId=${encodeURIComponent(selectedCourseId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les classes du cours.");
        if (active) {
          const classes = result.records ?? [];
          setOptions((current) => ({ ...current, classes }));
          if (resource === "examens") {
            setSelectedClassId((current) =>
              classes.some((academicClass) => academicClass.id === current) ? current : "",
            );
          } else {
            setSelectedScheduleClassId((current) =>
              classes.some((academicClass) => academicClass.id === current) ? current : "",
            );
          }
          setClassOptionsCourseId(selectedCourseId);
          setClassOptionsError("");
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setOptions((current) => ({ ...current, classes: [] }));
          setClassOptionsCourseId(selectedCourseId);
          setClassOptionsError(
            cause instanceof Error ? cause.message : "Impossible de charger les classes du cours.",
          );
          if (resource === "examens") {
            setError(cause instanceof Error ? cause.message : "Impossible de charger les classes du cours.");
          }
        }
      });
    return () => {
      active = false;
    };
  }, [resource, selectedCourseId]);

  useEffect(() => {
    if (resource !== "emploi-du-temps" || !selectedCourseId || !selectedScheduleClassId) return;
    let active = true;
    fetch(
      `/api/portal/groupes?courseId=${encodeURIComponent(selectedCourseId)}&academicClassId=${encodeURIComponent(selectedScheduleClassId)}`,
      { cache: "no-store" },
    )
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les groupes du cours.");
        if (active) {
          const groups = result.records ?? [];
          setOptions((current) => ({ ...current, groupes: groups }));
          setSelectedScheduleGroupId((current) =>
            current === "both" || groups.some((group) => group.id === current) ? current : "",
          );
          setGroupOptionsCourseId(selectedCourseId);
          setGroupOptionsClassId(selectedScheduleClassId);
          setGroupOptionsError("");
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setOptions((current) => ({ ...current, groupes: [] }));
          setGroupOptionsCourseId(selectedCourseId);
          setGroupOptionsClassId(selectedScheduleClassId);
          setGroupOptionsError(
            cause instanceof Error ? cause.message : "Impossible de charger les groupes du cours.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [resource, selectedCourseId, selectedScheduleClassId]);

  useEffect(() => {
    if (resource !== "absences" || role !== "professor" || !selectedCourseId) return;
    let active = true;
    fetch(`/api/portal/etudiants?courseId=${encodeURIComponent(selectedCourseId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as { records?: WorkspaceRecord[] };
        if (!response.ok) throw new Error("Impossible de charger le groupe.");
        if (active) setRoster(result.records ?? []);
      })
      .catch(() => {
        if (active) setError("Impossible de charger les étudiants de ce cours.");
      });
    return () => {
      active = false;
    };
  }, [resource, role, selectedCourseId]);

  function clearFieldError(name: string) {
    if (!name) return;
    setFieldErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function changeExamCourse(courseId: string) {
    setSelectedCourseId(courseId);
    setSelectedClassId("");
    setClassOptionsCourseId("");
    setClassOptionsError("");
    setSelectedProfessorIds([]);
    setOptions((current) => ({ ...current, classes: [], examProctors: [] }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.academicClassId;
      delete next.professorIds;
      return next;
    });
    setError("");
  }

  function changeScheduleCourse(courseId: string) {
    setSelectedCourseId(courseId);
    setSelectedScheduleClassId("");
    setSelectedScheduleGroupId("");
    setClassOptionsCourseId("");
    setClassOptionsError("");
    setGroupOptionsCourseId("");
    setGroupOptionsClassId("");
    setGroupOptionsError("");
    setOptions((current) => ({ ...current, classes: [], groupes: [] }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.academicClassId;
      delete next.groupId;
      return next;
    });
    setError("");
  }

  function changeScheduleClass(classId: string) {
    setSelectedScheduleClassId(classId);
    setSelectedScheduleGroupId("");
    setGroupOptionsCourseId("");
    setGroupOptionsClassId("");
    setGroupOptionsError("");
    setOptions((current) => ({ ...current, groupes: [] }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.academicClassId;
      delete next.groupId;
      return next;
    });
  }

  /** Règles qui croisent plusieurs champs (en plus des contraintes de chaque champ). */
  function crossFieldErrors(fields: FormData): FieldErrors {
    const errors: FieldErrors = {};
    const text = (key: string) => String(fields.get(key) ?? "").trim();

    if (resource === "notes" && role === "professor") {
      const grade = Number(text("grade").replace(",", "."));
      const max = Number((text("maxValue") || "20").replace(",", "."));
      if (Number.isFinite(grade) && Number.isFinite(max) && grade > max) {
        errors.grade = "La note obtenue ne peut pas dépasser la note maximale.";
      }
    }
    if (resource === "examens") {
      const classId = text("academicClassId");
      if (!editingRecord && !text("courseId")) {
        errors.courseId = "Choisissez le cours concerné.";
      }
      if (!classId) {
        errors.academicClassId = "Choisissez la classe concernée.";
      } else if (classOptionsCourseId !== selectedCourseId) {
        errors.academicClassId = "Attendez le chargement des classes du cours.";
      } else if (!optionsFor("classes").some((academicClass) => academicClass.id === classId)) {
        errors.academicClassId = "Cette classe n’est pas compatible avec le cours sélectionné.";
      }
      const date = text("examDate");
      const slot = Number(text("slot"));
      if (date) {
        if (weekdayOfIso(date) === 0) {
          errors.examDate = "Aucun examen ne peut avoir lieu un dimanche.";
        } else if (date < todayIso()) {
          errors.examDate = "La date de l’examen ne peut pas être dans le passé.";
        } else if (isValidSlot(slot) && !isExamDateAndSlotAllowed(date, slot)) {
          errors.slot = "Le samedi, les examens sont autorisés uniquement sur S1 à S3 (avant S4, 13:15).";
        }
      }
      if (date && date >= todayIso() && isValidSlot(slot) && isSlotInPast(date, slot) && !errors.slot) {
        errors.slot = "Ce créneau est déjà passé. Choisissez une date ou un créneau futur.";
      }
    }
    if (resource === "emploi-du-temps") {
      const classId = text("academicClassId");
      const groupId = text("groupId");
      if (!classId) {
        errors.academicClassId = "Choisissez la classe concernée.";
      } else if (classOptionsCourseId !== selectedCourseId) {
        errors.academicClassId = "Attendez le chargement des classes compatibles avec le cours.";
      } else if (!optionsFor("classes").some((academicClass) => academicClass.id === classId)) {
        errors.academicClassId = "Cette classe n’est pas compatible avec le cours sélectionné.";
      }

      if (!groupId) {
        errors.groupId = "Choisissez GRP 1, GRP 2 ou les deux groupes.";
      } else if (
        groupOptionsCourseId !== selectedCourseId ||
        groupOptionsClassId !== classId
      ) {
        errors.groupId = "Attendez le chargement des groupes compatibles avec le cours.";
      } else if (groupId === "both" && optionsFor("groupes").length !== 2) {
        errors.groupId = "Les deux groupes ne sont pas disponibles pour cette classe.";
      } else if (groupId !== "both" && !optionsFor("groupes").some((group) => group.id === groupId)) {
        errors.groupId = "Ce groupe n’est pas compatible avec le cours sélectionné.";
      }

      const weekday = Number(text("weekday"));
      const slot = Number(text("slot"));
      if (weekday && slot && !isScheduleWeekdayAndSlotAllowed(weekday, slot)) {
        errors.slot = weekday === 6
          ? "Le samedi, les séances sont autorisées uniquement sur S1 à S3 (avant S4, 13:15)."
          : "Aucune séance ne peut être planifiée le dimanche.";
      }
    }
    if (resource === "classes") {
      const code = text("code").toLocaleLowerCase("en-US");
      const specialtyId = text("specialtyId") || String(editingRecord?.editValues?.specialtyId ?? "");
      const academicYearId = text("academicYearId") || String(editingRecord?.editValues?.academicYearId ?? "");
      const duplicate = records.some((record) =>
        record.id !== editingRecord?.id &&
        record.title.toLocaleLowerCase("en-US") === code &&
        record.editValues?.specialtyId === specialtyId &&
        record.editValues?.academicYearId === academicYearId,
      );
      if (code && duplicate) {
        errors.code = "Cette classe existe déjà pour cette spécialité et cette année (sans distinction de majuscules).";
      }
      const capacity = Number(text("capacity"));
      const studentCount = Number(editingRecord?.editValues?.studentCount ?? 0);
      if (Number.isFinite(capacity) && capacity > MAX_CLASS_CAPACITY) {
        errors.capacity = `La capacité maximale autorisée est de ${MAX_CLASS_CAPACITY} étudiants.`;
      } else if (editingRecord && Number.isFinite(capacity) && capacity < studentCount) {
        errors.capacity = `Impossible : ${studentCount} étudiant(s) sont déjà affectés. La capacité doit être au moins ${studentCount}.`;
      }
    }
    if (resource === "salles") {
      if (!text("buildingId") && !text("newBuilding")) {
        errors.buildingId = "Choisissez un bâtiment existant ou saisissez un nouveau bâtiment.";
      } else if (text("buildingId") && text("newBuilding")) {
        errors.newBuilding = "Choisissez un bâtiment existant OU saisissez un nouveau bâtiment, pas les deux.";
      }
    }
    if (resource === "absences" && role === "professor" && selectedCourseId && roster.length === 0) {
      errors.courseId = "Aucun étudiant n’est inscrit à ce cours : l’appel est impossible.";
    }
    return errors;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");

    const fields = new FormData(form);
    const clientErrors = { ...validateForm(form), ...crossFieldErrors(fields) };
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      setError("Le formulaire contient des erreurs : corrigez les champs signalés.");
      focusFirstInvalid(form, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const value = (key: string) => String(fields.get(key) ?? "").trim();
      const dateValue = (key: string) => new Date(value(key)).toISOString();
      let endpoint = resource;
      let method = editingRecord ? "PATCH" : "POST";
      let body: Record<string, unknown> = editingRecord?.id ? { id: editingRecord.id } : {};

      if (resource === "profile") {
        method = "PATCH";
        body = { name: value("name"), phone: value("phone") || null, address: value("address") || null };
      } else if (resource === "absences") {
        if (role === "professor") {
          const absentIds = new Set(fields.getAll("absentStudentIds").map(String));
          body = {
            courseId: value("courseId"),
            startsAt: dateValue("startsAt"),
            ...(value("topic") ? { topic: value("topic") } : {}),
            entries: roster.map((student) => ({
              studentId: student.id ?? "",
              status: absentIds.has(student.id ?? "") ? "ABSENT" : "PRESENT",
            })),
          };
        } else {
          body = { attendanceRecordId: value("attendanceRecordId"), details: value("details") };
        }
      } else if (resource === "messagerie") {
        body = { recipientId: value("recipientId"), subject: value("title"), body: value("details") };
      } else if (resource === "evenements") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          title: value("title"),
          details: value("details"),
          location: value("location"),
          startsAt: dateValue("startsAt"),
        };
      } else if (resource === "offres") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          title: value("title"),
          company: value("company"),
          description: value("details"),
          location: value("location"),
          offerType: value("offerType"),
          ...(value("deadline")
            ? { deadline: new Date(`${value("deadline")}T23:59:59`).toISOString() }
            : editingRecord
              ? { deadline: null }
              : {}),
        };
      } else if (resource === "documents" && role === "professor") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          ...(!editingRecord ? { courseId: value("courseId") } : {}),
          title: value("title"),
          details: value("details"),
          url: value("url"),
          mediaType: value("mediaType"),
        };
      } else if (resource === "bibliotheque") {
        body = { itemId: value("itemId") };
      } else if (resource === "notes") {
        if (role === "professor") {
          body = {
            courseId: value("courseId"),
            studentId: value("studentId"),
            examId: value("examId"),
            value: Number(value("grade").replace(",", ".")),
            maxValue: Number((value("maxValue") || "20").replace(",", ".")),
            coefficient: Number((value("coefficient") || "1").replace(",", ".")),
            ...(value("details") ? { comment: value("details") } : {}),
          };
        } else {
          method = "PATCH";
          body = { id: value("id"), published: true };
        }
      } else if (resource === "examens") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          ...(!editingRecord ? { courseId: value("courseId") } : {}),
          academicClassId: value("academicClassId"),
          title: value("title"),
          type: value("type"),
          examDate: value("examDate"),
          slot: Number(value("slot")),
          ...(!editingRecord ? { professorIds: fields.getAll("professorIds").map(String) } : {}),
          ...(value("roomId") ? { roomId: value("roomId") } : editingRecord ? { roomId: null } : {}),
        };
      } else if (resource === "classes") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          code: value("code"),
          capacity: Number(value("capacity")),
          ...(!editingRecord
            ? {
                specialtyId: value("specialtyId"),
                academicYearId: value("academicYearId"),
                yearLevel: Number(value("yearLevel")),
              }
            : {}),
        };
      } else if (resource === "salles") {
        body = {
          code: value("code"),
          capacity: Number(value("capacity")),
          ...(value("buildingId") ? { buildingId: value("buildingId") } : {}),
          ...(value("newBuilding") ? { newBuilding: value("newBuilding") } : {}),
        };
      } else if (resource === "cours") {
        body = {
          code: value("code"),
          title: value("title"),
          credits: Number(value("credits")),
          semesterId: value("semesterId"),
          specialtyId: value("specialtyId"),
          ...(value("departmentId") ? { departmentId: value("departmentId") } : {}),
          ...(value("professorId") ? { professorId: value("professorId") } : {}),
        };
      } else if (resource === "emploi-du-temps") {
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          courseId: value("courseId"),
          weekday: Number(value("weekday")),
          slot: Number(value("slot")),
          sessionType: value("sessionType"),
          academicClassId: value("academicClassId"),
          groupId: value("groupId") === "both" ? null : value("groupId"),
          ...(value("roomId") ? { roomId: value("roomId") } : editingRecord ? { roomId: null } : {}),
        };
      } else if (resource === "departements") {
        body = { code: value("code"), name: value("name"), ...(value("details") ? { description: value("details") } : {}) };
      } else if (resource === "equipe") {
        body = { courseId: value("courseId"), professorId: value("professorId") };
      } else if (resource === "inscriptions") {
        body = {
          courseId: value("courseId"),
          studentId: value("studentId"),
          academicYearId: value("academicYearId"),
        };
      } else if (resource === "validations") {
        method = "PATCH";
        body = { id: value("id"), status: value("status"), ...(value("details") ? { decisionNote: value("details") } : {}) };
      } else if (resource === "applications" && role !== "student") {
        method = "PATCH";
        body = { id: value("id"), status: value("status") };
      } else if (resource === "reclamations" && role !== "student") {
        method = "PATCH";
        body = { id: value("id"), status: value("status"), ...(value("details") ? { resolution: value("details") } : {}) };
      } else if (resource === "etudiants" && role === "professor") {
        endpoint = "student-issues";
        body = {
          studentId: value("studentId"),
          title: value("title"),
          details: value("details"),
        };
      } else {
        if (resource === "gestion-academique") endpoint = "annonces";
        body = {
          ...(editingRecord?.id ? { id: editingRecord.id } : {}),
          title: value("title"),
          details: value("details"),
        };
      }

      const response = await fetch(`/api/portal/${endpoint}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as unknown;
      if (!response.ok) {
        const failure = readFailure(result, "L’opération a échoué.");
        const mapped: FieldErrors = {};
        for (const [name, message] of Object.entries(failure.fields)) {
          mapped[SERVER_FIELD_ALIASES[name] ?? name] = message;
        }
        setFieldErrors(mapped);
        setError(failure.message);
        if (Object.keys(mapped).length) focusFirstInvalid(form, Object.keys(mapped));
        return;
      }
      onCreated();
    } catch {
      setError("Le serveur est momentanément indisponible. Réessayez dans un instant.");
    } finally {
      setSubmitting(false);
    }
  }

  const baseInputClass = "h-10 rounded-lg border px-3 text-[12px] font-normal outline-none focus:border-[#4a55d4]";
  const inputClass = (name: string) =>
    `${baseInputClass} ${fieldErrors[name] ? "border-[#d9534f] bg-[#fffafa]" : "border-[#e5e9f1]"}`;
  const labelClass = "flex flex-col gap-1.5 text-[11px] font-semibold";
  const genericRequest = ["demandes", "documents", "stages", "reclamations", "annonces", "gestion-academique"].includes(resource);
  const optionsFor = (key: string) => options[key] ?? [];

  const fieldAria = (name: string) => ({
    "aria-invalid": fieldErrors[name] ? (true as const) : undefined,
    "aria-describedby": fieldErrors[name] ? `error-${name}` : undefined,
  });
  const errorText = (name: string) =>
    fieldErrors[name] ? (
      <span id={`error-${name}`} role="alert" className="text-[11px] font-normal leading-[1.5] text-[#a33c36]">
        {fieldErrors[name]}
      </span>
    ) : null;
  const hintText = (hint?: string) =>
    hint ? <span className="text-[10px] font-normal leading-[1.5] text-[#738099]">{hint}</span> : null;

  const showSelect = (
    name: string,
    label: string,
    items: { id?: string; value?: string | number; title?: string; label?: string; disabled?: boolean }[],
    required = true,
    hint?: string,
    extra?: {
      value?: string;
      onChange?: (value: string) => void;
      placeholder?: string;
      disabled?: boolean;
    },
  ) => {
    return (
      <label key={name} className={labelClass}>
        <span>{label}{required ? <span aria-hidden className="text-[#a33c36]"> *</span> : null}</span>
        <select
          key={`${name}-${items.map((item) => String(item.id ?? item.value ?? "")).join(",")}`}
          name={name}
          required={required}
          disabled={extra?.disabled}
          className={inputClass(name)}
          {...(extra?.onChange
            ? {
                value: extra.value ?? "",
                onChange: (event: React.ChangeEvent<HTMLSelectElement>) => extra.onChange?.(event.target.value),
              }
            : { defaultValue: String(editingRecord?.editValues?.[name] ?? "") })}
          {...fieldAria(name)}
        >
          <option value="">{extra?.placeholder ?? (required ? "Choisir…" : "Aucun")}</option>
          {items.map((item) => {
            const optionValue = String(item.id ?? item.value ?? "");
            return <option key={optionValue} value={optionValue} disabled={item.disabled}>{item.title ?? item.label}</option>;
          })}
        </select>
        {hintText(hint)}
        {errorText(name)}
      </label>
    );
  };

  const showText = (name: string, label: string, opts: TextOptions = {}) => {
    const { type = "text", required = true } = opts;
    const savedValue = editingRecord?.editValues?.[name];
    const rawDefaultValue = opts.defaultValue ?? (savedValue == null ? "" : String(savedValue));
    const defaultValue = type === "datetime-local" && rawDefaultValue
      ? dateTimeLocalInput(rawDefaultValue)
      : type === "date" && rawDefaultValue
        ? rawDefaultValue.slice(0, 10)
        : rawDefaultValue;
    return (
      <label key={name} className={labelClass}>
        <span>{label}{required ? <span aria-hidden className="text-[#a33c36]"> *</span> : null}</span>
        <input
          name={name}
          required={required}
          type={type}
          step={opts.step ?? (type === "number" ? "any" : undefined)}
          min={opts.min}
          max={opts.max}
          minLength={opts.minLength}
          maxLength={opts.maxLength}
          pattern={opts.pattern}
          title={opts.title}
          placeholder={opts.placeholder}
          {...(opts.onChange
            ? {
                value: opts.value ?? "",
                onChange: (event: React.ChangeEvent<HTMLInputElement>) => opts.onChange?.(event.target.value),
              }
            : { defaultValue })}
          className={inputClass(name)}
          {...fieldAria(name)}
        />
        {hintText(opts.hint)}
        {errorText(name)}
      </label>
    );
  };

  const showDetails = (label = "Message", opts: { required?: boolean; minLength?: number; maxLength?: number } = {}) => {
    const { required = true, minLength = 5, maxLength = 5000 } = opts;
    return (
      <label className={labelClass}>
        <span>{label}{required ? <span aria-hidden className="text-[#a33c36]"> *</span> : null}</span>
        <textarea
          name="details"
          required={required}
          minLength={required ? minLength : undefined}
          maxLength={maxLength}
          rows={4}
          defaultValue={String(editingRecord?.editValues?.details ?? "")}
          className={`resize-y rounded-lg border px-3 py-2.5 text-[12px] font-normal outline-none focus:border-[#4a55d4] ${fieldErrors.details ? "border-[#d9534f] bg-[#fffafa]" : "border-[#e5e9f1]"}`}
          {...fieldAria("details")}
        />
        {errorText("details")}
      </label>
    );
  };

  const selectedExamWeekday = selectedExamDate ? weekdayOfIso(selectedExamDate) : null;
  const slotItems = TIME_SLOTS.map((slot) => ({
    value: slot.number,
    label: slot.label,
    disabled: selectedExamWeekday === 0 || (selectedExamWeekday === 6 && slot.number >= 4),
  }));
  const scheduleSlotItems = TIME_SLOTS.map((slot) => ({
    value: slot.number,
    label: slot.label,
    disabled: selectedScheduleWeekday === "6" && slot.number >= 4,
  }));
  const scheduleAudienceItems = [
    ...optionsFor("groupes"),
    ...(optionsFor("groupes").length === 2 ? [{ id: "both", title: "Les deux groupes" }] : []),
  ];
  const slotHint = `Chaque créneau dure ${Math.floor(SLOT_DURATION_MIN / 60)} h ${SLOT_DURATION_MIN % 60} min, avec ${SLOT_BREAK_MIN} min de pause entre deux créneaux.`;
  const scheduleSlotHint = `${slotHint} Aucun cours le dimanche. Le samedi, seuls S1 à S3 sont autorisés.`;
  const courseSelect = (name = "courseId", onChange?: (value: string) => void) =>
    showSelect(name, "Cours", optionsFor("cours"), true, undefined, onChange ? { value: selectedCourseId, onChange } : undefined);

  const specialtyItems = optionsFor("specialites").filter(
    (item) => role !== "director" || !selectedDepartmentId || item.category === selectedDepartmentId,
  );

  const summary = Object.entries(fieldErrors);

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        ref={formRef}
        noValidate
        className="flex max-h-[75vh] flex-col gap-3 overflow-y-auto pr-1"
        onSubmit={submit}
        onChange={(event) => clearFieldError((event.target as unknown as HTMLInputElement).name)}
      >
        {resource === "profile" ? (
          <>
            {showText("name", "Nom complet", { defaultValue: accountName, minLength: 2, maxLength: 160 })}
            {showText("phone", "Téléphone", {
              type: "tel",
              required: false,
              placeholder: "+216 …",
              defaultValue: profile?.phone ?? "",
              pattern: "\\+?[0-9][0-9 .\\-]{6,}",
              title: "Numéro de téléphone invalide (ex. +216 55 234 890).",
              maxLength: 40,
            })}
            {showText("address", "Adresse", { required: false, placeholder: "Adresse de résidence", defaultValue: profile?.address ?? "", maxLength: 500 })}
          </>
        ) : resource === "absences" && role === "professor" ? (
          <>
            {courseSelect("courseId", (courseId) => {
              setSelectedCourseId(courseId);
              setRoster([]);
            })}
            {showText("startsAt", "Date et heure", { type: "datetime-local" })}
            {showText("topic", "Intitulé de la séance", { required: false, maxLength: 180 })}
            {roster.length ? (
              <fieldset data-field="absentStudentIds" tabIndex={-1} className="rounded-lg border border-[#e5e9f1] p-3">
                <legend className="px-1 text-[11px] font-semibold">Étudiants absents</legend>
                <div className="max-h-36 overflow-y-auto">
                  {roster.map((student) => (
                    <label key={student.id} className="flex items-center gap-2 py-1 text-[11px]">
                      <input type="checkbox" name="absentStudentIds" value={student.id} />
                      {student.title}
                    </label>
                  ))}
                </div>
                {errorText("absentStudentIds")}
              </fieldset>
            ) : (
              <p className="text-[11px] text-[#738099]">{selectedCourseId ? "Aucun étudiant inscrit à ce cours." : "Choisissez un cours pour charger le groupe."}</p>
            )}
          </>
        ) : resource === "absences" ? (
          <>
            {showSelect("attendanceRecordId", "Absence à justifier", records.filter((item) => item.status === "À justifier"))}
            {showDetails("Motif et précisions")}
          </>
        ) : resource === "etudiants" && role === "professor" ? (
          <>
            {showSelect("studentId", "Étudiant concerné", records)}
            {showText("title", "Objet du signalement", { placeholder: "Ex. Erreur sur le dossier administratif", minLength: 3, maxLength: 180 })}
            {showDetails("Informations à vérifier")}
          </>
        ) : resource === "messagerie" ? (
          <>
            {showSelect("recipientId", "Destinataire", optionsFor("recipients"))}
            {showText("title", "Objet", { minLength: 2, maxLength: 180 })}
            {showDetails("Message", { minLength: 1, maxLength: 10000 })}
          </>
        ) : resource === "evenements" ? (
          <>
            {showText("title", "Nom de l’événement", { minLength: 3, maxLength: 180 })}
            {showText("location", "Lieu", { minLength: 2, maxLength: 160 })}
            {showText("startsAt", "Date et heure", { type: "datetime-local" })}
            {showDetails("Description")}
          </>
        ) : resource === "offres" ? (
          <>
            {showText("title", "Intitulé du poste", { minLength: 3, maxLength: 180 })}
            {showText("company", "Entreprise", { minLength: 2, maxLength: 180 })}
            {showText("location", "Lieu", { minLength: 2, maxLength: 160 })}
            {showSelect("offerType", "Type d’offre", OFFER_TYPES)}
            {showText("deadline", "Date limite", { type: "date", required: false, min: todayIso() })}
            {showDetails("Description de l’offre", { maxLength: 10000 })}
          </>
        ) : resource === "documents" && role === "professor" ? (
          <>
            {editingRecord ? (
              <p className="rounded-lg bg-[#f8f9fc] px-3 py-2 text-[11px] text-[#738099]">
                Cours associé : <span className="font-semibold text-[#202d46]">{String(editingRecord.editValues?.courseTitle ?? "")}</span>
              </p>
            ) : courseSelect()}
            {showText("title", "Titre du support", { minLength: 3, maxLength: 180 })}
            {showText("url", "Lien du support", { type: "url", placeholder: "https://…", maxLength: 2000 })}
            {showText("mediaType", "Type (PDF, vidéo, lien)", { minLength: 2, maxLength: 120 })}
            {showDetails("Description", { required: false })}
          </>
        ) : resource === "bibliotheque" ? (
          showSelect("itemId", "Ouvrage", records)
        ) : resource === "notes" && role === "professor" ? (
          <>
            {courseSelect()}
            {showSelect("studentId", "Étudiant", optionsFor("etudiants"))}
            {showSelect("examId", "Évaluation", optionsFor("examens"))}
            {showText("grade", "Note obtenue", { type: "number", placeholder: "Ex. 14,5", min: 0 })}
            {showText("maxValue", "Note maximale", { type: "number", required: false, placeholder: "20", min: 0.01, max: 100, hint: "20 par défaut." })}
            {showText("coefficient", "Coefficient", { type: "number", required: false, placeholder: "1", min: 0.01, max: 20, hint: "1 par défaut." })}
            {showDetails("Commentaire", { required: false, maxLength: 1000 })}
          </>
        ) : resource === "notes" ? (
          <>
            {showSelect("id", "Note à valider", records.filter((item) => item.status === "À valider"))}
            <p className="text-[10px] leading-[1.6] text-[#738099]">La validation rendra cette note visible à l’étudiant.</p>
          </>
        ) : resource === "examens" ? (
          <>
            {editingRecord ? (
              <p className="rounded-lg bg-[#f8f9fc] px-3 py-2 text-[11px] text-[#738099]">
                Cours associé : <span className="font-semibold text-[#202d46]">{String(editingRecord.editValues?.courseTitle ?? "")}</span>
              </p>
            ) : courseSelect("courseId", changeExamCourse)}
            {showText("title", "Intitulé", { minLength: 3, maxLength: 180 })}
            <label className={labelClass}>
              <span>Type d’évaluation<span aria-hidden className="text-[#a33c36]"> *</span></span>
              <select
                name="type"
                required
                defaultValue={String(editingRecord?.editValues?.type ?? "")}
                className={inputClass("type")}
                {...fieldAria("type")}
              >
                <option value="">Choisir un type…</option>
                {allowedExamTypes.map((type) => (
                  <option key={type} value={type}>{EXAM_TYPE_LABELS[type]}</option>
                ))}
              </select>
              {errorText("type")}
            </label>
            {showText("examDate", "Date", {
              type: "date",
              min: todayIso(),
              hint: "Aucun examen le dimanche. Le samedi, seuls S1 à S3 sont autorisés.",
              value: selectedExamDate,
              onChange: (date) => {
                setSelectedExamDate(date);
                if (date && selectedExamSlot && !isExamDateAndSlotAllowed(date, Number(selectedExamSlot))) {
                  setSelectedExamSlot("");
                }
                clearFieldError("examDate");
                clearFieldError("slot");
              },
            })}
            {showSelect(
              "slot",
              "Créneau",
              slotItems,
              true,
              `${slotHint} Le samedi, seuls S1 à S3 sont autorisés; aucun créneau le dimanche.`,
              {
                value: selectedExamSlot,
                onChange: (slot) => {
                  setSelectedExamSlot(slot);
                  clearFieldError("slot");
                },
              },
            )}
            {showSelect("roomId", "Salle", optionsFor("salles"), false)}
            {showSelect(
              "academicClassId",
              "Classe concernée",
              optionsFor("classes"),
              true,
              !selectedCourseId
                ? "Choisissez d’abord un cours."
                : classOptionsError
                  ? classOptionsError
                  : classOptionsCourseId !== selectedCourseId
                    ? "Chargement des classes compatibles avec le cours…"
                    : optionsFor("classes").length
                      ? "Seuls les étudiants inscrits à ce cours et affectés à cette classe seront notifiés."
                      : "Aucune classe compatible n’est disponible pour ce cours et cette année universitaire.",
              {
                value: selectedClassId,
                onChange: (classId) => {
                  setSelectedClassId(classId);
                  clearFieldError("academicClassId");
                },
                placeholder: !selectedCourseId
                  ? "Choisissez d’abord un cours…"
                  : classOptionsError
                    ? "Classes indisponibles"
                    : classOptionsCourseId !== selectedCourseId
                      ? "Chargement…"
                      : optionsFor("classes").length
                        ? "Choisir une classe…"
                        : "Aucune classe disponible",
                disabled: !selectedCourseId || classOptionsCourseId !== selectedCourseId || !!classOptionsError,
              },
            )}
            {role === "department" && !editingRecord ? (
              <fieldset data-field="professorIds" tabIndex={-1} className="rounded-lg border border-[#e5e9f1] p-3">
                <legend className="px-1 text-[11px] font-semibold">Enseignants surveillants (facultatif)</legend>
                <div className="max-h-36 overflow-y-auto">
                  {(selectedCourseId ? optionsFor("examProctors") : []).map((professor) => (
                    <label key={professor.id} className="flex items-center gap-2 py-1 text-[11px]">
                      <input
                        type="checkbox"
                        name="professorIds"
                        value={professor.id}
                        checked={selectedProfessorIds.includes(professor.id ?? "")}
                        onChange={(event) => setSelectedProfessorIds((current) =>
                          event.target.checked
                            ? [...current, professor.id ?? ""]
                            : current.filter((id) => id !== professor.id),
                        )}
                      />
                      {professor.title}
                    </label>
                  ))}
                  {!selectedCourseId ? (
                    <p className="text-[11px] text-[#738099]">Choisissez un cours pour voir ses enseignants affectés.</p>
                  ) : optionsFor("examProctors").length === 0 ? (
                    <p className="text-[11px] text-[#738099]">Aucun enseignant n’est affecté à ce cours.</p>
                  ) : null}
                </div>
                {errorText("professorIds")}
              </fieldset>
            ) : null}
          </>
        ) : resource === "classes" ? (
          <>
            {showText("code", "Code de classe", {
              minLength: 2,
              maxLength: 40,
              placeholder: "DSI3.1",
              pattern: "[A-Za-z0-9][A-Za-z0-9._ -]*",
            })}
            {!editingRecord ? (
              <>
                {showSelect("specialtyId", "Spécialité", optionsFor("specialites"))}
                {showSelect("academicYearId", "Année universitaire", optionsFor("annees"))}
                {showText("yearLevel", "Niveau", { type: "number", min: 1, max: 6, step: 1, placeholder: "3" })}
              </>
            ) : null}
            {showText("capacity", `Capacité (maximum ${MAX_CLASS_CAPACITY} étudiants)`, {
              type: "number",
              min: 1,
              max: MAX_CLASS_CAPACITY,
              step: 1,
              defaultValue: editingRecord ? undefined : String(MAX_CLASS_CAPACITY),
              hint: editingRecord
                ? `${String(editingRecord.editValues?.studentCount ?? 0)} étudiant(s) actuellement affecté(s).`
                : `Une classe peut accueillir entre 1 et ${MAX_CLASS_CAPACITY} étudiants.`,
            })}
          </>
        ) : resource === "salles" ? (
          <>
            {showText("code", "Nom ou code de la salle", { minLength: 1, maxLength: 40 })}
            {showSelect("buildingId", "Bâtiment existant", optionsFor("batiments"), false, "Choisissez un bâtiment de la liste…")}
            {showText("newBuilding", "…ou nouveau bâtiment", { required: false, minLength: 2, maxLength: 100, hint: "À remplir seulement si le bâtiment n’est pas dans la liste." })}
            {showText("capacity", "Capacité (places)", { type: "number", placeholder: "30", min: 1, max: 5000, step: 1 })}
          </>
        ) : resource === "cours" ? (
          <>
            {showText("code", "Code du cours", { minLength: 2, maxLength: 30 })}
            {showText("title", "Nom du cours", { minLength: 3, maxLength: 180 })}
            {showText("credits", "Crédits", { type: "number", placeholder: "4", min: 0, max: 60, step: 1 })}
            {showSelect("semesterId", "Semestre", optionsFor("semestres"))}
            {role === "director"
              ? showSelect("departmentId", "Département", optionsFor("departements"), true, undefined, {
                  value: selectedDepartmentId,
                  onChange: setSelectedDepartmentId,
                })
              : null}
            {showSelect("specialtyId", "Filière", specialtyItems)}
            {showSelect("professorId", "Enseignant", optionsFor("equipe").filter((item) => item.status === "Enseignant"), false)}
          </>
        ) : resource === "emploi-du-temps" ? (
          <>
            {courseSelect("courseId", changeScheduleCourse)}
            {showSelect(
              "weekday",
              "Jour",
              WEEKDAYS,
              true,
              "Aucune séance le dimanche.",
              {
                value: selectedScheduleWeekday,
                onChange: (weekday) => {
                  setSelectedScheduleWeekday(weekday);
                  if (
                    selectedScheduleSlot &&
                    !isScheduleWeekdayAndSlotAllowed(Number(weekday), Number(selectedScheduleSlot))
                  ) {
                    setSelectedScheduleSlot("");
                  }
                  clearFieldError("weekday");
                  clearFieldError("slot");
                },
              },
            )}
            {showSelect(
              "slot",
              "Créneau",
              scheduleSlotItems,
              true,
              scheduleSlotHint,
              {
                value: selectedScheduleSlot,
                onChange: (slot) => {
                  setSelectedScheduleSlot(slot);
                  clearFieldError("slot");
                },
              },
            )}
            {showSelect("sessionType", "Type de séance", SESSION_TYPES)}
            {showSelect(
              "academicClassId",
              "Classe",
              optionsFor("classes"),
              true,
              !selectedCourseId
                ? "Choisissez d’abord un cours."
                : classOptionsError
                  ? classOptionsError
                  : classOptionsCourseId !== selectedCourseId
                    ? "Chargement des classes compatibles avec le cours…"
                    : "Choisissez la classe concernée par cette séance.",
              {
                value: selectedScheduleClassId,
                onChange: changeScheduleClass,
                placeholder: !selectedCourseId
                  ? "Choisissez d’abord un cours…"
                  : classOptionsError
                    ? "Classes indisponibles"
                    : classOptionsCourseId !== selectedCourseId
                      ? "Chargement…"
                      : "Choisir une classe…",
                disabled: !selectedCourseId || classOptionsCourseId !== selectedCourseId || !!classOptionsError,
              },
            )}
            {showSelect(
              "groupId",
              "Groupes concernés",
              scheduleAudienceItems,
              true,
              !selectedScheduleClassId
                ? "Choisissez d’abord une classe."
                : groupOptionsError
                  ? groupOptionsError
                  : groupOptionsCourseId !== selectedCourseId || groupOptionsClassId !== selectedScheduleClassId
                    ? "Chargement des groupes de la classe…"
                    : "Choisissez GRP 1, GRP 2 ou les deux groupes. Seuls les étudiants des groupes choisis verront la séance.",
              {
                value: selectedScheduleGroupId,
                onChange: (groupId) => {
                  setSelectedScheduleGroupId(groupId);
                  clearFieldError("groupId");
                },
                placeholder: !selectedCourseId
                  ? "Choisissez d’abord un cours…"
                  : !selectedScheduleClassId
                    ? "Choisissez d’abord une classe…"
                  : groupOptionsError
                    ? "Groupes indisponibles"
                    : groupOptionsCourseId !== selectedCourseId || groupOptionsClassId !== selectedScheduleClassId
                      ? "Chargement…"
                      : scheduleAudienceItems.length
                        ? "Choisir les groupes…"
                        : "Aucun groupe configuré pour cette classe",
                disabled:
                  !selectedCourseId ||
                  !selectedScheduleClassId ||
                  groupOptionsCourseId !== selectedCourseId ||
                  groupOptionsClassId !== selectedScheduleClassId ||
                  !!groupOptionsError,
              },
            )}
            {showSelect("roomId", "Salle", optionsFor("salles"), false)}
          </>
        ) : resource === "departements" ? (
          <>
            {showText("code", "Code du département", {
              minLength: 2,
              maxLength: 20,
              pattern: "[A-Za-z0-9\\-]+",
              title: "Le code ne peut contenir que des lettres, chiffres et tirets.",
            })}
            {showText("name", "Nom du département", { minLength: 3, maxLength: 160 })}
            {showDetails("Description", { required: false, maxLength: 2000 })}
          </>
        ) : resource === "equipe" ? (
          <>
            {courseSelect()}
            {showSelect("professorId", "Enseignant", optionsFor("equipe").filter((item) => item.status === "Enseignant"))}
          </>
        ) : resource === "inscriptions" ? (
          <>
            {courseSelect()}
            {showSelect("studentId", "Étudiant", optionsFor("etudiants"))}
            {showSelect("academicYearId", "Année universitaire", optionsFor("annees"))}
            <p className="text-[10px] leading-[1.6] text-[#738099]">Le groupe de l’étudiant provient de son dossier : il n’est pas saisi ici.</p>
          </>
        ) : resource === "applications" && role !== "student" ? (
          <>
            {showSelect("id", "Candidature à traiter", records.filter((item) => ["Soumise", "En cours"].includes(item.status)))}
            {showSelect("status", "Décision", [
              { value: "IN_REVIEW", label: "Placer en cours d’examen" },
              { value: "ACCEPTED", label: "Accepter" },
              { value: "REJECTED", label: "Refuser" },
            ])}
          </>
        ) : resource === "reclamations" && role !== "student" ? (
          <>
            {showSelect("id", "Réclamation à traiter", records.filter((item) => ["En attente", "En cours d’examen", "À compléter"].includes(item.status)))}
            {showSelect("status", "Décision", [
              { value: "IN_REVIEW", label: "En cours d’examen" },
              { value: "APPROVED", label: "Résolue" },
              { value: "REJECTED", label: "Rejetée" },
              { value: "NEEDS_INFO", label: "Informations complémentaires" },
            ])}
            {showDetails("Réponse au demandeur", { required: false, maxLength: 2000 })}
          </>
        ) : resource === "validations" ? (
          <>
            {showSelect("id", "Demande à traiter", records.filter((item) => ["En attente", "En cours d’examen", "À compléter"].includes(item.status)))}
            {showSelect("status", "Décision", [
              { value: "IN_REVIEW", label: "En cours d’examen" },
              { value: "APPROVED", label: "Approuver" },
              { value: "REJECTED", label: "Refuser" },
              { value: "NEEDS_INFO", label: "Informations complémentaires" },
            ])}
            {showDetails("Note de décision", { required: false, maxLength: 2000 })}
          </>
        ) : genericRequest ? (
          <>
            {showText("title", "Objet", { minLength: 3, maxLength: 180 })}
            {showDetails()}
          </>
        ) : null}

        {error || summary.length ? (
          <div role="alert" className="rounded-lg bg-[#fff5f4] p-3 text-[11px] leading-[1.6] text-[#a33c36]">
            {error ? <p className="font-semibold">{error}</p> : null}
            {summary.length ? (
              <ul className="mt-1 list-disc pl-4">
                {summary.map(([name, message]) => (
                  <li key={name}>
                    {FIELD_LABELS[name] ? (
                      <button
                        type="button"
                        className="font-semibold underline"
                        onClick={() => formRef.current && focusFirstInvalid(formRef.current, [name])}
                      >
                        {FIELD_LABELS[name]}
                      </button>
                    ) : (
                      <span className="font-semibold">{name === "_form" ? "Formulaire" : name}</span>
                    )}
                    {" : "}
                    {message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#e5e9f1] px-3.5 py-2.5 text-[12px] font-semibold text-[#738099]">Annuler</button>
          <button type="submit" disabled={submitting} className="rounded-lg bg-[#4a55d4] px-3.5 py-2.5 text-[12px] font-semibold text-white disabled:cursor-wait disabled:opacity-70">
            {submitting ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
