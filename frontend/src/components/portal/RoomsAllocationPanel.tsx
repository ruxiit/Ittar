'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Building2, Loader2 } from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

const UbmaCampusRoomMap3D = dynamic(
  () => import('./UbmaCampusRoomMap3D').then((m) => m.UbmaCampusRoomMap3D),
  { ssr: false }
);

const ROOMS_LABELS: Record<
  Lang,
  {
    title: string;
    loadError: string;
    roomAllocSavedMsg: (code: string) => string;
    roomMaintSavedMsg: (code: string, status: 'DISPONIBLE' | 'MAINTENANCE') => string;
    roomAllocError: string;
    deptScopeBadge: string;
  }
> = {
  ar: {
    title: 'C-02 / RG-05 — تخصيص القاعات والمدرجات',
    loadError: 'خطأ في تحميل بيانات القاعات',
    roomAllocSavedMsg: (c) => `تم تحديث تخصيص القاعة ${c}`,
    roomMaintSavedMsg: (c, st) =>
      st === 'MAINTENANCE'
        ? `تم وضع القاعة ${c} تحت الصيانة (R13)`
        : `تمت إعادة تفعيل القاعة ${c} كمتاحة`,
    roomAllocError: 'خطأ في تحديث القاعة',
    deptScopeBadge: 'صلاحية القسم',
  },
  fr: {
    title: 'C-02 / RG-05 — Salles & Amphithéâtres',
    loadError: 'Erreur chargement des salles',
    roomAllocSavedMsg: (c) => `Attribution mise à jour pour ${c}`,
    roomMaintSavedMsg: (c, st) =>
      st === 'MAINTENANCE'
        ? `Salle ${c} placée en maintenance (R13)`
        : `Salle ${c} remise disponible`,
    roomAllocError: 'Erreur attribution salle',
    deptScopeBadge: 'Périmètre Département',
  },
  en: {
    title: 'C-02 / RG-05 — Rooms & Lecture Halls',
    loadError: 'Failed to load rooms',
    roomAllocSavedMsg: (c) => `Updated allocation for ${c}`,
    roomMaintSavedMsg: (c, st) =>
      st === 'MAINTENANCE'
        ? `Room ${c} placed under maintenance (R13)`
        : `Room ${c} marked available`,
    roomAllocError: 'Room operation error',
    deptScopeBadge: 'Department Scope',
  },
};

interface RoomsAllocationPanelProps {
  userRole: string;
  userDepartementId?: string | null;
  delegatedPermissions?: string[];
  onDataChanged?: () => void;
}

export function RoomsAllocationPanel({
  userRole,
  userDepartementId = null,
  delegatedPermissions = [],
  onDataChanged,
}: RoomsAllocationPanelProps) {
  const { lang } = useLanguage();
  const L = ROOMS_LABELS[lang];

  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isR2 = userRole === 'R2_ADJOINT';
  const canEdit = isN1 || isN2 || (isR2 && delegatedPermissions.includes('ALLOCATE_ROOMS'));

  const [roomAllocs, setRoomAllocs] = useState<{
    allocations: Array<{ salle_code: string; departement_id: string }>;
    salles: Array<{
      code: string;
      nom: string;
      batiment?: string | null;
      type: string;
      capacite: number;
      equipements?: string[];
      statut: string;
      statut_r13?: string;
    }>;
    departements: Array<{ id: string; code: string; nom: string }>;
  } | null>(null);
  const [allocDeptId, setAllocDeptId] = useState(userDepartementId ?? '');
  const [busyRoomCode, setBusyRoomCode] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadRooms() {
      try {
        const res = await apiRequest<NonNullable<typeof roomAllocs>>(
          '/governance/room-allocations',
          { skipCache: true }
        );
        if (!active) return;
        setRoomAllocs(res);
        setAllocDeptId((prev) => {
          if (isN1 && userDepartementId) return userDepartementId;
          if (prev && res.departements.some((d) => d.id === prev)) return prev;
          return res.departements[0]?.id ?? '';
        });
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : L.loadError);
      }
    }
    void loadRooms();
    return () => {
      active = false;
    };
  }, [L.loadError, isN1, userDepartementId, refreshTick]);

  const activeDept = roomAllocs?.departements.find((d) => d.id === allocDeptId) ?? null;

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-2xl bg-[#EAF6EE] px-4 py-2.5 text-xs font-semibold text-[#005C24]">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-2xl bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#AC1300]">
          {err}
        </div>
      )}

      <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#00752E]" />
            <h2 className="text-sm font-bold text-[#1D1D1F]">{L.title}</h2>
          </div>

          {roomAllocs && (
            isN1 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#005C24]">
                <span>{activeDept ? `${activeDept.nom} (${activeDept.code})` : L.deptScopeBadge}</span>
              </span>
            ) : (
              <select
                value={allocDeptId}
                onChange={(e) => setAllocDeptId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold"
              >
                {roomAllocs.departements.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nom} ({d.code})
                  </option>
                ))}
              </select>
            )
          )}
        </div>

        {!roomAllocs ? (
          <div className="flex h-[460px] items-center justify-center rounded-3xl bg-[#F5F5F7]">
            <Loader2 className="h-6 w-6 animate-spin text-[#00752E]" />
          </div>
        ) : (
          <UbmaCampusRoomMap3D
            lang={lang}
            salles={roomAllocs.salles}
            allocations={roomAllocs.allocations}
            departements={roomAllocs.departements}
            selectedDeptId={allocDeptId}
            busyRoomCode={busyRoomCode}
            onToggleAllocate={async (roomCode) => {
              if (!canEdit || !allocDeptId) return;
              setErr(null);
              setMsg(null);
              setBusyRoomCode(roomCode);
              try {
                const current = roomAllocs.allocations
                  .filter((a) => a.departement_id === allocDeptId)
                  .map((a) => a.salle_code);
                const allocated = current.includes(roomCode);
                const next = allocated
                  ? current.filter((c) => c !== roomCode)
                  : [...current, roomCode];
                await apiRequest('/governance/room-allocations', {
                  method: 'PUT',
                  body: JSON.stringify({ departement_id: allocDeptId, salle_codes: next }),
                });
                setMsg(L.roomAllocSavedMsg(roomCode));
                setRefreshTick((n) => n + 1);
                onDataChanged?.();
              } catch (e) {
                setErr(e instanceof ApiError ? e.message : L.roomAllocError);
              } finally {
                setBusyRoomCode(null);
              }
            }}
            onToggleMaintenance={
              canEdit
                ? async (roomCode, nextStatus) => {
                    setErr(null);
                    setMsg(null);
                    setBusyRoomCode(roomCode);
                    try {
                      await apiRequest(`/edt/rooms/${encodeURIComponent(roomCode)}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ statut: nextStatus }),
                      });
                      setMsg(L.roomMaintSavedMsg(roomCode, nextStatus));
                      setRefreshTick((n) => n + 1);
                      onDataChanged?.();
                    } catch (e) {
                      setErr(e instanceof ApiError ? e.message : L.roomAllocError);
                    } finally {
                      setBusyRoomCode(null);
                    }
                  }
                : undefined
            }
          />
        )}
      </section>
    </div>
  );
}
