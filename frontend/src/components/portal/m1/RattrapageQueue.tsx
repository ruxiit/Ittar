'use client';

import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { M1Labels } from './labels';
import type { DemandeRattrapageItem } from './types';

interface RattrapageQueueProps {
  demandes: DemandeRattrapageItem[];
  canDecide: boolean;
  labels: M1Labels;
  onUpdated: () => void;
  onError: (err: unknown) => void;
}

function formatShortTimestamp(iso?: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function RattrapageQueue({
  demandes,
  canDecide,
  labels,
  onUpdated,
  onError,
}: RattrapageQueueProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (demandes.length === 0) return null;

  const handleDecision = async (id: string, statut: 'APPROUVEE' | 'REFUSEE') => {
    setBusyId(id);
    try {
      await apiRequest(`/rattrapages/${encodeURIComponent(id)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ statut }),
      });
      onUpdated();
    } catch (err) {
      onError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2.5 rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 print:hidden">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-[#1D1D1F]">{labels.rattrapageQueueTitle}</h3>
        <span className="font-mono text-[11px] text-[#6E6E73]">{demandes.length}</span>
      </div>

      <div className="space-y-2">
        {demandes.map((d) => {
          const badgeVariant =
            d.statut === 'APPROUVEE' ? 'green' : d.statut === 'REFUSEE' ? 'red' : 'orange';
          return (
            <div
              key={d.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-white p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge variant={badgeVariant}>
                    {labels.statuses[d.statut] ?? d.statut}
                  </StatusBadge>
                  <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                    {d.module_code} ({d.seance_type})
                  </span>
                  <span className="text-xs text-[#6E6E73]">{d.enseignant_nom}</span>
                </div>
                <div className="text-[11px] text-[#6E6E73]">
                  {d.type_demande === 'RATTRAPAGE'
                    ? `${labels.days[d.jour_semaine ?? ''] ?? d.jour_semaine} ${d.creneau_horaire} · ${d.salle_code}`
                    : `${labels.replacementTeacherLabel}: ${d.remplacant_nom ?? ''}`}
                  {' — '}
                  {d.motif_absence}
                  {d.commentaire_decision ? ` · ${d.commentaire_decision}` : ''}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {d.timeline.map((step, idx) => {
                    const ts = formatShortTimestamp(step.date);
                    return (
                      <span
                        key={step.step}
                        title={step.actor ?? undefined}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                          step.status === 'completed'
                            ? 'text-[#00752E]'
                            : step.status === 'rejected'
                              ? 'text-[#DC220B]'
                              : 'text-[#D97706]'
                        }`}
                      >
                        {idx > 0 && <span className="text-[#D1D5DB]">→</span>}
                        <span>{labels.w4Steps[step.step] ?? step.label}</span>
                        {ts && (
                          <span className="font-mono text-[9px] opacity-75">
                            ({ts})
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              {canDecide && d.statut === 'EN_ATTENTE' && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleDecision(d.id, 'APPROUVEE')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{labels.approve}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleDecision(d.id, 'REFUSEE')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-3 py-1.5 text-[11px] font-semibold text-[#DC220B] hover:bg-[#FAD2CF] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{labels.reject}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
