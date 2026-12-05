import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive } from '../data/store.js';
import type { AuditLog, DelegationContext, Role } from '../types/domain.js';
import { invalidateCache } from './data-cache.service.js';

export interface RequestAuditContext {
  actorId: string;
  actorName: string;
  actorRole: Role;
  delegation: DelegationContext | null;
}

const auditContextStorage = new AsyncLocalStorage<RequestAuditContext>();

export function runWithAuditContext<T>(
  ctx: RequestAuditContext,
  fn: () => T
): T {
  return auditContextStorage.run(ctx, fn);
}

export function getAuditContext(): RequestAuditContext | undefined {
  return auditContextStorage.getStore();
}

export interface LogAuditParams {
  entiteType: string;
  entiteId?: string | null;
  action: string;
  acteurId?: string | null;
  details?: Record<string, unknown>;
  avant?: Record<string, unknown> | null;
  apres?: Record<string, unknown> | null;
  motif?: string | null;
}

/**
 * Persists an immutable audit entry to Supabase (if configured) or the in-memory store.
 * Automatically enriches the entry with the active actor and N2 -> R2 delegation traceability.
 */
export async function logAudit({
  entiteType,
  entiteId = null,
  action,
  acteurId = null,
  details = {},
  avant = null,
  apres = null,
  motif = null,
}: LogAuditParams): Promise<AuditLog> {
  const reqCtx = getAuditContext();
  const effectiveActorId = acteurId ?? reqCtx?.actorId ?? null;
  const actorUser = effectiveActorId
    ? store.utilisateurs.find((u) => u.id === effectiveActorId)
    : undefined;
  const effectiveActorRole: Role | null =
    reqCtx && reqCtx.actorId === effectiveActorId
      ? reqCtx.actorRole
      : actorUser?.role ?? null;
  const effectiveActorName =
    reqCtx && reqCtx.actorId === effectiveActorId
      ? reqCtx.actorName
      : actorUser?.nom_complet ?? null;

  const delegation =
    reqCtx &&
    reqCtx.actorId === effectiveActorId &&
    reqCtx.actorRole === 'R2_ADJOINT' &&
    reqCtx.delegation
      ? reqCtx.delegation
      : null;

  const traceabilityDetails: Record<string, unknown> = {
    ...(effectiveActorId ? { acted_by_id: effectiveActorId } : {}),
    ...(effectiveActorName ? { acted_by_name: effectiveActorName } : {}),
    ...(effectiveActorRole ? { acted_by_role: effectiveActorRole } : {}),
    ...(delegation
      ? {
          via_delegation: true,
          delegation_id: delegation.delegationId,
          delegated_from_id: delegation.delegatedById,
          delegated_from_name: delegation.delegatedByName,
          delegated_from_role: delegation.delegatedByRole,
        }
      : {}),
  };

  const enrichedDetails = {
    ...traceabilityDetails,
    ...(details ?? {}),
    ...(avant ? { avant } : {}),
    ...(apres ? { apres } : {}),
    ...(motif ? { motif } : {}),
  };

  const entry: AuditLog = {
    id: crypto.randomUUID(),
    entite_type: entiteType,
    entite_id: entiteId ?? null,
    action,
    acteur_id: effectiveActorId,
    acteur_role: effectiveActorRole,
    details: enrichedDetails,
    avant,
    apres,
    motif,
    created_at: new Date().toISOString(),
  };

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('audit_logs')
        .insert({
          id: entry.id,
          entite_type: entry.entite_type,
          entite_id: entry.entite_id,
          action: entry.action,
          acteur_id: entry.acteur_id,
          details: entry.details,
          created_at: entry.created_at,
        })
        .select('*')
        .single();

      if (!error && data) {
        invalidateCache('table:audit_logs');
        return {
          ...(data as AuditLog),
          acteur_role: effectiveActorRole,
        };
      }
      if (error) {
        console.warn('[Audit] Supabase insert fallback to memory:', error.message);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[Audit] Supabase error fallback to memory:', message);
    }
  }

  store.audit_logs.push(entry);
  return entry;
}
