export type SeanceType = 'CM' | 'TD' | 'TP' | 'EMD';
export type ViewMode = 'week' | 'semester' | 'table' | 'structure';

export interface EdtItem {
  id: string;
  code: string;
  semestre_id?: string | null;
  semestre: string;
  periode?: string;
  annee_universitaire?: string;
  departement_id: string | null;
  section_id?: string | null;
  replaces_edt_id?: string | null;
  statut: string;
  est_verrouille: boolean;
  departement_nom: string | null;
  departement_code?: string | null;
  section_code?: string | null;
  section_nom?: string | null;
  filiere?: string | null;
  niveau?: string | null;
  date_debut?: string | null;
  date_fin?: string | null;
  seances_count: number;
}

export interface MetaDepartement {
  id: string;
  code: string;
  nom: string;
}

export interface MetaSection {
  id: string;
  departement_id: string;
  code: string;
  nom: string;
  filiere: string;
  niveau: string;
  annee_universitaire: string;
}

export interface MetaGroupe {
  id: string;
  departement_id: string;
  section_id: string;
  code: string;
  nom: string;
  niveau?: string;
  effectif_max?: number;
}

export interface MetaModule {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
  departement_id?: string;
  semestre?: string;
  niveau?: string;
  specialite?: string | null;
  has_cm?: boolean;
  has_td?: boolean;
  has_tp?: boolean;
  volume_cm?: number;
  volume_td?: number;
  volume_tp?: number;
}

export interface TeacherModuleRequestItem {
  id: string;
  departement_id: string;
  departement_nom?: string;
  departement_code?: string;
  enseignant_id: string;
  enseignant_nom: string;
  enseignant_grade: string;
  enseignant_statut: string;
  module_ids_actuels: string[];
  module_ids_proposes: string[];
  modules_actuels: Array<{ id: string; code: string; nom: string }>;
  modules_proposes: Array<{ id: string; code: string; nom: string }>;
  statut: 'EN_ATTENTE_DOYEN' | 'APPROUVEE' | 'REFUSEE';
  motif: string | null;
  commentaire_decision: string | null;
  propose_par: string;
  propose_par_nom: string;
  valide_par: string | null;
  valide_par_nom: string | null;
  date_decision: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicOverviewResponse {
  semestres: MetaSemestre[];
  semestre_modules: MetaSemestreModule[];
  semestre_sections: MetaSemestreSection[];
  sections: MetaSection[];
  groupes: MetaGroupe[];
  modules: MetaModule[];
  module_enseignants: MetaModuleEnseignant[];
  teachers: MetaEnseignant[];
  rank_rules: Record<string, TeacherRankRule>;
  teacher_module_requests?: TeacherModuleRequestItem[];
}

export type TeacherRankKey = 'PR' | 'MCA' | 'MCB' | 'MAA' | 'MAB' | 'VACATAIRE';

export interface TeacherRankRule {
  grade: TeacherRankKey;
  label_ar: string;
  label_fr: string;
  label_en: string;
  allowedTypes: Array<'CM' | 'TD' | 'TP'>;
  cmExceptionAllowed: boolean;
}

export interface MetaSemestre {
  id: string;
  code: string;
  nom: string;
  departement_id: string | null;
  niveau: string;
  periode: string;
  annee_universitaire: string;
  date_debut: string;
  date_fin: string;
  module_ids?: string[];
  section_ids?: string[];
}

export interface MetaSemestreModule {
  id: string;
  semestre_id: string;
  module_id: string;
}

export interface MetaSemestreSection {
  id: string;
  semestre_id: string;
  section_id: string;
}

export interface MetaModuleEnseignant {
  id: string;
  module_id: string;
  enseignant_id: string;
  peut_cm?: boolean;
  peut_td?: boolean;
  peut_tp?: boolean;
}

export interface MetaEnseignant {
  id: string;
  nom_complet: string;
  departement_id?: string | null;
  grade?: TeacherRankKey | string | null;
  statut_enseignant?: 'PERMANENT' | 'VACATAIRE' | string | null;
  peut_assurer_cm_exception?: boolean;
  specialite?: string | null;
}

export interface MetaSalle {
  code: string;
  nom: string;
  batiment: string | null;
  capacite: number;
  type?: string;
  statut_r13?: string;
}

export interface EdtMetaResponse {
  departements: MetaDepartement[];
  sections: MetaSection[];
  groupes: MetaGroupe[];
  modules: MetaModule[];
  module_enseignants: MetaModuleEnseignant[];
  enseignants: MetaEnseignant[];
  salles: MetaSalle[];
  semestres?: MetaSemestre[];
  semestre_modules?: MetaSemestreModule[];
  semestre_sections?: MetaSemestreSection[];
  rank_rules?: Record<string, TeacherRankRule>;
  workingDays: string[];
  timeSlots: string[];
}

export interface SeanceOccurrenceItem {
  id: string;
  seance_id: string;
  date_seance: string;
  jour_semaine: string;
  creneau_horaire: string;
  salle_code: string;
  enseignant_id: string;
  statut: string;
}

export interface SeanceItem {
  id: string;
  emploi_du_temps_id: string;
  section_id?: string | null;
  section_code?: string | null;
  module_id: string;
  groupe_id: string | null;
  enseignant_id: string;
  salle_code: string;
  type: SeanceType | string;
  jour_semaine: string;
  creneau_horaire: string;
  date_seance: string | null;
  statut: string;
  est_ponctuelle?: boolean;
  est_modifiee?: boolean;
  est_ajout_ponctuel?: boolean;
  occurrence_id?: string | null;
  original_date?: string | null;
  motif_modification?: string | null;
  archivee?: boolean;
  r13_verifie?: boolean;
  module_code: string | null;
  module_nom: string | null;
  groupe_code: string | null;
  groupe_nom: string | null;
  enseignant_nom: string | null;
  salle_nom: string | null;
  salle_batiment?: string | null;
  salle_statut?: string | null;
  room_maintenance_disabled?: boolean;
  motif_annulation?: string | null;
  occurrences?: SeanceOccurrenceItem[];
}

export interface SlotAvailabilityResponse {
  validDay: boolean;
  cmAllowed: boolean;
  cmBlockedReason: string | null;
  tdTpAllowed: boolean;
  tdTpBlockedReason: string | null;
  groups: Array<{
    id: string;
    code: string;
    nom: string;
    effectif_max: number;
    busy: boolean;
    busyReason: string | null;
  }>;
  teachers: Array<{
    id: string;
    nom_complet: string;
    departement_id: string | null;
    grade?: TeacherRankKey | string | null;
    statut_enseignant?: 'PERMANENT' | 'VACATAIRE' | string | null;
    peut_assurer_cm_exception?: boolean;
    rankAllowed?: boolean;
    rankReason?: string | null;
    busy: boolean;
    busyReason: string | null;
  }>;
  rooms: Array<{
    code: string;
    nom: string;
    batiment: string | null;
    capacite: number;
    type: string;
    statut_r13: string;
    busy: boolean;
    maintenance: boolean;
    capacityOk: boolean;
    disabled: boolean;
    disabledReason: string | null;
  }>;
}

export interface TimelineStep {
  step: string;
  label: string;
  status: 'completed' | 'current' | 'pending' | 'warning' | 'rejected';
  date: string | null;
  actor: string | null;
}

export interface EdtConflictReportItem {
  seance_id: string;
  seance_label: string;
  conflicts: Array<{ rule: string; resource: string; message: string }>;
  resolutions: Array<{
    id: string;
    jour_semaine: string;
    creneau_horaire: string;
    salle_code: string;
    enseignant_id: string;
    enseignant_nom?: string;
    label: string;
  }>;
}

export interface EdtConflictsReportResponse {
  edt_id: string;
  blockingConflictsCount: number;
  canPublish: boolean;
  conflicts: EdtConflictReportItem[];
  warnings: Array<{ seance_id: string; warnings: Array<{ code: string; message: string }> }>;
}

export interface GovernanceCalendarSummary {
  jours_feries: Array<{ date: string; label: string }>;
  vacances: Array<{ debut: string; fin: string; label: string }>;
  ramadan_debut: string | null;
  ramadan_fin: string | null;
}

export interface GovernanceDebtSummaryItem {
  id: string;
  etudiant_id: string;
  etudiant_nom: string;
  module_id: string;
  module_code: string;
  groupe_dette_code: string;
  seance_choisie_id: string | null;
  overlaps: Array<{
    module_code?: string;
    debt_label?: string;
    own_label?: string;
    jour_semaine: string;
    creneau_horaire: string;
    debt_seance_id: string;
    own_seance_id: string;
  }>;
}

export interface EdtStatsResponse {
  totalEdts: number;
  publishedEdts: number;
  draftEdts: number;
  totalActiveSeances: number;
  weeklyScheduledHours: number;
  usedRooms: number;
  totalAvailableRooms: number;
  roomUtilizationPct: number;
  pendingRattrapages: number;
}

export interface DemandeRattrapageItem {
  id: string;
  seance_origine_id: string;
  emploi_du_temps_id: string;
  departement_id: string;
  enseignant_id: string;
  type_demande: 'RATTRAPAGE' | 'REMPLACEMENT';
  motif_absence: string;
  jour_semaine: string | null;
  creneau_horaire: string | null;
  date_proposee: string | null;
  salle_code: string | null;
  remplacant_id: string | null;
  statut: 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE';
  commentaire_decision: string | null;
  soumis_a: string;
  traite_a: string | null;
  module_code: string | null;
  module_nom: string | null;
  seance_type: string | null;
  groupe_code: string | null;
  section_code: string | null;
  enseignant_nom: string | null;
  remplacant_nom: string | null;
  origine_jour: string | null;
  origine_creneau: string | null;
  origine_salle: string | null;
  timeline: TimelineStep[];
}

export interface TeacherAbsenceAlertItem {
  id: string;
  occurrence_id: string;
  seance_id: string;
  enseignant_id: string;
  module_id: string;
  departement_id: string;
  date_seance: string;
  jour_semaine: string;
  creneau_horaire: string;
  salle_code: string;
  statut: 'SIGNALE' | 'RATTRAPAGE_DEMANDE' | 'CONFIRMEE' | 'JUSTIFIE' | 'CLOTURE' | string;
  remplacant_id?: string | null;
  remplacant_nom?: string | null;
  motif_resolution?: string | null;
  detected_at: string;
  resolved_at?: string | null;
  enseignant_nom: string;
  module_code: string;
  module_nom: string;
  seance_type: string;
  groupe_code: string | null;
  section_code: string | null;
  departement_nom: string | null;
  departement_code?: string | null;
  resolu_par_nom?: string | null;
}

export interface RattrapageAvailabilityResponse {
  available: boolean;
  error: string | null;
  message?: string | null;
  resource: string | null;
  conflicts: Array<{ resource: string; message: string }>;
  r13Status: string;
  requiredCapacity: number;
  roomCapacity: number | null;
  suggestedRooms: Array<{ code: string; capacite: number; type: string }>;
  rooms?: Array<{
    code: string;
    nom: string;
    batiment: string | null;
    capacite: number;
    type: string;
    statut_r13: string;
    busy: boolean;
    busyReason?: string | null;
    maintenance: boolean;
    capacityOk: boolean;
    typeOk: boolean;
    disabled: boolean;
    disabledReason: string | null;
  }>;
  date?: string;
  jour_semaine?: string;
  creneau_horaire?: string;
  salle_code?: string | null;
}

export interface ParsedRosterStudent {
  num: number;
  nom: string;
  prenom: string;
  nom_complet: string;
  section: string;
  groupe: string;
}

export interface ParsedRosterResponse {
  metadata: {
    offre_de_formation: string | null;
    semestre: string | null;
    annee_academique: string | null;
  };
  sections: Array<{
    code: string;
    nom: string;
    studentCount: number;
    groups: Array<{
      code: string;
      studentCount: number;
    }>;
  }>;
  students: ParsedRosterStudent[];
  pagesCount: number;
  warnings: string[];
}

export interface ImportedPdfRosterResponse {
  semestre_id: string;
  offre_de_formation: string | null;
  sections: MetaSection[];
  groupes: MetaGroupe[];
  importedStudentsCount: number;
  skippedDuplicatesCount: number;
}

export type WishMatchKind =
  | 'RANK_1'
  | 'RANK_2_PLUS'
  | 'SAME_MODULE_OTHER_TYPE'
  | 'FALLBACK_SCARCE'
  | 'NO_WISH';

export type TeacherAssignmentOutcome =
  | 'WISH_HONORED'
  | 'PARTIAL_WISH'
  | 'SCARCE_FALLBACK'
  | 'NO_WISH_ASSIGNED'
  | 'IDLE_CONTENTION'
  | 'IDLE_NO_WISH';

export interface GeneratorPreviewResponse {
  semestre_id: string;
  summary: {
    totalDeptTeachers: number;
    submittedWishCount: number;
    notSubmittedCount: number;
    scarceModulesCount: number;
    contentionModulesCount: number;
  };
  modules: Array<{
    module_id: string;
    module_code: string;
    module_nom: string;
    has_cm: boolean;
    has_td: boolean;
    has_tp: boolean;
    qualifiedTeachersCount: number;
    rank1WishesCount: number;
    anyWishCount: number;
    wishingTeachers: Array<{
      enseignant_id: string;
      nom_complet: string;
      rang: number;
      type: 'CM' | 'TD' | 'TP';
    }>;
    status: 'SCARCE_NO_WISH' | 'CONTENTION_HIGH' | 'COVERED';
  }>;
  teachers: Array<{
    enseignant_id: string;
    nom_complet: string;
    grade: string;
    statut_enseignant: string;
    specialite: string | null;
    submittedWish: boolean;
    wishes: Array<{
      rang: number;
      module_id: string;
      module_code: string;
      type: 'CM' | 'TD' | 'TP';
      inTargetSemester: boolean;
    }>;
    preferredSlots: string[];
    unavailableSlots: string[];
  }>;
}

export interface GenerateTimetableResponse {
  edt: EdtItem;
  seances: SeanceItem[];
  stats: {
    totalRequested: number;
    totalPlaced: number;
    unplacedCount: number;
    wishesMatchedCount: number;
    rank1Matches: number;
    rank2PlusMatches: number;
    sameModuleMatches: number;
    fallbackAssignedCount: number;
    preferredSlotsMatched: number;
    unavailableViolationsCount: number;
    daytimeSessionsCount: number;
    conflictsCount: number;
    modulesCovered: number;
    weeksCount: number;
    wishingTeachersCount: number;
    wishingTeachersSatisfiedCount: number;
  };
  unplaced: Array<{
    module_id: string;
    module_code: string;
    type: 'CM' | 'TD' | 'TP';
    groupe_id: string | null;
    groupe_code: string | null;
    reason: string;
  }>;
  teacherSummaries: Array<{
    enseignant_id: string;
    nom_complet: string;
    grade: string;
    statut_enseignant: string;
    submittedWish: boolean;
    submittedWishesSummary: string[];
    assignedSessions: number;
    weeklyHours: number;
    referenceHours: number;
    wishesHonored: number;
    sameModuleSessions: number;
    fallbackSessions: number;
    assignedSummary: string[];
    outcome: TeacherAssignmentOutcome;
  }>;
  moduleSummaries: Array<{
    module_id: string;
    module_code: string;
    module_nom: string;
    qualifiedTeachersCount: number;
    rank1WishesCount: number;
    totalWishesCount: number;
    requestedSessions: number;
    placedSessions: number;
    wishMatchedSessions: number;
    fallbackSessions: number;
    status: 'SCARCE_NO_WISH' | 'CONTENTION_HIGH' | 'COVERED';
    assignments: Array<{
      enseignant_id: string;
      nom_complet: string;
      type: 'CM' | 'TD' | 'TP';
      count: number;
      matchKind: WishMatchKind;
      wishRank: number | null;
    }>;
  }>;
}
