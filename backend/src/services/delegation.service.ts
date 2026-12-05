import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import type {
  AuthUser,
  DelegatablePermission,
  DelegationContext,
  DelegationRecord,
  Role,
} from '../types/domain.js';
import { logAudit } from './audit.service.js';
import { dispatchNotifications } from './email.service.js';

export interface DelegationCatalogItem {
  key: DelegatablePermission;
  category: 'governance' | 'pedagogy' | 'monitoring' | 'restricted';
  heldByRoles: Role[];
  delegableByN2: boolean;
  nonDelegableReason?: string;
  label: {
    ar: string;
    fr: string;
    en: string;
  };
  description: {
    ar: string;
    fr: string;
    en: string;
  };
}

/**
 * Single source of truth for permissions in the N2 -> R2 delegation system.
 * A permission can ONLY be delegated by N2_DOYEN if N2_DOYEN holds it AND it is
 * marked delegable (Admin Audit Log is strictly reserved to N2 & N3).
 */
export const DELEGATION_CATALOG: DelegationCatalogItem[] = [
  {
    key: 'CONFIRM_EXCLUSIONS',
    category: 'governance',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'المصادقة على قرارات الإقصاء (W3)',
      fr: 'Valider / Refuser les exclusions (W3)',
      en: 'Confirm / Refuse Exclusions (W3)',
    },
    description: {
      ar: 'البت في قرارات الإقصاء المحالة من الأقسام ومزامنتها مع PROGRES وتحميل PDF.',
      fr: "Statuer sur les propositions d'exclusion transmises par les départements, synchroniser PROGRES et éditer le PDF.",
      en: 'Approve or refuse department exclusion proposals, sync PROGRES, and export decision PDFs.',
    },
  },
  {
    key: 'ALLOCATE_ROOMS',
    category: 'governance',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'تخصيص القاعات والمدرجات (C-02 / RG-05)',
      fr: 'Attribuer les salles & amphis (C-02)',
      en: 'Allocate Rooms & Amphitheatres (C-02)',
    },
    description: {
      ar: 'توزيع المدرجات والقاعات على الأقسام وإدارة حالة الصيانة.',
      fr: 'Allouer les salles et amphithéâtres aux départements et gérer leur disponibilité.',
      en: 'Assign faculty rooms/amphis to departments and manage room availability status.',
    },
  },
  {
    key: 'UNLOCK_TIMETABLE',
    category: 'pedagogy',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'معاينة وفتح قفل الجداول المنشورة (EDT)',
      fr: 'Consulter & déverrouiller les EDT publiés',
      en: 'Inspect & Unlock Published Timetables',
    },
    description: {
      ar: 'الاطلاع على جداول الكلية وفتح قفل الجداول المنشورة مع تبرير إلزامي.',
      fr: 'Consulter les emplois du temps de la faculté et effectuer un déverrouillage motivé.',
      en: 'Inspect faculty timetables and perform justified exceptional unlocks.',
    },
  },
  {
    key: 'MANAGE_EXAM_SCHEDULES',
    category: 'pedagogy',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'توليد واعتماد رزنامة الامتحانات (EMD)',
      fr: 'Générer & valider les plannings EMD',
      en: 'Generate & Save Exam Schedules (EMD)',
    },
    description: {
      ar: 'تشغيل مولد رزنامة الامتحانات ومعاينة وحفظ الجداول الخالية من التعارض.',
      fr: 'Lancer le générateur automatique d’examens EMD, ajuster et enregistrer les plannings.',
      en: 'Run the automated exam schedule generator, validate swaps, and save timetables.',
    },
  },
  {
    key: 'APPROVE_MODULE_REQUESTS',
    category: 'pedagogy',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'مصادقة طلبات تغيير مقاييس الأساتذة (M0)',
      fr: 'Approuver les changements de modules (M0)',
      en: 'Approve Teacher Module Changes (M0)',
    },
    description: {
      ar: 'مراجعة رغبات التدريس واعتماد أو رفض طلبات تعديل مقاييس الأساتذة.',
      fr: 'Consulter les vœux/charges et approuver ou refuser les demandes de modification de modules.',
      en: 'Review teaching wishes/loads and approve or refuse teacher module reassignment requests.',
    },
  },
  {
    key: 'VIEW_DASHBOARDS_PDF',
    category: 'monitoring',
    heldByRoles: [ROLES.N2_DOYEN, ROLES.N3_RECTORAT],
    delegableByN2: true,
    label: {
      ar: 'لوحة مقارنة الكلية والإصدارات الرسمية (M5/M6)',
      fr: 'Tableaux de bord Faculté & Éditions PDF (M5/M6)',
      en: 'Faculty Dashboards & Official PDFs (M5/M6)',
    },
    description: {
      ar: 'الاطلاع على مؤشرات الكلية TB-05 وتنزيل الشهادات والجداول الرسمية PDF.',
      fr: 'Accéder au tableau comparatif TB-05 et télécharger les éditions PDF officielles (D-01 à D-05).',
      en: 'Access comparative faculty KPIs (TB-05) and download official PDF editions (D-01 to D-05).',
    },
  },
  {
    key: 'VIEW_ATTENDANCE_PROGRES',
    category: 'monitoring',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'متابعة الحضور والتبريرات وسجل PROGRES',
      fr: 'Suivi Présences, Justificatifs & PROGRES',
      en: 'Attendance, Justifications & PROGRES Monitoring',
    },
    description: {
      ar: 'الاطلاع على الغيابات والتبريرات وكشوف PROGRES وتشغيل المزامنة.',
      fr: 'Consulter les présences, justificatifs, relevés PROGRES et relancer la synchronisation.',
      en: 'View attendance logs, excuses, PROGRES records, and trigger absence sync.',
    },
  },
  {
    key: 'VIEW_RESOURCES',
    category: 'monitoring',
    heldByRoles: [ROLES.N2_DOYEN],
    delegableByN2: true,
    label: {
      ar: 'الاطلاع على الموارد البيداغوجية للكلية (M3)',
      fr: 'Consultation des ressources facultaires (M3)',
      en: 'Read-Only Faculty Course Resources (M3)',
    },
    description: {
      ar: 'تصفح الملفات والدروس المنشورة على مستوى الكلية (للقراءة فقط).',
      fr: 'Consulter les supports pédagogiques publiés dans la faculté (lecture seule).',
      en: 'Browse course materials published across the faculty (read-only).',
    },
  },
  {
    key: 'READ_ADMIN_AUDIT_LOG',
    category: 'restricted',
    heldByRoles: [ROLES.N2_DOYEN, ROLES.N3_RECTORAT],
    delegableByN2: false,
    nonDelegableReason: 'ADMIN_LOG_N2_N3_ONLY',
    label: {
      ar: 'سجل التدقيق الإداري (Audit Log)',
      fr: "Journal d'Audit Administrateur (Admin Log)",
      en: 'Administrator Audit Log',
    },
    description: {
      ar: 'محجوب ومحصور حصرياً بدوري العميد (N2) ورئاسة الجامعة (N3) — غير قابل للتفويض.',
      fr: 'Strictement réservé à N2 (Doyen) et N3 (Rectorat) — non délégable à R2.',
      en: 'Strictly restricted to N2 (Dean) and N3 (Rectorate) — cannot be delegated to R2.',
    },
  },
  {
    key: 'EDIT_UNIVERSITY_CALENDAR',
    category: 'restricted',
    heldByRoles: [ROLES.N3_RECTORAT],
    delegableByN2: false,
    nonDelegableReason: 'NOT_HELD_BY_N2',
    label: {
      ar: 'تعديل الرزنامة الجامعية المركزية (C-01)',
      fr: 'Modifier le Calendrier Universitaire (C-01)',
      en: 'Edit Central University Calendar (C-01)',
    },
    description: {
      ar: 'شرط التفويض غير متحقق: صلاحية حصرية لرئاسة الجامعة (N3) ولا يملكها N2.',
      fr: 'Condition non remplie : droit exclusif au Rectorat (N3), non détenu par N2.',
      en: 'Condition not met: exclusive to Rectorate (N3), not held by N2.',
    },
  },
  {
    key: 'MANAGE_DEPT_TIMETABLE',
    category: 'restricted',
    heldByRoles: [ROLES.N1_CHEF_DEPT],
    delegableByN2: false,
    nonDelegableReason: 'NOT_HELD_BY_N2',
    label: {
      ar: 'إنشاء وتعديل حصص القسم وإعداداته (N1)',
      fr: 'Créer / modifier les séances et paramètres du dépt (N1)',
      en: 'Create / Edit Dept Sessions & Settings (N1)',
    },
    description: {
      ar: 'شرط التفويض غير متحقق: صلاحية حصرية لرئيس القسم (N1) ولا يملكها N2.',
      fr: 'Condition non remplie : droit exclusif au Chef de Département (N1), non détenu par N2.',
      en: 'Condition not met: exclusive to Dept Head (N1), not held by N2.',
    },
  },
];

const CATALOG_BY_KEY = new Map<DelegatablePermission, DelegationCatalogItem>(
  DELEGATION_CATALOG.map((item) => [item.key, item])
);

export function isKnownPermission(value: unknown): value is DelegatablePermission {
  return typeof value === 'string' && CATALOG_BY_KEY.has(value as DelegatablePermission);
}

export function roleHoldsPermission(role: Role, permission: DelegatablePermission): boolean {
  const entry = CATALOG_BY_KEY.get(permission);
  return Boolean(entry && entry.heldByRoles.includes(role));
}

export function canN2DelegatePermission(permission: DelegatablePermission): boolean {
  const entry = CATALOG_BY_KEY.get(permission);
  return Boolean(entry && entry.delegableByN2 && entry.heldByRoles.includes(ROLES.N2_DOYEN));
}

let supabaseDelegationsLoaded = false;

export async function syncDelegationsFromSupabase(): Promise<void> {
  if (supabaseDelegationsLoaded || !isSupabaseActive() || !supabaseAdmin) return;
  try {
    const { data, error } = await supabaseAdmin.from('delegations').select('*');
    if (!error && Array.isArray(data)) {
      store.delegations.splice(
        0,
        store.delegations.length,
        ...(data as DelegationRecord[]).map((row) => ({
          ...row,
          permissions: Array.isArray(row.permissions) ? row.permissions : [],
        }))
      );
      supabaseDelegationsLoaded = true;
    }
  } catch (err) {
    console.warn('[Delegations] Supabase load fallback to memory:', err);
  }
}

export function getActiveDelegationRecordForUser(delegateeId: string): DelegationRecord | null {
  const records = store.delegations
    .filter((d) => d.delegatee_id === delegateeId && d.active)
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  return records[0] ?? null;
}

export function getDelegatedPermissionsForUser(userId: string): DelegatablePermission[] {
  const user = store.utilisateurs.find((u) => u.id === userId);
  if (!user || user.role !== ROLES.R2_ADJOINT) {
    return [];
  }
  const active = getActiveDelegationRecordForUser(userId);
  if (!active || !Array.isArray(active.permissions)) {
    return [];
  }
  const delegator = store.utilisateurs.find((u) => u.id === active.delegator_id);
  const delegatorRole = delegator?.role ?? active.delegator_role;
  if (delegatorRole !== ROLES.N2_DOYEN) {
    return [];
  }

  return Array.from(
    new Set(
      active.permissions.filter(
        (perm): perm is DelegatablePermission =>
          isKnownPermission(perm) &&
          canN2DelegatePermission(perm) &&
          roleHoldsPermission(delegatorRole, perm)
      )
    )
  );
}

export function hasActiveDelegation(
  userId: string,
  permission: DelegatablePermission
): boolean {
  return getDelegatedPermissionsForUser(userId).includes(permission);
}

export function hasAnyActiveDelegation(
  userId: string,
  permissions: DelegatablePermission[]
): boolean {
  const held = getDelegatedPermissionsForUser(userId);
  return permissions.some((p) => held.includes(p));
}

export function getActiveDelegationContextForUser(
  user: Pick<AuthUser, 'id' | 'role'>
): DelegationContext | null {
  if (user.role !== ROLES.R2_ADJOINT) return null;
  const record = getActiveDelegationRecordForUser(user.id);
  if (!record) return null;
  const permissions = getDelegatedPermissionsForUser(user.id);
  if (permissions.length === 0) return null;
  const delegator = store.utilisateurs.find((u) => u.id === record.delegator_id);
  return {
    delegatedById: record.delegator_id,
    delegatedByName: delegator?.nom_complet ?? 'Doyen de Faculté (N2)',
    delegatedByRole: delegator?.role ?? record.delegator_role,
    delegationId: record.id,
    permissions,
  };
}

export async function updateR2Delegation(params: {
  delegator: AuthUser;
  delegateeId?: string;
  permissions: unknown[];
  motif?: string | null;
}): Promise<
  | { ok: true; record: DelegationRecord; permissions: DelegatablePermission[] }
  | { ok: false; status: number; error: string; rejectedPermissions?: string[] }
> {
  const { delegator, permissions: rawPermissions, motif } = params;

  if (delegator.role !== ROLES.N2_DOYEN) {
    return {
      ok: false,
      status: 403,
      error: 'Accès refusé : seul le Doyen (N2) peut déléguer des permissions à R2.',
    };
  }

  const r2Users = store.utilisateurs.filter((u) => u.role === ROLES.R2_ADJOINT);
  const targetUser = params.delegateeId
    ? r2Users.find((u) => u.id === params.delegateeId)
    : r2Users[0];

  if (!targetUser) {
    return {
      ok: false,
      status: 404,
      error: 'Compte R2 (Adjoint chargé de la pédagogie) introuvable.',
    };
  }

  if (
    delegator.faculte_id &&
    targetUser.faculte_id &&
    targetUser.faculte_id !== delegator.faculte_id
  ) {
    return {
      ok: false,
      status: 403,
      error: 'Accès refusé : cet adjoint R2 appartient à une autre faculté.',
    };
  }

  const requestedUnique = Array.from(new Set(rawPermissions.map((p) => String(p).trim()).filter(Boolean)));
  const invalidOrUnheld: string[] = [];
  const validated: DelegatablePermission[] = [];

  for (const perm of requestedUnique) {
    if (!isKnownPermission(perm)) {
      invalidOrUnheld.push(perm);
      continue;
    }
    if (!roleHoldsPermission(delegator.role, perm) || !canN2DelegatePermission(perm)) {
      invalidOrUnheld.push(perm);
      continue;
    }
    validated.push(perm);
  }

  if (invalidOrUnheld.length > 0) {
    return {
      ok: false,
      status: 403,
      error: `Condition de délégation non remplie : N2 ne détient pas ou ne peut pas déléguer [${invalidOrUnheld.join(', ')}].`,
      rejectedPermissions: invalidOrUnheld,
    };
  }

  const existing = store.delegations.find(
    (d) => d.delegator_id === delegator.id && d.delegatee_id === targetUser.id
  );
  const avantPermissions = existing ? [...existing.permissions] : [];
  const nowIso = new Date().toISOString();
  const cleanMotif = typeof motif === 'string' && motif.trim() ? motif.trim() : null;

  let saved: DelegationRecord;
  if (existing) {
    existing.permissions = validated;
    existing.motif = cleanMotif;
    existing.active = validated.length > 0;
    existing.updated_by = delegator.id;
    existing.updated_at = nowIso;
    saved = existing;
  } else {
    saved = {
      id: crypto.randomUUID(),
      delegator_id: delegator.id,
      delegator_role: ROLES.N2_DOYEN,
      delegatee_id: targetUser.id,
      delegatee_role: ROLES.R2_ADJOINT,
      permissions: validated,
      motif: cleanMotif,
      active: validated.length > 0,
      updated_by: delegator.id,
      created_at: nowIso,
      updated_at: nowIso,
    };
    store.delegations.push(saved);
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      await supabaseAdmin.from('delegations').upsert(
        {
          id: saved.id,
          delegator_id: saved.delegator_id,
          delegator_role: saved.delegator_role,
          delegatee_id: saved.delegatee_id,
          delegatee_role: saved.delegatee_role,
          permissions: saved.permissions,
          motif: saved.motif,
          active: saved.active,
          updated_by: saved.updated_by,
          created_at: saved.created_at,
          updated_at: saved.updated_at,
        },
        { onConflict: 'delegator_id,delegatee_id' }
      );
    } catch (err) {
      console.warn('[Delegations] Supabase upsert fallback to memory:', err);
    }
  }

  await logAudit({
    entiteType: 'DELEGATION_R2',
    entiteId: saved.id,
    action: 'UPDATE_R2_DELEGATION',
    acteurId: delegator.id,
    avant: {
      delegatee_id: targetUser.id,
      delegatee_nom: targetUser.nom_complet,
      permissions: avantPermissions,
    },
    apres: {
      delegatee_id: targetUser.id,
      delegatee_nom: targetUser.nom_complet,
      permissions: validated,
    },
    motif:
      cleanMotif ??
      `Mise à jour délégation N2 -> R2 (${validated.length} permission(s) active(s))`,
    details: {
      delegator_id: delegator.id,
      delegator_nom: delegator.nom_complet,
      delegatee_id: targetUser.id,
      delegatee_nom: targetUser.nom_complet,
      permissions: validated,
    },
  });

  await dispatchNotifications([
    {
      destinataire_id: targetUser.id,
      titre:
        validated.length > 0
          ? `Délégation N2 mise à jour (${validated.length} droit(s))`
          : 'Délégation N2 révoquée (0 droit actif)',
      message:
        validated.length > 0
          ? `${delegator.nom_complet} vous a délégué : ${validated.join(', ')}.`
          : `${delegator.nom_complet} a révoqué vos droits délégués.`,
      type: 'DELEGATION',
      severite: validated.length > 0 ? 'INFO' : 'WARNING',
      created_at: nowIso,
    },
  ]);

  return { ok: true, record: saved, permissions: validated };
}
