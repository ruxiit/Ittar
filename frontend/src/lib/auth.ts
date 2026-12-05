import { apiRequest, ApiError, clearApiCache } from '@/lib/api';
import type { DemoPreset } from '@/i18n/dictionaries';

export type CanonicalRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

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

export interface AuthSessionUser {
  id: string;
  email: string;
  nom_complet: string;
  role: CanonicalRole;
  matricule?: string | null;
  departement_id?: string | null;
  faculte_id?: string | null;
  group_ids: string[];
  delegated_permissions?: DelegatablePermission[];
}

export const TOKEN_STORAGE_KEY = 'ittar_token';
export const USER_STORAGE_KEY = 'ittar_user';

const VALID_ROLES = new Set<CanonicalRole>([
  'A1_ETUDIANT',
  'A2_ENSEIGNANT',
  'A3_ATS',
  'R2_ADJOINT',
  'N1_CHEF_DEPT',
  'N2_DOYEN',
  'N3_RECTORAT',
]);

export function isCanonicalRole(value: unknown): value is CanonicalRole {
  return typeof value === 'string' && VALID_ROLES.has(value as CanonicalRole);
}

export function normalizeAuthUser(raw: Partial<AuthSessionUser> | null | undefined): AuthSessionUser | null {
  if (!raw || !raw.id || !isCanonicalRole(raw.role)) {
    return null;
  }

  return {
    id: String(raw.id),
    email: typeof raw.email === 'string' ? raw.email : '',
    nom_complet: typeof raw.nom_complet === 'string' && raw.nom_complet ? raw.nom_complet : raw.email ?? '',
    role: raw.role,
    matricule: raw.matricule ?? null,
    departement_id: raw.departement_id ?? null,
    faculte_id: raw.faculte_id ?? null,
    group_ids: Array.isArray(raw.group_ids) ? raw.group_ids.map(String) : [],
    delegated_permissions: Array.isArray(raw.delegated_permissions)
      ? (raw.delegated_permissions.map(String) as DelegatablePermission[])
      : [],
  };
}

export function roleToDemoPreset(
  user: Pick<AuthSessionUser, 'role' | 'group_ids' | 'departement_id' | 'faculte_id'>
): DemoPreset {
  switch (user.role) {
    case 'A2_ENSEIGNANT':
      return 'A2';
    case 'A1_ETUDIANT': {
      const g2Id = '00000003-0000-4000-8000-000000000002';
      return user.group_ids.includes(g2Id) ? 'A1_G2' : 'A1_G1';
    }
    case 'A3_ATS':
      return 'A3';
    case 'R2_ADJOINT':
      return 'R2';
    case 'N2_DOYEN':
      return 'N2';
    case 'N3_RECTORAT':
      return 'N3';
    case 'N1_CHEF_DEPT': {
      const mathDeptId = '00000002-0000-4000-8000-000000000002';
      return user.departement_id === mathDeptId ? 'N1_MATH' : 'N1';
    }
    default:
      return 'N1';
  }
}

export function getStoredAuthUser(): AuthSessionUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSessionUser> & { backendRole?: CanonicalRole };
    // Support both AuthSessionUser and DemoUser shapes cleanly
    const normalized = normalizeAuthUser({
      ...parsed,
      role: parsed.role && isCanonicalRole(parsed.role) ? parsed.role : parsed.backendRole,
    });
    return normalized;
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: AuthSessionUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
}

export function logoutSession(): void {
  clearApiCache();
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<{ token: string; user: AuthSessionUser }> {
  const res = await apiRequest<{
    token?: string;
    user?: Partial<AuthSessionUser>;
  }>('/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const normalized = normalizeAuthUser(res.user);
  if (!res.token || !normalized) {
    throw new ApiError(500, 'Réponse d’authentification invalide du serveur.');
  }

  saveAuthSession(res.token, normalized);
  clearApiCache();
  return { token: res.token, user: normalized };
}

export async function verifyCurrentSession(): Promise<AuthSessionUser | null> {
  if (typeof window === 'undefined') return null;

  let token: string | null = null;
  try {
    token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }

  if (!token || token.startsWith('local-demo-jwt-')) {
    return null;
  }

  try {
    const res = await apiRequest<{ user?: Partial<AuthSessionUser> }>('/auth/me');
    const normalized = normalizeAuthUser(res.user);
    if (!normalized) {
      logoutSession();
      return null;
    }
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage error
    }
    return normalized;
  } catch {
    logoutSession();
    return null;
  }
}

export interface QuickLoginAccount {
  code: string;
  role: CanonicalRole;
  email: string;
  labelAr: string;
  labelFr: string;
  labelEn: string;
}

export const AUTH_QUICK_ACCOUNTS: QuickLoginAccount[] = [
  {
    code: 'N1',
    role: 'N1_CHEF_DEPT',
    email: 'chef.dept@ubma.dz',
    labelAr: 'رئيس قسم الإعلام الآلي',
    labelFr: 'Chef Dépt Info',
    labelEn: 'Info Dept Head',
  },
  {
    code: 'N1 · MATH',
    role: 'N1_CHEF_DEPT',
    email: 'chef.math@ubma.dz',
    labelAr: 'رئيس قسم الرياضيات',
    labelFr: 'Chef Dépt Math',
    labelEn: 'Math Dept Head',
  },
  {
    code: 'A2',
    role: 'A2_ENSEIGNANT',
    email: 'prof.algo@ubma.dz',
    labelAr: 'أستاذ',
    labelFr: 'Enseignant',
    labelEn: 'Instructor',
  },
  {
    code: 'A1 · F05',
    role: 'A1_ETUDIANT',
    email: 'etudiant.g1@ubma.dz',
    labelAr: 'طالب فوج F05 / IA-G1',
    labelFr: 'Étudiant F05 / IA-G1',
    labelEn: 'Student F05 / IA-G1',
  },
  {
    code: 'A1 · F06',
    role: 'A1_ETUDIANT',
    email: 'etudiant.g2@ubma.dz',
    labelAr: 'طالب فوج F06 / IA-G2',
    labelFr: 'Étudiant F06 / IA-G2',
    labelEn: 'Student F06 / IA-G2',
  },
  {
    code: 'A1 · N07',
    role: 'A1_ETUDIANT',
    email: 'etudiant.g3@ubma.dz',
    labelAr: 'طالب فوج N07 (الشعبة B)',
    labelFr: 'Étudiant N07 (Sec B)',
    labelEn: 'Student N07 (Sec B)',
  },
  {
    code: 'A3',
    role: 'A3_ATS',
    email: 'ats@ubma.dz',
    labelAr: 'عون إداري ATS',
    labelFr: 'Agent ATS',
    labelEn: 'ATS Staff',
  },
  {
    code: 'R2',
    role: 'R2_ADJOINT',
    email: 'adjoint@ubma.dz',
    labelAr: 'نائب العميد للبيداغوجيا (R2)',
    labelFr: 'Adjoint Pédagogie (R2)',
    labelEn: 'Pedagogy Deputy (R2)',
  },
  {
    code: 'N2',
    role: 'N2_DOYEN',
    email: 'doyen@ubma.dz',
    labelAr: 'عميد الكلية',
    labelFr: 'Doyen',
    labelEn: 'Dean',
  },
  {
    code: 'N3',
    role: 'N3_RECTORAT',
    email: 'rectorat@ubma.dz',
    labelAr: 'رئاسة الجامعة',
    labelFr: 'Rectorat',
    labelEn: 'Rectorate',
  },
];
