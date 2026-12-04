'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import { ALL_TIME_SLOTS, WORKING_DAYS } from './labels';
import type {
  EdtMetaResponse,
  RattrapageAvailabilityResponse,
  SeanceItem,
} from './types';

interface RattrapageModalProps {
  seance: SeanceItem | null;
  meta: EdtMetaResponse;
  userId: string;
  labels: M1Labels;
  onClose: () => void;
  onSubmitted: () => void;
  onError: (err: unknown) => void;
}

const DAY_NAMES = [
  'DIMANCHE',
  'LUNDI',
  'MARDI',
  'MERCREDI',
  'JEUDI',
  'VENDREDI',
  'SAMEDI',
] as const;

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Next occurrence of a weekday, strictly in the future. */
function nextDateForDay(day: string, from: Date = new Date()): string {
  const targetIndex = DAY_NAMES.indexOf(day as (typeof DAY_NAMES)[number]);
  if (targetIndex < 0) return '';
  const today = new Date(from);
  today.setHours(0, 0, 0, 0);
  const delta = (targetIndex - today.getDay() + 7) % 7;
  const next = new Date(today);
  next.setDate(today.getDate() + (delta === 0 ? 7 : delta));
  return toIsoDate(next);
}

function dayFromDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return DAY_NAMES[parsed.getDay()] ?? null;
}

export function RattrapageModal({
  seance,
  meta,
  labels,
  onClose,
  onSubmitted,
  onError,
}: RattrapageModalProps) {
  const [typeDemande, setTypeDemande] = useState<'RATTRAPAGE' | 'REMPLACEMENT'>('RATTRAPAGE');
  const [motif, setMotif] = useState('');
  const [jour, setJour] = useState<string>(WORKING_DAYS[0]);
  const [creneau, setCreneau] = useState<string>(ALL_TIME_SLOTS[0]);
  const [dateProposee, setDateProposee] = useState<string>(() =>
    nextDateForDay(WORKING_DAYS[0])
  );
  const [salleCode, setSalleCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [availabilityEntry, setAvailabilityEntry] = useState<{
    key: string;
    result: RattrapageAvailabilityResponse | null;
  } | null>(null);

  const availableRooms = useMemo(
    () =>
      meta.salles.filter((r) => {
        if ((r.statut_r13 ?? 'DISPONIBLE').toUpperCase() !== 'DISPONIBLE') return false;
        if (seance?.type === 'CM' && (r.type ?? '').toUpperCase() !== 'AMPHI') return false;
        return true;
      }),
    [meta.salles, seance]
  );

  // Default the room to the original one when compatible (teachers usually keep it).
  const effectiveSalle = salleCode || availableRooms[0]?.code || '';

  const availabilityKey = [
    seance?.id ?? '',
    typeDemande,
    jour,
    creneau,
    effectiveSalle,
    dateProposee,
  ].join('|');
  const currentEntry =
    availabilityEntry && availabilityEntry.key === availabilityKey ? availabilityEntry : null;
  const availability = currentEntry?.result ?? null;
  const needsCheck = Boolean(seance && effectiveSalle && dateProposee);
  const checking = needsCheck && !currentEntry;

  // Live "conflict-free slot" check — the CDC acceptance criterion, shown before submit.
  useEffect(() => {
    if (!seance || !effectiveSalle || !dateProposee) return;

    let active = true;
    const key = availabilityKey;
    const params = new URLSearchParams({
      seance_origine_id: seance.id,
      type_demande: typeDemande,
      jour_semaine: jour,
      creneau_horaire: creneau,
      salle_code: effectiveSalle,
      date_proposee: dateProposee,
    });

    const timer = setTimeout(() => {
      apiRequest<RattrapageAvailabilityResponse>(`/rattrapages/availability?${params.toString()}`)
        .then((res) => {
          if (active) setAvailabilityEntry({ key, result: res });
        })
        .catch(() => {
          if (active) setAvailabilityEntry({ key, result: null });
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availabilityKey]);

  if (!seance) return null;

  const conflictFree = availability?.available === true;
  const submitBlocked =
    saving ||
    !motif.trim() ||
    !dateProposee ||
    !effectiveSalle ||
    (availability !== null && !conflictFree);

  const handleDateChange = (value: string) => {
    setDateProposee(value);
    const derivedDay = dayFromDate(value);
    if (derivedDay && (WORKING_DAYS as readonly string[]).includes(derivedDay)) {
      setJour(derivedDay);
    }
  };

  const handleDayChange = (value: string) => {
    setJour(value);
    const derivedDate = dayFromDate(dateProposee);
    // Keep the date coherent with the chosen weekday.
    if (derivedDate !== value) {
      setDateProposee(nextDateForDay(value));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitBlocked) return;

    setSaving(true);
    try {
      await apiRequest('/rattrapages', {
        method: 'POST',
        body: JSON.stringify({
          seance_origine_id: seance.id,
          type_demande: typeDemande,
          motif_absence: motif.trim(),
          jour_semaine: jour,
          creneau_horaire: creneau,
          salle_code: effectiveSalle,
          date_proposee: dateProposee,
        }),
      });
      onSubmitted();
      onClose();
    } catch (err) {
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
              onClick={() => setTypeDemande(t)}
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

        <p className="rounded-xl bg-[#F5F5F7] px-3 py-2 text-[11px] leading-relaxed text-[#6E6E73]">
          {typeDemande === 'RATTRAPAGE' ? labels.typeHint : labels.replacementHint}
        </p>

        <input
          type="text"
          required
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder={labels.motifAbsenceLabel}
          className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
        />

        <div className="grid grid-cols-2 gap-2">
          <select
            value={jour}
            onChange={(e) => handleDayChange(e.target.value)}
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
            value={effectiveSalle}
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
            required
            value={dateProposee}
            onChange={(e) => handleDateChange(e.target.value)}
            aria-label={labels.dateProposedLabel}
            title={labels.dateProposedLabel}
            className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
          />
        </div>

        <div
          className={`flex items-start gap-2 rounded-xl border p-2.5 text-[11px] font-medium ${
            checking
              ? 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]'
              : conflictFree
                ? 'border-[#00752E]/25 bg-[#EAF6EE] text-[#00752E]'
                : availability
                  ? 'border-[#DC220B]/25 bg-[#FDECEB] text-[#AC1300]'
                  : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]'
          }`}
          role="status"
        >
          {checking ? (
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : conflictFree ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>
            {checking
              ? labels.availabilityChecking
              : conflictFree
                ? `${labels.availabilityFree} · ${effectiveSalle} (${availability?.roomCapacity ?? '—'})`
                : availability
                  ? `${labels.availabilityBlocked} : ${availability.error ?? ''}`
                  : labels.conflictFreeHint}
          </span>
        </div>

        {availability && !availability.available && availability.suggestedRooms.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73]">
            <span>{labels.stepRoom}:</span>
            {availability.suggestedRooms.map((room) => (
              <button
                key={room.code}
                type="button"
                onClick={() => setSalleCode(room.code)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E]"
              >
                {room.code}
              </button>
            ))}
          </div>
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
            disabled={submitBlocked}
            className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {saving ? labels.saving : labels.submitRequest}
          </button>
        </div>
      </form>
    </div>
  );
}
