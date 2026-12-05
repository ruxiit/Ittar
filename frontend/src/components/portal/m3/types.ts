export interface ResourceVersionItem {
  id: string;
  numero_version: number;
  fichier_nom: string;
  fichier_mime: string | null;
  taille_octets: number | null;
  note_version: string | null;
  created_at?: string;
}

export interface ResourceItem {
  id: string;
  module_id: string;
  module_code: string | null;
  module_nom: string | null;
  enseignant_id: string;
  enseignant_nom: string | null;
  titre: string;
  description: string | null;
  type_ressource: string;
  version_courante: number;
  nombre_telechargements: number;
  nombre_vues_uniques?: number;
  total_etudiants_inscrits?: number;
  taux_visualisation_pct?: number;
  nombre_commentaires?: number;
  publie_le?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  enrolled: boolean;
  protectedDownloadEndpoint: string;
  versions: ResourceVersionItem[];
}

export interface ResourceCommentItem {
  id: string;
  ressource_id: string;
  parent_id: string | null;
  auteur_id: string;
  auteur_nom: string;
  auteur_role: string | null;
  is_teacher: boolean;
  contenu: string;
  created_at: string;
}

export interface ResourceCommentsResponse {
  count: number;
  comments: ResourceCommentItem[];
}

export interface ResourcesListResponse {
  count: number;
  resources: ResourceItem[];
}

export interface DownloadSignedResponse {
  signedUrl: string;
  expiresInSeconds: number;
  ressource: {
    id: string;
    titre: string;
    module_id: string;
    version_courante: number;
  };
  version: {
    numero_version: number;
    fichier_nom: string;
    fichier_mime?: string | null;
    taille_octets?: number | null;
  };
}

export interface EdtMetaModule {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
  semestre?: string;
  niveau?: string;
  specialite?: string;
  enseignant_id?: string | null;
  responsable_id?: string | null;
}

export interface EdtMetaTeacher {
  id: string;
  nom_complet: string;
}

export interface EdtMetaModuleEnseignant {
  id: string;
  module_id: string;
  enseignant_id: string;
}

export interface EdtMetaResponse {
  modules?: EdtMetaModule[];
  module_enseignants?: EdtMetaModuleEnseignant[];
  enseignants?: EdtMetaTeacher[];
}

export type NormalizedRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

export type ResourceTypeCategory = 'ALL' | 'COURS' | 'TP' | 'TD' | 'EXAMEN';
export type ResourceViewMode = 'cards' | 'list';

export interface ModuleClassroomEntry {
  id: string;
  code: string;
  name: string;
  teacherName: string | null;
  semester: string | null;
  level: string | null;
  resourceCount: number;
  coursCount: number;
  tpCount: number;
  tdCount: number;
  enrolled: boolean;
  themeIndex: number;
}
