export type SeanceType = 'CM' | 'TD' | 'TP' | 'EMD';
export type ViewMode = 'week' | 'semester' | 'table';

export interface EdtItem {
  id: string;
  code: string;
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
  has_cm?: boolean;
  has_td?: boolean;
  has_tp?: boolean;
  volume_cm?: number;
  volume_td?: number;
  volume_tp?: number;
}

export interface MetaModuleEnseignant {
  id: string;
  module_id: string;
  enseignant_id: string;
}

export interface MetaEnseignant {
  id: string;
  nom_complet: string;
  departement_id?: string | null;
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
  statut: 'SIGNALE' | 'RATTRAPAGE_DEMANDE' | 'JUSTIFIE' | 'CLOTURE' | string;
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
  date?: string;
  jour_semaine?: string;
  creneau_horaire?: string;
  salle_code?: string;
}
