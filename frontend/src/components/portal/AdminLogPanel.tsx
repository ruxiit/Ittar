'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  History,
  Lock,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';

interface AdminAuditLogItem {
  id: string;
  entite_type: string;
  entite_id: string | null;
  action: string;
  acteur_nom: string | null;
  acteur_role: string | null;
  via_delegation?: boolean;
  delegated_from_nom?: string | null;
  delegated_from_role?: string | null;
  motif?: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface AuditResponse {
  count: number;
  logs?: AdminAuditLogItem[];
  audit_logs?: AdminAuditLogItem[];
}

interface AdminLogPanelProps {
  userRole: string;
}

const COPY: Record<
  Lang,
  {
    badge: string;
    heading: string;
    subheading: string;
    restrictedTitle: string;
    restrictedDesc: string;
    refreshBtn: string;
    allEntities: string;
    onlyDelegations: string;
    searchPlaceholder: string;
    empty: string;
    loading: string;
    errorGeneric: string;
    delegatedTag: (fromName: string) => string;
  }
> = {
  ar: {
    badge: 'ADMIN LOG · محصور في N2 و N3 فقط',
    heading: 'سجل التدقيق الإداري غير القابل للتعديل',
    subheading:
      'تتبّع شامل لجميع العمليات الحساسة وتفويضات N2 إلى R2 مع إظهار من قام بالفعل ومن فوّضه.',
    restrictedTitle: 'الوصول مرفوض',
    restrictedDesc: 'سجل التدقيق الإداري مخصص حصرياً لدوري العميد (N2) ورئاسة الجامعة (N3).',
    refreshBtn: 'تحديث',
    allEntities: 'الكل',
    onlyDelegations: 'عمليات بتفويض R2 فقط',
    searchPlaceholder: 'بحث بالإجراء، الفاعل، أو الملاحظة...',
    empty: 'لا توجد سجلات تدقيق مطابقة.',
    loading: 'جاري تحميل سجل التدقيق الإداري...',
    errorGeneric: 'تعذر تحميل سجل التدقيق الإداري.',
    delegatedTag: (from) => `بتفويض من: ${from}`,
  },
  fr: {
    badge: 'ADMIN LOG · RÉSERVÉ N2 & N3 UNIQUEMENT',
    heading: 'Journal d’Audit Administrateur Immuable',
    subheading:
      'Traçabilité complète des actions critiques et des actes exécutés par délégation N2 → R2.',
    restrictedTitle: 'Accès restreint',
    restrictedDesc:
      'Le journal d’audit administrateur est strictement réservé à N2 (Doyen) et N3 (Rectorat).',
    refreshBtn: 'Actualiser',
    allEntities: 'Tous',
    onlyDelegations: 'Actions R2 par délégation uniquement',
    searchPlaceholder: 'Filtrer par action, acteur, rôle ou motif...',
    empty: 'Aucune entrée d’audit correspondante.',
    loading: 'Chargement du journal d’audit administrateur...',
    errorGeneric: 'Impossible de charger le journal d’audit.',
    delegatedTag: (from) => `Par délégation de : ${from}`,
  },
  en: {
    badge: 'ADMIN LOG · N2 & N3 ONLY',
    heading: 'Immutable Administrator Audit Log',
    subheading:
      'Complete audit trail of critical actions, actor identities, and N2 → R2 delegated executions.',
    restrictedTitle: 'Restricted Access',
    restrictedDesc:
      'The administrator audit log is accessible strictly to N2 (Dean) and N3 (Rectorate) only.',
    refreshBtn: 'Refresh',
    allEntities: 'All',
    onlyDelegations: 'R2 Delegated Actions Only',
    searchPlaceholder: 'Search by action, actor, role, or reason...',
    empty: 'No audit log entries match this filter.',
    loading: 'Loading administrator audit log...',
    errorGeneric: 'Failed to load administrator audit log.',
    delegatedTag: (from) => `Delegated by: ${from}`,
  },
};

export function AdminLogPanel({ userRole }: AdminLogPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const isAllowed = userRole === 'N2_DOYEN' || userRole === 'N3_RECTORAT';

  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [loading, setLoading] = useState(isAllowed);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [onlyDelegated, setOnlyDelegated] = useState(false);
  const [query, setQuery] = useState('');

  const fetchLogs = useCallback(
    async (showSpinner = false) => {
      if (!isAllowed) return;
      if (showSpinner) setLoading(true);
      try {
        const res = await apiRequest<AuditResponse>('/audit?limit=250', { skipCache: true });
        setLogs(res.logs ?? res.audit_logs ?? []);
        setErrorMsg(null);
      } catch (e) {
        setErrorMsg(e instanceof ApiError ? e.message : c.errorGeneric);
      } finally {
        setLoading(false);
      }
    },
    [isAllowed, c.errorGeneric]
  );

  useEffect(() => {
    if (!isAllowed) return;
    let active = true;
    apiRequest<AuditResponse>('/audit?limit=250', { skipCache: true })
      .then((res) => {
        if (!active) return;
        setLogs(res.logs ?? res.audit_logs ?? []);
        setErrorMsg(null);
      })
      .catch((e) => {
        if (active) setErrorMsg(e instanceof ApiError ? e.message : c.errorGeneric);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAllowed, c.errorGeneric]);

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if (l.entite_type) set.add(l.entite_type.toUpperCase());
    }
    return Array.from(set);
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (entityFilter !== 'ALL' && l.entite_type.toUpperCase() !== entityFilter) return false;
      if (onlyDelegated && !l.via_delegation && l.entite_type !== 'DELEGATION_R2') return false;
      if (q) {
        const detailsMotif =
          typeof l.details?.motif === 'string' ? l.details.motif : '';
        const haystack = [
          l.action,
          l.entite_type,
          l.acteur_nom ?? '',
          l.acteur_role ?? '',
          l.delegated_from_nom ?? '',
          l.motif ?? '',
          detailsMotif,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, entityFilter, onlyDelegated, query]);

  if (!isAllowed) {
    return (
      <section className="rounded-3xl border border-[#DC220B]/25 bg-[#FDECEB] p-6 text-center space-y-2">
        <Lock className="mx-auto h-6 w-6 text-[#DC220B]" />
        <h2 className="text-sm font-bold text-[#AC1300]">{c.restrictedTitle}</h2>
        <p className="text-xs text-[#AC1300]">{c.restrictedDesc}</p>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#DC220B]">
            <ScrollText className="h-4 w-4" />
            <span>{c.badge}</span>
          </div>
          <h2 className="text-lg font-bold text-[#1D1D1F] sm:text-xl">{c.heading}</h2>
          <p className="text-xs leading-relaxed text-[#6E6E73] sm:text-sm">{c.subheading}</p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void fetchLogs(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-white cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{c.refreshBtn}</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-3 text-xs font-semibold text-[#AC1300]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search + Delegation Filter + Entity Chips */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={c.searchPlaceholder}
              className="w-full rounded-full border border-[#E5E5EA] bg-[#F5F5F7] py-2 ps-9 pe-3 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyDelegated((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              onlyDelegated
                ? 'bg-[#D97706] text-white'
                : 'border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#FEF3C7]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{c.onlyDelegations}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setEntityFilter('ALL')}
            className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer ${
              entityFilter === 'ALL'
                ? 'border-[#00752E] bg-[#00752E] text-white'
                : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]'
            }`}
          >
            {c.allEntities} ({logs.length})
          </button>
          {entityTypes.map((et) => (
            <button
              key={et}
              type="button"
              onClick={() => setEntityFilter(et)}
              className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold cursor-pointer ${
                entityFilter === et
                  ? 'border-[#00752E] bg-[#00752E] text-white'
                  : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
              }`}
            >
              {et}
            </button>
          ))}
        </div>
      </div>

      {/* Log Feed */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-6 text-center text-xs text-[#6E6E73]">
          {c.loading}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-6 text-center text-xs text-[#6E6E73]">
          {c.empty}
        </div>
      ) : (
        <div className="max-h-[600px] space-y-2 overflow-y-auto pe-1">
          {filtered.map((log) => {
            const motifText =
              log.motif ||
              (typeof log.details?.motif === 'string' ? log.details.motif : null);
            return (
              <div
                key={log.id}
                className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-[#00752E]" />
                    <span className="font-mono text-xs font-bold text-[#00752E]">
                      {log.action}
                    </span>
                    <span className="rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#6E6E73]">
                      {log.entite_type}
                    </span>
                    {log.via_delegation && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                        <ShieldCheck className="h-3 w-3" />
                        <span>{c.delegatedTag(log.delegated_from_nom ?? 'N2')}</span>
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-[#6E6E73]">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#1D1D1F]">
                  <span>
                    <span className="font-semibold">{log.acteur_nom || 'Système'}</span>
                    {log.acteur_role ? (
                      <span className="ms-1.5 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#6E6E73] border border-[#E5E5EA]">
                        {log.acteur_role}
                      </span>
                    ) : null}
                  </span>
                  {motifText && (
                    <span className="text-[11px] text-[#6E6E73]">{motifText}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
