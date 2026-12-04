'use client';

import React, { useState } from 'react';
import { Wrench, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { M1Labels } from './labels';
import { formatTimetableError } from './labels';
import type { MetaSalle } from './types';

interface RoomStatusModalProps {
  open: boolean;
  salles: MetaSalle[];
  labels: M1Labels;
  onClose: () => void;
  onUpdated: (payload: {
    code: string;
    statut: 'DISPONIBLE' | 'MAINTENANCE';
    disabledSeancesCount: number;
    notifiedTeachersCount: number;
    notifiedStudentsCount: number;
  }) => void;
  onError: (err: unknown) => void;
}

export function RoomStatusModal({
  open,
  salles,
  labels,
  onClose,
  onUpdated,
  onError,
}: RoomStatusModalProps) {
  const { lang } = useLanguage();
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  if (!open) return null;

  const handleToggle = async (room: MetaSalle) => {
    if (busyCode) return;
    const isMaint = (room.statut_r13 ?? 'DISPONIBLE').toUpperCase() !== 'DISPONIBLE';
    const nextStatus: 'DISPONIBLE' | 'MAINTENANCE' = isMaint ? 'DISPONIBLE' : 'MAINTENANCE';

    setBusyCode(room.code);
    setInlineError(null);
    try {
      const res = await apiRequest<{
        room: MetaSalle;
        disabledSeancesCount: number;
        notifiedTeachersCount: number;
        notifiedStudentsCount: number;
      }>(`/edt/rooms/${encodeURIComponent(room.code)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ statut: nextStatus }),
      });

      onUpdated({
        code: room.code,
        statut: nextStatus,
        disabledSeancesCount: res.disabledSeancesCount ?? 0,
        notifiedTeachersCount: res.notifiedTeachersCount ?? 0,
        notifiedStudentsCount: res.notifiedStudentsCount ?? 0,
      });
    } catch (err) {
      setInlineError(formatTimetableError(err, lang));
      onError(err);
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={labels.roomsModalTitle}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#F0F0F5] px-5 py-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#1D1D1F]" />
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.roomsModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {inlineError && (
          <div
            role="alert"
            className="mx-5 mt-3 whitespace-pre-line rounded-xl border border-[#DC220B]/20 bg-[#FDECEB] px-3 py-2 text-[11px] font-medium text-[#991B1B]"
          >
            {inlineError}
          </div>
        )}

        <div className="divide-y divide-[#F0F0F5] overflow-y-auto px-5 py-2">
          {salles.map((room) => {
            const statut = (room.statut_r13 ?? 'DISPONIBLE').toUpperCase();
            const isMaint = statut === 'MAINTENANCE' || statut === 'INDISPONIBLE';
            const busy = busyCode === room.code;

            return (
              <div
                key={room.code}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                      {room.code}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isMaint
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#EAF6EE] text-[#005C24]'
                      }`}
                    >
                      {isMaint ? labels.roomMaintenanceBadge : labels.roomAvailableBadge}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[#6E6E73]">
                    {room.nom} · {room.capacite} {labels.seats}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggle(room)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isMaint
                      ? 'bg-[#EAF6EE] text-[#00752E] hover:bg-[#DCF1E3]'
                      : 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                  }`}
                >
                  {busy
                    ? labels.saving
                    : isMaint
                      ? labels.setAvailableBtn
                      : labels.setMaintenanceBtn}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
