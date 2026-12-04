import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive } from '../data/store.js';
import type { AuditLog } from '../types/domain.js';
import { invalidateCache } from './data-cache.service.js';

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
  const enrichedDetails = {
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
    acteur_id: acteurId ?? null,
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
        return data as AuditLog;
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
