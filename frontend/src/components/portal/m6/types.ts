export interface DepartmentDashboard {
  departement_id: string;
  departement_code: string;
  departement_nom: string;
  faculte_id?: string | null;
  tb01: {
    seuil_absences: number;
    compter_absences_cm: boolean;
    byModule: Array<{
      module_code: string;
      total_absences: number;
      absences_comptees: boolean;
      students_over_threshold: number;
    }>;
    byGroup: Array<{
      groupe_code: string;
      total_absences: number;
      effectif: number;
    }>;
    studentsOverThreshold: Array<{
      etudiant_nom: string;
      module_code: string;
      absences_comptees: number;
      seuil: number;
    }>;
  };
  tb02: {
    totalTeacherAbsences: number;
    sessionsToReplaceOrMakeup: number;
    pendingRattrapages: number;
  };
  tb03: {
    submissionRatePct: number;
    totalCovered: number;
    totalNeeded: number;
    sousChargeCount: number;
    surchargeCount: number;
  };
  tb04: {
    avgOccupancyPct: number;
    rooms: Array<{
      salle_code: string;
      occupied_slots: number;
      total_slots: number;
      occupancy_pct: number;
    }>;
  };
}

export interface FacultySummary {
  faculte_id: string;
  faculte_code: string;
  faculte_nom: string;
  departmentsCount: number;
  studentsOverThreshold: number;
  teacherAbsences: number;
}

export interface DashboardOverviewData {
  scope: string;
  faculte_id?: string | null;
  faculte_code?: string | null;
  faculte_nom?: string | null;
  faculties?: FacultySummary[];
  departments: DepartmentDashboard[];
}

export interface UniversityCalendarData {
  semestre_1_debut: string;
  semestre_1_fin: string;
  ramadan_debut: string;
  ramadan_fin: string;
  periode_emd_debut: string;
  periode_emd_fin: string;
  jours_feries: Array<{ date: string; label: string }>;
}

export interface DepartmentSettingsData {
  params: {
    seuil_absences: number;
    compter_absences_cm: boolean;
    ponderation_td: number;
    ponderation_tp: number;
    charges_reference: Record<string, number>;
  };
  modules: Array<{
    id: string;
    code: string;
    nom: string;
    absences_comptees: boolean;
  }>;
}

export interface TimeGridData {
  type: 'NORMALE' | 'RAMADAN';
  pause_debut: string;
  pause_duree_min: number;
  creneaux: Array<{
    numero: number;
    debut: string;
    fin: string;
    label: string;
  }>;
}

export interface EdtMetaSummary {
  enseignants: Array<{ id: string; nom_complet: string; departement_id?: string | null }>;
  salles: Array<{ code: string; nom: string }>;
  sections: Array<{ filiere: string; departement_id?: string | null }>;
}
