'use client';

import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { M1Labels } from './labels';
import { ALL_TIME_SLOTS, WORKING_DAYS, formatTimetableError } from './labels';
import type { EdtMetaResponse, SeanceItem } from './types';

interface RattrapageModalProps {
  seance: SeanceItem | null;
  meta: EdtMetaResponse;
  userId: string;
  labels: M1Labels;
  onClose: () => void;
  onSubmitted: () => void;
  onError: (err: unknown) => void;
}

export function RattrapageModal({
  seance,
  meta,
  userId,
  labels,
  onClose,
  onSubmitted,
  onError,
}: RattrapageModalProps) {
  const { lang } = useLanguage();
  const [typeDemande, setTypeDemande] = useState<'RATTRAPAGE' | 'REMPLACEMENT'>('RATTRAPAGE');
  const [motif, setMotif] = useState('');
  const [jour, setJour] = useState<string>(WORKING_DAYS[0]);
  const [creneau, setCreneau] = useState<string>(ALL_TIME_SLOTS[0]);
  const [dateProposee, setDateProposee] = useState('');
  const [salleCode, setSalleCode] = useState('');
  const [remplacantId, setRemplacantId] = useState('');
  const [saving, setSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const qualifiedReplacements = useMemo(() => {
    if (!seance) return [];
    const qualifiedIds = new Set(
      meta.module_enseignants
        .filter((me) => me.module_id === seance.module_id)
        .map((me) => me.enseignant_id)
    );
    return meta.enseignants.filter((t) => t.id !== userId && qualifiedIds.has(t.id));
  }, [meta.enseignants, meta.module_enseignants, seance, userId]);

  const availableRooms = useMemo(
    () =>
      meta.salles.filter((r) => {
        if ((r.statut_r13 ?? 'DISPONIBLE').toUpperCase() !== 'DISPONIBLE') return false;
        if (seance?.type === 'CM' && (r.type ?? '').toUpperCase() !== 'AMPHI') return false;
        return true;
      }),
    [meta.salles, seance]
  );

  if (!seance) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motif.trim() || saving) return;

    setSaving(true);
    setInlineError(null);
    try {
      await apiRequest('/rattrapages', {
        method: 'POST',
        body: JSON.stringify({
          seance_origine_id: seance.id,
          type_demande: typeDemande,
          motif_absence: motif.trim(),
          ...(typeDemande === 'RATTRAPAGE'
            ? {
                jour_semaine: jour,
                creneau_horaire: creneau,
                salle_code:
                  salleCode ||
                  availableRooms[0]?.code ||
                  (seance.type === 'CM' ? 'AMPHI-A' : 'SALLE-I01'),
                date_proposee: dateProposee || undefined,
              }
            : {
                remplacant_id: remplacantId || qualifiedReplacements[0]?.id,
              }),
        }),
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setInlineError(formatTimetableError(err, lang));
      onError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md space-y-4 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.rattrapageModalTitle}</h3>
            <div className="mt-0.5 font-mono text-xs text-[#6E6E73]">
              {seance.module_code} · {seance.type} · {seance.jour_semaine} {seance.creneau_horaire}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F5F5F7] p-1">
          {(['RATTRAPAGE', 'REMPLACEMENT'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setInlineError(null);
                setTypeDemande(t);
              }}
              className={`rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                typeDemande === t
                  ? 'bg-white text-[#1D1D1F] shadow-2xs'
                  : 'text-[#6E6E73]'
              }`}
            >
              {t === 'RATTRAPAGE' ? labels.typeRattrapage : labels.typeRemplacement}
            </button>
          ))}
        </div>

        {inlineError && (
          <div
            role="alert"
            className="whitespace-pre-line rounded-xl border border-[#DC220B]/20 bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#991B1B]"
          >
            {inlineError}
          </div>
        )}

        <input
          type="text"
          required
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder={labels.motifAbsenceLabel}
          className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
        />

        {typeDemande === 'RATTRAPAGE' ? (
          <div className="grid grid-cols-2 gap-2">
            <select
              value={jour}
              onChange={(e) => setJour(e.target.value)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
            >
              {WORKING_DAYS.map((d) => (
                <option key={d} value={d}>
                  {labels.days[d] ?? d}
                </option>
              ))}
            </select>
            <select
              value={creneau}
              onChange={(e) => setCreneau(e.target.value)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs font-semibold text-[#1D1D1F]"
            >
              {ALL_TIME_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={salleCode || availableRooms[0]?.code || ''}
              onChange={(e) => setSalleCode(e.target.value)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs font-semibold text-[#1D1D1F]"
            >
              {availableRooms.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} ({r.capacite})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateProposee}
              onChange={(e) => setDateProposee(e.target.value)}
              aria-label={labels.dateProposedLabel}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
            />
          </div>
        ) : (
          <select
            required
            value={remplacantId || qualifiedReplacements[0]?.id || ''}
            onChange={(e) => setRemplacantId(e.target.value)}
            className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
          >
            {qualifiedReplacements.length === 0 ? (
              <option value="">{labels.noQualifiedTeachers}</option>
            ) : (
              qualifiedReplacements.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nom_complet}
                </option>
              ))
            )}
          </select>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
          >
            {labels.close}
          </button>
          <button
            type="submit"
            disabled={saving || (typeDemande === 'REMPLACEMENT' && qualifiedReplacements.length === 0)}
            className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {saving ? labels.saving : labels.submitRequest}
          </button>
        </div>
      </form>
    </div>
  );
}
