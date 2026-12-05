"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { focusFirstInvalid, readFailure, validateForm, type FieldErrors } from "@/lib/form-validation";
import type { WorkspaceDefinition } from "@/lib/workspaces";

type RoleName = "STUDENT" | "PROFESSOR" | "DEPARTMENT_HEAD" | "DIRECTOR";
type CreatableRole = Exclude<RoleName, "DIRECTOR">;
type DepartmentOption = { id: string; name: string; code: string };
type ClassOption = {
  id: string;
  code: string;
  yearLevel: number;
  capacity: number;
  _count: { students: number };
  specialtyId: string;
  specialty: { name: string; departmentId: string };
  academicYear: { label: string; isCurrent: boolean };
  groups: { id: string; code: string }[];
};
type CourseOption = { id: string; code: string; title: string; departmentId: string };
type SpecialtyOption = { id: string; code: string; name: string; departmentId: string };
type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  canManage: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  departmentId: string | null;
  department: { name: string } | null;
  studentNumber: string | null;
  staffNumber: string | null;
  phone: string | null;
  address: string | null;
  yearLevel: number | null;
  academicClassId: string | null;
  specialtyId: string | null;
  groupId: string | null;
  academicClass: { code: string } | null;
  specialty: { name: string } | null;
  studentGroup: { code: string } | null;
  courseAssignments: { courseId: string; course: { code: string } }[];
};
type UserApiResult = {
  records: ManagedUser[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  departments: DepartmentOption[];
  classes: ClassOption[];
  specialties: SpecialtyOption[];
  courses: CourseOption[];
  emailDomain: string;
};
type Credential = {
  email?: string;
  temporaryPassword?: string;
  credentialDelivery?: "sent" | "displayed" | "failed";
  deliveryNotice?: string;
};
type UserForm = {
  name: string;
  email: string;
  role: RoleName;
  departmentId: string;
  studentNumber: string;
  staffNumber: string;
  phone: string;
  address: string;
  academicClassId: string;
  specialtyId: string;
  groupId: string;
  courseIds: string[];
};

const roleLabels: Record<RoleName, string> = {
  STUDENT: "Étudiant",
  PROFESSOR: "Enseignant",
  DEPARTMENT_HEAD: "Chef de département",
  DIRECTOR: "Direction",
};

const emptyForm = (departmentId = ""): UserForm => ({
  name: "",
  email: "",
  role: "STUDENT",
  departmentId,
  studentNumber: "",
  staffNumber: "",
  phone: "",
  address: "",
  academicClassId: "",
  specialtyId: "",
  groupId: "",
  courseIds: [],
});

function PageTitle({ title, description }: { title: string; description: string }) {
  return (
    <header>
      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#4a55d4]">ISET DE RADÈS</p>
      <h1 className="mt-[5px] text-[28px] font-bold leading-[1.35]">{title}</h1>
      <p className="mt-2 max-w-3xl text-[12px] leading-[1.7] text-[#738099]">{description}</p>
    </header>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#152449]/45 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#e5e9f1] bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg px-3 py-1 text-[22px] text-[#738099] hover:bg-[#f3f5fa]">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

type FieldProps = {
  name: string;
  error?: string;
  hint?: string;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  title?: string;
};

const fieldBorder = (error?: string) => (error ? "border-[#d9534f] bg-[#fffafa]" : "border-[#e5e9f1]");

function FieldError({ name, error }: { name: string; error?: string }) {
  return error ? (
    <span id={`error-${name}`} role="alert" className="text-[11px] font-normal leading-[1.5] text-[#a33c36]">{error}</span>
  ) : null;
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
  name,
  error,
  hint,
  maxLength,
  minLength,
  pattern,
  title,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
} & FieldProps) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
      <span>{label}{required ? <span aria-hidden className="text-[#a33c36]"> *</span> : null}</span>
      <input
        name={name}
        required={required}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        minLength={minLength}
        pattern={pattern}
        title={title}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `error-${name}` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`h-10 rounded-lg border px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4] ${fieldBorder(error)}`}
      />
      {hint ? <span className="text-[10px] font-normal text-[#738099]">{hint}</span> : null}
      <FieldError name={name} error={error} />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  required = false,
  name,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  required?: boolean;
} & FieldProps) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
      <span>{label}{required ? <span aria-hidden className="text-[#a33c36]"> *</span> : null}</span>
      <select
        name={name}
        required={required}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `error-${name}` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`h-10 rounded-lg border bg-white px-3 text-[13px] font-normal outline-none focus:border-[#4a55d4] ${fieldBorder(error)}`}
      >
        {options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
      </select>
      <FieldError name={name} error={error} />
    </label>
  );
}

/** Bandeau récapitulatif : message général + liste « champ : erreur ». */
function ErrorSummary({
  message,
  fields,
  labels,
  form,
}: {
  message: string;
  fields: FieldErrors;
  labels: Record<string, string>;
  form: React.RefObject<HTMLFormElement | null>;
}) {
  const entries = Object.entries(fields);
  if (!message && !entries.length) return null;
  return (
    <div role="alert" className="rounded-lg bg-[#fff0ef] p-3 text-[12px] text-[#a33c36]">
      {message ? <p className="font-semibold">{message}</p> : null}
      {entries.length ? (
        <ul className="mt-1 list-disc pl-4 text-[11px] leading-[1.6]">
          {entries.map(([name, text]) => (
            <li key={name}>
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => form.current && focusFirstInvalid(form.current, [name])}
              >
                {labels[name] ?? name}
              </button>
              {" : "}{text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const USER_FIELD_LABELS: Record<string, string> = {
  name: "Nom complet",
  email: "Adresse e-mail",
  role: "Rôle",
  departmentId: "Département",
  phone: "Téléphone",
  address: "Adresse",
  studentNumber: "Matricule étudiant",
  staffNumber: "Matricule professionnel",
  specialtyId: "Spécialité",
  academicClassId: "Classe / année",
  groupId: "Groupe",
  courseIds: "Cours affectés",
};
const USER_FIELD_ALIASES: Record<string, string> = { courseCodes: "courseIds" };
const PHONE_PATTERN = "\\+?[0-9][0-9 .\\-]{6,}";
const PHONE_TITLE = "Numéro de téléphone invalide (ex. +216 55 234 890).";

function CredentialNotice({
  credential,
  onClose,
}: {
  credential: Credential & { name?: string };
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!credential.temporaryPassword) {
    return (
      <Modal title="Compte créé" onClose={onClose}>
        <div className="rounded-lg bg-[#eaf6f1] p-4 text-[13px] text-[#237b63]">
          Le compte est créé et les identifiants temporaires ont été envoyés à {credential.email}.
        </div>
        <button type="button" onClick={onClose} className="mt-4 rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white">Fermer</button>
      </Modal>
    );
  }
  const credentialText = `Adresse : ${credential.email ?? ""}\nMot de passe temporaire : ${credential.temporaryPassword}`;
  return (
    <Modal title="Identifiants temporaires" onClose={onClose}>
      <div className="rounded-lg border border-[#f1dba9] bg-[#fff9eb] p-4">
        <p className="text-[13px] font-semibold text-[#7d5918]">À transmettre une seule fois par un canal sécurisé</p>
        <p className="mt-2 break-all text-[12px] text-[#202d46]">Adresse : {credential.email}</p>
        <p className="mt-1 break-all font-mono text-[13px] font-semibold text-[#202d46]">Mot de passe : {credential.temporaryPassword}</p>
        <p className="mt-3 text-[11px] leading-5 text-[#738099]">
          Le compte devra définir son propre mot de passe à la première connexion.
          {credential.deliveryNotice ? ` ${credential.deliveryNotice}` : ""}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(credentialText);
            setCopied(true);
          }}
          className="rounded-lg border border-[#d9ddff] px-4 py-2.5 text-[12px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff]"
        >
          {copied ? "Copié" : "Copier les identifiants"}
        </button>
        <button type="button" onClick={onClose} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white">Terminer</button>
      </div>
    </Modal>
  );
}

export function UserManagementPage({
  workspace,
}: {
  workspace: WorkspaceDefinition;
}) {
  const departmentManager = workspace.role === "department";
  const isDirector = workspace.role === "director";
  const [data, setData] = useState<UserApiResult | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const userFormRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [credential, setCredential] = useState<(Credential & { name?: string }) | null>(null);
  const [confirming, setConfirming] = useState<{ user: ManagedUser; action: "ACTIVATE" | "DEACTIVATE" | "RESET_PASSWORD" } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "10",
        q: query.trim(),
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(departmentFilter ? { departmentId: departmentFilter } : {}),
      });
      fetch(`/api/management/users?${params}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const result = await response.json() as UserApiResult & { error?: string };
          if (!response.ok) throw new Error(result.error ?? "Impossible de charger les comptes.");
          if (!controller.signal.aborted) setData(result);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Impossible de charger les comptes.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, query, roleFilter, departmentFilter, refresh]);

  const initialDepartmentId = departmentManager ? data?.departments[0]?.id ?? "" : "";
  const classes = useMemo(
    () => (data?.classes ?? []).filter((item) => item.specialty.departmentId === form.departmentId),
    [data?.classes, form.departmentId],
  );
  const specialties = useMemo(
    () => (data?.specialties ?? []).filter((item) => item.departmentId === form.departmentId),
    [data?.specialties, form.departmentId],
  );
  const courses = useMemo(
    () => (data?.courses ?? []).filter((item) => item.departmentId === form.departmentId),
    [data?.courses, form.departmentId],
  );
  const groups = classes.find((item) => item.id === form.academicClassId)?.groups ?? [];
  const allowedCreateRoles: CreatableRole[] = isDirector
    ? ["STUDENT", "PROFESSOR", "DEPARTMENT_HEAD"]
    : ["STUDENT", "PROFESSOR"];

  function startCreate() {
    setEditing(null);
    setForm(emptyForm(initialDepartmentId));
    setError("");
    setFormError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  function startEdit(user: ManagedUser) {
    setEditing(user);
    setForm({
      name: user.name,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId ?? "",
      studentNumber: user.studentNumber ?? "",
      staffNumber: user.staffNumber ?? "",
      phone: user.phone ?? "",
      address: user.address ?? "",
      academicClassId: user.academicClassId ?? "",
      specialtyId: user.specialtyId ?? "",
      groupId: user.groupId ?? "",
      courseIds: user.courseAssignments.map((assignment) => assignment.courseId),
    });
    setError("");
    setFormError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  function setFormField<K extends keyof UserForm>(field: K, value: UserForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    clearFieldError(field);
  }

  function clearFieldError(field: string) {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  /** Règles propres au rôle, en plus des contraintes HTML de chaque champ. */
  function userFormErrors(): FieldErrors {
    const errors: FieldErrors = {};
    if (!editing && !form.departmentId) errors.departmentId = "Veuillez choisir un département.";
    if (form.role === "STUDENT" && form.groupId && !form.academicClassId) {
      errors.groupId = "Choisissez d’abord une classe pour pouvoir sélectionner un groupe.";
    }
    if (form.role === "STUDENT" && form.academicClassId) {
      const selectedClass = classes.find((item) => item.id === form.academicClassId);
      if (
        selectedClass &&
        selectedClass._count.students >= selectedClass.capacity &&
        selectedClass.id !== editing?.academicClassId
      ) {
        errors.academicClassId = `Cette classe est complète (${selectedClass._count.students}/${selectedClass.capacity}).`;
      }
    }
    return errors;
  }

  async function submitUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setFormError("");
    const clientErrors = { ...validateForm(formElement), ...userFormErrors() };
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      setFormError("Le formulaire contient des erreurs : corrigez les champs signalés.");
      focusFirstInvalid(formElement, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setError("");
    try {
      const endpoint = "/api/management/users";
      const payload = editing
        ? {
            id: editing.id,
            name: form.name,
            email: form.email,
            phone: form.phone || null,
            address: form.address || null,
            ...(form.role === "STUDENT"
              ? {
                  academicClassId: form.academicClassId || null,
                  specialtyId: form.specialtyId || null,
                  groupId: form.groupId || null,
                }
              : {}),
            ...(form.role === "PROFESSOR" ? { courseIds: form.courseIds } : {}),
          }
        : {
            name: form.name,
            email: form.email,
            role: form.role,
            departmentId: form.departmentId,
            studentNumber: form.studentNumber || undefined,
            staffNumber: form.staffNumber || undefined,
            phone: form.phone || undefined,
            address: form.address || undefined,
            academicClassId: form.academicClassId || undefined,
            specialtyId: form.specialtyId || undefined,
            groupId: form.groupId || undefined,
            courseCodes: form.courseIds.map((id) => data?.courses.find((course) => course.id === id)?.code).filter((code): code is string => Boolean(code)),
          };
      const response = await fetch(endpoint, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({})) as Credential & { error?: string; user?: ManagedUser };
      if (!response.ok) {
        const failure = readFailure(result, "L’enregistrement a échoué.");
        const mapped: FieldErrors = {};
        for (const [name, message] of Object.entries(failure.fields)) {
          mapped[USER_FIELD_ALIASES[name] ?? name] = message;
        }
        setFieldErrors(mapped);
        setFormError(failure.message);
        if (Object.keys(mapped).length) focusFirstInvalid(formElement, Object.keys(mapped));
        return;
      }
      setFormOpen(false);
      setNotice(editing ? "Les informations du compte ont été mises à jour." : "Le compte a été créé.");
      setCredential(editing ? null : { ...result, name: form.name });
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "L’enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  }

  async function performAction() {
    if (!confirming) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/management/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: confirming.user.id, action: confirming.action }),
      });
      const result = await response.json() as Credential & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "L’opération a échoué.");
      if (confirming.action === "RESET_PASSWORD") {
        setCredential({ ...result, email: confirming.user.email, name: confirming.user.name });
      } else {
        setNotice(confirming.action === "ACTIVATE" ? "Le compte a été activé." : "Le compte a été désactivé.");
      }
      setConfirming(null);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "L’opération a échoué.");
    } finally {
      setSaving(false);
    }
  }

  const pageCount = data?.pageCount ?? 1;
  const rows = data?.records ?? [];

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <PageTitle
        title={departmentManager ? "Comptes du département" : "Comptes institutionnels"}
        description={departmentManager
          ? "Gérez les comptes étudiants et enseignants de votre département, leurs accès et leurs affectations pédagogiques."
          : "Gérez les utilisateurs de l’établissement, leurs départements, leurs rôles et leurs accès."}
      />

      <section className="rounded-xl border border-[#e5e9f1] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Rechercher un nom, e-mail ou matricule</span>
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
              placeholder="Rechercher un nom, e-mail ou matricule…"
              className="h-10 w-full rounded-lg border border-[#e5e9f1] px-3 text-[12px] outline-none focus:border-[#4a55d4]"
            />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex">
            <select
              aria-label="Filtrer par rôle"
              value={roleFilter}
              onChange={(event) => { setRoleFilter(event.target.value); setPage(1); }}
              className="h-10 rounded-lg border border-[#e5e9f1] bg-white px-3 text-[12px]"
            >
              <option value="">Tous les rôles</option>
              <option value="STUDENT">Étudiants</option>
              <option value="PROFESSOR">Enseignants</option>
              {isDirector ? <option value="DEPARTMENT_HEAD">Chefs de département</option> : null}
              {isDirector ? <option value="DIRECTOR">Direction</option> : null}
            </select>
            {isDirector ? (
              <select
                aria-label="Filtrer par département"
                value={departmentFilter}
                onChange={(event) => { setDepartmentFilter(event.target.value); setPage(1); }}
                className="h-10 rounded-lg border border-[#e5e9f1] bg-white px-3 text-[12px]"
              >
                <option value="">Tous les départements</option>
                {(data?.departments ?? []).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            ) : null}
            <button type="button" disabled={!data || loading} onClick={() => setImportOpen(true)} className="h-10 rounded-lg border border-[#d9ddff] px-4 text-[12px] font-semibold text-[#4a55d4] hover:bg-[#eef0ff] disabled:cursor-not-allowed disabled:opacity-50">
              Importer CSV / Excel
            </button>
            <button type="button" disabled={!data || loading} onClick={startCreate} className="h-10 rounded-lg bg-[#4a55d4] px-4 text-[12px] font-semibold text-white hover:bg-[#3f49bd] disabled:cursor-not-allowed disabled:opacity-50">
              Créer un compte
            </button>
          </div>
        </div>

        {notice ? <p role="status" className="mt-4 rounded-lg bg-[#eaf6f1] px-3 py-2 text-[12px] text-[#237b63]">{notice}</p> : null}
        {error && !formOpen && !importOpen ? <p role="alert" className="mt-4 rounded-lg bg-[#fff0ef] px-3 py-2 text-[12px] text-[#a33c36]">{error}</p> : null}

        <div className="mt-4 hidden overflow-x-auto lg:block">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#e5e9f1] text-[#738099]">
                <th scope="col" className="px-3 py-3 font-semibold">Compte</th>
                <th scope="col" className="px-3 py-3 font-semibold">Rôle · département</th>
                <th scope="col" className="px-3 py-3 font-semibold">Affectation académique</th>
                <th scope="col" className="px-3 py-3 font-semibold">État</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f5]">
              {rows.map((user) => <UserTableRow key={user.id} user={user} onEdit={() => startEdit(user)} onAction={(action) => setConfirming({ user, action })} />)}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 lg:hidden">
          {rows.map((user) => (
            <article key={user.id} className="rounded-lg border border-[#e5e9f1] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-[13px] font-semibold">{user.name}</h2>
                  <p className="mt-1 break-all text-[11px] text-[#738099]">{user.email}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${user.isActive ? "bg-[#eaf6f1] text-[#237b63]" : "bg-[#fff0ef] text-[#a33c36]"}`}>
                  {user.isActive ? "Actif" : "Inactif"}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-[#738099]">{roleLabels[user.role]} · {user.department?.name ?? "Sans département"}</p>
              <p className="mt-1 text-[11px] text-[#738099]">{academicSummary(user)}</p>
              {user.mustChangePassword ? <p className="mt-1 text-[10px] font-semibold text-[#a36c16]">Changement de mot de passe requis</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {user.canManage ? <>
                  <ActionButton label="Modifier" onClick={() => startEdit(user)} />
                  <ActionButton label="Réinitialiser le mot de passe" onClick={() => setConfirming({ user, action: "RESET_PASSWORD" })} />
                  <ActionButton label={user.isActive ? "Désactiver" : "Activer"} danger={user.isActive} onClick={() => setConfirming({ user, action: user.isActive ? "DEACTIVATE" : "ACTIVATE" })} />
                </> : <span className="self-center text-[10px] text-[#738099]">Compte protégé</span>}
              </div>
            </article>
          ))}
        </div>

        {loading ? <div className="mt-4 h-20 animate-pulse rounded-lg bg-[#f3f5fa]" aria-label="Chargement des comptes" /> : null}
        {!loading && !error && rows.length === 0 ? <p className="py-10 text-center text-[12px] text-[#738099]">Aucun compte ne correspond à ces critères.</p> : null}

        <div className="mt-4 flex flex-col gap-3 border-t border-[#e5e9f1] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-[#738099]">{data?.total ?? 0} compte(s) · page {page} sur {pageCount}</p>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-[#e5e9f1] px-3 py-2 text-[11px] disabled:opacity-40">Précédent</button>
            <button type="button" disabled={page >= pageCount || loading} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="rounded-lg border border-[#e5e9f1] px-3 py-2 text-[11px] disabled:opacity-40">Suivant</button>
          </div>
        </div>
      </section>

      {formOpen ? (
        <Modal title={editing ? "Modifier un compte" : "Créer un compte"} onClose={() => setFormOpen(false)}>
          <form ref={userFormRef} noValidate onSubmit={submitUser} className="flex flex-col gap-4">
            <ErrorSummary message={formError} fields={fieldErrors} labels={USER_FIELD_LABELS} form={userFormRef} />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="name" error={fieldErrors.name} minLength={2} maxLength={160} label="Nom complet" required value={form.name} onChange={(value) => setFormField("name", value)} />
              <TextField name="email" error={fieldErrors.email} maxLength={320} label="Adresse e-mail (facultative)" type="email" placeholder={`Générée en @${data?.emailDomain ?? "iset.rnu.tn"}`} value={form.email} onChange={(value) => setFormField("email", value)} />
              {!editing ? (
                <SelectField
                  name="role"
                  error={fieldErrors.role}
                  label="Rôle"
                  required
                  value={form.role}
                  onChange={(value) => setFormField("role", value as RoleName)}
                  options={allowedCreateRoles.map((role) => ({ value: role, label: roleLabels[role] }))}
                />
              ) : (
                <div className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
                  Rôle
                  <div className="flex h-10 items-center rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal">{roleLabels[form.role]}</div>
                </div>
              )}
              {isDirector ? (
                <SelectField
                  name="departmentId"
                  error={fieldErrors.departmentId}
                  label="Département"
                  required
                  value={form.departmentId}
                  onChange={(value) => {
                    clearFieldError("departmentId");
                    setForm((current) => ({ ...current, departmentId: value, academicClassId: "", specialtyId: "", groupId: "", courseIds: [] }));
                  }}
                  options={[
                    { value: "", label: "Choisir un département…" },
                    ...(data?.departments ?? []).map((department) => ({ value: department.id, label: department.name })),
                  ]}
                />
              ) : (
                <div className="flex flex-col gap-1.5 text-[12px] font-semibold text-[#202d46]">
                  Département
                  <div className="flex h-10 items-center rounded-lg border border-[#e5e9f1] px-3 text-[13px] font-normal">{data?.departments[0]?.name ?? "Département associé au compte"}</div>
                </div>
              )}
              <TextField name="phone" error={fieldErrors.phone} pattern={PHONE_PATTERN} title={PHONE_TITLE} maxLength={40} placeholder="+216 55 234 890" label="Téléphone" value={form.phone} onChange={(value) => setFormField("phone", value)} />
              <TextField name="address" error={fieldErrors.address} maxLength={500} label="Adresse" value={form.address} onChange={(value) => setFormField("address", value)} />
              {form.role === "STUDENT" ? (
                <>
                  {!editing ? <TextField name="studentNumber" error={fieldErrors.studentNumber} maxLength={40} label="Matricule étudiant (facultatif)" value={form.studentNumber} onChange={(value) => setFormField("studentNumber", value)} /> : null}
                  <SelectField
                    name="specialtyId"
                    error={fieldErrors.specialtyId}
                    label="Spécialité"
                    value={form.specialtyId}
                    onChange={(value) => setForm((current) => ({ ...current, specialtyId: value, academicClassId: "", groupId: "" }))}
                    options={[
                      { value: "", label: "Choisir une spécialité…" },
                      ...specialties.map((specialty) => ({ value: specialty.id, label: `${specialty.name} (${specialty.code})` })),
                    ]}
                  />
                  <SelectField
                    name="academicClassId"
                    error={fieldErrors.academicClassId}
                    label="Classe / année"
                    value={form.academicClassId}
                    onChange={(value) => {
                      clearFieldError("academicClassId");
                      const selectedClass = classes.find((item) => item.id === value);
                      setForm((current) => ({
                        ...current,
                        academicClassId: value,
                        specialtyId: selectedClass?.specialtyId ?? current.specialtyId,
                        groupId: "",
                      }));
                    }}
                    options={[
                      { value: "", label: "Sans classe assignée" },
                      ...classes
                        .filter((item) => !form.specialtyId || item.specialtyId === form.specialtyId)
                        .map((item) => ({
                          value: item.id,
                          label: `${item.code} · ${item.specialty.name} · ${item.academicYear.label} · ${item._count.students}/${item.capacity}${item.academicYear.isCurrent ? " · année active" : ""}`,
                          disabled:
                            item._count.students >= item.capacity &&
                            item.id !== editing?.academicClassId,
                        })),
                    ]}
                  />
                  <SelectField
                    name="groupId"
                    error={fieldErrors.groupId}
                    label="Groupe"
                    value={form.groupId}
                    onChange={(value) => setFormField("groupId", value)}
                    options={[
                      { value: "", label: "Sans groupe assigné" },
                      ...groups.map((group) => ({ value: group.id, label: group.code })),
                    ]}
                  />
                </>
              ) : null}
              {form.role === "PROFESSOR" ? (
                <>
                  {!editing ? <TextField name="staffNumber" error={fieldErrors.staffNumber} maxLength={40} label="Matricule professionnel (facultatif)" value={form.staffNumber} onChange={(value) => setFormField("staffNumber", value)} /> : null}
                  <fieldset data-field="courseIds" tabIndex={-1} className="sm:col-span-2">
                    <legend className="mb-2 text-[12px] font-semibold">Cours et matières affectés</legend>
                    <div className="grid max-h-44 gap-2 overflow-y-auto rounded-lg border border-[#e5e9f1] p-3 sm:grid-cols-2">
                      {courses.map((course) => (
                        <label key={course.id} className="flex items-start gap-2 text-[11px] font-normal">
                          <input
                            type="checkbox"
                            checked={form.courseIds.includes(course.id)}
                            onChange={(event) => setForm((current) => ({
                              ...current,
                              courseIds: event.target.checked
                                ? [...current.courseIds, course.id]
                                : current.courseIds.filter((id) => id !== course.id),
                            }))}
                          />
                          <span>{course.code} · {course.title}</span>
                        </label>
                      ))}
                      {!courses.length ? <p className="text-[11px] text-[#738099]">Aucun cours disponible dans ce département.</p> : null}
                    </div>
                    <FieldError name="courseIds" error={fieldErrors.courseIds} />
                  </fieldset>
                </>
              ) : null}
              {form.role === "DEPARTMENT_HEAD" && !editing ? (
                <p className="sm:col-span-2 rounded-lg bg-[#eef0ff] p-3 text-[11px] leading-5 text-[#4a55d4]">
                  Ce compte sera automatiquement affecté comme chef du département choisi. Un seul chef actif peut être associé à chaque département.
                </p>
              ) : null}
            </div>
            {editing ? <p className="text-[11px] text-[#738099]">Le rôle et le département d’un chef se gèrent depuis la page Départements.</p> : null}
            <div className="flex flex-col-reverse gap-2 border-t border-[#e5e9f1] pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-[#e5e9f1] px-4 py-2.5 text-[12px]">Annuler</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white disabled:opacity-60">{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le compte"}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {importOpen ? (
        <ImportAccountsModal
          director={isDirector}
          departments={data?.departments ?? []}
          initialDepartmentId={initialDepartmentId}
          onClose={() => setImportOpen(false)}
          onComplete={() => { setImportOpen(false); setRefresh((value) => value + 1); setPage(1); }}
        />
      ) : null}

      {confirming ? (
        <Modal title={confirmTitle(confirming.action)} onClose={() => setConfirming(null)}>
          <p className="text-[13px] leading-6 text-[#738099]">
            {confirmDescription(confirming.action, confirming.user.name)}
          </p>
          {error ? <p role="alert" className="mt-3 rounded-lg bg-[#fff0ef] p-3 text-[12px] text-[#a33c36]">{error}</p> : null}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => { setConfirming(null); setError(""); }} className="rounded-lg border border-[#e5e9f1] px-4 py-2.5 text-[12px]">Annuler</button>
            <button type="button" disabled={saving} onClick={performAction} className={`rounded-lg px-4 py-2.5 text-[12px] font-semibold text-white disabled:opacity-60 ${confirming.action === "DEACTIVATE" ? "bg-[#a33c36]" : "bg-[#4a55d4]"}`}>
              {saving ? "Traitement…" : "Confirmer"}
            </button>
          </div>
        </Modal>
      ) : null}

      {credential ? <CredentialNotice credential={credential} onClose={() => { setCredential(null); setNotice(""); }} /> : null}
    </main>
  );
}

function UserTableRow({
  user,
  onEdit,
  onAction,
}: {
  user: ManagedUser;
  onEdit: () => void;
  onAction: (action: "ACTIVATE" | "DEACTIVATE" | "RESET_PASSWORD") => void;
}) {
  return (
    <tr>
      <td className="px-3 py-3">
        <p className="font-semibold">{user.name}</p>
        <p className="mt-1 text-[11px] text-[#738099]">{user.email}</p>
        {user.studentNumber || user.staffNumber ? <p className="mt-1 text-[10px] text-[#738099]">{user.studentNumber ?? user.staffNumber}</p> : null}
      </td>
      <td className="px-3 py-3">
        <p>{roleLabels[user.role]}</p>
        <p className="mt-1 text-[11px] text-[#738099]">{user.department?.name ?? "Sans département"}</p>
      </td>
      <td className="max-w-[220px] px-3 py-3 text-[11px] text-[#738099]">{academicSummary(user)}</td>
      <td className="px-3 py-3">
        <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${user.isActive ? "bg-[#eaf6f1] text-[#237b63]" : "bg-[#fff0ef] text-[#a33c36]"}`}>{user.isActive ? "Actif" : "Inactif"}</span>
        {user.mustChangePassword ? <p className="mt-2 text-[10px] text-[#a36c16]">Mot de passe à changer</p> : null}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap justify-end gap-1.5">
          {user.canManage ? <>
            <ActionButton label="Modifier" onClick={onEdit} />
            <ActionButton label="Réinitialiser" onClick={() => onAction("RESET_PASSWORD")} />
            <ActionButton label={user.isActive ? "Désactiver" : "Activer"} danger={user.isActive} onClick={() => onAction(user.isActive ? "DEACTIVATE" : "ACTIVATE")} />
          </> : <span className="text-[10px] text-[#738099]">Compte protégé</span>}
        </div>
      </td>
    </tr>
  );
}

function ActionButton({
  label,
  onClick,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className={`rounded-md border px-2 py-1.5 text-[10px] font-semibold ${danger ? "border-[#f2d2cf] text-[#a33c36] hover:bg-[#fff0ef]" : "border-[#d9ddff] text-[#4a55d4] hover:bg-[#eef0ff]"}`}>
      {label}
    </button>
  );
}

function academicSummary(user: ManagedUser) {
  if (user.role === "PROFESSOR") {
    return user.courseAssignments.length
      ? user.courseAssignments.map((assignment) => assignment.course.code).join(", ")
      : "Aucun cours affecté";
  }
  if (user.role === "DEPARTMENT_HEAD") return "Responsable de département";
  return [
    user.specialty?.name,
    user.academicClass?.code ? `${user.academicClass.code}${user.yearLevel ? ` · année ${user.yearLevel}` : ""}` : null,
    user.studentGroup?.code ? `Groupe ${user.studentGroup.code}` : null,
  ].filter(Boolean).join(" · ") || "Aucune affectation académique";
}

function confirmTitle(action: "ACTIVATE" | "DEACTIVATE" | "RESET_PASSWORD") {
  if (action === "ACTIVATE") return "Activer ce compte";
  if (action === "DEACTIVATE") return "Désactiver ce compte";
  return "Réinitialiser le mot de passe";
}

function confirmDescription(action: "ACTIVATE" | "DEACTIVATE" | "RESET_PASSWORD", name: string) {
  if (action === "ACTIVATE") return `Le compte de ${name} pourra de nouveau se connecter.`;
  if (action === "DEACTIVATE") return `Le compte de ${name} sera désactivé et toutes ses sessions seront révoquées.`;
  return `Un mot de passe temporaire sera généré pour ${name}. Son prochain accès exigera un changement de mot de passe.`;
}

function ImportAccountsModal({
  director,
  departments,
  initialDepartmentId,
  onClose,
  onComplete,
}: {
  director: boolean;
  departments: DepartmentOption[];
  initialDepartmentId: string;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [role, setRole] = useState<"STUDENT" | "PROFESSOR">("STUDENT");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const importFormRef = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<{
    imported: { row: number; name: string; email: string; credentialDelivery: string }[];
    credentials: { row: number; name: string; email: string; temporaryPassword: string }[];
    errors: { row: number; name: string; column?: string; error: string }[];
  } | null>(null);

  function clearImportError(field: string) {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    const clientErrors: FieldErrors = {};
    if (director && !departmentId) clientErrors.departmentId = "Veuillez choisir un département.";
    if (!file) {
      clientErrors.file = "Sélectionnez un fichier CSV ou Excel.";
    } else if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      clientErrors.file = "Format non pris en charge. Utilisez un fichier .csv, .xlsx ou .xls.";
    } else if (file.size === 0) {
      clientErrors.file = "Le fichier est vide.";
    } else if (file.size > 2 * 1024 * 1024) {
      clientErrors.file = "Le fichier dépasse 2 Mo.";
    }
    if (Object.keys(clientErrors).length || !file) {
      setFieldErrors(clientErrors);
      setError("Le formulaire contient des erreurs : corrigez les champs signalés.");
      focusFirstInvalid(formElement, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("role", role);
    formData.set("departmentId", departmentId);
    try {
      const response = await fetch("/api/management/users/import", { method: "POST", body: formData });
      const payload = await response.json().catch(() => ({})) as typeof result & { error?: string };
      if (!response.ok || !payload) {
        const failure = readFailure(payload, "L’import a échoué.");
        setFieldErrors(failure.fields);
        setError(failure.message);
        if (Object.keys(failure.fields).length) focusFirstInvalid(formElement, Object.keys(failure.fields));
        return;
      }
      setResult(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "L’import a échoué.");
    } finally {
      setSubmitting(false);
    }
  }

  const template = role === "STUDENT"
    ? "nom,email,matricule,specialite,classe,groupe,telephone\nAmira Ben Youssef,,2027-TI-001,TI,TI2,A,+216 55 000 000"
    : "nom,email,matricule professionnel,codes cours,telephone\nLeïla Mansour,,ENS-TI-020,BD101;WEB201,+216 55 000 000";

  return (
    <Modal title="Importer des comptes" onClose={onClose}>
      <p className="mb-4 text-[12px] leading-5 text-[#738099]">
        Import CSV ou Excel (.xlsx/.xls), 500 lignes maximum. Les colonnes de classe et de spécialité acceptent un code ou un identifiant; les enseignants peuvent recevoir des codes de cours séparés par des virgules ou points-virgules.
      </p>
      <a
        href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`}
        download={role === "STUDENT" ? "modele-etudiants.csv" : "modele-enseignants.csv"}
        className="mb-4 inline-flex text-[11px] font-semibold text-[#4a55d4] underline"
      >
        Télécharger un modèle CSV
      </a>
      {!result ? (
        <form ref={importFormRef} noValidate onSubmit={submit} className="flex flex-col gap-4">
          <ErrorSummary message={error} fields={fieldErrors} labels={{ file: "Fichier", role: "Type de comptes", departmentId: "Département" }} form={importFormRef} />
          {director ? (
            <>
              <SelectField
                name="role"
                error={fieldErrors.role}
                label="Type de comptes"
                required
                value={role}
                onChange={(value) => { clearImportError("role"); setRole(value as "STUDENT" | "PROFESSOR"); }}
                options={[{ value: "STUDENT", label: "Étudiants" }, { value: "PROFESSOR", label: "Enseignants" }]}
              />
              <SelectField
                name="departmentId"
                error={fieldErrors.departmentId}
                label="Département"
                required
                value={departmentId}
                onChange={(value) => { clearImportError("departmentId"); setDepartmentId(value); }}
                options={[{ value: "", label: "Choisir un département…" }, ...departments.map((department) => ({ value: department.id, label: department.name }))]}
              />
            </>
          ) : null}
          <label className="flex flex-col gap-1.5 text-[12px] font-semibold">
            <span>Fichier<span aria-hidden className="text-[#a33c36]"> *</span></span>
            <input
              name="file"
              type="file"
              accept=".csv,.xlsx,.xls"
              aria-invalid={fieldErrors.file ? true : undefined}
              aria-describedby={fieldErrors.file ? "error-file" : undefined}
              onChange={(event) => { clearImportError("file"); setFile(event.target.files?.[0] ?? null); }}
              className={`rounded-lg border p-2 text-[12px] font-normal ${fieldBorder(fieldErrors.file)}`}
            />
            <FieldError name="file" error={fieldErrors.file} />
          </label>
          <div className="flex flex-col-reverse gap-2 border-t border-[#e5e9f1] pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className="rounded-lg border border-[#e5e9f1] px-4 py-2.5 text-[12px]">Annuler</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white disabled:opacity-60">{submitting ? "Importation…" : "Importer le fichier"}</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="rounded-lg bg-[#eaf6f1] p-3 text-[12px] text-[#237b63]">{result.imported.length} compte(s) créé(s). {result.errors.length} ligne(s) à corriger.</div>
          {result.credentials.length ? (
            <div className="max-h-52 overflow-auto rounded-lg border border-[#f1dba9] bg-[#fff9eb] p-3">
              <p className="mb-2 text-[11px] font-semibold text-[#7d5918]">Identifiants temporaires — à enregistrer maintenant</p>
              {result.credentials.map((item) => <p key={item.row} className="break-all py-1 text-[10px]">{item.email} · {item.temporaryPassword}</p>)}
            </div>
          ) : null}
          {result.errors.length ? (
            <div className="max-h-44 overflow-auto rounded-lg border border-[#f2d2cf] p-3">
              {result.errors.map((item) => <p key={item.row} className="py-1 text-[11px] text-[#a33c36]">Ligne {item.row} · {item.name || "Sans nom"}{item.column ? <> · colonne « <strong>{item.column}</strong> »</> : null} : {item.error}</p>)}
            </div>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                if (!result.credentials.length) return;
                const text = ["Ligne,Nom,E-mail,Mot de passe temporaire", ...result.credentials.map((item) => `${item.row},"${item.name.replaceAll('"', '""')}",${item.email},${item.temporaryPassword}`)].join("\n");
                await navigator.clipboard.writeText(text);
              }}
              disabled={!result.credentials.length}
              className="rounded-lg border border-[#d9ddff] px-4 py-2.5 text-[12px] font-semibold text-[#4a55d4] disabled:opacity-40"
            >
              Copier les identifiants
            </button>
            <button type="button" onClick={onComplete} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white">Terminer</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

type DepartmentRecord = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  headId: string | null;
  head: { id: string; name: string; email: string; isActive: boolean } | null;
  _count: { members: number; courses: number; specialties: number };
};
type DepartmentApiResult = {
  records: DepartmentRecord[];
  availableHeads: { id: string; name: string; email: string; departmentId: string | null }[];
};

export function DepartmentManagementPage() {
  const [records, setRecords] = useState<DepartmentRecord[]>([]);
  const [heads, setHeads] = useState<DepartmentApiResult["availableHeads"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<DepartmentRecord | null>(null);
  const [form, setForm] = useState({ name: "", code: "", description: "", headId: "" });
  const [saving, setSaving] = useState(false);
  const departmentFormRef = useRef<HTMLFormElement>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [success, setSuccess] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/management/departments", { cache: "no-store" });
        const result = await response.json() as DepartmentApiResult & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Impossible de charger les départements.");
        if (active) {
          setRecords(result.records);
          setHeads(result.availableHeads);
          setError("");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Impossible de charger les départements.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  function openCreate() {
    setSelected(null);
    setForm({ name: "", code: "", description: "", headId: "" });
    setError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(department: DepartmentRecord) {
    setSelected(department);
    setForm({
      name: department.name,
      code: department.code,
      description: department.description ?? "",
      headId: department.headId ?? "",
    });
    setError("");
    setFieldErrors({});
    setFormOpen(true);
  }

  function updateDepartment(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function saveDepartment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    const clientErrors = validateForm(formElement);
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      setError("Le formulaire contient des erreurs : corrigez les champs signalés.");
      focusFirstInvalid(formElement, Object.keys(clientErrors));
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const response = await fetch("/api/management/departments", {
        method: selected ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(selected ? { id: selected.id } : {}),
          name: form.name,
          code: form.code,
          description: form.description,
          ...(selected ? { headId: form.headId || null } : {}),
        }),
      });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        const failure = readFailure(result, "L’enregistrement a échoué.");
        setFieldErrors(failure.fields);
        setError(failure.message);
        if (Object.keys(failure.fields).length) focusFirstInvalid(formElement, Object.keys(failure.fields));
        return;
      }
      setSuccess(selected ? "Département mis à jour." : "Département créé.");
      setSelected(null);
      setFormOpen(false);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "L’enregistrement a échoué.");
    } finally {
      setSaving(false);
    }
  }

  const editing = selected !== null;

  return (
    <main className="flex flex-col gap-6 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 xl:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageTitle title="Départements" description="Créez les unités de l’établissement et attribuez à chacune un chef de département." />
        <button type="button" onClick={openCreate} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white">Créer un département</button>
      </div>
      {success ? <p role="status" className="rounded-lg bg-[#eaf6f1] p-3 text-[12px] text-[#237b63]">{success}</p> : null}
      {error && !editing ? <p role="alert" className="rounded-lg bg-[#fff0ef] p-3 text-[12px] text-[#a33c36]">{error}</p> : null}
      <section className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {records.map((department) => (
          <article key={department.id} className="rounded-xl border border-[#e5e9f1] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#4a55d4]">{department.code}</p>
                <h2 className="mt-1 text-[15px] font-semibold">{department.name}</h2>
              </div>
              <button type="button" onClick={() => openEdit(department)} className="rounded-lg border border-[#d9ddff] px-3 py-1.5 text-[11px] font-semibold text-[#4a55d4]">Modifier</button>
            </div>
            <p className="mt-4 text-[12px] font-medium">{department.head?.name ?? "Aucun chef affecté"}</p>
            {department.head ? <p className="mt-1 break-all text-[11px] text-[#738099]">{department.head.email} {department.head.isActive ? "" : "· Compte inactif"}</p> : null}
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#e5e9f1] pt-3 text-center">
              <div><p className="text-[16px] font-bold">{department._count.members}</p><p className="text-[10px] text-[#738099]">Membres</p></div>
              <div><p className="text-[16px] font-bold">{department._count.courses}</p><p className="text-[10px] text-[#738099]">Cours</p></div>
              <div><p className="text-[16px] font-bold">{department._count.specialties}</p><p className="text-[10px] text-[#738099]">Spécialités</p></div>
            </div>
          </article>
        ))}
        {loading ? <div className="h-44 animate-pulse rounded-xl bg-white md:col-span-2 2xl:col-span-3" aria-label="Chargement des départements" /> : null}
        {!loading && !records.length && !error ? <p className="rounded-xl border border-dashed border-[#d9ddff] bg-white p-8 text-center text-[12px] text-[#738099] md:col-span-2 2xl:col-span-3">Aucun département enregistré.</p> : null}
      </section>

      {formOpen ? (
        <Modal title={editing ? "Modifier le département" : "Créer un département"} onClose={() => { setSelected(null); setFormOpen(false); }}>
          <form ref={departmentFormRef} noValidate onSubmit={saveDepartment} className="flex flex-col gap-4">
            <ErrorSummary message={error} fields={fieldErrors} labels={{ name: "Nom", code: "Code", description: "Description", headId: "Chef de département" }} form={departmentFormRef} />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField name="name" error={fieldErrors.name} minLength={3} maxLength={160} required label="Nom" value={form.name} onChange={(value) => updateDepartment("name", value)} />
              <TextField name="code" error={fieldErrors.code} minLength={2} maxLength={20} pattern="[A-Za-z0-9-]+" title="Le code ne peut contenir que des lettres, chiffres et tirets." required label="Code" value={form.code} onChange={(value) => updateDepartment("code", value.toLocaleUpperCase("fr"))} />
              <label className="flex flex-col gap-1.5 text-[12px] font-semibold sm:col-span-2">
                Description
                <textarea name="description" maxLength={2000} value={form.description} aria-invalid={fieldErrors.description ? true : undefined} onChange={(event) => updateDepartment("description", event.target.value)} rows={3} className={`rounded-lg border p-3 text-[12px] font-normal outline-none focus:border-[#4a55d4] ${fieldBorder(fieldErrors.description)}`} />
                <FieldError name="description" error={fieldErrors.description} />
              </label>
              {editing ? (
                <SelectField
                  name="headId"
                  error={fieldErrors.headId}
                  label="Chef de département"
                  value={form.headId}
                  onChange={(value) => updateDepartment("headId", value)}
                  options={[
                    { value: "", label: "Aucun chef" },
                    ...(selected?.head ? [{ value: selected.head.id, label: `${selected.head.name} · responsable actuel` }] : []),
                    ...heads.filter((head) => head.id !== selected?.headId).map((head) => ({ value: head.id, label: `${head.name} · ${head.email}` })),
                  ]}
                />
              ) : null}
            </div>
            <p className="text-[11px] leading-5 text-[#738099]">Un changement de responsable met à jour son rôle institutionnel et est enregistré dans le journal d’audit.</p>
            <div className="flex flex-col-reverse gap-2 border-t border-[#e5e9f1] pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg border border-[#e5e9f1] px-4 py-2.5 text-[12px]">Annuler</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#4a55d4] px-4 py-2.5 text-[12px] font-semibold text-white disabled:opacity-60">{saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le département"}</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </main>
  );
}
