import { supabaseAdmin } from '../../config/supabase.js';
import { isSupabaseActive } from '../data/store.js';
import type { DecisionExclusion } from '../types/domain.js';
import { invalidateCache } from './data-cache.service.js';

export interface DecisionCommentMeta {
  statut?: DecisionExclusion['statut'];
  pdf_verification_code?: string | null;
  progres_synced?: boolean;
  nb_absences_justifiees?: number;
  nb_absences_totales?: number;
  motif_depassement?: string | null;
}

const META_REGEX = /\n?<!--ITTAR_META:(\{[\s\S]*?\})-->\s*$/;

const VALID_DECISION_STATUTS = new Set<DecisionExclusion['statut']>([
  'EN_ATTENTE_CHEF',
  'PROPOSEE',
  'CONFIRMEE',
  'REFUSEE',
  'EXONERE',
]);

export function stripDecisionCommentMeta(comment: string | null | undefined): string | null {
  if (!comment || typeof comment !== 'string') return null;
  const cleaned = comment.replace(META_REGEX, '').trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function encodeDecisionCommentWithMeta(
  comment: string | null | undefined,
  meta: DecisionCommentMeta
): string {
  const cleanComment = stripDecisionCommentMeta(comment);
  const serializedMeta = JSON.stringify({
    statut: meta.statut,
    pdf_verification_code: meta.pdf_verification_code ?? null,
    progres_synced: Boolean(meta.progres_synced),
    nb_absences_justifiees: meta.nb_absences_justifiees ?? 0,
    nb_absences_totales: meta.nb_absences_totales ?? 0,
    motif_depassement: meta.motif_depassement ?? null,
  });
  return cleanComment
    ? `${cleanComment}\n<!--ITTAR_META:${serializedMeta}-->`
    : `<!--ITTAR_META:${serializedMeta}-->`;
}

export function hydrateDecisionRow(row: DecisionExclusion): DecisionExclusion {
  const rawComment = typeof row.commentaire_decision === 'string' ? row.commentaire_decision : null;
  let parsedMeta: DecisionCommentMeta | null = null;
  let cleanComment = rawComment;

  if (rawComment) {
    const match = rawComment.match(META_REGEX);
    if (match && match[1]) {
      try {
        const candidate = JSON.parse(match[1]) as DecisionCommentMeta;
        if (candidate && typeof candidate === 'object') {
          parsedMeta = candidate;
        }
      } catch {
        // Ignore malformed metadata marker
      }
      cleanComment = stripDecisionCommentMeta(rawComment);
    }
  }

  const hydratedStatut =
    parsedMeta?.statut && VALID_DECISION_STATUTS.has(parsedMeta.statut)
      ? parsedMeta.statut
      : row.statut;

  const nbNonJust = row.nb_absences_non_justifiees ?? 0;
  const nbJust = row.nb_absences_justifiees ?? parsedMeta?.nb_absences_justifiees ?? 0;
  const nbTotal =
    row.nb_absences_totales ?? parsedMeta?.nb_absences_totales ?? nbNonJust + nbJust;

  return {
    ...row,
    statut: hydratedStatut,
    commentaire_decision: cleanComment,
    pdf_verification_code:
      row.pdf_verification_code ?? parsedMeta?.pdf_verification_code ?? null,
    progres_synced:
      typeof row.progres_synced === 'boolean'
        ? row.progres_synced
        : Boolean(parsedMeta?.progres_synced),
    nb_absences_justifiees: nbJust,
    nb_absences_totales: nbTotal,
    motif_depassement: row.motif_depassement ?? parsedMeta?.motif_depassement ?? null,
  };
}

function mapStatutForV1Enum(
  statut: DecisionExclusion['statut']
): 'PROPOSEE' | 'CONFIRMEE' | 'REFUSEE' {
  if (statut === 'CONFIRMEE') return 'CONFIRMEE';
  if (statut === 'REFUSEE' || statut === 'EXONERE') return 'REFUSEE';
  return 'PROPOSEE';
}

function clampPct(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

export async function persistDecisionToSupabase(
  decision: DecisionExclusion,
  mode: 'insert' | 'update'
): Promise<DecisionExclusion | null> {
  if (!isSupabaseActive() || !supabaseAdmin) {
    return null;
  }

  invalidateCache('table:decisions_exclusion');

  const fullFields = {
    etudiant_id: decision.etudiant_id,
    module_id: decision.module_id,
    taux_absence_pct: clampPct(decision.taux_absence_pct),
    nb_absences_non_justifiees: decision.nb_absences_non_justifiees ?? 0,
    nb_absences_justifiees: decision.nb_absences_justifiees ?? 0,
    nb_absences_totales:
      decision.nb_absences_totales ??
      (decision.nb_absences_non_justifiees ?? 0) + (decision.nb_absences_justifiees ?? 0),
    nb_total_seances: decision.nb_total_seances ?? 0,
    motif_depassement: decision.motif_depassement ?? null,
    statut: decision.statut,
    proposee_par: decision.proposee_par ?? null,
    validee_par: decision.validee_par ?? null,
    motif: decision.motif ?? null,
    commentaire_decision: stripDecisionCommentMeta(decision.commentaire_decision),
    pdf_verification_code: decision.pdf_verification_code ?? null,
    progres_synced: Boolean(decision.progres_synced),
    date_proposition: decision.date_proposition,
    date_decision: decision.date_decision ?? null,
  };

  try {
    if (mode === 'insert') {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .insert({ id: decision.id, ...fullFields })
        .select('*')
        .single();
      if (!error && data) {
        return hydrateDecisionRow(data as DecisionExclusion);
      }
    } else {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .update(fullFields)
        .eq('id', decision.id)
        .select('*')
        .maybeSingle();
      if (!error && data) {
        return hydrateDecisionRow(data as DecisionExclusion);
      }
      if (!error && !data) {
        const { data: inserted, error: insErr } = await supabaseAdmin
          .from('decisions_exclusion')
          .insert({ id: decision.id, ...fullFields })
          .select('*')
          .single();
        if (!insErr && inserted) {
          return hydrateDecisionRow(inserted as DecisionExclusion);
        }
      }
    }

    // Fallback for v1 Supabase schemas missing migration_v4 columns/enum values
    const v1Fields = {
      etudiant_id: decision.etudiant_id,
      module_id: decision.module_id,
      taux_absence_pct: clampPct(decision.taux_absence_pct),
      nb_absences_non_justifiees: decision.nb_absences_non_justifiees ?? 0,
      nb_total_seances: decision.nb_total_seances ?? 0,
      statut: mapStatutForV1Enum(decision.statut),
      proposee_par: decision.proposee_par ?? null,
      validee_par: decision.validee_par ?? null,
      motif: decision.motif ?? null,
      commentaire_decision: encodeDecisionCommentWithMeta(decision.commentaire_decision, {
        statut: decision.statut,
        pdf_verification_code: decision.pdf_verification_code ?? null,
        progres_synced: Boolean(decision.progres_synced),
        nb_absences_justifiees: decision.nb_absences_justifiees ?? 0,
        nb_absences_totales:
          decision.nb_absences_totales ??
          (decision.nb_absences_non_justifiees ?? 0) + (decision.nb_absences_justifiees ?? 0),
        motif_depassement: decision.motif_depassement ?? null,
      }),
      date_proposition: decision.date_proposition,
      date_decision: decision.date_decision ?? null,
    };

    if (mode === 'insert') {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .insert({ id: decision.id, ...v1Fields })
        .select('*')
        .single();
      if (!error && data) {
        return hydrateDecisionRow(data as DecisionExclusion);
      }
    } else {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .update(v1Fields)
        .eq('id', decision.id)
        .select('*')
        .maybeSingle();
      if (!error && data) {
        return hydrateDecisionRow(data as DecisionExclusion);
      }
      if (!error && !data) {
        const { data: inserted, error: insErr } = await supabaseAdmin
          .from('decisions_exclusion')
          .insert({ id: decision.id, ...v1Fields })
          .select('*')
          .single();
        if (!insErr && inserted) {
          return hydrateDecisionRow(inserted as DecisionExclusion);
        }
      }
    }
  } catch (err) {
    console.warn('[Exclusions] Supabase persistDecision fallback to memory:', err);
  }

  return null;
}
