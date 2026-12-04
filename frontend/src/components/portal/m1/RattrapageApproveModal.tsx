'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Building2, Check, Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { M1Labels } from './labels';
import type { DemandeRattrapageItem, RattrapageAvailabilityResponse } from './types';

interface RattrapageApproveModalProps {
  demande: DemandeRattrapageItem | null;
  labels: M1Labels;
  onClose: () => void;
  onApproved: () => void;
  onError: (err: unknown) => void;
}

export function RattrapageApproveModal({
  demande,
  labels,
  onClose,
  onApproved,
  onError,
}: RattrapageApproveModalProps) {
  const [availabilityEntry, setAvailabilityEntry] = useState<{
    demandeId: string;
    result: RattrapageAvailabilityResponse;
  } | null>(null);
  const [selectedRoom, setSelectedRoom] = useState(demande?.salle_code ?? '');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const demandeId = demande?.id ?? '';
  const availability =
    availabilityEntry && availabilityEntry.demandeId === demandeId ? availabilityEntry.result : null;
  const loading = Boolean(demande && !availability);

  useEffect(() => {
    if (!demande) return;
    let active = true;
    const id = demande.id;

    apiRequest<RattrapageAvailabilityResponse>(
      `/rattrapages/availability?demande_id=${encodeURIComponent(id)}`
    )
      .then((res) => {
        if (!active) return;
        setAvailabilityEntry({ demandeId: id, result: res });
        if (demande.salle_code) {
          const pre = res.rooms?.find((r) => r.code === demande.salle_code);
          if (pre && pre.disabled) {
            setSelectedRoom('');
          }
        }
      })
      .catch((err) => {
        if (active) onError(err);
      });

    return () => {
      active = false;
    };
  }, [demande, onError]);

  if (!demande) return null;

  const rooms = availability?.rooms ?? [];
  const selectedRoomObj = rooms.find((r) => r.code === selectedRoom) ?? null;
  const canConfirm =
    !saving &&
    !loading &&
    Boolean(selectedRoom) &&
    (selectedRoomObj ? !selectedRoomObj.disabled : false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) {
      onError(new Error(labels.roomRequiredError));
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/rattrapages/${encodeURIComponent(demande.id)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          statut: 'APPROUVEE',
          salle_code: selectedRoom,
          ...(comment.trim() ? { commentaire_decision: comment.trim() } : {}),
        }),
      });
      onApproved();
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
        onSubmit={(e) => void handleConfirm(e)}
        className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#1D1D1F]">
              {labels.approveRattrapageTitle}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#6E6E73]">
              <span className="font-mono font-bold text-[#1D1D1F]">
                {demande.module_code} ({demande.seance_type})
              </span>
              <span>·</span>
              <span>{demande.enseignant_nom}</span>
              <span>·</span>
              <span className="font-mono">
                {labels.days[demande.jour_semaine ?? ''] ?? demande.jour_semaine}{' '}
                {demande.creneau_horaire}
              </span>
              {demande.date_proposee && (
                <>
                  <span>·</span>
                  <span className="font-mono">{demande.date_proposee}</span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#6E6E73]">
          <span className="font-semibold text-[#1D1D1F]">{labels.motifAbsenceLabel}: </span>
          <span>{demande.motif_absence}</span>
        </div>

        {availability && !availability.available && availability.conflicts.length > 0 && (
          <div className="flex items-start gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3 text-xs text-[#AC1300]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <div className="font-semibold">{labels.availabilityBlocked}</div>
              <div>{availability.conflicts.map((c) => c.message).join(' · ')}</div>
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          <div className="flex items-center justify-between text-xs font-semibold text-[#1D1D1F]">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-[#00752E]" />
              {labels.chooseRoomForRattrapageLabel}
            </span>
            {availability?.requiredCapacity ? (
              <span className="font-mono text-[11px] text-[#6E6E73]">
                min {availability.requiredCapacity} {labels.seats}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#6E6E73]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{labels.availabilityChecking}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {rooms.map((room) => {
                const isSelected = selectedRoom === room.code;
                const reason = room.maintenance
                  ? labels.maintenance
                  : !room.typeOk
                    ? room.type
                    : !room.capacityOk
                      ? `< ${availability?.requiredCapacity ?? 0}`
                      : room.busy
                        ? room.disabledReason ?? labels.busy
                        : room.disabled
                          ? room.disabledReason
                          : null;

                return (
                  <button
                    key={room.code}
                    type="button"
                    disabled={room.disabled}
                    onClick={() => setSelectedRoom(room.code)}
                    className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-start transition-all ${
                      isSelected
                        ? 'border-[#00752E] bg-[#EAF6EE] ring-2 ring-[#00752E]/20'
                        : !room.disabled
                          ? 'border-[#E5E5EA] bg-white hover:border-[#00752E]/40'
                          : 'cursor-not-allowed border-[#E5E5EA] bg-[#F5F5F7] opacity-55'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                        {room.code}
                      </span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                        {room.type} · {room.capacite} {labels.seats}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6E6E73]">
                      {room.nom}
                      {room.batiment ? ` (${room.batiment})` : ''}
                    </div>
                    {reason ? (
                      <div className="text-[10px] font-semibold text-[#DC220B]">{reason}</div>
                    ) : (
                      <div className="text-[10px] font-semibold text-[#00752E]">
                        {labels.roomAvailableBadge}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <input
          type="text"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={labels.weekMotifLabel}
          className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
          >
            {labels.cancel}
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? labels.saving : labels.confirmApproveWithRoomBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
