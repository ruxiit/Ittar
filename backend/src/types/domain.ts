import type { SignOptions } from 'jsonwebtoken';

export type Role =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

export type DemoPreset =
  | 'N1'
  | 'N1_MATH'
  | 'A2'
  | 'A1_G1'
  | 'A1_G2'
  | 'R2'
  | 'N2'
  | 'A3'
  | 'N3';

export type DelegatablePermission =
  | 'CONFIRM_EXCLUSIONS'
  | 'UNLOCK_TIMETABLE'
  | 'MANAGE_EXAM_SCHEDULES'
  | 'ALLOCATE_ROOMS'
  | 'APPROVE_MODULE_REQUESTS'
  | 'VIEW_DASHBOARDS_PDF'
  | 'VIEW_ATTENDANCE_PROGRES'
  | 'VIEW_RESOURCES'
  | 'READ_ADMIN_AUDIT_LOG'
  | 'EDIT_UNIVERSITY_CALENDAR'
  | 'MANAGE_DEPT_TIMETABLE';

export interface DelegationRecord {
  id: string;
  delegator_id: string;
  delegator_role: Role;
  delegatee_id: string;
  delegatee_role: Role;
  permissions: DelegatablePermission[];
  motif: string | null;
  active: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DelegationContext {
  delegatedById: string;
  delegatedByName: string;
  delegatedByRole: Role;
  delegationId: string;
  permissions: DelegatablePermission[];
}

export interface AuthUser {
  id: string;
  email: string;
  nom_complet: string;
  role: Role;
  matricule?: string | null;
  departement_id: string | null;
  faculte_id: string | null;
  group_ids: string[];
  delegated_permissions?: DelegatablePermission[];
}

export interface Faculte {
  id: string;
  code: string;
  nom: string;
  universite?: string;
  created_at?: string;
}

export interface Departement {
  id: string;
  faculte_id: string;
  code: string;
  nom: string;
  created_at?: string;
}

export interface Section {
  id: string;
  departement_id: string;
  code: string;
  nom: string;
  filiere: string;
  niveau: string;
  annee_universitaire: string;
  defaultAmphiId?: string | null;
  studentCount?: number;
  created_at?: string;
}

export interface Groupe {
  id: string;
  departement_id: string;
  section_id: string;
  code: string;
  nom: string;
  niveau: string;
  section?: string | null;
  filiere?: string | null;
  annee_universitaire?: string;
  effectif_max: number;
  defaultAmphiId?: string | null;
  studentCount?: number;
  created_at?: string;
}

export interface InscriptionEtudiant {
  id: string;
  etudiant_id: string;
  groupe_id: string;
  annee_universitaire?: string;
  date_inscription?: string;
}

export type StatutEnseignant = 'PERMANENT' | 'VACATAIRE';
export type GradeEnseignant = 'PR' | 'MCA' | 'MCB' | 'MAA' | 'MAB' | 'VACATAIRE';

export interface Utilisateur {
  id: string;
  email: string;
  password_hash?: string;
  mot_de_passe_hash?: string;
  nom?: string;
  prenom?: string;
  nom_complet: string;
  role: Role;
  matricule: string | null;
  departement_id: string | null;
  departement_secondaire_id?: string | null;
  faculte_id: string | null;
  specialite?: string;
  statut_enseignant?: StatutEnseignant;
  grade?: GradeEnseignant | string;
  peut_assurer_cm_exception?: boolean;
  unavailableDates?: string[];
  actif: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Module {
  id: string;
  code: string;
  intitule?: string;
  nom?: string;
  departement_id: string;
  enseignant_id?: string | null;
  responsable_id?: string | null;
  niveau?: string;
  specialite?: string;
  semestre: string;
  coefficient: number;
  credits: number;
  seuil_absence_pct?: number;
  max_absences_non_justifiees?: number;
  max_absences_totales?: number;
  absences_comptees?: boolean;
  nb_sections_cm?: number;
  nb_groupes_td?: number;
  nb_groupes_tp?: number;
  has_cm?: boolean;
  has_td?: boolean;
  has_tp?: boolean;
  volume_cm?: number;
  volume_td?: number;
  volume_tp?: number;
  durationMinutes?: number;
  requiredAmphiId?: string | null;
  created_at?: string;
}

export interface ModuleEnseignant {
  id: string;
  module_id: string;
  enseignant_id: string;
  peut_cm?: boolean;
  peut_td?: boolean;
  peut_tp?: boolean;
  created_at?: string;
}

export interface Semestre {
  id: string;
  departement_id: string;
  code: string;
  nom: string;
  niveau: string;
  periode: 'AUTOMNE' | 'PRINTEMPS' | string;
  annee_universitaire: string;
  date_debut: string;
  date_fin: string;
  statut: 'ACTIF' | 'ARCHIVE' | string;
  cree_par?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SemestreModule {
  id: string;
  semestre_id: string;
  module_id: string;
  created_at?: string;
}

export interface SemestreSection {
  id: string;
  semestre_id: string;
  section_id: string;
  created_at?: string;
}

export interface ModuleGroupe {
  id: string;
  module_id: string;
  groupe_id: string;
  enseignant_id?: string | null;
  created_at?: string;
}

export type SalleStatut = 'DISPONIBLE' | 'MAINTENANCE' | 'INDISPONIBLE';

export interface Salle {
  id?: string;
  code: string;
  nom: string;
  batiment: string | null;
  capacite: number;
  type: string;
  equipements: string[];
  statut_r13?: SalleStatut;
  statut?: SalleStatut;
  unavailableDates?: string[];
  created_at?: string;
}

export interface EmploiDuTemps {
  id: string;
  code?: string;
  semestre_id?: string | null;
  semestre?: string;
  periode?: 'AUTOMNE' | 'PRINTEMPS' | string;
  annee_universitaire?: string;
  departement_id?: string;
  section_id?: string;
  cree_par?: string | null;
  publie_par?: string | null;
  replaces_edt_id?: string | null;
  module_id?: string;
  groupe_id?: string;
  enseignant_id?: string;
  salle_code?: string;
  jour_semaine?: string;
  heure_debut?: string;
  heure_fin?: string;
  type_seance?: string;
  statut: string;
  est_verrouille?: boolean;
  date_debut?: string | null;
  date_fin?: string | null;
  date_publication?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Seance {
  id: string;
  emploi_id?: string;
  emploi_du_temps_id?: string;
  section_id: string;
  module_id: string;
  groupe_id: string | null;
  enseignant_id: string;
  salle_code: string;
  type?: 'CM' | 'TD' | 'TP' | 'EMD';
  jour_semaine?: string;
  creneau_horaire?: string;
  date_seance: string | null;
  heure_debut?: string;
  heure_fin?: string;
  statut: string;
  surveillants?: string[];
  r13_verifie?: boolean;
  qr_actif?: boolean;
  archivee?: boolean;
  est_ponctuelle?: boolean;
  motif_annulation?: string | null;
  seance_origine_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SeanceOccurrence {
  id: string;
  seance_id: string;
  emploi_du_temps_id?: string | null;
  section_id?: string | null;
  module_id?: string | null;
  groupe_id?: string | null;
  type?: 'CM' | 'TD' | 'TP' | 'EMD' | string | null;
  date_seance: string;
  jour_semaine: string;
  creneau_horaire: string;
  heure_debut?: string;
  heure_fin?: string;
  salle_code: string;
  enseignant_id: string;
  enseignant_remplacant_id?: string | null;
  type_grille?: 'NORMALE' | 'RAMADAN';
  statut: 'PLANIFIEE' | 'EFFECTUEE' | 'RATTRAPAGE' | 'ANNULEE' | 'ABSENT_PRESUME' | 'REMPLACEE' | string;
  est_modifiee?: boolean;
  est_ajout_ponctuel?: boolean;
  motif_modification?: string | null;
  modifie_par?: string | null;
  motif_annulation?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DemandeRattrapage {
  id: string;
  seance_origine_id: string;
  emploi_du_temps_id: string;
  departement_id: string;
  enseignant_id: string;
  type_demande: 'RATTRAPAGE' | 'REMPLACEMENT';
  motif_absence: string;
  jour_semaine?: string | null;
  creneau_horaire?: string | null;
  date_proposee?: string | null;
  salle_code?: string | null;
  remplacant_id?: string | null;
  statut: 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE';
  traite_par?: string | null;
  commentaire_decision?: string | null;
  nouvelle_seance_id?: string | null;
  soumis_a: string;
  traite_a?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TeacherAbsenceSignal {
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
  statut: 'SIGNALE' | 'RATTRAPAGE_DEMANDE' | 'CONFIRMEE' | 'JUSTIFIE' | 'CLOTURE';
  remplacant_id?: string | null;
  motif_resolution?: string | null;
  resolu_par?: string | null;
  detected_at: string;
  resolved_at?: string | null;
}

export interface SessionQR {
  id: string;
  seance_id: string;
  occurrence_id?: string | null;
  enseignant_id: string;
  nonce_secret: string;
  active: boolean;
  demarre_a: string;
  expire_a: string;
  cloture_a: string | null;
  created_at?: string;
}

export interface Presence {
  id: string;
  seance_id: string;
  occurrence_id?: string | null;
  etudiant_id: string;
  statut: 'PRESENT' | 'ABSENT' | 'JUSTIFIE';
  mode_saisie?: string;
  mode?: 'WEB' | 'QR_CODE';
  session_qr_id?: string | null;
  horodatage: string;
  marque_par?: string | null;
  remarque?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Justificatif {
  id: string;
  etudiant_id: string;
  presence_id: string | null;
  seance_id?: string;
  motif: string;
  fichier_url?: string;
  fichier_path?: string;
  fichier_nom?: string | null;
  fichier_mime?: string | null;
  statut: 'EN_ATTENTE' | 'VALIDE' | 'ACCEPTE' | 'REFUSE';
  soumis_le?: string;
  soumis_a?: string;
  traite_par: string | null;
  traite_a?: string | null;
  commentaire_validation?: string | null;
  commentaire_decision?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DecisionExclusion {
  id: string;
  etudiant_id: string;
  module_id: string;
  taux_absence_pct?: number;
  nb_absences_non_justifiees: number;
  nb_absences_justifiees?: number;
  nb_absences_totales?: number;
  nb_total_seances: number;
  motif_depassement?: 'UNJUSTIFIED_LIMIT' | 'TOTAL_LIMIT' | 'BOTH' | 'MANUAL' | string | null;
  statut: 'EN_ATTENTE_CHEF' | 'PROPOSEE' | 'CONFIRMEE' | 'REFUSEE' | 'EXONERE';
  proposee_par: string | null;
  validee_par: string | null;
  motif: string | null;
  commentaire_decision: string | null;
  pdf_verification_code?: string | null;
  progres_synced?: boolean;
  date_proposition: string;
  date_decision: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Ressource {
  id: string;
  module_id: string;
  enseignant_id: string;
  titre: string;
  description?: string | null;
  type?: string;
  type_ressource?: string;
  storage_path?: string;
  taille_octets?: number;
  publie_le?: string;
  version_courante?: number;
  visibilite?: string;
  nombre_telechargements?: number;
  created_at?: string;
  updated_at?: string;
}

export interface RessourceVersion {
  id: string;
  ressource_id: string;
  numero_version: number;
  fichier_path: string;
  fichier_nom: string;
  fichier_mime: string | null;
  taille_octets: number | null;
  checksum_sha256: string | null;
  note_version: string | null;
  televerse_par: string | null;
  created_at?: string;
}

export interface RessourceCommentaire {
  id: string;
  ressource_id: string;
  parent_id: string | null;
  auteur_id: string;
  contenu: string;
  created_at: string;
  updated_at?: string;
}

export interface AuditLog {
  id: string;
  entite_type: string;
  entite_id: string | null;
  action: string;
  acteur_id: string | null;
  acteur_role?: Role | null;
  details: Record<string, unknown>;
  avant?: Record<string, unknown> | null;
  apres?: Record<string, unknown> | null;
  motif?: string | null;
  ip_adresse?: string | null;
  created_at: string;
}

export interface JourFerie {
  date: string;
  label: string;
}

export interface PeriodeVacances {
  debut: string;
  fin: string;
  label: string;
}

export interface CalendrierUniversitaire {
  id: string;
  annee_universitaire: string;
  semestre_1_debut: string;
  semestre_1_fin: string;
  semestre_2_debut?: string | null;
  semestre_2_fin?: string | null;
  jours_feries: JourFerie[];
  vacances: PeriodeVacances[];
  ramadan_debut?: string | null;
  ramadan_fin?: string | null;
  periode_emd_debut?: string | null;
  periode_emd_fin?: string | null;
  saisi_par?: string | null;
  updated_at?: string;
}

export interface AttributionSalle {
  id: string;
  salle_code: string;
  departement_id: string;
  semestre: string;
  annee_universitaire: string;
  attribuee_par?: string | null;
  created_at?: string;
}

export interface CreneauGrille {
  numero: number;
  debut: string;
  fin: string;
  label: string;
}

export interface GrilleHoraire {
  id: string;
  departement_id: string;
  type: 'NORMALE' | 'RAMADAN';
  creneaux: CreneauGrille[];
  pause_debut: string;
  pause_duree_min: number;
  updated_by?: string | null;
  updated_at?: string;
}

export interface ParametreDepartement {
  id: string;
  departement_id: string;
  seuil_absences: number;
  compter_absences_cm: boolean;
  ponderation_td: number;
  ponderation_tp: number;
  charges_reference: Record<string, number>;
  delai_justification_jours: number;
  fenetre_appel_min: number;
  delai_detection_absent_min: number;
  updated_by?: string | null;
  updated_at?: string;
}

export interface InscriptionDette {
  id: string;
  etudiant_id: string;
  module_id: string;
  groupe_dette_id: string;
  seance_choisie_id?: string | null;
  annee_universitaire: string;
  created_at?: string;
}

export interface BesoinMatiere {
  module_id: string;
  cm_sections: number;
  td_groupes: number;
  tp_groupes: number;
}

export interface CampagneVoeux {
  id: string;
  departement_id: string;
  titre: string;
  semestre: string;
  annee_universitaire: string;
  date_ouverture: string;
  date_cloture: string;
  statut: 'OUVERTE' | 'CLOTUREE' | 'VALIDEE';
  besoins: BesoinMatiere[];
  relance_j2_envoyee: boolean;
  relance_j2_envoyee_a?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface VoeuChoix {
  rang: number;
  module_id: string;
  specialite: string;
  niveau: string;
  type: 'CM' | 'TD' | 'TP';
  types?: ('CM' | 'TD' | 'TP')[];
  creneaux_preferes: string[];
  creneaux_indisponibles: string[];
  remarque?: string;
}

export interface VoeuEnseignant {
  id: string;
  campagne_id: string;
  enseignant_id: string;
  choix: VoeuChoix[];
  creneaux_preferes: string[];
  creneaux_indisponibles: string[];
  remarque: string;
  soumis_a: string;
  updated_at?: string;
}

export interface AffectationCharge {
  id: string;
  campagne_id: string;
  enseignant_id: string;
  module_id: string;
  type: 'CM' | 'TD' | 'TP';
  section_id?: string | null;
  groupe_id?: string | null;
  cible_label: string;
  origine: 'VOEU_AUTO' | 'MANUEL_CHEF' | 'DIRECTE_VACATAIRE';
  statut: 'PROPOSEE' | 'VALIDEE';
  rang_voeu?: number | null;
  created_at: string;
  updated_at?: string;
}

export interface DemandeAffectationModules {
  id: string;
  departement_id: string;
  enseignant_id: string;
  module_ids_actuels: string[];
  module_ids_proposes: string[];
  statut: 'EN_ATTENTE_DOYEN' | 'APPROUVEE' | 'REFUSEE';
  motif: string | null;
  commentaire_decision: string | null;
  propose_par: string;
  valide_par: string | null;
  date_decision: string | null;
  created_at: string;
  updated_at: string;
}

export interface AbsenceEnseignant {
  id: string;
  seance_id: string;
  occurrence_id: string | null;
  enseignant_id: string;
  departement_id: string;
  module_id: string;
  date_seance: string;
  jour_semaine?: string | null;
  creneau_horaire: string;
  salle_code?: string | null;
  origine: 'DECLAREE' | 'DETECTEE';
  statut: 'PRESUMEE' | 'DECLAREE' | 'REGULARISEE' | 'CONFIRMEE' | 'LEVEE' | 'REMPLACEE' | 'RATTRAPAGE';
  motif?: string | null;
  motif_regularisation?: string | null;
  piece_jointe_nom?: string | null;
  decideur_id?: string | null;
  remplacant_id?: string | null;
  detected_at: string;
  resolved_at?: string | null;
}

export type NotificationSeverity = 'INFO' | 'WARNING' | 'URGENT';

export interface Notification {
  id: string;
  destinataire_id: string;
  titre: string;
  message: string;
  type?: string;
  severite?: NotificationSeverity;
  lu?: boolean;
  lue?: boolean;
  lien_action?: string | null;
  metadata?: Record<string, unknown>;
  lue_a?: string | null;
  created_at: string;
}

export interface EmailNotificationPreference {
  user_id: string;
  email_enabled: boolean;
  min_severity: NotificationSeverity;
  updated_at: string;
}

export type EmailProvider = 'smtp' | 'resend' | 'webhook' | 'outbox';

export interface SentEmailLog {
  id: string;
  notification_id: string | null;
  recipient_id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  text: string;
  html: string;
  severite: NotificationSeverity;
  type: string;
  provider: EmailProvider;
  status: 'SENT' | 'SIMULATED' | 'FAILED';
  error?: string | null;
  created_at: string;
}

export interface PrivateFileEntry {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}

export type ExamSpacingPattern =
  | 'DAY_BY_DAY'
  | 'EVERY_TWO_DAYS'
  | 'EVERY_THREE_DAYS'
  | 'TWO_DAY_BLOCKS'
  | 'THREE_DAY_BLOCKS';

export type ExamSchedulingMode = ExamSpacingPattern | 'PROBABILISTIC';

export type ExamPatternWeights = Partial<Record<ExamSpacingPattern, number>>;

export interface ExamScheduleEntry {
  id: string;
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  professorId: string;
  professorName: string;
  classId: string;
  className: string;
  studentCount: number;
  amphiId: string;
  amphiName: string;
  amphiCapacity: number;
  date: string; // YYYY-MM-DD (never Friday)
  jourSemaine: string;
  timeSlot: string;
  durationMinutes: number;
  usedDefaultAmphi: boolean;
  patternApplied: ExamSpacingPattern;
}

export interface SavedExamSchedule {
  id: string;
  departement_id: string;
  title: string;
  semestre?: string | null;
  startDate: string;
  includeSaturday: boolean;
  maxExamsPerClassPerDay: number;
  keepBlocksContiguous: boolean;
  schedulingMode: ExamSchedulingMode;
  patternWeights?: ExamPatternWeights;
  timeSlots: string[];
  seed: number;
  qualityScore: number;
  entries: ExamScheduleEntry[];
  createdBy: string;
  created_at: string;
}

export interface ChaosState {
  r13Offline: boolean;
  progresOffline: boolean;
}

export interface AppConfig {
  app: {
    name: string;
    port: number;
    env: string;
    corsOrigin: string;
  };
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
  };
  auth: {
    jwtSecret: string;
    jwtExpiresIn: NonNullable<SignOptions['expiresIn']>;
    qrHmacSecret: string;
    qrWindowSeconds: number;
    qrGraceSeconds: number;
    enforceQrTimeWindow: boolean;
  };
  storage: {
    resourcesBucket: string;
    justificationsBucket: string;
    signedUrlTtlSeconds: number;
  };
  externalMocks: {
    timeoutMs: number;
    r13BaseUrl: string;
    progresBaseUrl: string;
  };
  email: {
    enabled: boolean;
    from: string;
    overrideTo: string;
    appUrl: string;
    resendApiKey: string;
    webhookUrl: string;
    webhookSecret: string;
    smtp: {
      host: string;
      port: number;
      secure: boolean;
      user: string;
      pass: string;
    };
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      delegationContext?: DelegationContext | null;
    }
  }
}
