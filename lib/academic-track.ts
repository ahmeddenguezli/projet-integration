/**
 * Filière, niveau et groupe d'un étudiant.
 *
 * Ces informations ne sont plus recopiées sur l'utilisateur : elles sont
 * toujours dérivées de sa spécialité, de sa classe et de son groupe.
 */
export type StudentTrackSource = {
  specialty?: { name: string } | null;
  academicClass?: { yearLevel: number } | null;
  studentGroup?: { code: string } | null;
};

export function studentTrack(user: StudentTrackSource) {
  return {
    program: user.specialty?.name ?? null,
    yearLevel: user.academicClass?.yearLevel ?? null,
    groupName: user.studentGroup?.code ?? null,
  };
}
