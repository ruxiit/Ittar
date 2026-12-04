import type { PortalTabId } from '@/i18n/dictionaries';
import type { CanonicalRole } from '@/lib/auth';

/**
 * Single source of truth for the RBAC matrix (CDC v6).
 *
 * Access levels:
 * - `full` : the role uses the module normally (permissions below decide what
 *            it may write).
 * - `read` : the module is visible but limited to consultation (the "⊘ partiel
 *            ou lecture seule" column of the matrix).
 * - `none` : the module is not available to the role.
 */
export type AccessLevel = 'full' | 'read' | 'none';

export type RbacModule =
  | 'timetable'
  | 'wishes'
  | 'attendance'
  | 'resources'
  | 'cv'
  | 'supervision'
  | 'exclusions';

export const RBAC_MATRIX: Record<CanonicalRole, Record<RbacModule, AccessLevel>> = {
  // A1 Étudiant: consulte son EDT et ses ressources, dépose ses justificatifs,
  // consulte son taux d'absentéisme (aucune saisie de présence).
  A1_ETUDIANT: {
    timetable: 'full',
    wishes: 'none',
    attendance: 'read',
    resources: 'full',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
  },
  // A2 Enseignant: EDT, appel, ressources, CV/publications, encadrement.
  A2_ENSEIGNANT: {
    timetable: 'full',
    wishes: 'full',
    attendance: 'full',
    resources: 'full',
    cv: 'full',
    supervision: 'full',
    exclusions: 'none',
  },
  // A3 ATS: EDT en lecture (support logistique), ressources, CV, encadrement.
  A3_ATS: {
    timetable: 'read',
    wishes: 'none',
    attendance: 'none',
    resources: 'full',
    cv: 'full',
    supervision: 'full',
    exclusions: 'none',
  },
  // N1 Département: saisit/valide/publie l'EDT, valide les justificatifs,
  // propose une exclusion. Ressources/CV/encadrement en lecture seule.
  N1_CHEF_DEPT: {
    timetable: 'full',
    wishes: 'full',
    attendance: 'full',
    resources: 'read',
    cv: 'read',
    supervision: 'read',
    exclusions: 'full',
  },
  // N2 Faculté: supervise, confirme les exclusions, déverrouille l'EDT.
  N2_DOYEN: {
    timetable: 'full',
    wishes: 'full',
    attendance: 'read',
    resources: 'read',
    cv: 'read',
    supervision: 'read',
    exclusions: 'full',
  },
  // N3 Rectorat: consultation globale et indicateurs.
  N3_RECTORAT: {
    timetable: 'read',
    wishes: 'read',
    attendance: 'read',
    resources: 'read',
    cv: 'read',
    supervision: 'read',
    exclusions: 'read',
  },
};

/** PROGRES is an external registry (not part of the CDC module matrix). */
const PROGRES_ACCESS: Record<CanonicalRole, AccessLevel> = {
  A1_ETUDIANT: 'read',
  A2_ENSEIGNANT: 'none',
  A3_ATS: 'read',
  N1_CHEF_DEPT: 'read',
  N2_DOYEN: 'read',
  N3_RECTORAT: 'read',
};

export interface RolePermissions {
  /** Creates / edits / drags séances and publishes an EDT (N1). */
  canManageTimetable: boolean;
  /** Unlocks a published EDT (N2 only). */
  canUnlockTimetable: boolean;
  /** Teacher roll call, QR session and manual attendance entry. */
  canRecordAttendance: boolean;
  canGenerateQr: boolean;
  /** Student self check-in by scanning the rotating QR. */
  canScanQr: boolean;
  canSubmitJustification: boolean;
  /** Reviews (accept/refuse) the justification queue. */
  canValidateJustificatifs: boolean;
  /** Publishes new resources and appends versions. */
  canManageResources: boolean;
  canProposeExclusion: boolean;
  canConfirmExclusion: boolean;
  canReadAuditLog: boolean;
  canManageWishes: boolean;
  canManageCv: boolean;
  canManageSupervision: boolean;
}

const NO_PERMISSIONS: RolePermissions = {
  canManageTimetable: false,
  canUnlockTimetable: false,
  canRecordAttendance: false,
  canGenerateQr: false,
  canScanQr: false,
  canSubmitJustification: false,
  canValidateJustificatifs: false,
  canManageResources: false,
  canProposeExclusion: false,
  canConfirmExclusion: false,
  canReadAuditLog: false,
  canManageWishes: false,
  canManageCv: false,
  canManageSupervision: false,
};

export const ROLE_PERMISSIONS: Record<CanonicalRole, RolePermissions> = {
  A1_ETUDIANT: {
    ...NO_PERMISSIONS,
    canScanQr: true,
    canSubmitJustification: true,
  },
  A2_ENSEIGNANT: {
    ...NO_PERMISSIONS,
    canRecordAttendance: true,
    canGenerateQr: true,
    canManageResources: true,
    canManageWishes: true,
    canManageCv: true,
    canManageSupervision: true,
  },
  A3_ATS: {
    ...NO_PERMISSIONS,
    canManageCv: true,
    canManageSupervision: true,
  },
  N1_CHEF_DEPT: {
    ...NO_PERMISSIONS,
    canManageTimetable: true,
    canRecordAttendance: true,
    canValidateJustificatifs: true,
    canProposeExclusion: true,
    canReadAuditLog: true,
    canManageWishes: true,
  },
  N2_DOYEN: {
    ...NO_PERMISSIONS,
    canUnlockTimetable: true,
    canConfirmExclusion: true,
    canReadAuditLog: true,
    canManageWishes: true,
  },
  N3_RECTORAT: {
    ...NO_PERMISSIONS,
    canReadAuditLog: true,
  },
};

/** Tab order used when a role's navigation is not governance-first. */
const DEFAULT_TAB_ORDER: PortalTabId[] = [
  'timetable',
  'attendance',
  'resources',
  'progres',
  'audit',
  'wishes',
  'supervision',
  'cv',
];

function moduleTabAccess(role: CanonicalRole, tab: PortalTabId): AccessLevel {
  switch (tab) {
    case 'timetable':
      return RBAC_MATRIX[role].timetable;
    case 'attendance':
      return RBAC_MATRIX[role].attendance;
    case 'resources':
      return RBAC_MATRIX[role].resources;
    case 'audit':
      return RBAC_MATRIX[role].exclusions;
    case 'progres':
      return PROGRES_ACCESS[role];
    case 'wishes':
      return RBAC_MATRIX[role].wishes;
    case 'supervision':
      return RBAC_MATRIX[role].supervision;
    case 'cv':
      return RBAC_MATRIX[role].cv;
    default:
      return 'none';
  }
}

/** Navigation tabs a role is allowed to open, in display order. */
export function tabsForRole(role: CanonicalRole): PortalTabId[] {
  const allowed = DEFAULT_TAB_ORDER.filter((tab) => moduleTabAccess(role, tab) !== 'none');

  // Governance roles land on their primary workspace (exclusions/audit).
  if (role === 'N2_DOYEN' || role === 'N3_RECTORAT') {
    return [
      ...allowed.filter((tab) => tab === 'audit'),
      ...allowed.filter((tab) => tab !== 'audit'),
    ];
  }

  return allowed;
}

export function accessFor(role: CanonicalRole, module: RbacModule): AccessLevel {
  return RBAC_MATRIX[role][module];
}

export function permissionsFor(role: CanonicalRole): RolePermissions {
  return ROLE_PERMISSIONS[role];
}

/** True when the role may write in that module (used to show/hide actions). */
export function canWrite(role: CanonicalRole, module: RbacModule): boolean {
  return RBAC_MATRIX[role][module] === 'full';
}
