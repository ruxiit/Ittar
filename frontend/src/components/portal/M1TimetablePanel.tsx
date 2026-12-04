'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  CheckCircle2,
  Download,
  Lock,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge, type StatusVariant } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import {
  ALL_TIME_SLOTS,
  DAY_SLOTS,
  EVENING_SLOTS,
  M1_LABELS,
  WORKING_DAYS,
  formatRoomStatusBanner,
  formatTimetableError,
} from './m1/labels';
import type {
  DemandeRattrapageItem,
  EdtItem,
  EdtMetaResponse,
  EdtStatsResponse,
  SeanceItem,
  TimelineStep,
  ViewMode,
} from './m1/types';
import { TimetableGrid } from './m1/TimetableGrid';
import { SeanceWizardDrawer } from './m1/SeanceWizardDrawer';
import { SemesterOverview } from './m1/SemesterOverview';
import { RattrapageModal } from './m1/RattrapageModal';
import { RattrapageQueue } from './m1/RattrapageQueue';
import { RoomStatusModal } from './m1/RoomStatusModal';
import { SeanceDetailModal } from './m1/SeanceDetailModal';

export interface M1TimetablePanelProps {
  userRole: string;
  userId: string;
  userGroupIds?: string[];
  r13Offline: boolean;
  onDataChanged?: () => void;
}

interface FeedbackBanner {
  variant: 'error' | 'warning' | 'success';
  message: string;
}

function getStatusVariant(statut: string): StatusVariant {
  const upper = statut.toUpperCase();
  if (upper === 'PUBLIEE' || upper === 'PUBLIE') return 'green';
  if (upper === 'ANNULEE') return 'red';
  return 'orange';
}

function slotSortMinutes(slot: string): number {
  const m = slot.replace(/\s+/g, '').match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return Number(m[1]) * 60 + Number(m[2]);
}

function formatShortTimestamp(iso?: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function M1TimetablePanel({
  userRole,
  userId,
  r13Offline,
  onDataChanged,
}: M1TimetablePanelProps) {
  const { lang, dir } = useLanguage();
  const labels = M1_LABELS[lang];

  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isN3 = userRole === 'N3_RECTORAT';
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const isAts = userRole === 'A3_ATS';

  const [edts, setEdts] = useState<EdtItem[]>([]);
  const [meta, setMeta] = useState<EdtMetaResponse | null>(null);
  const [selectedEdtId, setSelectedEdtId] = useState<string>('');
  const [seances, setSeances] = useState<SeanceItem[]>([]);
  const [timeline, setTimeline] = useState<TimelineStep[]>([]);
  const [demandes, setDemandes] = useState<DemandeRattrapageItem[]>([]);
  const [stats, setStats] = useState<EdtStatsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [showEvening, setShowEvening] = useState(false);
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [banner, setBanner] = useState<FeedbackBanner | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [decidingRattrapageId, setDecidingRattrapageId] = useState<string | null>(null);
  const [togglingLock, setTogglingLock] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Modals / Drawers
  const [wizardTarget, setWizardTarget] = useState<{ day: string; slot: string } | null>(null);
  const [rattrapageSeance, setRattrapageSeance] = useState<SeanceItem | null>(null);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockMotif, setUnlockMotif] = useState('');
  const [newEdtOpen, setNewEdtOpen] = useState(false);
  const [newEdtCode, setNewEdtCode] = useState('');
  const [newEdtSectionId, setNewEdtSectionId] = useState('');
  const [newEdtSemestre, setNewEdtSemestre] = useState('S5');
  const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [tableSelectedSeance, setTableSelectedSeance] = useState<SeanceItem | null>(null);

  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  const showError = useCallback(
    (err: unknown) => {
      const message = formatTimetableError(err, lang);
      setBanner({ variant: 'error', message });
    },
    [lang]
  );

  // Load EDTs, Meta, Rattrapages, Stats
  useEffect(() => {
    let active = true;
    async function loadBase() {
      try {
        const [edtRes, metaRes, ratRes, statsRes] = await Promise.all([
          apiRequest<{ emplois_du_temps: EdtItem[] }>('/edt'),
          apiRequest<EdtMetaResponse>('/edt/meta'),
          isTeacher || isN1 || isN2 || isN3
            ? apiRequest<{ demandes: DemandeRattrapageItem[] }>('/rattrapages').catch(() => ({
                demandes: [],
              }))
            : Promise.resolve({ demandes: [] }),
          isN1 || isN2 || isN3
            ? apiRequest<EdtStatsResponse>('/edt/stats').catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!active) return;
        const list = Array.isArray(edtRes.emplois_du_temps) ? edtRes.emplois_du_temps : [];
        setEdts(list);
        setMeta(metaRes);
        setDemandes(ratRes.demandes ?? []);
        setStats(statsRes);
        setSelectedEdtId((prev) => {
          if ((isTeacher || isStudent) && prev === 'ALL' && list.length > 0) return 'ALL';
          if (prev && list.some((e) => e.id === prev)) return prev;
          if ((isTeacher || isStudent) && list.length > 0) return 'ALL';
          return list[0]?.id ?? '';
        });
        setNewEdtSectionId((prev) => prev || metaRes.sections[0]?.id || '');
      } catch (err) {
        if (active) showError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadBase();
    return () => {
      active = false;
    };
  }, [isN1, isN2, isN3, isStudent, isTeacher, refreshTick, showError, userId, userRole]);

  // Load Seances & W1 Timeline for selected EDT
  useEffect(() => {
    if (!selectedEdtId) return;
    let active = true;
    const isAllMode = selectedEdtId === 'ALL';
    Promise.all([
      apiRequest<{ seances: SeanceItem[] }>(
        isAllMode ? '/seances' : `/seances?edt_id=${encodeURIComponent(selectedEdtId)}`
      ),
      isAllMode
        ? Promise.resolve({ steps: [] as TimelineStep[] })
        : apiRequest<{ steps: TimelineStep[] }>(
            `/edt/${encodeURIComponent(selectedEdtId)}/timeline`
          ).catch(() => ({ steps: [] })),
    ])
      .then(([seancesRes, timelineRes]) => {
        if (!active) return;
        setSeances(Array.isArray(seancesRes.seances) ? seancesRes.seances : []);
        setTimeline(Array.isArray(timelineRes.steps) ? timelineRes.steps : []);
      })
      .catch((err) => {
        if (active) showError(err);
      });

    return () => {
      active = false;
    };
  }, [selectedEdtId, refreshTick, showError]);

  const selectedEdt = useMemo(
    () => (selectedEdtId === 'ALL' ? null : edts.find((e) => e.id === selectedEdtId) ?? null),
    [edts, selectedEdtId]
  );

  const printEdt = selectedEdt ?? edts[0] ?? null;

  const isLocked = Boolean(
    selectedEdt && (selectedEdt.est_verrouille || selectedEdt.statut === 'PUBLIE')
  );
  const studioEditable = isN1 && !isLocked && Boolean(selectedEdt);

  const existingRevisionDraft = useMemo(() => {
    if (!selectedEdt || selectedEdt.statut !== 'PUBLIE') return null;
    return (
      edts.find(
        (e) =>
          e.statut === 'BROUILLON' &&
          (e.replaces_edt_id === selectedEdt.id ||
            (Boolean(selectedEdt.section_id) &&
              e.section_id === selectedEdt.section_id &&
              (e.semestre ?? '').trim().toLowerCase() ===
                (selectedEdt.semestre ?? '').trim().toLowerCase()))
      ) ?? null
    );
  }, [edts, selectedEdt]);

  const newEdtConflict = useMemo(() => {
    const sem = newEdtSemestre.trim().toLowerCase();
    if (!newEdtSectionId || !sem) return null;
    return (
      edts.find(
        (e) =>
          e.statut !== 'ARCHIVE' &&
          e.section_id === newEdtSectionId &&
          (e.semestre ?? '').trim().toLowerCase() === sem
      ) ?? null
    );
  }, [edts, newEdtSectionId, newEdtSemestre]);

  const sectionGroups = useMemo(() => {
    if (!meta) return [];
    if (selectedEdt?.section_id) {
      return meta.groupes.filter((g) => g.section_id === selectedEdt.section_id);
    }
    return meta.groupes;
  }, [meta, selectedEdt]);

  const activeSeances = useMemo(
    () => (selectedEdtId ? seances : []).filter((s) => s.statut.toUpperCase() !== 'ANNULEE'),
    [seances, selectedEdtId]
  );

  const visibleSeances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSeances
      .filter((s) => {
        if (!isStudent && !isTeacher && groupFilter !== 'ALL') {
          const isCm = (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id;
          if (!isCm && s.groupe_id !== groupFilter) return false;
        }
        if (isAts && roomFilter !== 'ALL' && s.salle_code !== roomFilter) {
          return false;
        }
        if (q) {
          const hay = [
            s.module_code,
            s.module_nom,
            s.enseignant_nom,
            s.salle_code,
            s.groupe_code,
            s.section_code,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dA = WORKING_DAYS.indexOf((a.jour_semaine ?? '').toUpperCase() as (typeof WORKING_DAYS)[number]);
        const dB = WORKING_DAYS.indexOf((b.jour_semaine ?? '').toUpperCase() as (typeof WORKING_DAYS)[number]);
        if (dA !== dB) return (dA === -1 ? 99 : dA) - (dB === -1 ? 99 : dB);
        return (a.creneau_horaire ?? '').localeCompare(b.creneau_horaire ?? '');
      });
  }, [activeSeances, groupFilter, isAts, isStudent, isTeacher, roomFilter, searchQuery]);

  const selectedEdtPendingRattrapages = useMemo(
    () =>
      demandes.filter(
        (d) => d.statut === 'EN_ATTENTE' && (!selectedEdtId || d.emploi_du_temps_id === selectedEdtId)
      ),
    [demandes, selectedEdtId]
  );

  const hasEveningSessions = useMemo(
    () =>
      visibleSeances.some((s) =>
        (EVENING_SLOTS as readonly string[]).includes((s.creneau_horaire ?? '').replace(/\s+/g, ''))
      ) ||
      selectedEdtPendingRattrapages.some((d) => {
        const slot = (d.type_demande === 'RATTRAPAGE' ? d.creneau_horaire : d.origine_creneau) ?? '';
        return (EVENING_SLOTS as readonly string[]).includes(slot.replace(/\s+/g, ''));
      }),
    [selectedEdtPendingRattrapages, visibleSeances]
  );

  const gridSlots = useMemo(() => {
    const base: string[] =
      showEvening || hasEveningSessions ? [...ALL_TIME_SLOTS] : [...DAY_SLOTS];
    const known = new Set(base.map((s) => s.replace(/\s+/g, '')));
    let added = false;
    for (const s of visibleSeances) {
      const normalized = (s.creneau_horaire ?? '').replace(/\s+/g, '');
      if (normalized && !known.has(normalized)) {
        known.add(normalized);
        base.push(normalized);
        added = true;
      }
    }
    if (added) {
      base.sort((a, b) => slotSortMinutes(a) - slotSortMinutes(b) || a.localeCompare(b));
    }
    return base;
  }, [hasEveningSessions, showEvening, visibleSeances]);

  const pickDefaultWizardSlot = useCallback((): { day: string; slot: string } => {
    for (const d of WORKING_DAYS) {
      for (const sl of DAY_SLOTS) {
        const cellItems = activeSeances.filter(
          (s) =>
            (s.jour_semaine ?? '').trim().toUpperCase() === d &&
            (s.creneau_horaire ?? '').replace(/\s+/g, '') === sl
        );
        if (cellItems.length === 0) {
          return { day: d, slot: sl };
        }
      }
    }
    for (const d of WORKING_DAYS) {
      for (const sl of DAY_SLOTS) {
        const cellItems = activeSeances.filter(
          (s) =>
            (s.jour_semaine ?? '').trim().toUpperCase() === d &&
            (s.creneau_horaire ?? '').replace(/\s+/g, '') === sl
        );
        const hasCm = cellItems.some((s) => (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id);
        if (!hasCm) {
          return { day: d, slot: sl };
        }
      }
    }
    return { day: WORKING_DAYS[0], slot: DAY_SLOTS[0] };
  }, [activeSeances]);

  const maintenanceRoomsCount = useMemo(
    () =>
      (meta?.salles ?? []).filter(
        (r) => (r.statut_r13 ?? 'DISPONIBLE').toUpperCase() !== 'DISPONIBLE'
      ).length,
    [meta]
  );

  const handlePublish = async () => {
    if (!selectedEdt || !isN1 || isLocked) return;
    setTogglingLock(true);
    setBanner(null);
    try {
      const res = await apiRequest<{
        isUpdate?: boolean;
        notifiedTeachersCount?: number;
        notifiedStudentsCount?: number;
      }>(`/edt/${encodeURIComponent(selectedEdt.id)}/publish`, {
        method: 'PATCH',
      });
      setBanner({
        variant: 'success',
        message: res.isUpdate ? labels.updatePublishedSuccess : labels.lockedBadge,
      });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setTogglingLock(false);
    }
  };

  const handleReviseEdt = async () => {
    if (!selectedEdt || !isN1 || selectedEdt.statut !== 'PUBLIE') return;
    setTogglingLock(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ edt: EdtItem; alreadyExisted?: boolean }>(
        `/edt/${encodeURIComponent(selectedEdt.id)}/revise`,
        { method: 'POST' }
      );
      setEdts((prev) =>
        prev.some((e) => e.id === res.edt.id)
          ? prev
          : [{ ...selectedEdt, ...res.edt, est_verrouille: false }, ...prev]
      );
      setSelectedEdtId(res.edt.id);
      if (!res.alreadyExisted) {
        setBanner({ variant: 'success', message: labels.draftCreatedSuccess });
      }
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setTogglingLock(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!selectedEdt || !isN1 || isLocked || selectedEdt.statut !== 'BROUILLON') return;
    setTogglingLock(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ restoredEdtId?: string | null }>(
        `/edt/${encodeURIComponent(selectedEdt.id)}`,
        { method: 'DELETE' }
      );
      setDeleteDraftOpen(false);
      if (res.restoredEdtId) {
        setSelectedEdtId(res.restoredEdtId);
      } else {
        const nextEdt = edts.find((e) => e.id !== selectedEdt.id);
        setSelectedEdtId(nextEdt?.id ?? '');
      }
      setBanner({ variant: 'success', message: labels.draftDeletedSuccess });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setTogglingLock(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEdt || !isN2 || !unlockMotif.trim()) return;
    setTogglingLock(true);
    setBanner(null);
    try {
      await apiRequest(`/edt/${encodeURIComponent(selectedEdt.id)}/unlock`, {
        method: 'PATCH',
        body: JSON.stringify({ motif: unlockMotif.trim() }),
      });
      setUnlockModalOpen(false);
      setUnlockMotif('');
      setBanner({ variant: 'success', message: labels.draftBadge });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setTogglingLock(false);
    }
  };

  const handleCreateEdt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isN1 || !newEdtCode.trim() || !newEdtSectionId) return;
    try {
      const res = await apiRequest<{ edt: EdtItem }>('/edt', {
        method: 'POST',
        body: JSON.stringify({
          code: newEdtCode.trim(),
          section_id: newEdtSectionId,
          semestre: newEdtSemestre.trim() || 'S5',
        }),
      });
      setNewEdtOpen(false);
      setNewEdtCode('');
      setSelectedEdtId(res.edt.id);
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    }
  };

  const handleCancelSeance = async (seanceId: string) => {
    if (!studioEditable) return;
    setMutatingId(seanceId);
    setBanner(null);
    try {
      await apiRequest(`/seances/${encodeURIComponent(seanceId)}`, { method: 'DELETE' });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setMutatingId(null);
    }
  };

  const handleMoveSeance = async (seanceId: string, day: string, slot: string) => {
    if (!studioEditable) return;
    setMutatingId(seanceId);
    setBanner(null);
    try {
      const res = await apiRequest<{ warning?: string | null }>(
        `/seances/${encodeURIComponent(seanceId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ jour_semaine: day, creneau_horaire: slot }),
        }
      );
      if (res.warning) {
        setBanner({ variant: 'warning', message: res.warning });
      } else {
        setBanner({ variant: 'success', message: labels.movedSuccess });
      }
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setMutatingId(null);
    }
  };

  const handleSwapSeances = async (sourceId: string, targetId: string) => {
    if (!studioEditable) return;
    setMutatingId(sourceId);
    setBanner(null);
    try {
      const res = await apiRequest<{ warning?: string | null; unchanged?: boolean }>(
        '/seances/swap',
        {
          method: 'POST',
          body: JSON.stringify({ seance_a_id: sourceId, seance_b_id: targetId }),
        }
      );
      if (res.warning) {
        setBanner({ variant: 'warning', message: res.warning });
      } else if (!res.unchanged) {
        setBanner({ variant: 'success', message: labels.swappedSuccess });
      }
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setMutatingId(null);
    }
  };

  const handleDecideRattrapage = async (
    demandeId: string,
    statut: 'APPROUVEE' | 'REFUSEE'
  ) => {
    if (!isN1) return;
    setDecidingRattrapageId(demandeId);
    setBanner(null);
    try {
      await apiRequest(`/rattrapages/${encodeURIComponent(demandeId)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ statut }),
      });
      setBanner({
        variant: 'success',
        message: statut === 'APPROUVEE' ? labels.statuses.APPROUVEE : labels.statuses.REFUSEE,
      });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setDecidingRattrapageId(null);
    }
  };

  const handleExportIcs = async () => {
    if (!selectedEdtId) return;
    setExporting(true);
    try {
      const targetId = selectedEdtId === 'ALL' ? 'all' : selectedEdtId;
      const filename =
        selectedEdt?.code ? `ittar-${selectedEdt.code}.ics` : 'ittar-edt.ics';
      await apiDownloadBlob(`/edt/${encodeURIComponent(targetId)}/export.ics`, filename);
    } catch (err) {
      showError(err);
    } finally {
      setExporting(false);
    }
  };

  const headingTitle = isTeacher
    ? labels.titleTeacher
    : isN1
      ? labels.titleChef
      : labels.titleDefault;

  return (
    <section
      dir={dir}
      className="timetable-print-sheet w-full min-w-0 space-y-4 rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 print:space-y-1.5 print:rounded-none print:border-none print:p-0"
    >
      {/* Official UBMA Print Header */}
      <div className="hidden items-center justify-between gap-3 border-b-2 border-[#1D1D1F] pb-2 print:flex">
        <Image src="/ubma-logo.png" alt="UBMA" width={64} height={64} unoptimized className="h-11 w-11 object-contain" />
        <div className="min-w-0 flex-1 text-center">
          <div className="text-[10px] font-bold leading-tight text-[#1D1D1F]">{labels.printUniName}</div>
          <div className="text-[9.5px] font-medium leading-tight text-[#6E6E73]">
            {labels.printFacultyPrefix}
            {printEdt?.departement_nom ? ` · ${printEdt.departement_nom}` : ''}
          </div>
          <h1 className="mt-0.5 text-sm font-extrabold leading-tight text-[#1D1D1F]">{labels.printDocTitle}</h1>
          <div className="mt-1 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-[#D1D5DB] px-3 py-0.5 text-[10px] font-semibold">
            <span>
              {labels.printSectionLabel}: <strong>{printEdt?.section_nom ?? printEdt?.section_code ?? '—'}</strong>
            </span>
            <span>|</span>
            <span>
              {labels.printSemesterLabel}: <strong className="font-mono text-[#00752E]">{printEdt?.semestre ?? 'S5'}</strong>
            </span>
            <span>|</span>
            <span>
              {labels.printYearLabel}: <strong className="font-mono">{printEdt?.annee_universitaire ?? '2026-2027'}</strong>
            </span>
          </div>
        </div>
        <Image src="/faculties/technology.png" alt="FSI" width={64} height={64} unoptimized className="h-11 w-11 object-contain" />
      </div>

      {/* Minimal Header */}
      <div className="flex flex-col gap-3 border-b border-[#F0F0F5] pb-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold tracking-tight text-[#1D1D1F]">{headingTitle}</h2>
            {selectedEdt && (
              <StatusBadge variant={isLocked ? 'green' : 'orange'}>
                {isLocked ? labels.lockedBadge : labels.draftBadge}
              </StatusBadge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={triggerRefresh}
              aria-label="Refresh"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EAEAEF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={!selectedEdtId || exporting}
              onClick={() => void handleExportIcs()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#00752E] hover:bg-[#DCF1E3] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{labels.exportIcs}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{labels.printPdf}</span>
            </button>

            {(isN1 || isAts || isN2) && meta && (
              <button
                type="button"
                onClick={() => setRoomsModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>{labels.roomsBtn}</span>
                {maintenanceRoomsCount > 0 && (
                  <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.2 font-mono text-[10px] font-bold text-[#92400E]">
                    {maintenanceRoomsCount}
                  </span>
                )}
              </button>
            )}

            {isN1 && (
              <button
                type="button"
                onClick={() => setNewEdtOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{labels.createEdt}</span>
              </button>
            )}

            {studioEditable && (
              <button
                type="button"
                onClick={() => setWizardTarget(pickDefaultWizardSlot())}
                className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{labels.addSeance}</span>
              </button>
            )}

            {isN1 && selectedEdt && !isLocked && selectedEdt.statut === 'BROUILLON' && (
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => setDeleteDraftOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-3 py-1.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FAD4D1] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{labels.deleteDraftBtn}</span>
              </button>
            )}

            {isN1 && selectedEdt && isLocked && (
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handleReviseEdt()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3.5 py-1.5 text-xs font-semibold text-[#0369A1] hover:bg-[#BAE6FD] disabled:opacity-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>
                  {existingRevisionDraft ? labels.openExistingDraftBtn : labels.editAsDraftBtn}
                </span>
              </button>
            )}

            {isN1 && selectedEdt && !isLocked && (
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {selectedEdt.replaces_edt_id ? labels.publishUpdateBtn : labels.publishLock}
                </span>
              </button>
            )}

            {isN2 && selectedEdt && isLocked && (
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => setUnlockModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FDE68A]"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{labels.unlockEdt}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean Controls Strip */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedEdtId}
              onChange={(e) => {
                setSelectedEdtId(e.target.value);
                setGroupFilter('ALL');
              }}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] outline-none focus:border-[#00752E]"
            >
              {(isTeacher || isStudent) && edts.length > 0 && (
                <option value="ALL">{labels.allMyEdts}</option>
              )}
              {edts.map((edt) => (
                <option key={edt.id} value={edt.id}>
                  {edt.section_code ?? edt.code} · {edt.semestre} ({edt.statut === 'PUBLIE' ? labels.lockedBadge : labels.draftBadge})
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={labels.searchPlaceholder}
                className="w-52 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] py-1.5 ps-8 pe-3 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Group filter ONLY for non-student, non-teacher roles */}
            {!isStudent && !isTeacher && sectionGroups.length > 0 && (
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]"
              >
                <option value="ALL">{labels.allGroups}</option>
                {sectionGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code}
                  </option>
                ))}
              </select>
            )}

            {/* Room filter for ATS */}
            {isAts && meta && (
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 font-mono text-xs font-semibold text-[#1D1D1F]"
              >
                <option value="ALL">{labels.allRooms}</option>
                {meta.salles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code}
                  </option>
                ))}
              </select>
            )}

            {viewMode === 'week' && (
              <button
                type="button"
                onClick={() => setShowEvening((v) => !v)}
                className={`rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                  showEvening || hasEveningSessions
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {labels.eveningToggle}
              </button>
            )}

            {/* E-05 Segmented Switch: Week / Semester / List */}
            <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5 text-xs font-medium">
              {(['week', 'semester', 'table'] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`rounded-full px-3 py-1 transition-all ${
                    viewMode === mode
                      ? 'bg-white font-semibold text-[#1D1D1F] shadow-2xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {mode === 'week'
                    ? labels.weekView
                    : mode === 'semester'
                      ? labels.semesterView
                      : labels.listView}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* N3 KPI Strip */}
      {isN3 && stats && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 print:hidden">
          <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
            <div className="text-[11px] text-[#6E6E73]">{labels.kpiPublished}</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#00752E]">
              {stats.publishedEdts}/{stats.totalEdts}
            </div>
          </div>
          <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
            <div className="text-[11px] text-[#6E6E73]">{labels.kpiHours}</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#1D1D1F]">
              {stats.weeklyScheduledHours}h
            </div>
          </div>
          <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
            <div className="text-[11px] text-[#6E6E73]">{labels.kpiRooms}</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#0284C7]">
              {stats.roomUtilizationPct}%
            </div>
          </div>
          <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
            <div className="text-[11px] text-[#6E6E73]">{labels.kpiPendingW4}</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#D97706]">
              {stats.pendingRattrapages}
            </div>
          </div>
        </div>
      )}

      {/* Compact W1 Timeline (N1 / N2) */}
      {(isN1 || isN2) && timeline.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#FBFBFD] px-3.5 py-2 text-[11px] print:hidden">
          {timeline.map((step, idx) => {
            const ts = formatShortTimestamp(step.date);
            return (
              <div
                key={step.step}
                title={step.actor ?? undefined}
                className="flex items-center gap-1.5"
              >
                {idx > 0 && <span className="text-[#D1D5DB]">→</span>}
                <span
                  className={`h-2 w-2 rounded-full ${
                    step.status === 'completed'
                      ? 'bg-[#00752E]'
                      : step.status === 'warning'
                        ? 'bg-[#D97706]'
                        : step.status === 'current'
                          ? 'bg-[#0284C7]'
                          : 'bg-[#D1D5DB]'
                  }`}
                />
                <span
                  className={
                    step.status === 'completed'
                      ? 'font-semibold text-[#1D1D1F]'
                      : 'text-[#6E6E73]'
                  }
                >
                  {labels.w1Steps[step.step] ?? step.label}
                </span>
                {ts && (
                  <span className="font-mono text-[10px] text-[#8E8E93]">
                    ({ts})
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          role="alert"
          className={`sticky top-3 z-30 flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs shadow-md backdrop-blur-xs print:hidden ${
            banner.variant === 'error'
              ? 'border-[#DC220B]/25 bg-[#FDECEB]/95 text-[#991B1B]'
              : banner.variant === 'warning'
                ? 'border-[#D97706]/25 bg-[#FEF3C7]/95 text-[#92400E]'
                : 'border-[#00752E]/20 bg-[#EAF6EE]/95 text-[#005C24]'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {banner.variant === 'error' ? (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span className="whitespace-pre-line">{banner.message}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} aria-label={labels.close}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {r13Offline && isN1 && (
        <div className="rounded-2xl bg-[#FEF3C7] px-4 py-2 text-xs font-medium text-[#92400E] print:hidden">
          {labels.r13DegradedWarning}
        </div>
      )}

      {isN1 && selectedEdt && !isLocked && selectedEdt.replaces_edt_id && (
        <div className="rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-2 text-xs font-medium text-[#0369A1] print:hidden">
          {labels.revisionDraftBanner}
        </div>
      )}

      {/* Active View */}
      {viewMode === 'week' && (
        <TimetableGrid
          seances={visibleSeances}
          slots={gridSlots}
          edt={selectedEdt}
          meta={meta}
          labels={labels}
          editable={studioEditable}
          isDepartmentHead={isN1}
          isTeacher={isTeacher}
          mutatingId={mutatingId}
          pendingRattrapages={selectedEdtPendingRattrapages}
          canDecideRattrapage={isN1}
          decidingRattrapageId={decidingRattrapageId}
          onDecideRattrapage={(id, statut) => void handleDecideRattrapage(id, statut)}
          onCellAdd={(day, slot) => setWizardTarget({ day, slot })}
          onCancelSeance={(id) => void handleCancelSeance(id)}
          onRequestRattrapage={(s) => setRattrapageSeance(s)}
          onMoveSeance={(id, day, slot) => void handleMoveSeance(id, day, slot)}
          onSwapSeances={(srcId, dstId) => void handleSwapSeances(srcId, dstId)}
          onSeanceUpdated={(_updated, warning) => {
            if (warning) {
              setBanner({ variant: 'warning', message: warning });
            } else {
              setBanner({ variant: 'success', message: labels.save });
            }
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {viewMode === 'semester' && (
        <SemesterOverview
          edt={printEdt}
          seances={visibleSeances}
          modules={meta?.modules ?? []}
          labels={labels}
        />
      )}

      {viewMode === 'table' && (
        <div className="overflow-x-auto rounded-3xl border border-[#E5E5EA] print:overflow-visible print:rounded-lg print:border-[#D1D5DB]">
          <table className="w-full text-start text-xs print:text-[9px]">
            <thead className="border-b border-[#E5E5EA] bg-[#FBFBFD] text-[#6E6E73]">
              <tr>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colDay}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colTime}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colType}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colModule}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colTarget}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colTeacher}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colRoom}</th>
                <th className="px-3.5 py-2.5 text-start print:px-1.5 print:py-1">{labels.colStatus}</th>
                {(studioEditable || isTeacher || isN1) && (
                  <th className="px-3.5 py-2.5 text-end print:hidden">{labels.colActions}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F5]">
              {visibleSeances.length === 0 ? (
                <tr>
                  <td
                    colSpan={studioEditable || isTeacher || isN1 ? 9 : 8}
                    className="px-4 py-8 text-center text-[#6E6E73]"
                  >
                    {labels.noSessions}
                  </td>
                </tr>
              ) : (
                visibleSeances.map((s) => {
                  const isMaint = Boolean(s.room_maintenance_disabled);
                  return (
                    <tr
                      key={s.id}
                      className={
                        isMaint
                          ? 'bg-[#FFFBEB]/60 hover:bg-[#FEF3C7]/50'
                          : 'hover:bg-[#FBFBFD]'
                      }
                    >
                      <td className="px-3.5 py-2.5 font-medium print:px-1.5 print:py-1">
                        {labels.days[s.jour_semaine] ?? s.jour_semaine}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono print:px-1.5 print:py-1">
                        {s.creneau_horaire}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-bold print:px-1.5 print:py-1">
                        {s.type}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold print:px-1.5 print:py-1">
                        {s.module_code}
                      </td>
                      <td className="px-3.5 py-2.5 print:px-1.5 print:py-1">
                        {s.groupe_code ?? labels.sectionWide}
                      </td>
                      <td className="px-3.5 py-2.5 print:px-1.5 print:py-1">{s.enseignant_nom}</td>
                      <td
                        className={`px-3.5 py-2.5 font-mono print:px-1.5 print:py-1 ${
                          isMaint ? 'font-bold text-[#B45309] line-through' : ''
                        }`}
                      >
                        {s.salle_code}
                      </td>
                      <td className="px-3.5 py-2.5 print:px-1.5 print:py-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge variant={getStatusVariant(s.statut)}>
                            {labels.statuses[s.statut] ?? s.statut}
                          </StatusBadge>
                          {isMaint && (
                            <StatusBadge variant="orange">
                              {labels.disabledMaintenanceBadge}
                            </StatusBadge>
                          )}
                        </div>
                      </td>
                      {(studioEditable || isTeacher || isN1) && (
                        <td className="px-3.5 py-2.5 text-end print:hidden">
                          <div className="inline-flex items-center justify-end gap-2">
                            {isN1 && isMaint && (
                              <button
                                type="button"
                                onClick={() => setTableSelectedSeance(s)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FDE68A]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>{labels.reassignRoomBtn}</span>
                              </button>
                            )}
                            {studioEditable && (
                              <button
                                type="button"
                                onClick={() => void handleCancelSeance(s.id)}
                                className="text-[#8E8E93] hover:text-[#DC220B]"
                                aria-label={labels.cancel}
                              >
                                <Trash2 className="inline h-3.5 w-3.5" />
                              </button>
                            )}
                            {isTeacher &&
                              !isMaint &&
                              (s.statut === 'PUBLIEE' || s.statut === 'RATTRAPAGE') && (
                                <button
                                  type="button"
                                  onClick={() => setRattrapageSeance(s)}
                                  className="rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-semibold text-[#0369A1]"
                                >
                                  {labels.rattrapageBtn}
                                </button>
                              )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* W4 Rattrapage Queue */}
      {(isN1 || isTeacher || isN2 || isN3) && (
        <RattrapageQueue
          demandes={demandes}
          canDecide={isN1}
          labels={labels}
          onUpdated={() => {
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {/* Guided Creation Wizard (N1) */}
      {meta && selectedEdt && wizardTarget && (
        <SeanceWizardDrawer
          key={`${selectedEdt.id}|${wizardTarget.day}|${wizardTarget.slot}`}
          open
          edt={selectedEdt}
          meta={meta}
          labels={labels}
          initialDay={wizardTarget.day}
          initialSlot={wizardTarget.slot}
          onClose={() => setWizardTarget(null)}
          onCreated={(res) => {
            if (res.modeDegrade && res.warning) {
              setBanner({ variant: 'warning', message: res.warning });
            } else {
              setBanner({ variant: 'success', message: labels.createdSuccess });
            }
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {/* W4 Modal (A2) */}
      {meta && (
        <RattrapageModal
          key={rattrapageSeance?.id ?? 'closed'}
          seance={rattrapageSeance}
          meta={meta}
          userId={userId}
          labels={labels}
          onClose={() => setRattrapageSeance(null)}
          onSubmitted={() => {
            setBanner({ variant: 'success', message: labels.rattrapageSubmittedSuccess });
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {/* N2 Unlock Modal */}
      {unlockModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleUnlockSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl"
          >
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.unlockModalTitle}</h3>
            <input
              type="text"
              required
              minLength={5}
              value={unlockMotif}
              onChange={(e) => setUnlockMotif(e.target.value)}
              placeholder={labels.unlockMotifPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] outline-none focus:border-[#00752E]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {labels.close}
              </button>
              <button
                type="submit"
                disabled={togglingLock}
                className="rounded-full bg-[#D97706] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {labels.confirmUnlock}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Section EDT Modal (N1) */}
      {newEdtOpen && meta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateEdt(e)}
            className="w-full max-w-md space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl"
          >
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.newEdtTitle}</h3>
            <input
              type="text"
              required
              value={newEdtCode}
              onChange={(e) => setNewEdtCode(e.target.value)}
              placeholder="EDT-INFO-SECC-S5"
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
            />
            <select
              value={newEdtSectionId}
              onChange={(e) => setNewEdtSectionId(e.target.value)}
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
            >
              {meta.sections.map((s) => {
                const hasEdt = edts.some(
                  (ed) =>
                    ed.statut !== 'ARCHIVE' &&
                    ed.section_id === s.id &&
                    (ed.semestre ?? '').trim().toLowerCase() ===
                      newEdtSemestre.trim().toLowerCase()
                );
                return (
                  <option key={s.id} value={s.id}>
                    {s.nom}
                    {hasEdt ? ' ✓' : ''}
                  </option>
                );
              })}
            </select>
            <input
              type="text"
              required
              value={newEdtSemestre}
              onChange={(e) => setNewEdtSemestre(e.target.value)}
              placeholder="S5"
              className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
            />
            {newEdtConflict && (
              <p className="rounded-xl bg-[#FEF3C7] px-3 py-2 text-[11px] font-medium text-[#92400E]">
                {labels.sectionHasEdtHint} ({newEdtConflict.code})
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewEdtOpen(false)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {labels.close}
              </button>
              <button
                type="submit"
                disabled={Boolean(newEdtConflict)}
                className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
              >
                {labels.createBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Draft Confirmation Modal (N1) */}
      {deleteDraftOpen && selectedEdt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-[#1D1D1F]">{labels.deleteDraftModalTitle}</h3>
            <p className="text-xs leading-relaxed text-[#6E6E73]">{labels.deleteDraftModalBody}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDraftOpen(false)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {labels.close}
              </button>
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handleDeleteDraft()}
                className="rounded-full bg-[#DC220B] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {labels.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Maintenance Management Modal (A3 / N1 / N2) */}
      {meta && (
        <RoomStatusModal
          open={roomsModalOpen}
          salles={meta.salles}
          labels={labels}
          onClose={() => setRoomsModalOpen(false)}
          onUpdated={(payload) => {
            setBanner({
              variant: payload.statut === 'MAINTENANCE' ? 'warning' : 'success',
              message: formatRoomStatusBanner(payload, lang),
            });
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {/* List-View Seance Detail Modal (for reassigning disabled rooms directly from table view) */}
      {tableSelectedSeance && (
        <SeanceDetailModal
          key={tableSelectedSeance.id}
          seance={tableSelectedSeance}
          edt={
            edts.find((e) => e.id === tableSelectedSeance.emploi_du_temps_id) ?? selectedEdt
          }
          meta={meta}
          labels={labels}
          editable={
            studioEditable || (isN1 && Boolean(tableSelectedSeance.room_maintenance_disabled))
          }
          canCancel={studioEditable}
          isTeacher={isTeacher}
          mutating={mutatingId === tableSelectedSeance.id}
          onClose={() => setTableSelectedSeance(null)}
          onCancelSeance={(id) => void handleCancelSeance(id)}
          onRequestRattrapage={(s) => setRattrapageSeance(s)}
          onUpdated={(updated, warning) => {
            setTableSelectedSeance(updated);
            if (warning) {
              setBanner({ variant: 'warning', message: warning });
            } else {
              setBanner({ variant: 'success', message: labels.save });
            }
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}
    </section>
  );
}
