import type { PortalTabId } from '@/i18n/dictionaries';
import type { CanonicalRole, DelegatablePermission } from '@/lib/auth';

export type { DelegatablePermission } from '@/lib/auth';

/**
 * Single source of truth for the RBAC matrix (CDC v6 + R2 Delegation + N2/N3-only Admin Log).
 *
 * Access levels:
 * - `full` : the role uses the module normally (permissions below decide what
 *            it may write).
 * - `read` : the module is visible but limited to consultation.
 * - `none` : the module is not available to the role.
 */
export type AccessLevel = 'full' | 'read' | 'none';

export type RbacModule =
  | 'timetable'
  | 'rooms'
  | 'structure'
  | 'wishes'
  | 'dashboards'
  | 'attendance'
  | 'resources'
  | 'cv'
  | 'supervision'
  | 'exclusions'
  | 'adminLog'
  | 'delegation';

export const RBAC_MATRIX: Record<CanonicalRole, Record<RbacModule, AccessLevel>> = {
  A1_ETUDIANT: {
    timetable: 'full',
    rooms: 'none',
    structure: 'none',
    wishes: 'none',
    dashboards: 'read',
    attendance: 'read',
    resources: 'full',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
    adminLog: 'none',
    delegation: 'none',
  },
  A2_ENSEIGNANT: {
    timetable: 'full',
    rooms: 'none',
    structure: 'none',
    wishes: 'full',
    dashboards: 'none',
    attendance: 'full',
    resources: 'full',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
    adminLog: 'none',
    delegation: 'none',
  },
  A3_ATS: {
    timetable: 'read',
    rooms: 'none',
    structure: 'none',
    wishes: 'none',
    dashboards: 'none',
    attendance: 'none',
    resources: 'none',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
    adminLog: 'none',
    delegation: 'none',
  },
  // R2 (Adjoint chargé de la pédagogie) starts with ZERO permissions; tabs & writes unlock dynamically from N2 grants.
  R2_ADJOINT: {
    timetable: 'none',
    rooms: 'none',
    structure: 'none',
    wishes: 'none',
    dashboards: 'none',
    attendance: 'none',
    resources: 'none',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
    adminLog: 'none',
    delegation: 'none',
  },
  N1_CHEF_DEPT: {
    timetable: 'full',
    rooms: 'full',
    structure: 'full',
    wishes: 'full',
    dashboards: 'full',
    attendance: 'full',
    resources: 'read',
    cv: 'none',
    supervision: 'none',
    exclusions: 'full',
    adminLog: 'none',
    delegation: 'none',
  },
  N2_DOYEN: {
    timetable: 'read',
    rooms: 'full',
    structure: 'none',
    wishes: 'read',
    dashboards: 'full',
    attendance: 'read',
    resources: 'read',
    cv: 'none',
    supervision: 'none',
    exclusions: 'full',
    adminLog: 'full',
    delegation: 'full',
  },
  // N3 Rectorat: University Calendar (C-01), Global Dashboard (TB-06), AND Admin Audit Log (N2 & N3 only).
  N3_RECTORAT: {
    timetable: 'none',
    rooms: 'none',
    structure: 'none',
    wishes: 'none',
    dashboards: 'full',
    attendance: 'none',
    resources: 'none',
    cv: 'none',
    supervision: 'none',
    exclusions: 'none',
    adminLog: 'full',
    delegation: 'none',
  },
};

/** PROGRES is an external registry (not part of the CDC module matrix). */
const PROGRES_ACCESS: Record<CanonicalRole, AccessLevel> = {
  A1_ETUDIANT: 'read',
  A2_ENSEIGNANT: 'none',
  A3_ATS: 'none',
  R2_ADJOINT: 'none',
  N1_CHEF_DEPT: 'read',
  N2_DOYEN: 'read',
  N3_RECTORAT: 'none',
};

export interface RolePermissions {
  canManageTimetable: boolean;
  canUnlockTimetable: boolean;
  canRecordAttendance: boolean;
  canGenerateQr: boolean;
  canScanQr: boolean;
  canSubmitJustification: boolean;
  canValidateJustificatifs: boolean;
  canManageResources: boolean;
  canProposeExclusion: boolean;
  canConfirmExclusion: boolean;
  /** Strictly restricted to N2_DOYEN and N3_RECTORAT only. */
  canReadAuditLog: boolean;
  canManageWishes: boolean;
  canManageCv: boolean;
  canManageSupervision: boolean;
  canDelegateR2: boolean;
  canManageExamSchedules: boolean;
  canAllocateRooms: boolean;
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
  canDelegateR2: false,
  canManageExamSchedules: false,
  canAllocateRooms: false,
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
  },
  R2_ADJOINT: {
    ...NO_PERMISSIONS,
  },
  N1_CHEF_DEPT: {
    ...NO_PERMISSIONS,
    canManageTimetable: true,
    canRecordAttendance: true,
    canValidateJustificatifs: true,
    canProposeExclusion: true,
    canReadAuditLog: false, // Admin log ONLY for N3 and N2
    canManageWishes: true,
    canManageExamSchedules: true,
    canAllocateRooms: true,
  },
  N2_DOYEN: {
    ...NO_PERMISSIONS,
    canUnlockTimetable: true,
    canConfirmExclusion: true,
    canReadAuditLog: true,
    canManageWishes: true,
    canDelegateR2: true,
    canManageExamSchedules: true,
    canAllocateRooms: true,
  },
  N3_RECTORAT: {
    ...NO_PERMISSIONS,
    canReadAuditLog: true,
  },
};

const DEFAULT_TAB_ORDER: PortalTabId[] = [
  'timetable',
  'attendance',
  'resources',
  'wishes',
  'structure',
  'rooms',
  'dashboards',
  'progres',
  'audit',
  'delegation',
  'adminLog',
  'supervision',
  'cv',
];

function hasPerm(
  delegated: ReadonlyArray<DelegatablePermission> | undefined,
  ...targets: DelegatablePermission[]
): boolean {
  if (!delegated || delegated.length === 0) return false;
  return targets.some((t) => delegated.includes(t));
}

function moduleTabAccess(
  role: CanonicalRole,
  tab: PortalTabId,
  delegatedPermissions: ReadonlyArray<DelegatablePermission> = []
): AccessLevel {
  if (role === 'R2_ADJOINT') {
    switch (tab) {
      case 'timetable':
        return hasPerm(
          delegatedPermissions,
          'UNLOCK_TIMETABLE',
          'MANAGE_EXAM_SCHEDULES',
          'ALLOCATE_ROOMS'
        )
          ? 'read'
          : 'none';
      case 'attendance':
        return hasPerm(delegatedPermissions, 'VIEW_ATTENDANCE_PROGRES') ? 'read' : 'none';
      case 'rooms':
        return hasPerm(delegatedPermissions, 'ALLOCATE_ROOMS') ? 'full' : 'none';
      case 'dashboards':
        return hasPerm(delegatedPermissions, 'VIEW_DASHBOARDS_PDF') ? 'read' : 'none';
      case 'resources':
        return hasPerm(delegatedPermissions, 'VIEW_RESOURCES') ? 'read' : 'none';
      case 'audit':
        return hasPerm(delegatedPermissions, 'CONFIRM_EXCLUSIONS') ? 'full' : 'none';
      case 'progres':
        return hasPerm(delegatedPermissions, 'VIEW_ATTENDANCE_PROGRES') ? 'read' : 'none';
      case 'wishes':
        return hasPerm(delegatedPermissions, 'APPROVE_MODULE_REQUESTS') ? 'read' : 'none';
      default:
        return 'none';
    }
  }

  switch (tab) {
    case 'timetable':
      return RBAC_MATRIX[role].timetable;
    case 'rooms':
      return RBAC_MATRIX[role].rooms;
    case 'structure':
      return RBAC_MATRIX[role].structure;
    case 'attendance':
      return RBAC_MATRIX[role].attendance;
    case 'dashboards':
      return RBAC_MATRIX[role].dashboards;
    case 'resources':
      return RBAC_MATRIX[role].resources;
    case 'audit':
      return RBAC_MATRIX[role].exclusions;
    case 'adminLog':
      return RBAC_MATRIX[role].adminLog;
    case 'delegation':
      return RBAC_MATRIX[role].delegation;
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
export function tabsForRole(
  role: CanonicalRole,
  delegatedPermissions: ReadonlyArray<DelegatablePermission> = []
): PortalTabId[] {
  return DEFAULT_TAB_ORDER.filter(
    (tab) => moduleTabAccess(role, tab, delegatedPermissions) !== 'none'
  );
}

export function accessFor(
  role: CanonicalRole,
  module: RbacModule,
  delegatedPermissions: ReadonlyArray<DelegatablePermission> = []
): AccessLevel {
  if (role === 'R2_ADJOINT') {
    const mappedTab: PortalTabId | null =
      module === 'exclusions'
        ? 'audit'
        : module === 'cv' ||
            module === 'supervision' ||
            module === 'timetable' ||
            module === 'rooms' ||
            module === 'wishes' ||
            module === 'dashboards' ||
            module === 'attendance' ||
            module === 'resources' ||
            module === 'adminLog' ||
            module === 'delegation'
          ? module
          : null;
    return mappedTab ? moduleTabAccess(role, mappedTab, delegatedPermissions) : 'none';
  }
  return RBAC_MATRIX[role][module];
}

export function permissionsFor(
  role: CanonicalRole,
  delegatedPermissions: ReadonlyArray<DelegatablePermission> = []
): RolePermissions {
  if (role !== 'R2_ADJOINT') {
    return ROLE_PERMISSIONS[role];
  }
  return {
    ...NO_PERMISSIONS,
    canConfirmExclusion: hasPerm(delegatedPermissions, 'CONFIRM_EXCLUSIONS'),
    canUnlockTimetable: hasPerm(delegatedPermissions, 'UNLOCK_TIMETABLE'),
    canManageExamSchedules: hasPerm(delegatedPermissions, 'MANAGE_EXAM_SCHEDULES'),
    canAllocateRooms: hasPerm(delegatedPermissions, 'ALLOCATE_ROOMS'),
    canManageWishes: hasPerm(delegatedPermissions, 'APPROVE_MODULE_REQUESTS'),
    canReadAuditLog: false, // Strictly N2 & N3 only
  };
}

/** True when the role may write in that module (used to show/hide actions). */
export function canWrite(
  role: CanonicalRole,
  module: RbacModule,
  delegatedPermissions: ReadonlyArray<DelegatablePermission> = []
): boolean {
  return accessFor(role, module, delegatedPermissions) === 'full';
}
