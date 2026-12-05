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
  Sparkles,
  Trash2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { apiDownloadBlob, apiRequest, clearApiCache } from '@/lib/api';
import { IttarMark } from '@/components/brand/IttarLogo';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import {
  ALL_TIME_SLOTS,
  DAY_SLOTS,
  EVENING_SLOTS,
  M1_LABELS,
  WORKING_DAYS,
  formatPrintFacultyAndDepartment,
  formatRoomStatusBanner,
  formatTimetableError,
} from './m1/labels';
import type {
  DemandeRattrapageItem,
  EdtConflictsReportResponse,
  EdtItem,
  EdtMetaResponse,
  EdtStatsResponse,
  GovernanceCalendarSummary,
  GovernanceDebtSummaryItem,
  SeanceItem,
  TeacherAbsenceAlertItem,
} from './m1/types';
import { TimetableGrid } from './m1/TimetableGrid';
import { SeanceWizardDrawer } from './m1/SeanceWizardDrawer';
import { RattrapageModal } from './m1/RattrapageModal';
import { RattrapageQueue } from './m1/RattrapageQueue';
import { RoomStatusModal } from './m1/RoomStatusModal';
import { TeacherAbsenceAlertsCard } from './m1/TeacherAbsenceAlertsCard';
import { SemesterOverview } from './m1/SemesterOverview';
import { AcademicStructurePanel } from './m1/AcademicStructurePanel';
import { RattrapageApproveModal } from './m1/RattrapageApproveModal';
import { GenerateTimetableModal } from './m1/GenerateTimetableModal';
import { ExamScheduleGeneratorPanel } from './m1/ExamScheduleGeneratorPanel';

function filterSeancesForWeek(
  seances: SeanceItem[],
  week: { index: number; start: string; end: string } | null
): SeanceItem[] {
  if (!week) return seances;
  return seances.filter((s) => {
    if (s.statut !== 'RATTRAPAGE') return true;
    const dateOnly = s.date_seance?.slice(0, 10);
    if (!dateOnly) return true;
    return dateOnly >= week.start && dateOnly <= week.end;
  });
}

export interface M1TimetablePanelProps {
  userRole: string;
  userId: string;
  userGroupIds?: string[];
  delegatedPermissions?: string[];
  r13Offline: boolean;
  onDataChanged?: () => void;
  onOpenAttendance?: (seanceId: string) => void;
}

interface FeedbackBanner {
  variant: 'error' | 'warning' | 'success';
  message: string;
}

function slotSortMinutes(slot: string): number {
  const m = slot.replace(/\s+/g, '').match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function M1TimetablePanel({
  userRole,
  userId,
  delegatedPermissions = [],
  r13Offline,
  onDataChanged,
  onOpenAttendance,
}: M1TimetablePanelProps) {
  const { lang, dir } = useLanguage();
  const labels = M1_LABELS[lang];

  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isN3 = userRole === 'N3_RECTORAT';
  const isR2 = userRole === 'R2_ADJOINT';
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const isAts = userRole === 'A3_ATS';

  const canUnlockEdt =
    isN2 || (isR2 && delegatedPermissions.includes('UNLOCK_TIMETABLE'));
  const canManageExams =
    isN1 || isN2 || (isR2 && delegatedPermissions.includes('MANAGE_EXAM_SCHEDULES'));
  const canViewExams = canManageExams || isStudent || isTeacher;
  const canManageRooms =
    isN1 || isAts || isN2 || (isR2 && delegatedPermissions.includes('ALLOCATE_ROOMS'));
  const hasTimetableGovStats =
    isN1 ||
    isN2 ||
    isN3 ||
    (isR2 &&
      (delegatedPermissions.includes('UNLOCK_TIMETABLE') ||
        delegatedPermissions.includes('MANAGE_EXAM_SCHEDULES') ||
        delegatedPermissions.includes('VIEW_DASHBOARDS_PDF')));

  const [edts, setEdts] = useState<EdtItem[]>([]);
  const [meta, setMeta] = useState<EdtMetaResponse | null>(null);
  const [selectedEdtId, setSelectedEdtId] = useState<string>('');
  const [allSeances, setAllSeances] = useState<SeanceItem[]>([]);
  const [demandes, setDemandes] = useState<DemandeRattrapageItem[]>([]);
  const [teacherAbsences, setTeacherAbsences] = useState<TeacherAbsenceAlertItem[]>([]);
  const [stats, setStats] = useState<EdtStatsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [showEvening, setShowEvening] = useState(false);
  const [viewMode, setViewMode] = useState<'week' | 'semester' | 'structure' | 'exams'>('week');
  const [activeSemesterWeek, setActiveSemesterWeek] = useState<{
    index: number;
    start: string;
    end: string;
  } | null>(null);
  const [weekViewEntry, setWeekViewEntry] = useState<{
    key: string;
    seances: SeanceItem[];
  } | null>(null);
  const [approveRattrapageDemande, setApproveRattrapageDemande] =
    useState<DemandeRattrapageItem | null>(null);
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [banner, setBanner] = useState<FeedbackBanner | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [decidingRattrapageId, setDecidingRattrapageId] = useState<string | null>(null);
  const [togglingLock, setTogglingLock] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Modals / Drawers
  const [wizardTarget, setWizardTarget] = useState<{
    day: string;
    slot: string;
    weekContext?: { index: number; start: string; end: string } | null;
  } | null>(null);
  const [rattrapageSeance, setRattrapageSeance] = useState<SeanceItem | null>(null);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockMotif, setUnlockMotif] = useState('');
  const [newEdtOpen, setNewEdtOpen] = useState(false);
  const [newEdtCode, setNewEdtCode] = useState('');
  const [newEdtSectionId, setNewEdtSectionId] = useState('');
  const [newEdtSemestreId, setNewEdtSemestreId] = useState('');
  const [newEdtSemestre, setNewEdtSemestre] = useState('S5');
  const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [conflictsEntry, setConflictsEntry] = useState<{
    key: string;
    report: EdtConflictsReportResponse;
  } | null>(null);
  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);
  const [debtWarnings, setDebtWarnings] = useState<GovernanceDebtSummaryItem[]>([]);
  const [calendarSummary, setCalendarSummary] = useState<GovernanceCalendarSummary | null>(null);

  const triggerRefresh = useCallback(() => {
    clearApiCache();
    setRefreshTick((n) => n + 1);
  }, []);

  // Auto-dismiss transient success banners so they don't clutter the workspace
  useEffect(() => {
    if (!banner || banner.variant !== 'success') return;
    const timer = window.setTimeout(() => setBanner(null), 3500);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const showError = useCallback(
    (err: unknown) => {
      const message = formatTimetableError(err, lang);
      setBanner({ variant: 'error', message });
    },
    [lang]
  );

  // Load EDTs, Meta, Seances, Rattrapages, Stats in a single parallel batch (no waterfall)
  useEffect(() => {
    let active = true;
    async function loadBase() {
      try {
        const [edtRes, metaRes, seancesRes, ratRes, teacherAbsRes, statsRes, debtsRes, calRes] = await Promise.all([
          apiRequest<{ emplois_du_temps: EdtItem[] }>('/edt'),
          apiRequest<EdtMetaResponse>('/edt/meta'),
          apiRequest<{ seances: SeanceItem[] }>('/seances'),
          isTeacher || hasTimetableGovStats
            ? apiRequest<{ demandes: DemandeRattrapageItem[] }>('/rattrapages').catch(() => ({
                demandes: [],
              }))
            : Promise.resolve({ demandes: [] }),
          isTeacher || hasTimetableGovStats
            ? apiRequest<{ absences: TeacherAbsenceAlertItem[] }>(
                '/rattrapages/teacher-absences'
              ).catch(() => ({
                absences: [],
              }))
            : Promise.resolve({ absences: [] }),
          hasTimetableGovStats
            ? apiRequest<EdtStatsResponse>('/edt/stats').catch(() => null)
            : Promise.resolve(null),
          isN1
            ? apiRequest<{ debts: GovernanceDebtSummaryItem[] }>('/governance/debts').catch(() => ({
                debts: [],
              }))
            : Promise.resolve({ debts: [] }),
          apiRequest<{ calendar: GovernanceCalendarSummary }>('/governance/calendar').catch(() => null),
        ]);
        if (!active) return;
        const list = (Array.isArray(edtRes.emplois_du_temps) ? edtRes.emplois_du_temps : []).filter(
          (e) => e.statut.toUpperCase() !== 'ARCHIVE'
        );
        setEdts(list);
        setMeta(metaRes);
        setAllSeances(
          (Array.isArray(seancesRes.seances) ? seancesRes.seances : []).filter(
            (s) => !s.archivee
          )
        );
        setDemandes(ratRes.demandes ?? []);
        setTeacherAbsences(teacherAbsRes.absences ?? []);
        setStats(statsRes);
        setDebtWarnings(debtsRes.debts ?? []);
        setCalendarSummary(calRes?.calendar ?? null);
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
  }, [hasTimetableGovStats, isN1, isN2, isN3, isStudent, isTeacher, refreshTick, showError, userId, userRole]);

  const seances = useMemo(() => {
    if (!selectedEdtId) return [];
    if (selectedEdtId === 'ALL') return allSeances;
    return allSeances.filter((s) => s.emploi_du_temps_id === selectedEdtId);
  }, [allSeances, selectedEdtId]);

  const selectedEdt = useMemo(
    () => (selectedEdtId === 'ALL' ? null : edts.find((e) => e.id === selectedEdtId) ?? null),
    [edts, selectedEdtId]
  );

  const printEdt = selectedEdt ?? edts[0] ?? null;

  const isLocked = Boolean(
    selectedEdt && (selectedEdt.est_verrouille || selectedEdt.statut !== 'BROUILLON')
  );
  const studioEditable = isN1 && !isLocked && Boolean(selectedEdt);

  const conflictsKey =
    isN1 && selectedEdt && selectedEdt.statut === 'BROUILLON'
      ? `${selectedEdt.id}|${refreshTick}`
      : '';

  // Load E-05 / E-04 Conflict Report whenever N1 views a BROUILLON EDT
  useEffect(() => {
    if (!conflictsKey || !selectedEdt) return;
    let active = true;
    apiRequest<EdtConflictsReportResponse>(
      `/edt/${encodeURIComponent(selectedEdt.id)}/conflicts`,
      { skipCache: true }
    )
      .then((res) => {
        if (active) setConflictsEntry({ key: conflictsKey, report: res });
      })
      .catch(() => {
        if (active) {
          setConflictsEntry({
            key: conflictsKey,
            report: {
              edt_id: selectedEdt.id,
              blockingConflictsCount: 0,
              canPublish: true,
              conflicts: [],
              warnings: [],
            },
          });
        }
      });
    return () => {
      active = false;
    };
  }, [conflictsKey, selectedEdt]);

  const conflictsReport =
    conflictsEntry && conflictsEntry.key === conflictsKey ? conflictsEntry.report : null;

  const activeDebtOverlaps = useMemo(
    () => debtWarnings.filter((d) => !d.seance_choisie_id && Array.isArray(d.overlaps) && d.overlaps.length > 0),
    [debtWarnings]
  );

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
    () =>
      (selectedEdtId ? seances : []).filter(
        (s) => !s.archivee && s.statut.toUpperCase() !== 'ANNULEE'
      ),
    [seances, selectedEdtId]
  );

  const filterVisibleList = useCallback(
    (source: SeanceItem[]) => {
      const q = searchQuery.trim().toLowerCase();
      return source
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
    },
    [groupFilter, isAts, isStudent, isTeacher, roomFilter, searchQuery]
  );

  const visibleSeances = useMemo(
    () => filterVisibleList(activeSeances),
    [activeSeances, filterVisibleList]
  );

  const targetSemesterEdt = selectedEdt ?? edts[0] ?? null;
  const weekViewKey =
    viewMode === 'semester' && targetSemesterEdt?.id && activeSemesterWeek
      ? `${targetSemesterEdt.id}|${activeSemesterWeek.start}|${activeSemesterWeek.end}|${refreshTick}`
      : '';

  useEffect(() => {
    if (!weekViewKey || !targetSemesterEdt?.id || !activeSemesterWeek) return;
    let active = true;
    const params = new URLSearchParams({
      week_start: activeSemesterWeek.start,
      week_end: activeSemesterWeek.end,
    });
    apiRequest<{ seances: SeanceItem[] }>(
      `/edt/${encodeURIComponent(targetSemesterEdt.id)}/week-view?${params.toString()}`
    )
      .then((res) => {
        if (active) setWeekViewEntry({ key: weekViewKey, seances: res.seances ?? [] });
      })
      .catch(() => {
        if (active) setWeekViewEntry({ key: weekViewKey, seances: [] });
      });
    return () => {
      active = false;
    };
  }, [activeSemesterWeek, targetSemesterEdt?.id, weekViewKey]);

  const weekViewSeances =
    weekViewEntry && weekViewEntry.key === weekViewKey ? weekViewEntry.seances : null;

  const visibleWeekSeances = useMemo(() => {
    if (weekViewSeances) {
      return filterVisibleList(
        weekViewSeances.filter((s) => !s.archivee && (s.statut ?? '').toUpperCase() !== 'ANNULEE')
      );
    }
    return filterSeancesForWeek(visibleSeances, activeSemesterWeek);
  }, [activeSemesterWeek, filterVisibleList, visibleSeances, weekViewSeances]);

  const selectedEdtPendingRattrapages = useMemo(
    () =>
      demandes.filter(
        (d) =>
          d.statut === 'EN_ATTENTE' &&
          (!selectedEdtId ||
            selectedEdtId === 'ALL' ||
            d.emploi_du_temps_id === selectedEdtId ||
            (selectedEdt?.replaces_edt_id &&
              d.emploi_du_temps_id === selectedEdt.replaces_edt_id))
      ),
    [demandes, selectedEdt, selectedEdtId]
  );

  const hasEveningSessions = useMemo(
    () =>
      visibleSeances.some((s) =>
        (EVENING_SLOTS as readonly string[]).includes((s.creneau_horaire ?? '').replace(/\s+/g, ''))
      ) ||
      visibleWeekSeances.some((s) =>
        (EVENING_SLOTS as readonly string[]).includes((s.creneau_horaire ?? '').replace(/\s+/g, ''))
      ) ||
      selectedEdtPendingRattrapages.some((d) => {
        const slot = (d.type_demande === 'RATTRAPAGE' ? d.creneau_horaire : d.origine_creneau) ?? '';
        return (EVENING_SLOTS as readonly string[]).includes(slot.replace(/\s+/g, ''));
      }),
    [selectedEdtPendingRattrapages, visibleSeances, visibleWeekSeances]
  );

  const gridSlots = useMemo(() => {
    const isWeekInRamadan =
      viewMode === 'semester' &&
      Boolean(
        activeSemesterWeek &&
          calendarSummary?.ramadan_debut &&
          calendarSummary?.ramadan_fin &&
          activeSemesterWeek.end >= calendarSummary.ramadan_debut.slice(0, 10) &&
          activeSemesterWeek.start <= calendarSummary.ramadan_fin.slice(0, 10)
      );
    const weekSlots = visibleWeekSeances
      .map((s) => (s.creneau_horaire ?? '').replace(/\s+/g, ''))
      .filter(Boolean);
    if (isWeekInRamadan && weekSlots.length > 0) {
      const ramadanSet = Array.from(new Set(weekSlots));
      ramadanSet.sort((a, b) => slotSortMinutes(a) - slotSortMinutes(b) || a.localeCompare(b));
      return ramadanSet;
    }
    const base: string[] =
      showEvening || hasEveningSessions ? [...ALL_TIME_SLOTS] : [...DAY_SLOTS];
    const known = new Set(base.map((s) => s.replace(/\s+/g, '')));
    let added = false;
    for (const s of [...visibleSeances, ...visibleWeekSeances]) {
      const normalized = (s.creneau_horaire ?? '').replace(/\s+/g, '');
      if (normalized && !known.has(normalized)) {
        known.add(normalized);
        base.push(normalized);
        added = true;
      }
    }
    for (const d of selectedEdtPendingRattrapages) {
      const slot = (d.type_demande === 'RATTRAPAGE' ? d.creneau_horaire : d.origine_creneau) ?? '';
      const normalized = slot.replace(/\s+/g, '');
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
  }, [
    activeSemesterWeek,
    calendarSummary,
    hasEveningSessions,
    selectedEdtPendingRattrapages,
    showEvening,
    viewMode,
    visibleSeances,
    visibleWeekSeances,
  ]);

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
    if (!selectedEdt || !canUnlockEdt || !unlockMotif.trim()) return;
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
    const pickedSemestre = meta?.semestres?.find((s) => s.id === newEdtSemestreId) ?? null;
    try {
      const res = await apiRequest<{ edt: EdtItem }>('/edt', {
        method: 'POST',
        body: JSON.stringify({
          code: newEdtCode.trim(),
          section_id: newEdtSectionId,
          ...(pickedSemestre ? { semestre_id: pickedSemestre.id } : {}),
          semestre: (pickedSemestre?.periode ?? newEdtSemestre.trim()) || 'S5',
          ...(pickedSemestre
            ? {
                niveau: pickedSemestre.niveau,
                annee_universitaire: pickedSemestre.annee_universitaire,
                date_debut: pickedSemestre.date_debut,
                date_fin: pickedSemestre.date_fin,
              }
            : {}),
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
    if (!isN1 || !selectedEdt) return;
    if (isLocked && selectedEdt.statut !== 'PUBLIE') return;
    setMutatingId(seanceId);
    setBanner(null);
    try {
      const res = await apiRequest<{ warning?: string | null }>(
        `/seances/${encodeURIComponent(seanceId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            jour_semaine: day,
            creneau_horaire: slot,
            ...(isLocked
              ? {
                  allowPublishedEdit: true,
                  motif: 'Déplacement séance publiée (E-08)',
                }
              : {}),
          }),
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

  const handleApplyResolution = async (
    seanceId: string,
    prop: {
      jour_semaine: string;
      creneau_horaire: string;
      salle_code: string;
      enseignant_id: string;
    }
  ) => {
    setResolvingConflictId(seanceId);
    setBanner(null);
    try {
      await apiRequest(`/seances/${encodeURIComponent(seanceId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          jour_semaine: prop.jour_semaine,
          creneau_horaire: prop.creneau_horaire,
          salle_code: prop.salle_code,
          enseignant_id: prop.enseignant_id,
        }),
      });
      setBanner({ variant: 'success', message: labels.movedSuccess });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setResolvingConflictId(null);
    }
  };

  const handleCreateDemoConflictsDraft = async () => {
    setBanner(null);
    try {
      const res = await apiRequest<{ edt: EdtItem; conflictsCreated: number }>(
        '/edt/demo-conflicts-draft',
        { method: 'POST' }
      );
      setSelectedEdtId(res.edt.id);
      setViewMode('week');
      setBanner({
        variant: 'warning',
        message: `EDT de départ chargé avec ${res.conflictsCreated} conflits (E-05 / E-04).`,
      });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showError(err);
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
    if (statut === 'APPROUVEE') {
      const target = demandes.find((d) => d.id === demandeId) ?? null;
      if (target) {
        setApproveRattrapageDemande(target);
        return;
      }
    }
    setDecidingRattrapageId(demandeId);
    setBanner(null);
    try {
      await apiRequest(`/rattrapages/${encodeURIComponent(demandeId)}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ statut }),
      });
      setBanner({
        variant: 'success',
        message: labels.statuses.REFUSEE,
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
      className="timetable-print-sheet w-full min-w-0 space-y-4 rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 print:flex print:min-h-[190mm] print:flex-col print:space-y-0 print:rounded-none print:border-none print:p-0"
    >
      {/* Official UBMA Print Header */}
      <div
        dir="ltr"
        className="hidden items-center justify-between gap-4 print:flex"
      >
        <div className="flex shrink-0 items-center">
          <Image
            src="/ubma-logo.png"
            alt="UBMA"
            width={80}
            height={80}
            priority
            unoptimized
            className="h-[72px] w-[72px] object-contain"
          />
        </div>
        <div dir={dir} className="min-w-0 flex-1 text-center">
          <div className="text-[10px] font-bold leading-tight text-[#1D1D1F]">{labels.printUniName}</div>
          <div className="text-[9.5px] font-medium leading-tight text-[#6E6E73]">
            {formatPrintFacultyAndDepartment(
              lang,
              printEdt?.departement_nom,
              printEdt?.departement_code
            )}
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
        <div className="flex shrink-0 items-center">
          <IttarMark className="h-[72px] w-[72px]" />
        </div>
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

            {canManageRooms && meta && (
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

            {isN1 && meta && (
              <button
                type="button"
                onClick={() => setGenerateModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#00752E] ring-1 ring-[#00752E]/20 transition hover:bg-[#D7EEDF]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{labels.generateTimetableBtn}</span>
              </button>
            )}

            {isN1 && (
              <>
                <button
                  type="button"
                  onClick={() => setNewEdtOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{labels.createEdt}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateDemoConflictsDraft()}
                  className="inline-flex items-center gap-1 rounded-full border border-[#D97706]/35 bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>EDT démo (5 conflits)</span>
                </button>
              </>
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

            {canUnlockEdt && selectedEdt && isLocked && (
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

            <div className="inline-flex items-center rounded-full bg-[#F5F5F7] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  viewMode === 'week'
                    ? 'bg-white text-[#1D1D1F] shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {labels.weekView}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('semester')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  viewMode === 'semester'
                    ? 'bg-white text-[#1D1D1F] shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {labels.semesterView}
              </button>
              {isN1 && (
                <button
                  type="button"
                  onClick={() => setViewMode('structure')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    viewMode === 'structure'
                      ? 'bg-white text-[#1D1D1F] shadow-sm'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {labels.structureView}
                </button>
              )}
              {canViewExams && (
                <button
                  type="button"
                  onClick={() => setViewMode('exams')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    viewMode === 'exams'
                      ? 'bg-white text-[#1D1D1F] shadow-sm'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {canManageExams
                    ? lang === 'ar'
                      ? 'امتحانات EMD'
                      : lang === 'fr'
                        ? 'Examens EMD'
                        : 'Exam Generator'
                    : lang === 'ar'
                      ? 'رزنامة الامتحانات'
                      : lang === 'fr'
                        ? 'Calendrier Examens'
                        : 'Exam Timetable'}
                </button>
              )}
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

      {/* E-05 / E-04: Pre-Publish Conflict Report & System Resolutions */}
      {isN1 && conflictsReport && conflictsReport.blockingConflictsCount > 0 && (
        <section className="space-y-3 rounded-3xl border border-[#DC220B]/30 bg-[#FDECEB]/65 p-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#DC220B]" />
              <h3 className="text-xs font-bold text-[#991B1B]">
                Rapport de conflits (E-05 / E-04) — {conflictsReport.blockingConflictsCount} conflit(s) bloquant(s)
              </h3>
            </div>
            <StatusBadge variant="red" mono>
              {conflictsReport.blockingConflictsCount} bloquant(s)
            </StatusBadge>
          </div>
          <div className="space-y-2.5">
            {conflictsReport.conflicts.map((item) => (
              <div
                key={item.seance_id}
                className="rounded-2xl border border-[#DC220B]/20 bg-white p-3 space-y-2"
              >
                <div className="text-xs font-bold text-[#1D1D1F]">{item.seance_label}</div>
                <div className="space-y-0.5 text-[11px] text-[#991B1B]">
                  {item.conflicts.map((c, idx) => (
                    <div key={`${item.seance_id}-${idx}`}>
                      · [{c.rule}] {c.message}
                    </div>
                  ))}
                </div>
                {item.resolutions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.resolutions.map((prop) => (
                      <button
                        key={prop.id}
                        type="button"
                        disabled={resolvingConflictId === item.seance_id}
                        onClick={() => void handleApplyResolution(item.seance_id, prop)}
                        className="rounded-full border border-[#00752E]/30 bg-[#EAF6EE] px-2.5 py-1 text-[11px] font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        Résoudre : {prop.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* E-10 / RG-21: Indebted Student Non-Blocking Warning Banner */}
      {isN1 && activeDebtOverlaps.length > 0 && viewMode !== 'exams' && (
        <div className="rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E] print:hidden">
          <span className="font-bold">Avertissement étudiant endetté (E-10 / RG-21) : </span>
          {activeDebtOverlaps.map((d) => {
            const ov = d.overlaps[0];
            return `${d.etudiant_nom} (${d.module_code} · ${d.groupe_dette_code} chevauche ${ov.module_code} le ${ov.jour_semaine} ${ov.creneau_horaire})`;
          }).join(' | ')}
        </div>
      )}

      {/* Active View: Week Grid or Semestrial Program */}
      <div className="w-full print:my-auto print:pt-2">
        {(() => {
          const renderTimetableGrid = (
            gridSeances: SeanceItem[],
            options?: {
              weekContext?: { index: number; start: string; end: string } | null;
              pendingRattrapages?: DemandeRattrapageItem[];
              editableOverride?: boolean;
            }
          ) => {
            const effectiveEditable = options?.editableOverride ?? studioEditable;
            const effectivePending =
              options?.pendingRattrapages ?? selectedEdtPendingRattrapages;
            const weekCtx = options?.weekContext ?? null;
            return (
              <div className="space-y-2.5">
                {isN1 && selectedEdt?.est_verrouille && effectivePending.length > 0 && (
                  <div className="rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] px-3.5 py-2 text-[11px] font-medium text-[#92400E]">
                    {labels.pendingRattrapagesOnGridHint} ({effectivePending.length})
                  </div>
                )}
                <TimetableGrid
                  seances={gridSeances}
                  slots={gridSlots}
                  edt={selectedEdt}
                  meta={meta}
                  labels={labels}
                  editable={effectiveEditable}
                  weekContext={weekCtx}
                  isDepartmentHead={isN1}
                  isTeacher={isTeacher}
                  mutatingId={mutatingId}
                  pendingRattrapages={effectivePending}
                  canDecideRattrapage={isN1}
                  decidingRattrapageId={decidingRattrapageId}
                  onApproveRattrapage={(d) => setApproveRattrapageDemande(d)}
                  onDecideRattrapage={(id, statut) => void handleDecideRattrapage(id, statut)}
                  onCellAdd={(day, slot) =>
                    setWizardTarget({ day, slot, weekContext: weekCtx })
                  }
                  onCancelSeance={(id) => void handleCancelSeance(id)}
                  onRequestRattrapage={(s) => setRattrapageSeance(s)}
                  onOpenAttendance={(s) => onOpenAttendance?.(s.id)}
                  onMoveSeance={(id, day, slot) => void handleMoveSeance(id, day, slot)}
                  onSwapSeances={(srcId, dstId) => void handleSwapSeances(srcId, dstId)}
                  onSeanceUpdated={(_updated, warning) => {
                    if (warning) {
                      setBanner({ variant: 'success', message: warning });
                    } else {
                      setBanner({ variant: 'success', message: labels.save });
                    }
                    triggerRefresh();
                    onDataChanged?.();
                  }}
                  onError={showError}
                />
              </div>
            );
          };

          if (viewMode === 'exams' && canViewExams) {
            return (
              <ExamScheduleGeneratorPanel
                readOnly={!canManageExams}
                userRole={userRole}
                userId={userId}
                onSaved={() => {
                  triggerRefresh();
                  onDataChanged?.();
                }}
              />
            );
          }

          if (viewMode === 'structure' && isN1) {
            return (
              <AcademicStructurePanel
                labels={labels}
                edts={edts}
                onRefreshAll={() => {
                  triggerRefresh();
                  onDataChanged?.();
                }}
                onOpenEdt={(edtId) => {
                  setSelectedEdtId(edtId);
                  setViewMode('week');
                }}
                onSuccess={(msg) => setBanner({ variant: 'success', message: msg })}
                onError={showError}
              />
            );
          }

          if (viewMode === 'semester') {
            return (
              <div className="space-y-3">
                {isN1 && (
                  <div className="rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/70 px-4 py-2 text-xs font-medium text-[#005C24]">
                    {labels.weekEditableHint}
                  </div>
                )}
                <SemesterOverview
                  edt={targetSemesterEdt}
                  seances={visibleSeances}
                  modules={meta?.modules ?? []}
                  labels={labels}
                  calendar={calendarSummary}
                  onWeekChange={setActiveSemesterWeek}
                  renderWeeklyProgram={(week) => {
                    const weekPending = week
                      ? selectedEdtPendingRattrapages.filter((d) => {
                          if (!d.date_proposee) return true;
                          const dateOnly = d.date_proposee.slice(0, 10);
                          return dateOnly >= week.start && dateOnly <= week.end;
                        })
                      : selectedEdtPendingRattrapages;
                    return renderTimetableGrid(visibleWeekSeances, {
                      weekContext: week,
                      pendingRattrapages: weekPending,
                      editableOverride: studioEditable || (isN1 && Boolean(week)),
                    });
                  }}
                />
              </div>
            );
          }

          return renderTimetableGrid(visibleSeances);
        })()}
      </div>

      {/* Auto-Detected Teacher Absences + W4 Rattrapage Queue */}
      {(isTeacher || hasTimetableGovStats) && (
        <div className="space-y-4 print:hidden">
          <TeacherAbsenceAlertsCard
            absences={teacherAbsences}
            seances={seances}
            isN1={isN1}
            isTeacher={isTeacher}
            onUpdated={() => {
              triggerRefresh();
              onDataChanged?.();
            }}
            onRequestRattrapage={(s) => setRattrapageSeance(s)}
            onError={showError}
          />
          <RattrapageQueue
            demandes={demandes}
            canDecide={isN1}
            labels={labels}
            onApproveRequest={(d) => setApproveRattrapageDemande(d)}
            onUpdated={() => {
              triggerRefresh();
              onDataChanged?.();
            }}
            onError={showError}
          />
        </div>
      )}

      {/* Guided Creation Wizard (N1) */}
      {meta && selectedEdt && wizardTarget && (
        <SeanceWizardDrawer
          key={`${selectedEdt.id}|${wizardTarget.day}|${wizardTarget.slot}|${wizardTarget.weekContext?.index ?? 'global'}`}
          open
          edt={selectedEdt}
          meta={meta}
          labels={labels}
          initialDay={wizardTarget.day}
          initialSlot={wizardTarget.slot}
          weekContext={wizardTarget.weekContext ?? null}
          onClose={() => setWizardTarget(null)}
          onCreated={(res) => {
            if (res.modeDegrade && res.warning) {
              setBanner({ variant: 'warning', message: res.warning });
            } else {
              setBanner({
                variant: 'success',
                message: wizardTarget.weekContext
                  ? labels.weekSessionAddedSuccess
                  : labels.createdSuccess,
              });
            }
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}

      {/* N1 Mandatory Room Selection Modal for Approving Rattrapage */}
      <RattrapageApproveModal
        key={`approve-rattrapage-${approveRattrapageDemande?.id ?? 'closed'}`}
        demande={approveRattrapageDemande}
        labels={labels}
        onClose={() => setApproveRattrapageDemande(null)}
        onApproved={() => {
          setBanner({ variant: 'success', message: labels.statuses.APPROUVEE });
          triggerRefresh();
          onDataChanged?.();
        }}
        onError={showError}
      />

      {/* W4 Modal (A2) */}
      {meta && (
        <RattrapageModal
          key={`request-rattrapage-${rattrapageSeance?.id ?? 'closed'}`}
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
            {meta.semestres && meta.semestres.length > 0 && (
              <select
                value={newEdtSemestreId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setNewEdtSemestreId(sid);
                  const found = meta.semestres?.find((s) => s.id === sid);
                  if (found) setNewEdtSemestre(found.periode);
                }}
                className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
              >
                <option value="">{labels.edtSemesterLabel}...</option>
                {meta.semestres.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.code} — {sem.nom} ({sem.periode})
                  </option>
                ))}
              </select>
            )}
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

      {/* Automatic Timetable Generator Modal (N1) */}
      {isN1 && meta && generateModalOpen && (
        <GenerateTimetableModal
          meta={meta}
          edts={edts}
          labels={labels}
          onClose={() => setGenerateModalOpen(false)}
          onRefreshData={() => {
            triggerRefresh();
            onDataChanged?.();
          }}
          onGeneratedOpened={(edtId, summaryMsg) => {
            setSelectedEdtId(edtId);
            setViewMode('week');
            setBanner({ variant: 'success', message: summaryMsg });
            triggerRefresh();
            onDataChanged?.();
          }}
          onError={showError}
        />
      )}
    </section>
  );
}
